import express, { type NextFunction, type Request, type Response } from 'express';
import {
  buildGameOverWorldSave,
  buildSaveSnapshot,
  createEmptyRunState,
  createInitialWorldState,
  migrateProfileToLatestSchema,
  validatePassword,
  validateUsername,
} from '../shared/saveRules.ts';
import {
  generateOpaqueSessionToken,
  hashPassword,
  hashSessionToken,
  verifyAuthToken,
  verifyPassword,
} from './auth.ts';
import { parseAllowedOrigins, resolveCorsOriginHeader } from './cors.ts';
import { normalizeRoomCode } from '../shared/roomRules.ts';
import { SESSION_TTL_MS } from '../shared/sessionRules.ts';
import { RoomManager } from './rooms.ts';
import {
  createSessionRecord,
  createUserAccount,
  DatabaseConfigError,
  deleteSessionByTokenHash,
  DuplicateUsernameError,
  findSessionByTokenHash,
  findUserById,
  findUserByUsername,
  getStorageMode,
  sanitizePublicProfile,
  touchSessionRecord,
  updateUserGameState,
  type StoredUserRecord,
} from './store.ts';

const SESSION_COOKIE_NAME = 'triangul0_session';
const SEVEN_DAYS_MS = SESSION_TTL_MS;

interface AuthedRequest extends Request {
  authUser?: StoredUserRecord;
  authTokenHash?: string | null;
  authTokenRaw?: string | null;
  usedCookieAuth?: boolean;
}

function parseCookies(headerValue: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!headerValue) return cookies;
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) {
      try {
        cookies[name] = decodeURIComponent(val);
      } catch {
        cookies[name] = val;
      }
    }
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.get('x-forwarded-proto');
  return typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SEVEN_DAYS_MS / 1000)}`,
  ];
  if (https) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (https) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyMutationOrigin(req: Request): boolean {
  if (req.get('x-requested-with') === 'Triangul0') {
    return true;
  }
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const origin = req.get('origin');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function extractAuthToken(req: Request): { token: string | null; usedCookieAuth: boolean } {
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) {
      return { token: bearer, usedCookieAuth: false };
    }
  }
  const cookies = parseCookies(req.get('cookie'));
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], usedCookieAuth: true };
  }
  return { token: null, usedCookieAuth: false };
}

async function resolveSessionUser(token: string): Promise<{ user: StoredUserRecord; tokenHash: string | null } | null> {
  // Primary: database-persisted opaque session (survives serverless cold starts without JWT_SECRET)
  const tokenHash = hashSessionToken(token);
  const storedSession = await findSessionByTokenHash(tokenHash);
  if (storedSession) {
    const user = await findUserById(storedSession.userId);
    if (!user) {
      await deleteSessionByTokenHash(tokenHash).catch(() => undefined);
      return null;
    }
    return { user, tokenHash };
  }

  // Backward-compatibility: accept still-valid signed JWT tokens
  const jwtPayload = verifyAuthToken(token);
  if (jwtPayload) {
    const user = await findUserById(jwtPayload.sub);
    if (!user) return null;
    return { user, tokenHash: null };
  }

  return null;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const { token, usedCookieAuth } = extractAuthToken(req);

  if (!token) {
    res.status(401).json({ error: 'Debes iniciar sesión para continuar.', code: 'SESSION_REQUIRED' });
    return;
  }

  if (usedCookieAuth && req.method !== 'GET' && !verifyMutationOrigin(req)) {
    res.status(403).json({ error: 'Solicitud bloqueada por verificación de origen.' });
    return;
  }

  try {
    const resolved = await resolveSessionUser(token);
    if (!resolved) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.', code: 'SESSION_EXPIRED' });
      return;
    }
    req.authUser = resolved.user;
    req.authTokenHash = resolved.tokenHash;
    req.authTokenRaw = token;
    req.usedCookieAuth = usedCookieAuth;
    next();
  } catch (err) {
    next(err);
  }
}

async function ensureMigratedUser(user: StoredUserRecord): Promise<StoredUserRecord> {
  const { profile, changed } = migrateProfileToLatestSchema(user);
  if (!changed) {
    return user;
  }
  const updated = await updateUserGameState(user.id, profile.world, profile.savedRun);
  return updated ?? profile;
}

export function createApiApp(roomManager: RoomManager = new RoomManager()): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
  const applyRoomCors = (req: Request, res: Response, next: NextFunction): void => {
    const allowOrigin = resolveCorsOriginHeader(req.get('origin'), allowedOrigins);
    if (allowOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowOrigin);
      if (allowOrigin !== '*') {
        res.setHeader('Vary', 'Origin');
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Max-Age', '86400');
    } else if (allowedOrigins.length > 0 && req.get('origin')) {
      res.status(403).json({ ok: false, error: 'Origen no autorizado.' });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };

  app.use(['/api/health', '/api/rooms'], applyRoomCors);

  app.get('/api/health', (_req, res) => {
    try {
      const storage = getStorageMode();
      res.json({ ok: true, storage });
    } catch (err) {
      if (err instanceof DatabaseConfigError) {
        res.status(503).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: 'Error verificando almacenamiento.' });
    }
  });

  app.post('/api/rooms', (req, res) => {
    if (process.env.VERCEL === '1') {
      res.status(503).json({
        ok: false,
        code: 'MP_SERVER_NOT_CONFIGURED',
        error:
          'Las salas Co-op requieren un servidor WebSocket persistente (Render). Configura VITE_MP_SERVER_URL en Vercel apuntando a tu servidor y vuelve a desplegar.',
      });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const room = roomManager.createRoom({
      roomCode: typeof body.roomCode === 'string' ? body.roomCode : undefined,
      seed: typeof body.seed === 'string' ? body.seed : undefined,
      centralRegionTemplate:
        body.centralRegionTemplate && typeof body.centralRegionTemplate === 'object'
          ? (body.centralRegionTemplate as { obstacles: Array<Record<string, unknown>> })
          : null,
      destroyedBricks: Array.isArray(body.destroyedBricks) ? (body.destroyedBricks as string[]) : undefined,
      extraBases: Array.isArray(body.extraBases)
        ? (body.extraBases as Array<{ x: number; y: number }>)
        : undefined,
      colorCycleDirection:
        body.colorCycleDirection === 'to-blue' || body.colorCycleDirection === 'to-red'
          ? body.colorCycleDirection
          : undefined,
      colorCycleAnchorCount: Number.isFinite(Number(body.colorCycleAnchorCount))
        ? Number(body.colorCycleAnchorCount)
        : undefined,
      regionScales:
        body.regionScales && typeof body.regionScales === 'object'
          ? (body.regionScales as Record<string, number>)
          : undefined,
      entropyState:
        body.entropyState && typeof body.entropyState === 'object'
          ? (body.entropyState as Record<string, unknown>)
          : undefined,
    });
    res.status(201).json({ ok: true, room });
  });

  app.get('/api/rooms/:code', (req, res) => {
    if (process.env.VERCEL === '1') {
      res.status(503).json({
        ok: false,
        code: 'MP_SERVER_NOT_CONFIGURED',
        error:
          'Las salas Co-op requieren un servidor WebSocket persistente (Render). Configura VITE_MP_SERVER_URL en Vercel apuntando a tu servidor y vuelve a desplegar.',
      });
      return;
    }
    const code = normalizeRoomCode(req.params.code);
    const room = roomManager.getRoomSummary(code);
    if (!room) {
      res.status(404).json({ ok: false, error: 'La sala no existe o ya cerró.' });
      return;
    }
    res.json({ ok: true, room });
  });

  app.post('/api/register', async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const userCheck = validateUsername(body.username);
      if (!userCheck.ok) {
        res.status(400).json({ error: userCheck.error });
        return;
      }
      const passCheck = validatePassword(body.password);
      if (!passCheck.ok) {
        res.status(400).json({ error: passCheck.error });
        return;
      }

      const passwordHash = await hashPassword(passCheck.value);
      const created = await createUserAccount(userCheck.value, passwordHash);
      const token = generateOpaqueSessionToken();
      await createSessionRecord(hashSessionToken(token), created.id, created.username, SEVEN_DAYS_MS);
      setSessionCookie(req, res, token);

      res.status(201).json({
        token,
        user: sanitizePublicProfile(created),
      });
    } catch (err) {
      if (err instanceof DuplicateUsernameError) {
        res.status(409).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  app.post('/api/login', async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const userCheck = validateUsername(body.username);
      const passCheck = validatePassword(body.password);
      if (!userCheck.ok || !passCheck.ok) {
        res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
        return;
      }

      const existing = await findUserByUsername(userCheck.value);
      if (!existing) {
        res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
        return;
      }

      const valid = await verifyPassword(passCheck.value, existing.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
        return;
      }

      const syncedUser = await ensureMigratedUser(existing);
      const token = generateOpaqueSessionToken();
      await createSessionRecord(hashSessionToken(token), syncedUser.id, syncedUser.username, SEVEN_DAYS_MS);
      setSessionCookie(req, res, token);

      res.json({
        token,
        user: sanitizePublicProfile(syncedUser),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/logout', async (req, res) => {
    const { token } = extractAuthToken(req);
    if (token) {
      await deleteSessionByTokenHash(hashSessionToken(token)).catch(() => undefined);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/session/heartbeat', requireAuth, async (req: AuthedRequest, res) => {
    if (req.authTokenHash) {
      await touchSessionRecord(req.authTokenHash, SEVEN_DAYS_MS).catch(() => undefined);
    }
    if (req.authTokenRaw) {
      setSessionCookie(req, res, req.authTokenRaw);
    }
    res.json({ ok: true, serverTime: new Date().toISOString() });
  });

  app.get('/api/session', async (req, res, next) => {
    try {
      const { token } = extractAuthToken(req);
      if (!token) {
        res.json({ authenticated: false, user: null });
        return;
      }
      const resolved = await resolveSessionUser(token);
      if (!resolved) {
        clearSessionCookie(req, res);
        res.json({ authenticated: false, user: null });
        return;
      }
      if (resolved.tokenHash) {
        await touchSessionRecord(resolved.tokenHash, SEVEN_DAYS_MS).catch(() => undefined);
      }
      setSessionCookie(req, res, token);
      const syncedUser = await ensureMigratedUser(resolved.user);
      res.json({
        authenticated: true,
        user: sanitizePublicProfile(syncedUser),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/me', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const syncedUser = await ensureMigratedUser(req.authUser!);
      res.json({
        user: sanitizePublicProfile(syncedUser),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/save', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const user = req.authUser!;
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const mode = body.mode === 'gameover' ? 'gameover' : 'manual';
      const rawState = body.state && typeof body.state === 'object' ? body.state : body;

      const { world, savedRun } =
        mode === 'gameover'
          ? buildGameOverWorldSave(rawState, user.world)
          : buildSaveSnapshot(rawState, user.world);

      const updated = await updateUserGameState(user.id, world, savedRun);
      if (!updated) {
        res.status(404).json({ error: 'No se pudo actualizar la partida del usuario.' });
        return;
      }
      if (req.authTokenHash) {
        await touchSessionRecord(req.authTokenHash, SEVEN_DAYS_MS).catch(() => undefined);
      }
      if (req.authTokenRaw) {
        setSessionCookie(req, res, req.authTokenRaw);
      }

      res.json({
        ok: true,
        user: sanitizePublicProfile(updated),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/new-game', requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const user = req.authUser!;
      const freshWorld = createInitialWorldState();
      const freshRun = createEmptyRunState();
      const updated = await updateUserGameState(user.id, freshWorld, freshRun);
      if (!updated) {
        res.status(404).json({ error: 'No se pudo reiniciar el mundo del usuario.' });
        return;
      }
      if (req.authTokenHash) {
        await touchSessionRecord(req.authTokenHash, SEVEN_DAYS_MS).catch(() => undefined);
      }
      if (req.authTokenRaw) {
        setSessionCookie(req, res, req.authTokenRaw);
      }
      res.json({
        ok: true,
        user: sanitizePublicProfile(updated),
      });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DatabaseConfigError) {
      res.status(503).json({ error: err.message });
      return;
    }
    const errObj = err && typeof err === 'object' ? (err as { type?: string; status?: number; statusCode?: number }) : null;
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413 || errObj?.statusCode === 413) {
      res.status(413).json({ error: 'La partida es demasiado grande para enviarla en una sola petición.' });
      return;
    }
    if (errObj?.type === 'entity.parse.failed' || errObj?.status === 400 || errObj?.statusCode === 400) {
      res.status(400).json({ error: 'El formato de los datos enviados no es válido.' });
      return;
    }
    console.error('[Triangul0 API Error]', err);
    res.status(500).json({ error: 'Error interno del servidor al procesar la solicitud.' });
  });

  return app;
}
