export const MAX_ROOM_PLAYERS = 4;

export const SQUAD_COLORS = [
  '#0cc0df',
  '#10b981',
  '#f59e0b',
  '#c084fc',
] as const;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface SharedExtraBase {
  x: number;
  y: number;
  defenseLevel?: number;
}

export interface SanitizedShipVisualState {
  isIdle: boolean;
  isMoving: boolean;
  idleBlend: number;
  rearTrail: number;
  leftTrail: number;
  rightTrail: number;
  leftReverseBlend: number;
  rightReverseBlend: number;
  isReversing: boolean;
}

export interface SanitizedPlayerState {
  seq: number;
  x: number;
  y: number;
  rot: number;
  vx: number;
  vy: number;
  weaponId: number;
  hp: number;
  alive: boolean;
  turboActive: boolean;
  blackTurboActive: boolean;
  bluePlayerActive: boolean;
  shipVisualState: SanitizedShipVisualState;
}

export function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

export function isValidRoomCode(raw: unknown): boolean {
  return typeof raw === 'string' && /^[A-Z0-9]{4}$/.test(raw);
}

export function generateRoomCode(
  existingCodes?: ReadonlySet<string>,
  rng: () => number = Math.random,
): string {
  for (let attempt = 0; attempt < 64; attempt += 1) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
      code += ROOM_CODE_ALPHABET[Math.max(0, idx)];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  return 'T0CO';
}

export function sanitizePlayerName(raw: unknown, fallbackSuffix = '0001'): string {
  if (typeof raw === 'string') {
    const cleaned = raw
      .trim()
      .replace(/[^\p{L}\p{N}_\- ]/gu, '')
      .replace(/\s+/g, ' ')
      .slice(0, 18)
      .trim();
    if (cleaned.length >= 2) {
      return cleaned;
    }
  }
  const suffix = String(fallbackSuffix || '0001')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || '0001';
  return `Piloto-${suffix}`;
}

export function hashSeedString(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRng(seed: string | number): () => number {
  let state = typeof seed === 'number' ? (seed >>> 0) : hashSeedString(String(seed || 'T0-DEFAULT'));
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSquadPlayerColor(slotIndex: number): string {
  const idx = Math.abs(Math.floor(slotIndex)) % SQUAD_COLORS.length;
  return SQUAD_COLORS[idx];
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizePlayerStateInput(raw: unknown): SanitizedPlayerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const x = Number(input.x);
  const y = Number(input.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  const visualRaw =
    input.shipVisualState && typeof input.shipVisualState === 'object'
      ? (input.shipVisualState as Record<string, unknown>)
      : {};

  const hp = Math.floor(clampFinite(input.hp, 0, 99, 99));
  const alive = input.alive !== undefined ? (Boolean(input.alive) && hp > 0) : hp > 0;

  return {
    seq: Math.max(0, Math.floor(clampFinite(input.seq, 0, 1e12, 0))),
    x: Math.round(clampFinite(x, -1e7, 1e7, 900) * 100) / 100,
    y: Math.round(clampFinite(y, -1e7, 1e7, 900) * 100) / 100,
    rot: Math.round(clampFinite(input.rot, -3600, 3600, 0) * 100) / 100,
    vx: Math.round(clampFinite(input.vx, -5000, 5000, 0) * 100) / 100,
    vy: Math.round(clampFinite(input.vy, -5000, 5000, 0) * 100) / 100,
    weaponId: Math.floor(clampFinite(input.weaponId, 0, 6, 0)),
    hp,
    alive,
    turboActive: Boolean(input.turboActive),
    blackTurboActive: Boolean(input.blackTurboActive),
    bluePlayerActive: Boolean(input.bluePlayerActive),
    shipVisualState: {
      isIdle: visualRaw.isIdle !== undefined ? Boolean(visualRaw.isIdle) : true,
      isMoving: Boolean(visualRaw.isMoving),
      idleBlend: clampFinite(visualRaw.idleBlend, 0, 1, 1),
      rearTrail: clampFinite(visualRaw.rearTrail, 0, 1, 0),
      leftTrail: clampFinite(visualRaw.leftTrail, 0, 1, 0),
      rightTrail: clampFinite(visualRaw.rightTrail, 0, 1, 0),
      leftReverseBlend: clampFinite(visualRaw.leftReverseBlend, 0, 1, 0),
      rightReverseBlend: clampFinite(visualRaw.rightReverseBlend, 0, 1, 0),
      isReversing: Boolean(visualRaw.isReversing),
    },
  };
}

export function mergeDestroyedBrickKey(
  destroyedSet: Set<string>,
  rawKey: unknown,
  maxLimit = 12000,
): string | null {
  if (typeof rawKey !== 'string') return null;
  const key = rawKey.trim();
  if (!key || key.length > 80) return null;
  if (!/^-?\d+,-?\d+:\d+:\d+$/.test(key)) return null;
  if (destroyedSet.has(key) || destroyedSet.size >= maxLimit) return null;
  destroyedSet.add(key);
  return key;
}

export function mergeDamagedBrickState(
  damagedMap: Map<string, number>,
  destroyedSet: ReadonlySet<string>,
  rawKey: unknown,
  rawHealth: unknown,
  maxLimit = 12000,
): { brickKey: string; health: number } | null {
  if (typeof rawKey !== 'string') return null;
  const key = rawKey.trim();
  if (!key || key.length > 80) return null;
  if (!/^-?\d+,-?\d+:\d+:\d+$/.test(key)) return null;
  if (destroyedSet.has(key)) return null;

  const parsedHealth = Number(rawHealth);
  if (!Number.isFinite(parsedHealth) || parsedHealth <= 0 || parsedHealth > 5) return null;
  const roundedHealth = Math.max(0.05, Math.min(5, Math.round(parsedHealth * 100) / 100));

  const prev = damagedMap.get(key);
  if (prev !== undefined) {
    const nextHealth = Math.min(prev, roundedHealth);
    if (nextHealth >= prev) return null;
    damagedMap.set(key, nextHealth);
    return { brickKey: key, health: nextHealth };
  }

  if (damagedMap.size >= maxLimit) return null;
  damagedMap.set(key, roundedHealth);
  return { brickKey: key, health: roundedHealth };
}

export interface RoomShipWreckRecord {
  type: 'ship-wreck';
  x: number;
  y: number;
  rot: number;
  shape: number;
  color: string;
  size: number;
  opacity: number;
  grayValue: number;
  bluePlayerActive: boolean;
  blackTurboActive: boolean;
  turboActive: boolean;
  squadColor?: string;
}

export function createShipWreckRecord(
  playerState: SanitizedPlayerState,
  squadColor?: string,
  rng: () => number = Math.random,
): RoomShipWreckRecord {
  const rotDeg = Number.isFinite(playerState.rot) ? playerState.rot : 0;
  const normShape = Number(((((rotDeg % 360) + 360) % 360) / 360).toFixed(2));
  const color = playerState.blackTurboActive
    ? '#181a24'
    : playerState.bluePlayerActive
      ? '#1f4280'
      : playerState.turboActive
        ? '#d99600'
        : '#e94560';

  return {
    type: 'ship-wreck',
    x: Math.round(playerState.x * 10) / 10,
    y: Math.round(playerState.y * 10) / 10,
    rot: Math.round(rotDeg * 100) / 100,
    shape: normShape,
    color,
    size: playerState.blackTurboActive ? 1.2 : 1,
    opacity: 0.92,
    grayValue: Math.floor(rng() * 256),
    bluePlayerActive: Boolean(playerState.bluePlayerActive),
    blackTurboActive: Boolean(playerState.blackTurboActive),
    turboActive: Boolean(playerState.turboActive),
    squadColor,
  };
}

export function mergeSharedExtraBase(
  extraBases: SharedExtraBase[],
  rawBase: unknown,
  maxBases = 64,
): SharedExtraBase | null {
  if (!rawBase || typeof rawBase !== 'object') return null;
  if (extraBases.length >= maxBases) return null;
  const b = rawBase as Record<string, unknown>;
  const x = Number(b.x);
  const y = Number(b.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  const roundedX = Math.round(clampFinite(x, -1e7, 1e7, 0) * 10) / 10;
  const roundedY = Math.round(clampFinite(y, -1e7, 1e7, 0) * 10) / 10;

  for (const existing of extraBases) {
    if (Math.hypot(existing.x - roundedX, existing.y - roundedY) < 24) {
      return null;
    }
  }

  const rawDef = Number(b.defenseLevel);
  const nextBase: SharedExtraBase = { x: roundedX, y: roundedY };
  if (Number.isFinite(rawDef) && rawDef >= 0) {
    nextBase.defenseLevel = Math.min(999, Math.floor(rawDef));
  }
  extraBases.push(nextBase);
  return nextBase;
}

export interface SharedEntropyState {
  decompressionMode: boolean;
  decompressionOrigin: { x: number; y: number } | null;
  contractionOrigin: { x: number; y: number } | null;
  contractionBaseScale: number;
  contractionRadiusOffset: number;
}

export function createInitialEntropyState(): SharedEntropyState {
  return {
    decompressionMode: false,
    decompressionOrigin: null,
    contractionOrigin: null,
    contractionBaseScale: 1.0,
    contractionRadiusOffset: 2,
  };
}

function sanitizeOriginPoint(raw: unknown): { x: number; y: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const pt = raw as Record<string, unknown>;
  const x = Number(pt.x);
  const y = Number(pt.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: Math.round(clampFinite(x, -1e7, 1e7, 0) * 100) / 100,
    y: Math.round(clampFinite(y, -1e7, 1e7, 0) * 100) / 100,
  };
}

export function sanitizeEntropyState(raw: unknown): SharedEntropyState | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const baseScaleRaw = Number(input.contractionBaseScale);
  const radiusOffsetRaw = Number(input.contractionRadiusOffset);
  return {
    decompressionMode: Boolean(input.decompressionMode),
    decompressionOrigin: sanitizeOriginPoint(input.decompressionOrigin),
    contractionOrigin: sanitizeOriginPoint(input.contractionOrigin),
    contractionBaseScale: Number.isFinite(baseScaleRaw)
      ? Math.round(Math.min(1000, Math.max(0.4, baseScaleRaw)) * 10000) / 10000
      : 1.0,
    contractionRadiusOffset: Number.isFinite(radiusOffsetRaw)
      ? Math.max(0, Math.min(200, Math.floor(radiusOffsetRaw)))
      : 2,
  };
}

export function mergeRegionScalesIntoMap(
  target: Map<string, number>,
  rawScales: unknown,
  maxEntries = 4000,
): Array<[string, number]> {
  if (!rawScales || typeof rawScales !== 'object') return [];
  const added: Array<[string, number]> = [];
  for (const [rawKey, rawVal] of Object.entries(rawScales as Record<string, unknown>)) {
    const key = rawKey.trim();
    if (!/^-?\d+,-?\d+$/.test(key)) continue;
    // T8 invariant: once a region scale is sealed in the room, never overwrite it
    if (target.has(key)) continue;
    if (target.size >= maxEntries) break;
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed)) continue;
    const clamped = Math.round(Math.min(1000, Math.max(0.4, parsed)) * 10000) / 10000;
    target.set(key, clamped);
    added.push([key, clamped]);
  }
  return added;
}

export function sanitizeRegionScalesMap(rawScales: unknown, maxEntries = 4000): Record<string, number> {
  const map = new Map<string, number>();
  mergeRegionScalesIntoMap(map, rawScales, maxEntries);
  return Object.fromEntries(map);
}

export type SyncedEnemyType = 'orange' | 'fuchsia' | 'blue' | 'green' | 'violet';

export const ENEMY_DEFAULT_HITS: Record<SyncedEnemyType, number> = {
  orange: 1,
  fuchsia: 25,
  blue: 65,
  green: 100,
  violet: 50,
};

export const ENEMY_DEFAULT_RADII: Record<SyncedEnemyType, { radius: number; coreRadius: number; outerRadius: number }> = {
  orange: { radius: 10, coreRadius: 10, outerRadius: 10 },
  fuchsia: { radius: 20, coreRadius: 20, outerRadius: 20 },
  blue: { radius: 45, coreRadius: 24, outerRadius: 45 },
  green: { radius: 80, coreRadius: 80, outerRadius: 80 },
  violet: { radius: 160, coreRadius: 40, outerRadius: 160 },
};

export interface SyncedEnemySnapshot {
  id: string;
  type: SyncedEnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hitsTaken: number;
  hitsRequired: number;
  active: boolean;
  auraSlowed: boolean;
  absorbedByVioletId: string | null;
}

export interface SyncedAmmoPickup {
  id: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  color: string;
  ammo: Record<string, number>;
}

const VALID_ENEMY_TYPES = new Set<SyncedEnemyType>(['orange', 'fuchsia', 'blue', 'green', 'violet']);
const VALID_AMMO_WEAPONS = new Set(['rifle', 'shotgun', 'machinegun', 'sniper', 'bazooka', 'minigun']);

export function normalizeSyncedEnemyType(raw: unknown): SyncedEnemyType | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase() as SyncedEnemyType;
  return VALID_ENEMY_TYPES.has(cleaned) ? cleaned : null;
}

export function normalizeEnemyId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (!/^[A-Za-z0-9:_,.\-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeEnemySnapshot(raw: unknown): SyncedEnemySnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const id = normalizeEnemyId(input.id);
  const type = normalizeSyncedEnemyType(input.type);
  const x = Number(input.x);
  const y = Number(input.y);
  if (!id || !type || !Number.isFinite(x) || !Number.isFinite(y)) return null;

  const defaultHits = ENEMY_DEFAULT_HITS[type];
  const hitsRequired = Math.max(1, Math.floor(clampFinite(input.hitsRequired, 1, 1000, defaultHits)));
  const hitsTaken = Math.max(0, clampFinite(input.hitsTaken, 0, hitsRequired * 2, 0));

  return {
    id,
    type,
    x: Math.round(clampFinite(x, -1e7, 1e7, 900) * 10) / 10,
    y: Math.round(clampFinite(y, -1e7, 1e7, 900) * 10) / 10,
    vx: Math.round(clampFinite(input.vx, -1200, 1200, 0) * 100) / 100,
    vy: Math.round(clampFinite(input.vy, -1200, 1200, 0) * 100) / 100,
    hitsTaken,
    hitsRequired,
    active: input.active !== undefined ? Boolean(input.active) : true,
    auraSlowed: Boolean(input.auraSlowed),
    absorbedByVioletId: typeof input.absorbedByVioletId === 'string' ? normalizeEnemyId(input.absorbedByVioletId) : null,
  };
}

export function compactEnemySnapshotForWire(snap: SyncedEnemySnapshot): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: snap.id,
    type: snap.type,
    x: snap.x,
    y: snap.y,
  };
  if (snap.vx !== 0) out.vx = Math.round(snap.vx);
  if (snap.vy !== 0) out.vy = Math.round(snap.vy);
  if (snap.hitsTaken > 0) out.hitsTaken = snap.hitsTaken;
  if (snap.hitsRequired !== ENEMY_DEFAULT_HITS[snap.type]) out.hitsRequired = snap.hitsRequired;
  if (!snap.active) out.active = false;
  if (snap.auraSlowed) out.auraSlowed = true;
  if (snap.absorbedByVioletId) out.absorbedByVioletId = snap.absorbedByVioletId;
  return out;
}

export function sanitizeEnemySyncList(
  rawList: unknown,
  killedEnemyIds: ReadonlySet<string>,
  existingEnemies?: ReadonlyMap<string, SyncedEnemySnapshot>,
  maxEnemies = 720,
  autoKilledOut?: SyncedEnemySnapshot[],
): Map<string, SyncedEnemySnapshot> {
  const next = new Map<string, SyncedEnemySnapshot>();
  if (!Array.isArray(rawList)) return next;

  for (let i = 0; i < rawList.length && next.size < maxEnemies; i += 1) {
    const clean = sanitizeEnemySnapshot(rawList[i]);
    if (!clean) continue;
    if (killedEnemyIds.has(clean.id)) continue;
    const prev = existingEnemies?.get(clean.id);
    if (prev) {
      clean.hitsTaken = Math.max(clean.hitsTaken, prev.hitsTaken);
    }
    if (clean.hitsTaken >= clean.hitsRequired) {
      if (autoKilledOut) autoKilledOut.push(clean);
      continue;
    }
    next.set(clean.id, clean);
  }
  return next;
}

export function mergeEnemyDeltaList(
  existingEnemies: Map<string, SyncedEnemySnapshot>,
  rawUpdates: unknown,
  rawRemovedIds: unknown,
  killedEnemyIds: ReadonlySet<string>,
  maxEnemies = 720,
): { updated: SyncedEnemySnapshot[]; removedIds: string[]; autoKilled: SyncedEnemySnapshot[] } {
  const updated: SyncedEnemySnapshot[] = [];
  const removedIds: string[] = [];
  const autoKilled: SyncedEnemySnapshot[] = [];

  if (Array.isArray(rawRemovedIds)) {
    for (let i = 0; i < rawRemovedIds.length; i += 1) {
      const id = normalizeEnemyId(rawRemovedIds[i]);
      if (!id) continue;
      if (existingEnemies.delete(id)) {
        removedIds.push(id);
      }
    }
  }

  if (Array.isArray(rawUpdates)) {
    for (let i = 0; i < rawUpdates.length; i += 1) {
      const clean = sanitizeEnemySnapshot(rawUpdates[i]);
      if (!clean) continue;
      if (killedEnemyIds.has(clean.id)) continue;
      const prev = existingEnemies.get(clean.id);
      if (prev) {
        clean.hitsTaken = Math.max(clean.hitsTaken, prev.hitsTaken);
      }
      if (clean.hitsTaken >= clean.hitsRequired) {
        existingEnemies.delete(clean.id);
        autoKilled.push(clean);
        continue;
      }
      if (!prev && existingEnemies.size >= maxEnemies) {
        continue;
      }
      existingEnemies.set(clean.id, clean);
      updated.push(clean);
    }
  }

  return { updated, removedIds, autoKilled };
}

export interface EnemyHitApplicationResult {
  action: 'ignored' | 'damaged' | 'killed';
  enemyId: string;
  enemyType: SyncedEnemyType | null;
  hitsTaken: number;
  hitsRequired: number;
  x: number;
  y: number;
}

export function applyServerEnemyDamage(
  enemies: Map<string, SyncedEnemySnapshot>,
  killedEnemyIds: Set<string>,
  rawHit: {
    enemyId?: unknown;
    amount?: unknown;
    fatal?: unknown;
    type?: unknown;
    x?: unknown;
    y?: unknown;
    hitsRequired?: unknown;
  },
  maxKilledHistory = 25000,
): EnemyHitApplicationResult {
  const enemyId = normalizeEnemyId(rawHit.enemyId);
  if (!enemyId || killedEnemyIds.has(enemyId)) {
    return {
      action: 'ignored',
      enemyId: enemyId || '',
      enemyType: null,
      hitsTaken: 0,
      hitsRequired: 1,
      x: 0,
      y: 0,
    };
  }

  let enemy = enemies.get(enemyId);
  if (!enemy) {
    const fallbackType = normalizeSyncedEnemyType(rawHit.type);
    const fx = Number(rawHit.x);
    const fy = Number(rawHit.y);
    if (!fallbackType || !Number.isFinite(fx) || !Number.isFinite(fy)) {
      return {
        action: 'ignored',
        enemyId,
        enemyType: null,
        hitsTaken: 0,
        hitsRequired: 1,
        x: 0,
        y: 0,
      };
    }
    enemy = {
      id: enemyId,
      type: fallbackType,
      x: Math.round(clampFinite(fx, -1e7, 1e7, 900) * 10) / 10,
      y: Math.round(clampFinite(fy, -1e7, 1e7, 900) * 10) / 10,
      vx: 0,
      vy: 0,
      hitsTaken: 0,
      hitsRequired: Math.max(1, Math.floor(clampFinite(rawHit.hitsRequired, 1, 1000, ENEMY_DEFAULT_HITS[fallbackType]))),
      active: true,
      auraSlowed: false,
      absorbedByVioletId: null,
    };
    enemies.set(enemyId, enemy);
  }

  const amount = clampFinite(rawHit.amount, 0.1, 2000, 1);
  enemy.hitsTaken += amount;
  const fatal = Boolean(rawHit.fatal) || enemy.hitsTaken >= enemy.hitsRequired;

  if (fatal) {
    enemies.delete(enemyId);
    if (killedEnemyIds.size >= maxKilledHistory) {
      const oldest = killedEnemyIds.values().next().value;
      if (oldest !== undefined) killedEnemyIds.delete(oldest);
    }
    killedEnemyIds.add(enemyId);
    return {
      action: 'killed',
      enemyId,
      enemyType: enemy.type,
      hitsTaken: Math.max(enemy.hitsTaken, enemy.hitsRequired),
      hitsRequired: enemy.hitsRequired,
      x: enemy.x,
      y: enemy.y,
    };
  }

  return {
    action: 'damaged',
    enemyId,
    enemyType: enemy.type,
    hitsTaken: enemy.hitsTaken,
    hitsRequired: enemy.hitsRequired,
    x: enemy.x,
    y: enemy.y,
  };
}

export function sanitizePickupSpawn(raw: unknown): SyncedAmmoPickup | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const id = normalizeEnemyId(input.id);
  const startX = Number(input.startX ?? input.x);
  const startY = Number(input.startY ?? input.y);
  const targetX = Number(input.targetX ?? input.x);
  const targetY = Number(input.targetY ?? input.y);
  if (!id || !Number.isFinite(startX) || !Number.isFinite(startY) || !Number.isFinite(targetX) || !Number.isFinite(targetY)) {
    return null;
  }

  const ammo: Record<string, number> = {};
  if (input.ammo && typeof input.ammo === 'object') {
    for (const [k, v] of Object.entries(input.ammo as Record<string, unknown>)) {
      if (!VALID_AMMO_WEAPONS.has(k)) continue;
      const amt = Math.floor(clampFinite(v, 0, 1000, 0));
      if (amt > 0) ammo[k] = amt;
    }
  }
  if (Object.keys(ammo).length === 0) return null;

  return {
    id,
    x: Math.round(clampFinite(startX, -1e7, 1e7, 0) * 10) / 10,
    y: Math.round(clampFinite(startY, -1e7, 1e7, 0) * 10) / 10,
    startX: Math.round(clampFinite(startX, -1e7, 1e7, 0) * 10) / 10,
    startY: Math.round(clampFinite(startY, -1e7, 1e7, 0) * 10) / 10,
    targetX: Math.round(clampFinite(targetX, -1e7, 1e7, 0) * 10) / 10,
    targetY: Math.round(clampFinite(targetY, -1e7, 1e7, 0) * 10) / 10,
    color: typeof input.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(input.color.trim())
      ? input.color.trim()
      : '#ffff00',
    ammo,
  };
}

export interface SyncedExitTriangle {
  id: string;
  batchId?: string;
  slotIndex?: number;
  x: number;
  y: number;
  angle: number;
}

export interface ExoFortressSlot {
  slotIndex: number;
  x: number;
  y: number;
  angle: number;
}

export interface ExoFortressTarget {
  batchId: string;
  slotIndex: number;
  x: number;
  y: number;
  angle: number;
  anchorX: number;
  anchorY: number;
}

export interface ExoBatchAnchorRecord {
  batchId: string;
  leaderId: string;
  anchorX: number;
  anchorY: number;
  angle: number;
  squadSize: number;
  slots: ExoFortressSlot[];
  assignedByPlayerId: Record<string, number>;
  createdAt: number;
}

export interface ExoShipSpawnInput {
  x: number;
  y: number;
  angle: number;
}

function normalizeAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function sanitizeExoSpawnInput(raw: unknown): ExoShipSpawnInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const x = Number(input.x);
  const y = Number(input.y);
  const angle = Number(input.angle);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(angle)) {
    return null;
  }
  return {
    x: Math.round(clampFinite(x, -1e7, 1e7, 0) * 10) / 10,
    y: Math.round(clampFinite(y, -1e7, 1e7, 0) * 10) / 10,
    angle: Math.round(normalizeAngleRad(angle) * 10000) / 10000,
  };
}

export function buildExoShipSquadPositions(
  anchorX: number,
  anchorY: number,
  angle: number,
  playerCount: number,
  spacingPx = 46,
): Array<{ x: number; y: number; angle: number }> {
  const count = Math.max(1, Math.min(MAX_ROOM_PLAYERS, Math.floor(Number.isFinite(playerCount) ? playerCount : 1)));
  const cleanAngle = Math.round(normalizeAngleRad(Number.isFinite(angle) ? angle : 0) * 10000) / 10000;
  const spacing = Math.max(42, Math.min(120, Number.isFinite(spacingPx) ? spacingPx : 46));
  const fx = Math.cos(cleanAngle);
  const fy = Math.sin(cleanAngle);
  const rx = -fy;
  const ry = fx;

  let localOffsets: Array<{ fwd: number; side: number }>;
  if (count === 1) {
    localOffsets = [{ fwd: 0, side: 0 }];
  } else if (count === 2) {
    localOffsets = [
      { fwd: 0, side: -0.52 * spacing },
      { fwd: 0, side: 0.52 * spacing },
    ];
  } else if (count === 3) {
    localOffsets = [
      { fwd: 0, side: 0 },
      { fwd: -0.88 * spacing, side: -0.62 * spacing },
      { fwd: -0.88 * spacing, side: 0.62 * spacing },
    ];
  } else {
    localOffsets = [
      { fwd: 0, side: 0 },
      { fwd: -0.78 * spacing, side: -0.66 * spacing },
      { fwd: -0.78 * spacing, side: 0.66 * spacing },
      { fwd: -1.52 * spacing, side: 0 },
    ];
  }

  return localOffsets.slice(0, count).map((offset) => ({
    x: Math.round((anchorX + fx * offset.fwd + rx * offset.side) * 10) / 10,
    y: Math.round((anchorY + fy * offset.fwd + ry * offset.side) * 10) / 10,
    angle: cleanAngle,
  }));
}

export function buildExoShipFortressSlots(
  anchorX: number,
  anchorY: number,
  angle: number,
  squadSize: number,
  spacingPx = 68,
): ExoFortressSlot[] {
  const count = Math.max(1, Math.min(MAX_ROOM_PLAYERS, Math.floor(Number.isFinite(squadSize) ? squadSize : 1)));
  const cleanAngle = Math.round(normalizeAngleRad(Number.isFinite(angle) ? angle : 0) * 10000) / 10000;
  const s = Math.max(48, Math.min(160, Number.isFinite(spacingPx) ? spacingPx : 68));
  const fx = Math.cos(cleanAngle);
  const fy = Math.sin(cleanAngle);
  const rx = -fy;
  const ry = fx;

  let localOffsets: Array<{ fwd: number; side: number }>;
  if (count === 1) {
    localOffsets = [{ fwd: 0, side: 0 }];
  } else if (count === 2) {
    localOffsets = [
      { fwd: 0, side: 0 },
      { fwd: 0, side: s },
    ];
  } else if (count === 3) {
    localOffsets = [
      { fwd: 0, side: 0 },
      { fwd: -0.866 * s, side: -0.5 * s },
      { fwd: -0.866 * s, side: 0.5 * s },
    ];
  } else {
    localOffsets = [
      { fwd: 0, side: 0 },
      { fwd: -0.866 * s, side: -0.5 * s },
      { fwd: -0.866 * s, side: 0.5 * s },
      { fwd: -1.732 * s, side: 0 },
    ];
  }

  return localOffsets.slice(0, count).map((offset, idx) => ({
    slotIndex: idx,
    x: Math.round((anchorX + fx * offset.fwd + rx * offset.side) * 10) / 10,
    y: Math.round((anchorY + fy * offset.fwd + ry * offset.side) * 10) / 10,
    angle: cleanAngle,
  }));
}
