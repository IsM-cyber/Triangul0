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
import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from './auth.ts';
import { parseAllowedOrigins, resolveCorsOriginHeader } from './cors.ts';
import { normalizeRoomCode } from '../shared/roomRules.ts';
import { RoomManager } from './rooms.ts';
import {
  createUserAccount,
  DatabaseConfigError,
  DuplicateUsernameError,
  findUserById,
  findUserByUsername,
  getStorageMode,
  sanitizePublicProfile,
  updateUserGameState,
  type StoredUserRecord,
} from './store.ts';

const SESSION_COOKIE_NAME = 'triangul0_session';
const SEVEN_DAYS_MS = 1000 * 60 * 60 * 24 * 7;

interface AuthedRequest extends Request {
  authUser?: StoredUserRecord;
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

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.get('authorization');
  let token: string | null = null;
  let usedCookieAuth = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    const cookies = parseCookies(req.get('cookie'));
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      usedCookieAuth = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
    return;
  }

  if (usedCookieAuth && req.method !== 'GET' && !verifyMutationOrigin(req)) {
    res.status(403).json({ error: 'Solicitud bloqueada por verificación de origen.' });
    return;
  }

  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
    return;
  }

  try {
    const user = await findUserById(payload.sub);
    if (!user) {
      res.status(401).json({ error: 'Usuario no encontrado.' });
      return;
    }
    req.authUser = user;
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
  app.use(express.json({ limit: '2mb' }));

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
    });
    res.status(201).json({ ok: true, room });
  });

  app.get('/api/rooms/:code', (req, res) => {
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
      const token = signAuthToken({ sub: created.id, username: created.username });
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
      const token = signAuthToken({ sub: syncedUser.id, username: syncedUser.username });
      setSessionCookie(req, res, token);

      res.json({
        token,
        user: sanitizePublicProfile(syncedUser),
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/session', async (req, res, next) => {
    try {
      const authHeader = req.get('authorization');
      let token: string | null = null;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice('Bearer '.length).trim();
      } else {
        const cookies = parseCookies(req.get('cookie'));
        if (cookies[SESSION_COOKIE_NAME]) {
          token = cookies[SESSION_COOKIE_NAME];
        }
      }
      if (!token) {
        res.json({ authenticated: false, user: null });
        return;
      }
      const payload = verifyAuthToken(token);
      if (!payload) {
        clearSessionCookie(req, res);
        res.json({ authenticated: false, user: null });
        return;
      }
      const user = await findUserById(payload.sub);
      if (!user) {
        clearSessionCookie(req, res);
        res.json({ authenticated: false, user: null });
        return;
      }
      const syncedUser = await ensureMigratedUser(user);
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
    console.error('[Triangul0 API Error]', err);
    res.status(500).json({ error: 'Error interno del servidor al procesar la solicitud.' });
  });

  return app;
}
