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
  | 'brick-fragment'
  | 'ship-wreck';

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

export const CURRENT_SAVE_SCHEMA_VERSION = 2;

export interface PersistedWorldState {
  schemaVersion?: number;
  seed: string;
  exploredRegions: string[];
  regionScales: Record<string, number>;
  decompressionMode: boolean;
  decompressionOrigin: { x: number; y: number } | null;
  contractionOrigin?: { x: number; y: number } | null;
  contractionBaseScale?: number;
  contractionRadiusOffset?: number;
  colorCycleDirection?: 'to-red' | 'to-blue';
  colorCycleAnchorCount?: number;
  colorCycleStartRgb?: { r: number; g: number; b: number } | null;
  centralRegionTemplate: {
    obstacles: CentralObstacleTemplate[];
  };
  permanentStains: PersistedStain[];
  destroyedBricks: string[];
  homeBase?: { x: number; y: number } | null;
  extraBases?: Array<{ x: number; y: number; defenseLevel?: number }>;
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
  blackTurboCount?: number;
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
  'ship-wreck',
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
    blackTurboCount: 0,
  };
}

export function createInitialWorldState(seed?: string): PersistedWorldState {
  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    seed: seed && typeof seed === 'string' && seed.trim() ? seed.trim().slice(0, 64) : generateWorldSeed(),
    exploredRegions: ['1,1'],
    regionScales: {},
    decompressionMode: false,
    decompressionOrigin: null,
    contractionOrigin: null,
    contractionBaseScale: 1.0,
    contractionRadiusOffset: 2,
    colorCycleDirection: 'to-red',
    colorCycleAnchorCount: 1,
    colorCycleStartRgb: null,
    centralRegionTemplate: { obstacles: [] },
    permanentStains: [],
    destroyedBricks: [],
    homeBase: { x: START_SPAWN.x, y: START_SPAWN.y },
    extraBases: [],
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

function sanitizeOptionalCoordPoint(
  raw: unknown,
  fallback: { x: number; y: number } | null,
): { x: number; y: number } | null {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback ? { ...fallback } : null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.x === 'number' &&
    Number.isFinite(obj.x) &&
    typeof obj.y === 'number' &&
    Number.isFinite(obj.y)
  ) {
    return {
      x: Number(toFiniteNumber(obj.x, 0, -10_000_000, 10_000_000).toFixed(2)),
      y: Number(toFiniteNumber(obj.y, 0, -10_000_000, 10_000_000).toFixed(2)),
    };
  }
  return fallback ? { ...fallback } : null;
}

function sanitizeOptionalRgbColor(
  raw: unknown,
  fallback: { r: number; g: number; b: number } | null,
): { r: number; g: number; b: number } | null {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback ? { ...fallback } : null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.r === 'number' &&
    Number.isFinite(obj.r) &&
    typeof obj.g === 'number' &&
    Number.isFinite(obj.g) &&
    typeof obj.b === 'number' &&
    Number.isFinite(obj.b)
  ) {
    return {
      r: toFiniteInt(obj.r, 22, 0, 255),
      g: toFiniteInt(obj.g, 33, 0, 255),
      b: toFiniteInt(obj.b, 62, 0, 255),
    };
  }
  return fallback ? { ...fallback } : null;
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

interface RectBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const REGION_SIZE = 600;
const REGION_11_MIN_X = REGION_SIZE;
const REGION_11_MAX_X = REGION_SIZE * 2;
const REGION_11_MIN_Y = REGION_SIZE;
const REGION_11_MAX_Y = REGION_SIZE * 2;
const HOME_BASE_CLEARANCE = 14;

function isPointInsideRegion11(x: number, y: number, margin = 24): boolean {
  return (
    x >= REGION_11_MIN_X + margin &&
    x <= REGION_11_MAX_X - margin &&
    y >= REGION_11_MIN_Y + margin &&
    y <= REGION_11_MAX_Y - margin
  );
}

function collectRegion11SolidRects(
  obstacles: CentralObstacleTemplate[],
  scaleFactor: number,
  destroyedBricks: string[],
): RectBounds[] {
  const rects: RectBounds[] = [];
  const destroyedSet = new Set(destroyedBricks);

  for (let wallIndex = 0; wallIndex < obstacles.length; wallIndex++) {
    const obs = obstacles[wallIndex];
    if (!obs) continue;

    if (obs.isBlack) {
      const cx = REGION_11_MIN_X + obs.relX * REGION_SIZE;
      const cy = REGION_11_MIN_Y + obs.relY * REGION_SIZE;
      const hw = (obs.width * scaleFactor) / 2;
      const hh = (obs.height * scaleFactor) / 2;
      rects.push({
        left: cx - hw,
        right: cx + hw,
        top: cy - hh,
        bottom: cy + hh,
      });
      continue;
    }

    if (obs.isBrickWall) {
      const isPrincipal = obs.wallType === 'principal' || Boolean(obs.isPrincipal);
      const isHorizontal = obs.orientation !== 'vertical';
      const brickW = (isHorizontal ? 8 : isPrincipal ? 4 : 2) * scaleFactor;
      const brickH = (isHorizontal ? (isPrincipal ? 4 : 2) : 8) * scaleFactor;
      const wallCenterX = REGION_11_MIN_X + obs.relX * REGION_SIZE;
      const wallCenterY = REGION_11_MIN_Y + obs.relY * REGION_SIZE;
      const scaledLength = (typeof obs.length === 'number' && Number.isFinite(obs.length) ? obs.length : 60) * scaleFactor;
      const stepSize = isHorizontal ? brickW : brickH;
      const brickCount = Math.max(1, Math.ceil(scaledLength / Math.max(1, stepSize)));
      const actualLength = brickCount * stepSize;

      for (let brickIndex = 0; brickIndex < brickCount; brickIndex++) {
        if (destroyedSet.has(`1,1:${wallIndex}:${brickIndex}`)) continue;
        const bx = isHorizontal
          ? wallCenterX - actualLength / 2 + brickIndex * brickW + brickW / 2
          : wallCenterX;
        const by = isHorizontal
          ? wallCenterY
          : wallCenterY - actualLength / 2 + brickIndex * brickH + brickH / 2;
        rects.push({
          left: bx - brickW / 2,
          right: bx + brickW / 2,
          top: by - brickH / 2,
          bottom: by + brickH / 2,
        });
      }
    }
  }

  return rects;
}

function isClearOfRects(x: number, y: number, rects: RectBounds[], clearance = HOME_BASE_CLEARANCE): boolean {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (
      x + clearance >= r.left &&
      x - clearance <= r.right &&
      y + clearance >= r.top &&
      y - clearance <= r.bottom
    ) {
      return false;
    }
  }
  return true;
}

export function resolveSafeRegion11HomeBase(world: {
  regionScales?: Record<string, number>;
  centralRegionTemplate?: { obstacles?: CentralObstacleTemplate[] };
  destroyedBricks?: string[];
  homeBase?: { x: number; y: number } | null;
}): { x: number; y: number } {
  const rawScale = world.regionScales?.['1,1'];
  const scaleFactor =
    typeof rawScale === 'number' && Number.isFinite(rawScale) && rawScale >= 0.4 && rawScale <= 20
      ? rawScale
      : 2.0;
  const obstacles = Array.isArray(world.centralRegionTemplate?.obstacles)
    ? world.centralRegionTemplate!.obstacles!
    : [];
  const destroyedBricks = Array.isArray(world.destroyedBricks) ? world.destroyedBricks : [];
  const solidRects = collectRegion11SolidRects(obstacles, scaleFactor, destroyedBricks);

  if (
    world.homeBase &&
    typeof world.homeBase.x === 'number' &&
    Number.isFinite(world.homeBase.x) &&
    typeof world.homeBase.y === 'number' &&
    Number.isFinite(world.homeBase.y)
  ) {
    const px = Number(world.homeBase.x.toFixed(2));
    const py = Number(world.homeBase.y.toFixed(2));
    if (isPointInsideRegion11(px, py) && isClearOfRects(px, py, solidRects)) {
      return { x: px, y: py };
    }
  }

  if (isClearOfRects(START_SPAWN.x, START_SPAWN.y, solidRects)) {
    return { x: START_SPAWN.x, y: START_SPAWN.y };
  }

  for (let radius = 16; radius <= 256; radius += 16) {
    const steps = 16;
    for (let s = 0; s < steps; s++) {
      const ang = (s / steps) * Math.PI * 2;
      const cx = Number(
        Math.min(REGION_11_MAX_X - 40, Math.max(REGION_11_MIN_X + 40, START_SPAWN.x + Math.cos(ang) * radius)).toFixed(2),
      );
      const cy = Number(
        Math.min(REGION_11_MAX_Y - 40, Math.max(REGION_11_MIN_Y + 40, START_SPAWN.y + Math.sin(ang) * radius)).toFixed(2),
      );
      if (isClearOfRects(cx, cy, solidRects)) {
        return { x: cx, y: cy };
      }
    }
  }

  return { x: START_SPAWN.x, y: START_SPAWN.y };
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
  const destroyedBricks = Array.from(destroyedBrickSet);

  const seed =
    typeof raw.seed === 'string' && raw.seed.trim()
      ? raw.seed.trim().slice(0, 64)
      : existingWorld?.seed ?? generateWorldSeed();

  const rawHomeBase = raw.homeBase as Record<string, unknown> | null | undefined;
  const parsedIncomingHomeBase =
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

  const homeBase = resolveSafeRegion11HomeBase({
    regionScales: mergedScales,
    centralRegionTemplate: finalTemplate,
    destroyedBricks,
    homeBase: parsedIncomingHomeBase,
  });

  const extraBases = sanitizeExtraBases(
    Array.isArray(raw.extraBases) ? raw.extraBases : existingWorld?.extraBases,
    homeBase,
  );

  const contractionOrigin =
    raw.contractionOrigin !== undefined
      ? sanitizeOptionalCoordPoint(raw.contractionOrigin, null)
      : existingWorld?.contractionOrigin ?? null;

  const contractionBaseScale = Number(
    toFiniteNumber(
      raw.contractionBaseScale ?? existingWorld?.contractionBaseScale,
      1.0,
      0.4,
      1000,
    ).toFixed(4),
  );

  const contractionRadiusOffset = toFiniteInt(
    raw.contractionRadiusOffset ?? existingWorld?.contractionRadiusOffset,
    2,
    0,
    10,
  );

  const rawDir = raw.colorCycleDirection ?? existingWorld?.colorCycleDirection;
  const colorCycleDirection: 'to-red' | 'to-blue' = rawDir === 'to-blue' ? 'to-blue' : 'to-red';
  const colorCycleAnchorCount = toFiniteInt(
    raw.colorCycleAnchorCount ?? existingWorld?.colorCycleAnchorCount,
    1,
    1,
    5000,
  );
  const colorCycleStartRgb =
    raw.colorCycleStartRgb !== undefined
      ? sanitizeOptionalRgbColor(raw.colorCycleStartRgb, null)
      : existingWorld?.colorCycleStartRgb ?? null;

  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    seed,
    exploredRegions: explored,
    regionScales: mergedScales,
    decompressionMode: Boolean(raw.decompressionMode ?? existingWorld?.decompressionMode ?? false),
    decompressionOrigin,
    contractionOrigin,
    contractionBaseScale,
    contractionRadiusOffset,
    colorCycleDirection,
    colorCycleAnchorCount,
    colorCycleStartRgb,
    centralRegionTemplate: finalTemplate,
    permanentStains,
    destroyedBricks,
    homeBase,
    extraBases,
  };
}

function sanitizeExtraBases(
  rawList: unknown,
  primaryBase: { x: number; y: number },
): Array<{ x: number; y: number; defenseLevel?: number }> {
  if (!Array.isArray(rawList)) return [];
  const out: Array<{ x: number; y: number; defenseLevel?: number }> = [];
  for (const item of rawList) {
    if (out.length >= 32) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.x !== 'number' || !Number.isFinite(obj.x)) continue;
    if (typeof obj.y !== 'number' || !Number.isFinite(obj.y)) continue;
    const x = Number(toFiniteNumber(obj.x, 0, -1_000_000, 1_000_000).toFixed(2));
    const y = Number(toFiniteNumber(obj.y, 0, -1_000_000, 1_000_000).toFixed(2));
    const dxP = x - primaryBase.x;
    const dyP = y - primaryBase.y;
    if (dxP * dxP + dyP * dyP < 144) continue;
    let dup = false;
    for (const prev of out) {
      const dx = x - prev.x;
      const dy = y - prev.y;
      if (dx * dx + dy * dy < 144) {
        dup = true;
        break;
      }
    }
    if (!dup) {
      const entry: { x: number; y: number; defenseLevel?: number } = { x, y };
      if (typeof obj.defenseLevel === 'number' && Number.isFinite(obj.defenseLevel) && obj.defenseLevel > 0) {
        entry.defenseLevel = toFiniteInt(obj.defenseLevel, 0, 0, 999);
      }
      out.push(entry);
    }
  }
  return out;
}

/**
 * Automatically upgrades legacy persisted profiles to the latest save schema version
 * without discarding exploration, stains, ammo, or player spawn coordinates.
 */
export function migrateProfileToLatestSchema<T extends PersistedUserProfile>(
  profile: T,
): { profile: T; changed: boolean } {
  const existingWorld = (profile.world ?? {}) as PersistedWorldState;
  const existingVersion =
    typeof existingWorld.schemaVersion === 'number' && Number.isFinite(existingWorld.schemaVersion)
      ? existingWorld.schemaVersion
      : 1;

  const hasValidExistingBase =
    Boolean(existingWorld.homeBase) &&
    typeof existingWorld.homeBase!.x === 'number' &&
    Number.isFinite(existingWorld.homeBase!.x) &&
    typeof existingWorld.homeBase!.y === 'number' &&
    Number.isFinite(existingWorld.homeBase!.y) &&
    isPointInsideRegion11(existingWorld.homeBase!.x, existingWorld.homeBase!.y);

  const hasMissingArrays =
    !Array.isArray(existingWorld.exploredRegions) ||
    !existingWorld.exploredRegions.includes('1,1') ||
    !Array.isArray(existingWorld.permanentStains) ||
    !Array.isArray(existingWorld.destroyedBricks);

  if (existingVersion >= CURRENT_SAVE_SCHEMA_VERSION && hasValidExistingBase && !hasMissingArrays) {
    return { profile, changed: false };
  }

  const exploredRegions = sanitizeExploredRegions(existingWorld.exploredRegions);
  const regionScales = sanitizeRegionScales(existingWorld.regionScales);
  const centralRegionTemplate = sanitizeCentralTemplate(existingWorld.centralRegionTemplate);
  const permanentStains = Array.isArray(existingWorld.permanentStains)
    ? sanitizePermanentStains(existingWorld.permanentStains)
    : [];
  const destroyedBricks = sanitizeDestroyedBricks(existingWorld.destroyedBricks);

  const homeBase = resolveSafeRegion11HomeBase({
    regionScales,
    centralRegionTemplate,
    destroyedBricks,
    homeBase: existingWorld.homeBase ?? null,
  });

  const nextWorld: PersistedWorldState = {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    seed:
      typeof existingWorld.seed === 'string' && existingWorld.seed.trim()
        ? existingWorld.seed.trim().slice(0, 64)
        : generateWorldSeed(),
    exploredRegions,
    regionScales,
    decompressionMode: Boolean(existingWorld.decompressionMode),
    decompressionOrigin: existingWorld.decompressionOrigin ?? null,
    contractionOrigin: sanitizeOptionalCoordPoint(existingWorld.contractionOrigin, null),
    contractionBaseScale: Number(
      toFiniteNumber(existingWorld.contractionBaseScale, 1.0, 0.4, 1000).toFixed(4),
    ),
    contractionRadiusOffset: toFiniteInt(existingWorld.contractionRadiusOffset, 2, 0, 10),
    colorCycleDirection: existingWorld.colorCycleDirection === 'to-blue' ? 'to-blue' : 'to-red',
    colorCycleAnchorCount: toFiniteInt(existingWorld.colorCycleAnchorCount, 1, 1, 5000),
    colorCycleStartRgb: sanitizeOptionalRgbColor(existingWorld.colorCycleStartRgb, null),
    centralRegionTemplate,
    permanentStains,
    destroyedBricks,
    homeBase,
    extraBases: sanitizeExtraBases(existingWorld.extraBases, homeBase),
  };

  const existingRun = (profile.savedRun ?? createEmptyRunState()) as PersistedRunState;
  const nextRun: PersistedRunState = {
    ...createEmptyRunState(),
    ...existingRun,
    spawn: existingRun.spawn ? { ...existingRun.spawn } : { ...START_SPAWN },
    ammoCount: sanitizeAmmoCount(existingRun.ammoCount),
    blueHits: existingRun.blueHits ?? 0,
    violetHits: existingRun.violetHits ?? 0,
  };

  return {
    profile: {
      ...profile,
      world: nextWorld,
      savedRun: nextRun,
    },
    changed: true,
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
    blackTurboCount: toFiniteInt(raw.blackTurboCount, 0, 0, 999),
  };

  return { world, savedRun };
}

/**
 * Auto-save triggered on Game Over (player death):
 * - Preserves explored world regions, scales, extra bases, and permanent corpse/rubble stains
 * - Clears ammo, resets score/lives to 99, and respawns at the last extra base (or (900, 900) if none exist)
 */
export function buildGameOverWorldSave(
  rawPayload: unknown,
  existingWorld?: PersistedWorldState,
): { world: PersistedWorldState; savedRun: PersistedRunState } {
  const raw = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
    ? (rawPayload as Record<string, unknown>)
    : {};

  const world = sanitizeWorldState(raw, existingWorld);
  const extraBases = Array.isArray(world.extraBases) ? world.extraBases : [];
  const derivedLevel = Math.min(32, Math.max(0, world.exploredRegions.length - 1));
  const savedRun = createEmptyRunState();
  savedRun.hasSavedRun =
    world.exploredRegions.length > 1 ||
    world.permanentStains.length > 0 ||
    world.destroyedBricks.length > 0 ||
    extraBases.length > 0;
  savedRun.savedAt = new Date().toISOString();
  savedRun.currentLevel = derivedLevel;
  savedRun.previousLevel = derivedLevel;
  savedRun.maxLevelReached = Math.max(
    derivedLevel,
    toFiniteInt(raw.maxLevelReached, derivedLevel, 0, 32),
  );

  // Pick the latest valid exo-ship base so players never respawn far away from the squad/frontline
  if (extraBases.length > 0) {
    for (let i = extraBases.length - 1; i >= 0; i--) {
      const base = extraBases[i];
      if (base && Number.isFinite(base.x) && Number.isFinite(base.y)) {
        savedRun.spawn = {
          x: base.x,
          y: base.y,
          regionX: Math.floor(base.x / 600),
          regionY: Math.floor(base.y / 600),
        };
        break;
      }
    }
  }

  return { world, savedRun };
}

/**
 * Prepares the exact client hydration state from a persisted profile.
 * Preserves saved spawn & ammoCount on manual save; starts at (900, 900) with zeroed ammo after Game Over.
 */
export function buildHydratedLoadState(profile: PersistedUserProfile) {
  const { profile: latest } = migrateProfileToLatestSchema(profile);
  const spawn = latest.savedRun.spawn
    ? { ...latest.savedRun.spawn }
    : { ...START_SPAWN };
  const ammo = latest.savedRun.ammoCount
    ? sanitizeAmmoCount(latest.savedRun.ammoCount)
    : { ...EMPTY_AMMO };

  return {
    schemaVersion: latest.world.schemaVersion ?? CURRENT_SAVE_SCHEMA_VERSION,
    seed: latest.world.seed,
    exploredRegions: [...latest.world.exploredRegions],
    regionScales: { ...latest.world.regionScales },
    decompressionMode: latest.world.decompressionMode,
    decompressionOrigin: latest.world.decompressionOrigin
      ? { ...latest.world.decompressionOrigin }
      : null,
    contractionOrigin: latest.world.contractionOrigin
      ? { ...latest.world.contractionOrigin }
      : null,
    contractionBaseScale:
      typeof latest.world.contractionBaseScale === 'number' && Number.isFinite(latest.world.contractionBaseScale)
        ? latest.world.contractionBaseScale
        : 1.0,
    contractionRadiusOffset:
      typeof latest.world.contractionRadiusOffset === 'number' && Number.isFinite(latest.world.contractionRadiusOffset)
        ? latest.world.contractionRadiusOffset
        : 2,
    colorCycleDirection: latest.world.colorCycleDirection === 'to-blue' ? 'to-blue' : 'to-red',
    colorCycleAnchorCount:
      typeof latest.world.colorCycleAnchorCount === 'number' && Number.isFinite(latest.world.colorCycleAnchorCount)
        ? Math.max(1, Math.floor(latest.world.colorCycleAnchorCount))
        : 1,
    colorCycleStartRgb: latest.world.colorCycleStartRgb
      ? { ...latest.world.colorCycleStartRgb }
      : null,
    centralRegionTemplate: {
      obstacles: latest.world.centralRegionTemplate.obstacles.map((o) => ({ ...o })),
    },
    permanentStains: Array.isArray(latest.world.permanentStains)
      ? latest.world.permanentStains.map((s) => ({ ...s }))
      : [],
    destroyedBricks: Array.isArray(latest.world.destroyedBricks)
      ? [...latest.world.destroyedBricks]
      : [],
    homeBase: latest.world.homeBase ? { ...latest.world.homeBase } : { x: START_SPAWN.x, y: START_SPAWN.y },
    extraBases: Array.isArray(latest.world.extraBases)
      ? latest.world.extraBases.map((b) => ({
          x: b.x,
          y: b.y,
          ...(typeof b.defenseLevel === 'number' && Number.isFinite(b.defenseLevel) && b.defenseLevel > 0
            ? { defenseLevel: Math.floor(b.defenseLevel) }
            : {}),
        }))
      : [],
    spawn,
    ammoCount: ammo,
    score: latest.savedRun.score,
    hits: latest.savedRun.hits,
    wallsDestroyed: latest.savedRun.wallsDestroyed,
    specialHits: latest.savedRun.specialHits,
    greenHits: latest.savedRun.greenHits,
    blueHits: latest.savedRun.blueHits ?? 0,
    violetHits: latest.savedRun.violetHits ?? 0,
    pestilenceDamageReceived: latest.savedRun.pestilenceDamageReceived,
    splashDamageReceived: latest.savedRun.splashDamageReceived,
    tentacleDamageReceived: latest.savedRun.tentacleDamageReceived,
    tentaclesDestroyed: latest.savedRun.tentaclesDestroyed,
    rifleShots: latest.savedRun.rifleShots,
    shotgunShots: latest.savedRun.shotgunShots,
    machinegunShots: latest.savedRun.machinegunShots,
    minigunShots: latest.savedRun.minigunShots,
    currentLevel: latest.savedRun.currentLevel,
    previousLevel: latest.savedRun.previousLevel,
    maxLevelReached: latest.savedRun.maxLevelReached,
    playerLives: latest.savedRun.playerLives > 0 ? latest.savedRun.playerLives : 99,
    turboCurrent: latest.savedRun.turboCurrent,
    currentWeaponId: latest.savedRun.currentWeaponId,
    blackTurboActive: latest.savedRun.blackTurboActive,
    bluePlayerActive: Boolean(latest.savedRun.bluePlayerActive),
    blackTurboCount: Number(latest.savedRun.blackTurboCount || 0),
  };
}
