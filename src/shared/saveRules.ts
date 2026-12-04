export interface AmmoCount {
  rifle: number;
  shotgun: number;
  machinegun: number;
  sniper: number;
  bazooka: number;
  minigun: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  regionX: number;
  regionY: number;
}

export interface CentralObstacleTemplate {
  isBlack: boolean;
  isSlow: boolean;
  isDestructible?: boolean;
  isBrickWall?: boolean;
  isPrincipal?: boolean;
  orientation?: string;
  wallType?: string;
  length?: number;
  width: number;
  height: number;
  relX: number;
  relY: number;
}

export type PersistedStainType =
  | 'orange'
  | 'corpse-fuchsia'
  | 'corpse-green'
  | 'corpse-blue'
  | 'acid'
  | 'violet'
  | 'brick'
  | 'brick-fragment';

export interface PersistedStain {
  type: PersistedStainType;
  x: number;
  y: number;
  color?: string;
  size?: number | 'small' | 'medium' | 'large';
  opacity?: number;
  shape?: number;
  grayValue?: number;
}

export interface PersistedWorldState {
  seed: string;
  exploredRegions: string[];
  regionScales: Record<string, number>;
  decompressionMode: boolean;
  decompressionOrigin: { x: number; y: number } | null;
  centralRegionTemplate: {
    obstacles: CentralObstacleTemplate[];
  };
  permanentStains: PersistedStain[];
  destroyedBricks: string[];
  homeBase?: { x: number; y: number } | null;
}

export interface PersistedRunState {
  hasSavedRun: boolean;
  savedAt: string | null;
  spawn: SpawnPoint;
  ammoCount: AmmoCount;
  score: number;
  hits: number;
  wallsDestroyed: number;
  specialHits: number;
  greenHits: number;
  blueHits: number;
  violetHits?: number;
  pestilenceDamageReceived: number;
  splashDamageReceived: number;
  tentacleDamageReceived: number;
  tentaclesDestroyed: number;
  rifleShots: number;
  shotgunShots: number;
  machinegunShots: number;
  minigunShots: number;
  currentLevel: number;
  previousLevel: number;
  maxLevelReached: number;
  playerLives: number;
  turboCurrent: number;
  currentWeaponId: number;
  blackTurboActive: boolean;
  bluePlayerActive: boolean;
}

export interface PersistedUserProfile {
  username: string;
  world: PersistedWorldState;
  savedRun: PersistedRunState;
  createdAt: string;
  updatedAt: string;
}

export const START_SPAWN: SpawnPoint = {
  x: 900,
  y: 900,
  regionX: 1,
  regionY: 1,
};

export const EMPTY_AMMO: AmmoCount = {
  rifle: 0,
  shotgun: 0,
  machinegun: 0,
  sniper: 0,
  bazooka: 0,
  minigun: 0,
};

const REGION_KEY_RE = /^-?\d{1,4},-?\d{1,4}$/;
const BRICK_KEY_RE = /^-?\d{1,4},-?\d{1,4}:\d{1,3}:\d{1,4}$/;
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/;
const ALLOWED_STAIN_TYPES = new Set<PersistedStainType>([
  'orange',
  'corpse-fuchsia',
  'corpse-green',
  'corpse-blue',
  'acid',
  'violet',
  'brick',
  'brick-fragment',
]);
const ALLOWED_ORANGE_SIZES = new Set(['small', 'medium', 'large']);
const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,\s]{3,32}\))$/;

export function generateWorldSeed(): string {
  return `T0-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function validateUsername(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'El nombre de usuario debe ser texto válido.' };
  }
  const trimmed = raw.trim();
  if (!USERNAME_RE.test(trimmed)) {
    return {
      ok: false,
      error: 'El usuario debe tener entre 3 y 24 caracteres (solo letras, números, "_" o "-").',
    };
  }
  return { ok: true, value: trimmed };
}

export function validatePassword(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'La contraseña debe ser texto válido.' };
  }
  if (raw.length < 6 || raw.length > 128) {
    return { ok: false, error: 'La contraseña debe tener entre 6 y 128 caracteres.' };
  }
  return { ok: true, value: raw };
}

export function createEmptyRunState(): PersistedRunState {
  return {
    hasSavedRun: false,
    savedAt: null,
    spawn: { ...START_SPAWN },
    ammoCount: { ...EMPTY_AMMO },
    score: 0,
    hits: 0,
    wallsDestroyed: 0,
    specialHits: 0,
    greenHits: 0,
    blueHits: 0,
    violetHits: 0,
    pestilenceDamageReceived: 0,
    splashDamageReceived: 0,
    tentacleDamageReceived: 0,
    tentaclesDestroyed: 0,
    rifleShots: 0,
    shotgunShots: 0,
    machinegunShots: 0,
    minigunShots: 0,
    currentLevel: 0,
    previousLevel: 0,
    maxLevelReached: 0,
    playerLives: 99,
    turboCurrent: 12.0,
    currentWeaponId: 0,
    blackTurboActive: false,
    bluePlayerActive: false,
  };
}

export function createInitialWorldState(seed?: string): PersistedWorldState {
  return {
    seed: seed && typeof seed === 'string' && seed.trim() ? seed.trim().slice(0, 64) : generateWorldSeed(),
    exploredRegions: ['1,1'],
    regionScales: {},
    decompressionMode: false,
    decompressionOrigin: null,
    centralRegionTemplate: { obstacles: [] },
    permanentStains: [],
    destroyedBricks: [],
  };
}

export function createInitialProfile(username: string, seed?: string): PersistedUserProfile {
  const now = new Date().toISOString();
  return {
    username,
    world: createInitialWorldState(seed),
    savedRun: createEmptyRunState(),
    createdAt: now,
    updatedAt: now,
  };
}

function toFiniteNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function toFiniteInt(value: unknown, fallback: number, min: number, max: number): number {
  return Math.round(toFiniteNumber(value, fallback, min, max));
}

function sanitizeExploredRegions(raw: unknown): string[] {
  const set = new Set<string>(['1,1']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && REGION_KEY_RE.test(item)) {
        set.add(item);
        if (set.size >= 5000) break;
      }
    }
  }
  return Array.from(set);
}

function sanitizeDestroyedBricks(raw: unknown): string[] {
  const set = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && BRICK_KEY_RE.test(item)) {
        set.add(item);
        if (set.size >= 10000) break;
      }
    }
  }
  return Array.from(set);
}

function sanitizeRegionScales(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (REGION_KEY_RE.test(key) && typeof val === 'number' && Number.isFinite(val) && val > 0 && val <= 1000) {
      result[key] = Number(val.toFixed(4));
      count++;
      if (count >= 5000) break;
    }
  }
  return result;
}

function sanitizeCentralTemplate(raw: unknown): { obstacles: CentralObstacleTemplate[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { obstacles: [] };
  }
  const rawObstacles = (raw as { obstacles?: unknown }).obstacles;
  if (!Array.isArray(rawObstacles)) {
    return { obstacles: [] };
  }
  const obstacles: CentralObstacleTemplate[] = [];
  for (const item of rawObstacles.slice(0, 64)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    obstacles.push({
      isBlack: Boolean(obj.isBlack),
      isSlow: Boolean(obj.isSlow),
      isDestructible: obj.isDestructible !== undefined ? Boolean(obj.isDestructible) : undefined,
      isBrickWall: obj.isBrickWall !== undefined ? Boolean(obj.isBrickWall) : undefined,
      isPrincipal: obj.isPrincipal !== undefined ? Boolean(obj.isPrincipal) : undefined,
      orientation: typeof obj.orientation === 'string' ? obj.orientation.slice(0, 24) : undefined,
      wallType: typeof obj.wallType === 'string' ? obj.wallType.slice(0, 24) : undefined,
      length: typeof obj.length === 'number' && Number.isFinite(obj.length)
        ? toFiniteNumber(obj.length, 60, 10, 400)
        : undefined,
      width: toFiniteNumber(obj.width, 40, 2, 600),
      height: toFiniteNumber(obj.height, 40, 2, 600),
      relX: toFiniteNumber(obj.relX, 0.5, 0, 1),
      relY: toFiniteNumber(obj.relY, 0.5, 0, 1),
    });
  }
  return { obstacles };
}

function sanitizePermanentStains(raw: unknown): PersistedStain[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const nonBrick: unknown[] = [];
  const brickOnly: unknown[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = (item as Record<string, unknown>).type;
    if (t === 'brick' || t === 'brick-fragment') {
      brickOnly.push(item);
    } else {
      nonBrick.push(item);
    }
  }
  const keptNonBrick = nonBrick.slice(-1400);
  const brickBudget = Math.max(0, 1800 - keptNonBrick.length);
  const keptBrick = brickOnly.slice(-brickBudget);
  const sliced = [...keptNonBrick, ...keptBrick];
  const result: PersistedStain[] = [];
  for (const item of sliced) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    if (typeof s.type !== 'string' || !ALLOWED_STAIN_TYPES.has(s.type as PersistedStainType)) {
      continue;
    }
    if (typeof s.x !== 'number' || !Number.isFinite(s.x) || typeof s.y !== 'number' || !Number.isFinite(s.y)) {
      continue;
    }
    const entry: PersistedStain = {
      type: s.type as PersistedStainType,
      x: Number(toFiniteNumber(s.x, 900, -1_000_000, 1_000_000).toFixed(1)),
      y: Number(toFiniteNumber(s.y, 900, -1_000_000, 1_000_000).toFixed(1)),
    };
    if (typeof s.color === 'string' && SAFE_COLOR_RE.test(s.color.trim())) {
      entry.color = s.color.trim();
    }
    if (typeof s.size === 'string' && ALLOWED_ORANGE_SIZES.has(s.size)) {
      entry.size = s.size as 'small' | 'medium' | 'large';
    } else if (typeof s.size === 'number' && Number.isFinite(s.size)) {
      entry.size = Number(toFiniteNumber(s.size, 1, 0.1, 40).toFixed(2));
    }
    if (typeof s.opacity === 'number' && Number.isFinite(s.opacity)) {
      entry.opacity = Number(toFiniteNumber(s.opacity, 0.25, 0.05, 1).toFixed(2));
    }
    if (typeof s.shape === 'number' && Number.isFinite(s.shape)) {
      entry.shape = Number(toFiniteNumber(s.shape, 0.5, 0, 1).toFixed(2));
    }
    if (typeof s.grayValue === 'number' && Number.isFinite(s.grayValue)) {
      entry.grayValue = toFiniteInt(s.grayValue, 140, 0, 255);
    }
    result.push(entry);
  }
  return result;
}

function sanitizeAmmoCount(raw: unknown): AmmoCount {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...EMPTY_AMMO };
  }
  const r = raw as Record<string, unknown>;
  return {
    rifle: toFiniteInt(r.rifle, 0, 0, 10000),
    shotgun: toFiniteInt(r.shotgun, 0, 0, 10000),
    machinegun: toFiniteInt(r.machinegun, 0, 0, 10000),
    sniper: toFiniteInt(r.sniper, 0, 0, 10000),
    bazooka: toFiniteInt(r.bazooka, 0, 0, 10000),
    minigun: toFiniteInt(r.minigun, 0, 0, 10000),
  };
}

function sanitizeSpawnPoint(raw: Record<string, unknown>): SpawnPoint {
  const rawSpawn =
    raw.spawn && typeof raw.spawn === 'object' && !Array.isArray(raw.spawn)
      ? (raw.spawn as Record<string, unknown>)
      : null;

  const rawX = rawSpawn ? rawSpawn.x : raw.playerX;
  const rawY = rawSpawn ? rawSpawn.y : raw.playerY;

  const x = Number(toFiniteNumber(rawX, START_SPAWN.x, -1_000_000, 1_000_000).toFixed(2));
  const y = Number(toFiniteNumber(rawY, START_SPAWN.y, -1_000_000, 1_000_000).toFixed(2));
  const derivedRegionX = Math.floor(x / 600);
  const derivedRegionY = Math.floor(y / 600);

  return {
    x,
    y,
    regionX: rawSpawn ? toFiniteInt(rawSpawn.regionX, derivedRegionX, -10000, 10000) : derivedRegionX,
    regionY: rawSpawn ? toFiniteInt(rawSpawn.regionY, derivedRegionY, -10000, 10000) : derivedRegionY,
  };
}

function sanitizeWorldState(raw: Record<string, unknown>, existingWorld?: PersistedWorldState): PersistedWorldState {
  const rawOrigin = raw.decompressionOrigin as Record<string, unknown> | null | undefined;
  const decompressionOrigin =
    rawOrigin &&
    typeof rawOrigin === 'object' &&
    typeof rawOrigin.x === 'number' &&
    Number.isFinite(rawOrigin.x) &&
    typeof rawOrigin.y === 'number' &&
    Number.isFinite(rawOrigin.y)
      ? { x: rawOrigin.x, y: rawOrigin.y }
      : existingWorld?.decompressionOrigin ?? null;

  const explored = sanitizeExploredRegions(raw.exploredRegions);
  if (existingWorld?.exploredRegions) {
    for (const region of existingWorld.exploredRegions) {
      if (REGION_KEY_RE.test(region) && !explored.includes(region) && explored.length < 5000) {
        explored.push(region);
      }
    }
  }

  const incomingScales = sanitizeRegionScales(raw.regionScales);
  const mergedScales: Record<string, number> = {
    ...(existingWorld?.regionScales ?? {}),
    ...incomingScales,
  };

  const incomingTemplate = sanitizeCentralTemplate(raw.centralRegionTemplate);
  const finalTemplate =
    incomingTemplate.obstacles.length > 0
      ? incomingTemplate
      : existingWorld?.centralRegionTemplate ?? { obstacles: [] };

  const permanentStains = Array.isArray(raw.permanentStains)
    ? sanitizePermanentStains(raw.permanentStains)
    : Array.isArray(existingWorld?.permanentStains)
      ? existingWorld.permanentStains
      : [];

  const destroyedBrickSet = new Set<string>(
    Array.isArray(existingWorld?.destroyedBricks)
      ? existingWorld.destroyedBricks.filter((k) => BRICK_KEY_RE.test(k))
      : [],
  );
  for (const k of sanitizeDestroyedBricks(raw.destroyedBricks)) {
    destroyedBrickSet.add(k);
    if (destroyedBrickSet.size >= 10000) break;
  }

  const seed =
    typeof raw.seed === 'string' && raw.seed.trim()
      ? raw.seed.trim().slice(0, 64)
      : existingWorld?.seed ?? generateWorldSeed();

  const rawHomeBase = raw.homeBase as Record<string, unknown> | null | undefined;
  const homeBase =
    rawHomeBase &&
    typeof rawHomeBase === 'object' &&
    typeof rawHomeBase.x === 'number' &&
    Number.isFinite(rawHomeBase.x) &&
    typeof rawHomeBase.y === 'number' &&
    Number.isFinite(rawHomeBase.y)
      ? {
          x: Number(toFiniteNumber(rawHomeBase.x, START_SPAWN.x, -1_000_000, 1_000_000).toFixed(2)),
          y: Number(toFiniteNumber(rawHomeBase.y, START_SPAWN.y, -1_000_000, 1_000_000).toFixed(2)),
        }
      : existingWorld?.homeBase ?? null;

  return {
    seed,
    exploredRegions: explored,
    regionScales: mergedScales,
    decompressionMode: Boolean(raw.decompressionMode ?? existingWorld?.decompressionMode ?? false),
    decompressionOrigin,
    centralRegionTemplate: finalTemplate,
    permanentStains,
    destroyedBricks: Array.from(destroyedBrickSet),
    ...(homeBase ? { homeBase } : {}),
  };
}

/**
 * Normalizes a manual save (pressing "G"):
 * - Saves full exploration progress, permanent corpse/rubble stains, exact player spawn position,
 *   collected ammoCount, health, level, weapon selection, and score.
 */
export function buildSaveSnapshot(
  rawPayload: unknown,
  existingWorld?: PersistedWorldState,
): { world: PersistedWorldState; savedRun: PersistedRunState } {
  const raw = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
    ? (rawPayload as Record<string, unknown>)
    : {};

  const world = sanitizeWorldState(raw, existingWorld);
  const derivedLevel = Math.min(32, Math.max(0, world.exploredRegions.length - 1));
  const currentLevel = Math.max(
    derivedLevel,
    toFiniteInt(raw.currentLevel, derivedLevel, 0, 32),
  );
  const maxLevelReached = Math.max(
    currentLevel,
    toFiniteInt(raw.maxLevelReached, currentLevel, 0, 32),
  );

  const savedRun: PersistedRunState = {
    hasSavedRun: true,
    savedAt: new Date().toISOString(),
    spawn: sanitizeSpawnPoint(raw),
    ammoCount: sanitizeAmmoCount(raw.ammoCount),
    score: toFiniteInt(raw.score, 0, 0, 1_000_000_000),
    hits: toFiniteInt(raw.hits, 0, 0, 1_000_000_000),
    wallsDestroyed: toFiniteInt(raw.wallsDestroyed, 0, 0, 1_000_000_000),
    specialHits: toFiniteInt(raw.specialHits, 0, 0, 1_000_000_000),
    greenHits: toFiniteInt(raw.greenHits, 0, 0, 1_000_000_000),
    blueHits: toFiniteInt(raw.blueHits, 0, 0, 1_000_000_000),
    violetHits: toFiniteInt(raw.violetHits, 0, 0, 1_000_000_000),
    pestilenceDamageReceived: toFiniteInt(raw.pestilenceDamageReceived, 0, 0, 1_000_000_000),
    splashDamageReceived: toFiniteInt(raw.splashDamageReceived, 0, 0, 1_000_000_000),
    tentacleDamageReceived: toFiniteInt(raw.tentacleDamageReceived, 0, 0, 1_000_000_000),
    tentaclesDestroyed: toFiniteInt(raw.tentaclesDestroyed, 0, 0, 1_000_000_000),
    rifleShots: toFiniteInt(raw.rifleShots, 0, 0, 1_000_000_000),
    shotgunShots: toFiniteInt(raw.shotgunShots, 0, 0, 1_000_000_000),
    machinegunShots: toFiniteInt(raw.machinegunShots, 0, 0, 1_000_000_000),
    minigunShots: toFiniteInt(raw.minigunShots, 0, 0, 1_000_000_000),
    currentLevel,
    previousLevel: toFiniteInt(raw.previousLevel, currentLevel, 0, 32),
    maxLevelReached,
    playerLives: toFiniteInt(raw.playerLives, 99, 1, 99),
    turboCurrent: Number(toFiniteNumber(raw.turboCurrent, 12.0, 0, 12.0).toFixed(2)),
    currentWeaponId: toFiniteInt(raw.currentWeaponId, 0, 0, 6),
    blackTurboActive: Boolean(raw.blackTurboActive),
    bluePlayerActive: Boolean(raw.bluePlayerActive),
  };

  return { world, savedRun };
}

/**
 * Auto-save triggered on Game Over (player death):
 * - Preserves explored world regions, scales, and permanent corpse/rubble stains
 * - Clears ammo, resets score/lives to 99, and resets spawn back to starting origin (900, 900)
 */
export function buildGameOverWorldSave(
  rawPayload: unknown,
  existingWorld?: PersistedWorldState,
): { world: PersistedWorldState; savedRun: PersistedRunState } {
  const raw = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
    ? (rawPayload as Record<string, unknown>)
    : {};

  const world = sanitizeWorldState(raw, existingWorld);
  const derivedLevel = Math.min(32, Math.max(0, world.exploredRegions.length - 1));
  const savedRun = createEmptyRunState();
  savedRun.hasSavedRun =
    world.exploredRegions.length > 1 ||
    world.permanentStains.length > 0 ||
    world.destroyedBricks.length > 0;
  savedRun.savedAt = new Date().toISOString();
  savedRun.currentLevel = derivedLevel;
  savedRun.previousLevel = derivedLevel;
  savedRun.maxLevelReached = Math.max(
    derivedLevel,
    toFiniteInt(raw.maxLevelReached, derivedLevel, 0, 32),
  );

  return { world, savedRun };
}

/**
 * Prepares the exact client hydration state from a persisted profile.
 * Preserves saved spawn & ammoCount on manual save; starts at (900, 900) with zeroed ammo after Game Over.
 */
export function buildHydratedLoadState(profile: PersistedUserProfile) {
  const spawn = profile.savedRun.spawn
    ? { ...profile.savedRun.spawn }
    : { ...START_SPAWN };
  const ammo = profile.savedRun.ammoCount
    ? sanitizeAmmoCount(profile.savedRun.ammoCount)
    : { ...EMPTY_AMMO };

  return {
    seed: profile.world.seed,
    exploredRegions: [...profile.world.exploredRegions],
    regionScales: { ...profile.world.regionScales },
    decompressionMode: profile.world.decompressionMode,
    decompressionOrigin: profile.world.decompressionOrigin
      ? { ...profile.world.decompressionOrigin }
      : null,
    centralRegionTemplate: {
      obstacles: profile.world.centralRegionTemplate.obstacles.map((o) => ({ ...o })),
    },
    permanentStains: Array.isArray(profile.world.permanentStains)
      ? profile.world.permanentStains.map((s) => ({ ...s }))
      : [],
    destroyedBricks: Array.isArray(profile.world.destroyedBricks)
      ? [...profile.world.destroyedBricks]
      : [],
    homeBase: profile.world.homeBase ? { ...profile.world.homeBase } : null,
    spawn,
    ammoCount: ammo,
    score: profile.savedRun.score,
    hits: profile.savedRun.hits,
    wallsDestroyed: profile.savedRun.wallsDestroyed,
    specialHits: profile.savedRun.specialHits,
    greenHits: profile.savedRun.greenHits,
    blueHits: profile.savedRun.blueHits ?? 0,
    violetHits: profile.savedRun.violetHits ?? 0,
    pestilenceDamageReceived: profile.savedRun.pestilenceDamageReceived,
    splashDamageReceived: profile.savedRun.splashDamageReceived,
    tentacleDamageReceived: profile.savedRun.tentacleDamageReceived,
    tentaclesDestroyed: profile.savedRun.tentaclesDestroyed,
    rifleShots: profile.savedRun.rifleShots,
    shotgunShots: profile.savedRun.shotgunShots,
    machinegunShots: profile.savedRun.machinegunShots,
    minigunShots: profile.savedRun.minigunShots,
    currentLevel: profile.savedRun.currentLevel,
    previousLevel: profile.savedRun.previousLevel,
    maxLevelReached: profile.savedRun.maxLevelReached,
    playerLives: profile.savedRun.playerLives > 0 ? profile.savedRun.playerLives : 99,
    turboCurrent: profile.savedRun.turboCurrent,
    currentWeaponId: profile.savedRun.currentWeaponId,
    blackTurboActive: profile.savedRun.blackTurboActive,
    bluePlayerActive: Boolean(profile.savedRun.bluePlayerActive),
  };
}
