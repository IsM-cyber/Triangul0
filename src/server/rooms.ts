import crypto from 'node:crypto';
import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { isOriginAllowed, parseAllowedOrigins } from './cors.ts';
import {
  MAX_ROOM_PLAYERS,
  applyServerEnemyDamage,
  buildExoShipFortressSlots,
  buildExoShipSquadPositions,
  compactEnemySnapshotForWire,
  createInitialEntropyState,
  createShipWreckRecord,
  generateRoomCode,
  getSquadPlayerColor,
  isValidRoomCode,
  mergeDamagedBrickState,
  mergeDestroyedBrickKey,
  mergeEnemyDeltaList,
  mergeRegionScalesIntoMap,
  mergeSharedExtraBase,
  normalizeEnemyId,
  normalizeRoomCode,
  sanitizeEnemySyncList,
  sanitizeEntropyState,
  sanitizeExoSpawnInput,
  sanitizePickupSpawn,
  sanitizePlayerName,
  sanitizePlayerStateInput,
  type ExoBatchAnchorRecord,
  type ExoFortressTarget,
  type RoomShipWreckRecord,
  type SanitizedPlayerState,
  type SharedEntropyState,
  type SharedExtraBase,
  type SyncedAmmoPickup,
  type SyncedEnemySnapshot,
  type SyncedExitTriangle,
} from '../shared/roomRules.ts';

export interface CentralRegionTemplatePayload {
  obstacles: Array<Record<string, unknown>>;
  enemies?: Array<Record<string, unknown>>;
}

export interface RoomPlayerSnapshot {
  id: string;
  name: string;
  slotIndex: number;
  color: string;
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
  shipVisualState: SanitizedPlayerState['shipVisualState'];
  connected: boolean;
  seq: number;
  updatedAt: number;
}

interface InternalRoomPlayer {
  id: string;
  name: string;
  slotIndex: number;
  color: string;
  lastSeq: number;
  updatedAt: number;
  state: SanitizedPlayerState;
  socket: WebSocket | null;
  connected: boolean;
  disconnectedAt: number | null;
}

export interface RoomCorpseRecord {
  id: string;
  enemyType: string;
  x: number;
  y: number;
  impactAngle: number;
  createdAt: number;
}

export interface ActiveBlackTurboRecord {
  playerId: string;
  name: string;
  color: string;
  x: number;
  y: number;
}

interface RoomRecord {
  code: string;
  seed: string;
  hostId: string | null;
  centralRegionTemplate: CentralRegionTemplatePayload | null;
  destroyedBricks: Set<string>;
  damagedBricks: Map<string, number>;
  shipWrecks: RoomShipWreckRecord[];
  corpses: RoomCorpseRecord[];
  extraBases: SharedExtraBase[];
  enemies: Map<string, SyncedEnemySnapshot>;
  killedEnemyIds: Set<string>;
  pickups: Map<string, SyncedAmmoPickup>;
  exitTriangles: SyncedExitTriangle[];
  exoBatchSeq: number;
  exoBatchSizes: Map<string, number>;
  exoBatchAnchors: Map<string, ExoBatchAnchorRecord>;
  exoBatchClaimers: Map<string, Set<string>>;
  colorCycleDirection: 'to-red' | 'to-blue';
  colorCycleAnchorCount: number;
  regionScales: Map<string, number>;
  entropyState: SharedEntropyState;
  players: Map<string, InternalRoomPlayer>;
  snapshotTimer: ReturnType<typeof setInterval> | null;
  lastSnapshotSentAt: number;
  createdAt: number;
  lastActivityAt: number;
}

export interface RoomSummary {
  code: string;
  seed: string;
  playerCount: number;
  maxPlayers: number;
  hasTemplate: boolean;
  players: Array<{ id: string; name: string; color: string; slotIndex: number }>;
}

const SNAPSHOT_INTERVAL_MS = 33; // 30 Hz
const RECONNECT_GRACE_MS = 20_000;
const IDLE_ROOM_TTL_MS = 10 * 60_000;
const MAX_ROOM_CORPSES = 250;
const CORPSE_ENEMY_TYPES = new Set(['orange', 'fuchsia', 'blue', 'green', 'violet']);

function createInitialPlayerState(): SanitizedPlayerState {
  return {
    seq: 0,
    x: 900,
    y: 900,
    rot: 0,
    vx: 0,
    vy: 0,
    weaponId: 0,
    hp: 99,
    alive: true,
    turboActive: false,
    blackTurboActive: false,
    bluePlayerActive: false,
    shipVisualState: {
      isIdle: true,
      isMoving: false,
      idleBlend: 1,
      rearTrail: 0,
      leftTrail: 0,
      rightTrail: 0,
      leftReverseBlend: 0,
      rightReverseBlend: 0,
      isReversing: false,
    },
  };
}

function serializePlayerSnapshot(player: InternalRoomPlayer): RoomPlayerSnapshot {
  return {
    id: player.id,
    name: player.name,
    slotIndex: player.slotIndex,
    color: player.color,
    x: player.state.x,
    y: player.state.y,
    rot: player.state.rot,
    vx: player.state.vx,
    vy: player.state.vy,
    weaponId: player.state.weaponId,
    hp: player.state.hp,
    alive: player.state.alive,
    turboActive: player.state.turboActive,
    blackTurboActive: player.state.blackTurboActive,
    bluePlayerActive: player.state.bluePlayerActive,
    shipVisualState: player.state.shipVisualState,
    connected: player.connected,
    seq: player.lastSeq,
    updatedAt: player.updatedAt,
  };
}

function sendJson(socket: WebSocket | null, payload: unknown): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify(payload));
  } catch {
    // Ignore transient closed-socket send errors
  }
}

export class RoomManager {
  private readonly rooms = new Map<string, RoomRecord>();

  createRoom(options: {
    roomCode?: string;
    seed?: string;
    centralRegionTemplate?: CentralRegionTemplatePayload | null;
    destroyedBricks?: string[];
    extraBases?: SharedExtraBase[];
    colorCycleDirection?: 'to-red' | 'to-blue';
    colorCycleAnchorCount?: number;
    regionScales?: Record<string, number>;
    entropyState?: unknown;
  } = {}): RoomSummary {
    const requested = normalizeRoomCode(options.roomCode);
    const existingCodes = new Set(this.rooms.keys());
    const code = isValidRoomCode(requested) && !this.rooms.has(requested)
      ? requested
      : generateRoomCode(existingCodes);

    const seed =
      typeof options.seed === 'string' && options.seed.trim().length > 0
        ? options.seed.trim().slice(0, 64)
        : `T0-${code}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const destroyedBricks = new Set<string>();
    if (Array.isArray(options.destroyedBricks)) {
      for (const k of options.destroyedBricks) {
        mergeDestroyedBrickKey(destroyedBricks, k);
      }
    }

    const extraBases: SharedExtraBase[] = [];
    if (Array.isArray(options.extraBases)) {
      for (const b of options.extraBases) {
        mergeSharedExtraBase(extraBases, b);
      }
    }

    const regionScales = new Map<string, number>();
    if (options.regionScales && typeof options.regionScales === 'object') {
      mergeRegionScalesIntoMap(regionScales, options.regionScales);
    }
    const entropyState = sanitizeEntropyState(options.entropyState) ?? createInitialEntropyState();

    const now = Date.now();
    const record: RoomRecord = {
      code,
      seed,
      hostId: null,
      centralRegionTemplate: options.centralRegionTemplate
        && Array.isArray(options.centralRegionTemplate.obstacles)
        && options.centralRegionTemplate.obstacles.length > 0
        ? { obstacles: options.centralRegionTemplate.obstacles, enemies: [] }
        : null,
      destroyedBricks,
      damagedBricks: new Map(),
      shipWrecks: [],
      corpses: [],
      extraBases,
      enemies: new Map(),
      killedEnemyIds: new Set(),
      pickups: new Map(),
      exitTriangles: [],
      exoBatchSeq: 0,
      exoBatchSizes: new Map(),
      exoBatchAnchors: new Map(),
      exoBatchClaimers: new Map(),
      colorCycleDirection: options.colorCycleDirection === 'to-blue' ? 'to-blue' : 'to-red',
      colorCycleAnchorCount:
        Number.isFinite(options.colorCycleAnchorCount) && Number(options.colorCycleAnchorCount) >= 1
          ? Math.floor(Number(options.colorCycleAnchorCount))
          : 1,
      regionScales,
      entropyState,
      players: new Map(),
      snapshotTimer: null,
      lastSnapshotSentAt: 0,
      createdAt: now,
      lastActivityAt: now,
    };

    this.rooms.set(code, record);
    return this.toSummary(record);
  }

  getRoomSummary(rawCode: string): RoomSummary | null {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    this.pruneDisconnectedPlayers(room);
    return this.toSummary(room);
  }

  private toSummary(room: RoomRecord): RoomSummary {
    const activePlayers = Array.from(room.players.values())
      .filter((p) => p.connected)
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        slotIndex: p.slotIndex,
      }));
    return {
      code: room.code,
      seed: room.seed,
      playerCount: activePlayers.length,
      maxPlayers: MAX_ROOM_PLAYERS,
      hasTemplate: Boolean(room.centralRegionTemplate),
      players: activePlayers,
    };
  }

  private pruneDisconnectedPlayers(room: RoomRecord): void {
    const now = Date.now();
    for (const [id, player] of room.players.entries()) {
      if (!player.connected && player.disconnectedAt && now - player.disconnectedAt > RECONNECT_GRACE_MS) {
        room.players.delete(id);
      }
    }
    if (room.hostId && !room.players.has(room.hostId)) {
      const nextHost = Array.from(room.players.values()).find((p) => p.connected);
      room.hostId = nextHost ? nextHost.id : null;
    }
  }

  private findFreeSlot(room: RoomRecord): number {
    const used = new Set(Array.from(room.players.values()).map((p) => p.slotIndex));
    for (let slot = 0; slot < MAX_ROOM_PLAYERS; slot += 1) {
      if (!used.has(slot)) return slot;
    }
    return room.players.size;
  }

  private ensureSnapshotLoop(room: RoomRecord): void {
    if (room.snapshotTimer) return;
    room.snapshotTimer = setInterval(() => {
      this.pruneDisconnectedPlayers(room);
      const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
      if (connectedPlayers.length === 0) {
        if (room.snapshotTimer) {
          clearInterval(room.snapshotTimer);
          room.snapshotTimer = null;
        }
        return;
      }
      const now = Date.now();
      // El reenvío instantáneo en player:state maneja la cadencia real; este loop solo actúa como heartbeat
      if (room.lastSnapshotSentAt > 0 && now - room.lastSnapshotSentAt < 250) {
        return;
      }
      room.lastSnapshotSentAt = now;
      const snapshotPayload = {
        type: 'room:snapshot',
        roomCode: room.code,
        serverTime: now,
        players: connectedPlayers.map(serializePlayerSnapshot),
      };
      for (const player of connectedPlayers) {
        sendJson(player.socket, snapshotPayload);
      }
    }, SNAPSHOT_INTERVAL_MS);
  }

  private broadcastToRoom(room: RoomRecord, payload: unknown, excludePlayerId?: string): void {
    for (const player of room.players.values()) {
      if (!player.connected) continue;
      if (excludePlayerId && player.id === excludePlayerId) continue;
      sendJson(player.socket, payload);
    }
  }

  private recordRoomCorpse(
    room: RoomRecord,
    enemyId: string,
    enemyType: string,
    x: number,
    y: number,
    impactAngle: number,
  ): void {
    if (!CORPSE_ENEMY_TYPES.has(enemyType)) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (room.corpses.some((c) => c.id === enemyId)) return;
    if (room.corpses.length >= MAX_ROOM_CORPSES) {
      room.corpses.shift();
    }
    room.corpses.push({
      id: enemyId,
      enemyType,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      impactAngle: Number.isFinite(impactAngle) ? Math.round(impactAngle * 1000) / 1000 : 0,
      createdAt: Date.now(),
    });
  }

  private serializeActiveBlackTurbos(room: RoomRecord): ActiveBlackTurboRecord[] {
    const active: ActiveBlackTurboRecord[] = [];
    for (const p of room.players.values()) {
      if (!p.connected || !p.state.alive || p.state.hp <= 0 || !p.state.blackTurboActive) continue;
      active.push({
        playerId: p.id,
        name: p.name,
        color: p.color,
        x: p.state.x,
        y: p.state.y,
      });
    }
    return active;
  }

  private reconcileRoomExoState(
    room: RoomRecord,
    reason: string,
    cancelledPlayerId?: string,
    forceBroadcast = false,
  ): void {
    let changed = false;
    if (cancelledPlayerId) {
      for (const claimers of room.exoBatchClaimers.values()) {
        if (claimers.delete(cancelledPlayerId)) {
          changed = true;
        }
      }
    }

    const aliveEligible = Array.from(room.players.values()).filter(
      (p) => p.connected && p.state.alive && p.state.hp > 0 && !p.state.blackTurboActive,
    ).length;
    const targetMaxUnclaimed = Math.max(0, aliveEligible);

    if (room.exitTriangles.length > targetMaxUnclaimed) {
      room.exitTriangles = room.exitTriangles.slice(0, targetMaxUnclaimed);
      changed = true;
    }

    if (changed || forceBroadcast) {
      this.broadcastToRoom(room, {
        type: 'exo:updated',
        roomCode: room.code,
        reason,
        cancelledPlayerId: cancelledPlayerId || null,
        exitTriangles: room.exitTriangles,
        activeBlackTurbos: this.serializeActiveBlackTurbos(room),
      });
    }
  }

  joinPlayer(
    socket: WebSocket,
    params: {
      roomCode?: unknown;
      playerId?: unknown;
      name?: unknown;
      create?: boolean;
      seed?: string;
      centralRegionTemplate?: CentralRegionTemplatePayload | null;
      destroyedBricks?: string[];
      extraBases?: SharedExtraBase[];
      colorCycleDirection?: 'to-red' | 'to-blue';
      colorCycleAnchorCount?: number;
      regionScales?: Record<string, number>;
      entropyState?: unknown;
    },
  ): { room: RoomRecord; player: InternalRoomPlayer } | { error: string; code: string } {
    let code = normalizeRoomCode(params.roomCode);
    let room = isValidRoomCode(code) ? this.rooms.get(code) : undefined;

    if (!room) {
      if (params.create) {
        const created = this.createRoom({
          roomCode: code || undefined,
          seed: params.seed,
          centralRegionTemplate: params.centralRegionTemplate,
          destroyedBricks: params.destroyedBricks,
          extraBases: params.extraBases,
          colorCycleDirection: params.colorCycleDirection,
          colorCycleAnchorCount: params.colorCycleAnchorCount,
          regionScales: params.regionScales,
          entropyState: params.entropyState,
        });
        code = created.code;
        room = this.rooms.get(code);
      } else {
        return { error: 'La sala solicitada no existe o ya cerró.', code: 'ROOM_NOT_FOUND' };
      }
    }

    if (!room) {
      return { error: 'No se pudo abrir la sala.', code: 'ROOM_NOT_FOUND' };
    }

    this.pruneDisconnectedPlayers(room);
    room.lastActivityAt = Date.now();

    const requestedId =
      typeof params.playerId === 'string' && /^[A-Za-z0-9_-]{4,40}$/.test(params.playerId)
        ? params.playerId
        : `p_${crypto.randomBytes(6).toString('hex')}`;

    let player = room.players.get(requestedId);
    if (!player) {
      const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
      if (connectedCount >= MAX_ROOM_PLAYERS || room.players.size >= MAX_ROOM_PLAYERS) {
        return { error: `La sala ${room.code} ya alcanzó el máximo de ${MAX_ROOM_PLAYERS} pilotos.`, code: 'ROOM_FULL' };
      }
      const slotIndex = this.findFreeSlot(room);
      const color = getSquadPlayerColor(slotIndex);
      const name = sanitizePlayerName(params.name, requestedId.slice(-4));
      player = {
        id: requestedId,
        name,
        slotIndex,
        color,
        lastSeq: 0,
        updatedAt: Date.now(),
        state: createInitialPlayerState(),
        socket,
        connected: true,
        disconnectedAt: null,
      };
      room.players.set(requestedId, player);
    } else {
      if (player.socket && player.socket !== socket && player.socket.readyState === WebSocket.OPEN) {
        try {
          player.socket.close(4001, 'Reemplazado por nueva conexión');
        } catch {
          // Ignore close failure
        }
      }
      player.socket = socket;
      player.connected = true;
      player.disconnectedAt = null;
      player.name = sanitizePlayerName(params.name, requestedId.slice(-4));
    }

    if (!room.hostId || !room.players.has(room.hostId)) {
      room.hostId = player.id;
    }

    if (
      !room.centralRegionTemplate &&
      params.centralRegionTemplate &&
      Array.isArray(params.centralRegionTemplate.obstacles) &&
      params.centralRegionTemplate.obstacles.length > 0
    ) {
      room.centralRegionTemplate = {
        obstacles: params.centralRegionTemplate.obstacles,
        enemies: [],
      };
    }

    this.ensureSnapshotLoop(room);

    sendJson(socket, {
      type: 'room:welcome',
      roomCode: room.code,
      seed: room.seed,
      playerId: player.id,
      name: player.name,
      slotIndex: player.slotIndex,
      color: player.color,
      hostId: room.hostId,
      centralRegionTemplate: room.centralRegionTemplate,
      destroyedBricks: Array.from(room.destroyedBricks),
      damagedBricks: Object.fromEntries(room.damagedBricks),
      shipWrecks: room.shipWrecks,
      corpses: room.corpses,
      extraBases: room.extraBases,
      enemies: Array.from(room.enemies.values()).map(compactEnemySnapshotForWire),
      killedEnemyIds: Array.from(room.killedEnemyIds),
      pickups: Array.from(room.pickups.values()),
      exitTriangles: room.exitTriangles,
      activeBlackTurbos: this.serializeActiveBlackTurbos(room),
      exoBatchAnchors: Array.from(room.exoBatchAnchors.values()).slice(-6),
      colorCycleDirection: room.colorCycleDirection,
      colorCycleAnchorCount: room.colorCycleAnchorCount,
      regionScales: Object.fromEntries(room.regionScales),
      entropyState: room.entropyState,
      serverTime: Date.now(),
      players: Array.from(room.players.values())
        .filter((p) => p.connected)
        .map(serializePlayerSnapshot),
    });

    this.broadcastToRoom(
      room,
      {
        type: 'room:presence',
        action: 'joined',
        roomCode: room.code,
        hostId: room.hostId,
        player: serializePlayerSnapshot(player),
        players: Array.from(room.players.values())
          .filter((p) => p.connected)
          .map(serializePlayerSnapshot),
      },
      player.id,
    );

    return { room, player };
  }

  handleMessage(roomCode: string, playerId: string, rawMsg: unknown): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const player = room.players.get(playerId);
    if (!player || !player.connected) return;
    if (!rawMsg || typeof rawMsg !== 'object') return;

    const msg = rawMsg as Record<string, unknown>;
    room.lastActivityAt = Date.now();

    switch (msg.type) {
      case 'player:state': {
        const sanitized = sanitizePlayerStateInput(msg);
        if (!sanitized) return;
        if (sanitized.seq > 0 && sanitized.seq <= player.lastSeq) {
          return;
        }
        const wasAlive = Boolean(player.state.alive && player.state.hp > 0);
        const nowDead = !sanitized.alive || sanitized.hp <= 0;
        const wreckState: SanitizedPlayerState = wasAlive && nowDead
          ? {
              ...sanitized,
              bluePlayerActive: Boolean(sanitized.bluePlayerActive || player.state.bluePlayerActive),
              blackTurboActive: Boolean(sanitized.blackTurboActive || player.state.blackTurboActive),
              turboActive: Boolean(sanitized.turboActive || player.state.turboActive),
            }
          : sanitized;
        const wasBlackTurbo = Boolean(player.state.blackTurboActive);
        const nowSnap = Date.now();
        player.lastSeq = Math.max(player.lastSeq, sanitized.seq);
        player.updatedAt = nowSnap;
        // Dead players can never keep active Black Turbo or Turbo state stuck on the server
        player.state = nowDead
          ? {
              ...sanitized,
              blackTurboActive: false,
              turboActive: false,
            }
          : sanitized;

        // Reenvío inmediato al resto de la sala para eliminar latencia y tirones del timer
        const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
        if (connectedPlayers.length > 1) {
          room.lastSnapshotSentAt = nowSnap;
          const instantSnapshot = {
            type: 'room:snapshot',
            roomCode: room.code,
            serverTime: nowSnap,
            players: connectedPlayers.map(serializePlayerSnapshot),
          };
          for (const other of connectedPlayers) {
            if (other.id !== player.id) {
              sendJson(other.socket, instantSnapshot);
            }
          }
        }

        if (wasAlive && nowDead) {
          const wreck = createShipWreckRecord(wreckState, player.color);
          if (room.shipWrecks.length >= 200) {
            room.shipWrecks.shift();
          }
          room.shipWrecks.push(wreck);
          this.broadcastToRoom(
            room,
            {
              ...wreck,
              wreckType: wreck.type,
              type: 'player:destroyed',
              playerId: player.id,
            },
            player.id,
          );
          this.reconcileRoomExoState(room, 'player_died', player.id, wasBlackTurbo || wreckState.blackTurboActive);
        }
        break;
      }

      case 'fx:muzzle': {
        const weaponType = typeof msg.weaponType === 'string' ? msg.weaponType.slice(0, 24) : 'rifle';
        const x = Number(msg.x);
        const y = Number(msg.y);
        const angle = Number(msg.angle);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(angle)) return;
        this.broadcastToRoom(
          room,
          {
            type: 'fx:muzzle',
            playerId: player.id,
            weaponType,
            x,
            y,
            angle,
            muzzleX: Number.isFinite(Number(msg.muzzleX)) ? Number(msg.muzzleX) : x,
            muzzleY: Number.isFinite(Number(msg.muzzleY)) ? Number(msg.muzzleY) : y,
            speed: Number.isFinite(Number(msg.speed)) ? Math.max(1, Math.min(80, Number(msg.speed))) : 15,
            maxDistance: Number.isFinite(Number(msg.maxDistance)) ? Math.max(20, Math.min(3000, Number(msg.maxDistance))) : 600,
            explosionRadius: Number.isFinite(Number(msg.explosionRadius)) ? Math.max(0, Math.min(300, Number(msg.explosionRadius))) : undefined,
            fromBaseDefense: Boolean(msg.fromBaseDefense),
            color: typeof msg.color === 'string' ? msg.color.slice(0, 24) : '#00ffff',
            pellets: Array.isArray(msg.pellets)
              ? msg.pellets.slice(0, 12).filter((a) => Number.isFinite(Number(a))).map(Number)
              : undefined,
            visualEndX: Number.isFinite(Number(msg.visualEndX)) ? Number(msg.visualEndX) : undefined,
            visualEndY: Number.isFinite(Number(msg.visualEndY)) ? Number(msg.visualEndY) : undefined,
          },
          player.id,
        );
        break;
      }

      case 'brick:damage': {
        const updated = mergeDamagedBrickState(
          room.damagedBricks,
          room.destroyedBricks,
          msg.brickKey,
          msg.health,
        );
        if (!updated) return;
        const hitX = Number.isFinite(Number(msg.hitX)) ? Math.round(Number(msg.hitX) * 10) / 10 : undefined;
        const hitY = Number.isFinite(Number(msg.hitY)) ? Math.round(Number(msg.hitY) * 10) / 10 : undefined;
        this.broadcastToRoom(
          room,
          {
            type: 'brick:damaged',
            playerId: player.id,
            brickKey: updated.brickKey,
            health: updated.health,
            hitX,
            hitY,
          },
          player.id,
        );
        break;
      }

      case 'brick:destroy': {
        const acceptedKey = mergeDestroyedBrickKey(room.destroyedBricks, msg.brickKey);
        if (!acceptedKey) return;
        room.damagedBricks.delete(acceptedKey);
        this.broadcastToRoom(
          room,
          {
            type: 'brick:destroyed',
            playerId: player.id,
            brickKey: acceptedKey,
          },
          player.id,
        );
        break;
      }

      case 'base:create': {
        const merged = mergeSharedExtraBase(room.extraBases, msg);
        if (!merged) return;
        if (msg.colorCycleDirection === 'to-blue' || msg.colorCycleDirection === 'to-red') {
          room.colorCycleDirection = msg.colorCycleDirection;
        }
        if (Number.isFinite(Number(msg.colorCycleAnchorCount))) {
          room.colorCycleAnchorCount = Math.max(room.colorCycleAnchorCount, Math.floor(Number(msg.colorCycleAnchorCount)));
        } else {
          room.colorCycleAnchorCount += 1;
        }
        const addedScales = mergeRegionScalesIntoMap(room.regionScales, msg.regionScales);
        const nextEntropy = sanitizeEntropyState(msg.entropyState);
        if (nextEntropy) {
          room.entropyState = nextEntropy;
        }
        this.broadcastToRoom(
          room,
          {
            type: 'base:created',
            playerId: player.id,
            x: merged.x,
            y: merged.y,
            defenseLevel: merged.defenseLevel ?? 0,
            colorCycleDirection: room.colorCycleDirection,
            colorCycleAnchorCount: room.colorCycleAnchorCount,
            entropyState: nextEntropy ?? room.entropyState,
            regionScales: addedScales.length > 0 ? Object.fromEntries(addedScales) : undefined,
          },
          player.id,
        );
        break;
      }

      case 'region:scales': {
        const added = mergeRegionScalesIntoMap(room.regionScales, msg.scales);
        if (msg.scales && typeof msg.scales === 'object' && !Array.isArray(msg.scales)) {
          const authoritative: Record<string, number> = {};
          for (const [k, raw] of Object.entries(msg.scales as Record<string, unknown>)) {
            const sealed = room.regionScales.get(k);
            const submitted = Number(raw);
            if (sealed !== undefined && Number.isFinite(submitted) && Math.abs(sealed - submitted) > 0.001) {
              authoritative[k] = sealed;
            }
          }
          if (
            Object.keys(authoritative).length > 0 &&
            player.socket &&
            player.socket.readyState === WebSocket.OPEN
          ) {
            player.socket.send(
              JSON.stringify({
                type: 'region:scales',
                playerId: 'server',
                scales: authoritative,
              }),
            );
          }
        }
        if (added.length === 0) return;
        this.broadcastToRoom(
          room,
          {
            type: 'region:scales',
            playerId: player.id,
            scales: Object.fromEntries(added),
          },
          player.id,
        );
        break;
      }

      case 'entropy:update': {
        const nextEntropy = sanitizeEntropyState(msg.entropyState);
        if (!nextEntropy) return;
        room.entropyState = nextEntropy;
        const added = mergeRegionScalesIntoMap(room.regionScales, msg.scales);
        this.broadcastToRoom(
          room,
          {
            type: 'entropy:updated',
            playerId: player.id,
            entropyState: nextEntropy,
            scales: added.length > 0 ? Object.fromEntries(added) : undefined,
          },
          player.id,
        );
        break;
      }

      case 'room:template': {
        if (
          !room.centralRegionTemplate &&
          msg.centralRegionTemplate &&
          typeof msg.centralRegionTemplate === 'object'
        ) {
          const tpl = msg.centralRegionTemplate as Record<string, unknown>;
          if (Array.isArray(tpl.obstacles) && tpl.obstacles.length > 0) {
            room.centralRegionTemplate = {
              obstacles: tpl.obstacles as Array<Record<string, unknown>>,
              enemies: [],
            };
          }
        }
        break;
      }

      case 'enemies:sync': {
        if (player.id !== room.hostId) return;
        const mode = msg.mode === 'delta' ? 'delta' : 'full';
        const enemyServerTime = Date.now();
        if (mode === 'delta') {
          const delta = mergeEnemyDeltaList(
            room.enemies,
            msg.enemies,
            msg.removedIds,
            room.killedEnemyIds,
          );
          if (delta.updated.length > 0 || delta.removedIds.length > 0) {
            this.broadcastToRoom(
              room,
              {
                type: 'enemies:delta',
                serverTime: enemyServerTime,
                enemies: delta.updated.map(compactEnemySnapshotForWire),
                removedIds: delta.removedIds,
              },
              player.id,
            );
          }
          for (const dead of delta.autoKilled) {
            if (room.killedEnemyIds.has(dead.id)) continue;
            room.killedEnemyIds.add(dead.id);
            this.recordRoomCorpse(room, dead.id, dead.type, dead.x, dead.y, 0);
            this.broadcastToRoom(room, {
              type: 'enemy:killed',
              enemyId: dead.id,
              enemyType: dead.type,
              killerId: player.id,
              fromNonPlayer: true,
              impactAngle: 0,
              x: dead.x,
              y: dead.y,
            });
          }
        } else {
          const autoKilled: typeof room.enemies extends Map<string, infer V> ? V[] : never = [];
          room.enemies = sanitizeEnemySyncList(msg.enemies, room.killedEnemyIds, room.enemies, 720, autoKilled);
          this.broadcastToRoom(
            room,
            {
              type: 'enemies:full',
              serverTime: enemyServerTime,
              enemies: Array.from(room.enemies.values()).map(compactEnemySnapshotForWire),
            },
            player.id,
          );
          for (const dead of autoKilled) {
            if (room.killedEnemyIds.has(dead.id)) continue;
            room.killedEnemyIds.add(dead.id);
            this.recordRoomCorpse(room, dead.id, dead.type, dead.x, dead.y, 0);
            this.broadcastToRoom(room, {
              type: 'enemy:killed',
              enemyId: dead.id,
              enemyType: dead.type,
              killerId: player.id,
              fromNonPlayer: true,
              impactAngle: 0,
              x: dead.x,
              y: dead.y,
            });
          }
        }
        break;
      }

      case 'enemy:hit': {
        const result = applyServerEnemyDamage(room.enemies, room.killedEnemyIds, {
          enemyId: msg.enemyId,
          amount: msg.amount,
          fatal: msg.fatal,
          type: msg.enemyType,
          x: msg.x,
          y: msg.y,
          hitsRequired: msg.hitsRequired,
        });
        if (result.action === 'ignored') return;
        const impactAngle = Number.isFinite(Number(msg.impactAngle)) ? Number(msg.impactAngle) : 0;
        const handledLocallyByHost = Boolean(msg.handledOnHost && player.id === room.hostId);

        if (result.action === 'killed') {
          if (result.enemyType) {
            this.recordRoomCorpse(room, result.enemyId, result.enemyType, result.x, result.y, impactAngle);
          }
          this.broadcastToRoom(
            room,
            {
              type: 'enemy:killed',
              enemyId: result.enemyId,
              enemyType: result.enemyType,
              killerId: player.id,
              fromNonPlayer: Boolean(msg.fromNonPlayer),
              impactAngle,
              x: result.x,
              y: result.y,
            },
            handledLocallyByHost ? player.id : undefined,
          );
        } else {
          this.broadcastToRoom(
            room,
            {
              type: 'enemy:damaged',
              enemyId: result.enemyId,
              hitsTaken: result.hitsTaken,
              hitsRequired: result.hitsRequired,
              shooterId: player.id,
              impactAngle,
            },
            handledLocallyByHost ? player.id : undefined,
          );
        }
        break;
      }

      case 'fx:acid': {
        if (player.id !== room.hostId) return;
        if (!Array.isArray(msg.volley) || msg.volley.length === 0) return;
        const cleanVolley = msg.volley.slice(0, 10).map((raw) => {
          const item = raw as Record<string, unknown>;
          return {
            x: Number(item.x),
            y: Number(item.y),
            vx: Number(item.vx),
            vy: Number(item.vy),
            life: Number(item.life || 1.2),
            radius: Number(item.radius || 5),
            damage: Number(item.damage || 6),
          };
        }).filter((v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.vx) && Number.isFinite(v.vy));
        if (cleanVolley.length === 0) return;
        this.broadcastToRoom(
          room,
          {
            type: 'fx:acid',
            playerId: player.id,
            volley: cleanVolley,
          },
          player.id,
        );
        break;
      }

      case 'pickup:spawn': {
        if (player.id !== room.hostId) return;
        const cleanPickup = sanitizePickupSpawn(msg);
        if (!cleanPickup || room.pickups.has(cleanPickup.id)) return;
        if (room.pickups.size >= 200) {
          const oldestKey = room.pickups.keys().next().value;
          if (oldestKey !== undefined) room.pickups.delete(oldestKey);
        }
        room.pickups.set(cleanPickup.id, cleanPickup);
        this.broadcastToRoom(
          room,
          {
            type: 'pickup:spawned',
            ...cleanPickup,
          },
          player.id,
        );
        break;
      }

      case 'pickup:collect': {
        const pickupId = normalizeEnemyId(msg.pickupId);
        if (!pickupId) return;
        const existing = room.pickups.get(pickupId);
        if (!existing) return;
        room.pickups.delete(pickupId);
        this.broadcastToRoom(room, {
          type: 'pickup:collected',
          pickupId,
          collectorId: player.id,
          ammo: existing.ammo,
        });
        break;
      }

      case 'exo:spawn': {
        // Cualquier jugador conectado puede disparar el evento, sin duplicación si ya hay exonaves activas
        if (room.exitTriangles.length > 0) return;
        const spawnInput = sanitizeExoSpawnInput(msg);
        if (!spawnInput) return;
        const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
        const squadSize = Math.max(1, Math.min(MAX_ROOM_PLAYERS, connectedCount));
        room.exoBatchSeq += 1;
        const batchId = `${room.exoBatchSeq}_${Date.now()}`;
        const positions = buildExoShipSquadPositions(
          spawnInput.x,
          spawnInput.y,
          spawnInput.angle,
          squadSize,
          46,
        );
        room.exoBatchSizes.set(batchId, squadSize);
        room.exoBatchClaimers.set(batchId, new Set());
        if (room.exoBatchSizes.size > 24) {
          const oldestBatch = room.exoBatchSizes.keys().next().value;
          if (oldestBatch !== undefined) {
            room.exoBatchSizes.delete(oldestBatch);
            room.exoBatchClaimers.delete(oldestBatch);
            room.exoBatchAnchors.delete(oldestBatch);
          }
        }
        room.exitTriangles = positions.map((pos, idx) => ({
          id: `exo_${batchId}_${idx}`,
          batchId,
          slotIndex: idx,
          x: pos.x,
          y: pos.y,
          angle: pos.angle,
        }));
        this.broadcastToRoom(room, {
          type: 'exo:spawned',
          roomCode: room.code,
          batchId,
          triggeredBy: player.id,
          playerCount: squadSize,
          exitTriangles: room.exitTriangles,
          activeBlackTurbos: this.serializeActiveBlackTurbos(room),
        });
        break;
      }

      case 'exo:claim': {
        if (!player.state.alive || player.state.hp <= 0) return;
        const shipId = normalizeEnemyId(msg.id);
        if (!shipId) return;
        const idx = room.exitTriangles.findIndex((s) => s.id === shipId);
        if (idx === -1) return;
        const [claimed] = room.exitTriangles.splice(idx, 1);
        player.state.blackTurboActive = true;
        const batchId = claimed.batchId;
        let fortressTarget: ExoFortressTarget | null = null;
        if (batchId) {
          let claimers = room.exoBatchClaimers.get(batchId);
          if (!claimers) {
            claimers = new Set();
            room.exoBatchClaimers.set(batchId, claimers);
          }
          claimers.add(player.id);
          const anchor = room.exoBatchAnchors.get(batchId);
          if (anchor) {
            let slotIdx = anchor.assignedByPlayerId[player.id];
            if (slotIdx === undefined) {
              const usedSlots = new Set(Object.values(anchor.assignedByPlayerId));
              slotIdx = anchor.slots.find((s) => !usedSlots.has(s.slotIndex))?.slotIndex ?? (anchor.slots.length - 1);
              anchor.assignedByPlayerId[player.id] = slotIdx;
            }
            const slot = anchor.slots[slotIdx] || anchor.slots[anchor.slots.length - 1];
            if (slot) {
              fortressTarget = {
                batchId,
                slotIndex: slot.slotIndex,
                x: slot.x,
                y: slot.y,
                angle: slot.angle,
                anchorX: anchor.anchorX,
                anchorY: anchor.anchorY,
              };
            }
          }
        }
        this.broadcastToRoom(room, {
          type: 'exo:claimed',
          roomCode: room.code,
          id: claimed.id,
          batchId: batchId || null,
          claimerId: player.id,
          claimerName: player.name,
          claimerColor: player.color,
          angle: claimed.angle,
          fortressTarget,
          remainingCount: room.exitTriangles.length,
          exitTriangles: room.exitTriangles,
          activeBlackTurbos: this.serializeActiveBlackTurbos(room),
        });
        break;
      }

      case 'exo:anchor': {
        if (!player.state.alive || player.state.hp <= 0) return;
        const rawBatchId = typeof msg.batchId === 'string' ? normalizeEnemyId(msg.batchId) : null;
        const spawnInput = sanitizeExoSpawnInput(msg);
        if (!rawBatchId || !spawnInput) return;

        let anchor = room.exoBatchAnchors.get(rawBatchId);
        if (!anchor) {
          const claimers = room.exoBatchClaimers.get(rawBatchId);
          const knownSize = room.exoBatchSizes.get(rawBatchId) || (claimers ? claimers.size : 1);
          const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
          const squadSize = Math.max(knownSize, claimers ? claimers.size : 0, Math.min(MAX_ROOM_PLAYERS, connectedCount), 1);
          const slots = buildExoShipFortressSlots(
            spawnInput.x,
            spawnInput.y,
            spawnInput.angle,
            squadSize,
            68,
          );
          const assignedByPlayerId: Record<string, number> = { [player.id]: 0 };
          let nextSlot = 1;
          if (claimers) {
            for (const cid of claimers) {
              if (cid === player.id) continue;
              assignedByPlayerId[cid] = Math.min(nextSlot, slots.length - 1);
              nextSlot += 1;
            }
          }
          anchor = {
            batchId: rawBatchId,
            leaderId: player.id,
            anchorX: spawnInput.x,
            anchorY: spawnInput.y,
            angle: spawnInput.angle,
            squadSize,
            slots,
            assignedByPlayerId,
            createdAt: Date.now(),
          };
          room.exoBatchAnchors.set(rawBatchId, anchor);
          if (room.exoBatchAnchors.size > 24) {
            const oldestKey = room.exoBatchAnchors.keys().next().value;
            if (oldestKey !== undefined) room.exoBatchAnchors.delete(oldestKey);
          }
        } else if (anchor.assignedByPlayerId[player.id] === undefined) {
          const usedSlots = new Set(Object.values(anchor.assignedByPlayerId));
          const freeSlot = anchor.slots.find((s) => !usedSlots.has(s.slotIndex))?.slotIndex ?? (anchor.slots.length - 1);
          anchor.assignedByPlayerId[player.id] = freeSlot;
        }

        this.broadcastToRoom(room, {
          type: 'exo:anchored',
          roomCode: room.code,
          batchId: anchor.batchId,
          leaderId: anchor.leaderId,
          anchorX: anchor.anchorX,
          anchorY: anchor.anchorY,
          angle: anchor.angle,
          slots: anchor.slots,
          assignedByPlayerId: anchor.assignedByPlayerId,
        });
        break;
      }

      default:
        break;
    }
  }

  disconnectPlayer(roomCode: string, playerId: string, socket: WebSocket, permanent = false): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const player = room.players.get(playerId);
    if (!player) return;
    if (!permanent && player.socket && player.socket !== socket) {
      return;
    }

    const wasBlackTurbo = Boolean(player.state.blackTurboActive);
    player.state.blackTurboActive = false;
    player.state.turboActive = false;

    if (permanent) {
      room.players.delete(playerId);
    } else {
      player.connected = false;
      player.socket = null;
      player.disconnectedAt = Date.now();
    }

    if (room.hostId === playerId) {
      const nextHost = Array.from(room.players.values()).find((p) => p.connected);
      room.hostId = nextHost ? nextHost.id : null;
    }

    const activePlayers = Array.from(room.players.values())
      .filter((p) => p.connected)
      .map(serializePlayerSnapshot);

    if (activePlayers.length === 0 && room.snapshotTimer) {
      clearInterval(room.snapshotTimer);
      room.snapshotTimer = null;
      room.exitTriangles = [];
    } else {
      this.broadcastToRoom(room, {
        type: 'room:presence',
        action: 'left',
        roomCode: room.code,
        hostId: room.hostId,
        playerId,
        players: activePlayers,
      });
      this.reconcileRoomExoState(room, permanent ? 'player_left' : 'player_disconnected', playerId, wasBlackTurbo);
    }
  }

  cleanupExpiredRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      this.pruneDisconnectedPlayers(room);
      const hasConnected = Array.from(room.players.values()).some((p) => p.connected);
      if (!hasConnected && now - room.lastActivityAt > IDLE_ROOM_TTL_MS) {
        if (room.snapshotTimer) {
          clearInterval(room.snapshotTimer);
          room.snapshotTimer = null;
        }
        this.rooms.delete(code);
      }
    }
  }

  disposeAll(): void {
    for (const room of this.rooms.values()) {
      if (room.snapshotTimer) {
        clearInterval(room.snapshotTimer);
        room.snapshotTimer = null;
      }
      for (const player of room.players.values()) {
        if (player.socket && player.socket.readyState === WebSocket.OPEN) {
          try {
            player.socket.close();
          } catch {
            // Ignore shutdown errors
          }
        }
      }
    }
    this.rooms.clear();
  }
}

export function attachRoomWebSocketServer(
  httpServer: http.Server,
  roomManager: RoomManager,
): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });

  const cleanupTimer = setInterval(() => {
    roomManager.cleanupExpiredRooms();
  }, 60_000);
  cleanupTimer.unref();

  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    if (reqUrl.pathname !== '/ws/room') {
      return;
    }

    const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
    if (allowedOrigins.length > 0 && !isOriginAllowed(req.headers.origin, allowedOrigins)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if ('setNoDelay' in socket && typeof socket.setNoDelay === 'function') {
      socket.setNoDelay(true);
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, reqUrl);
    });
  });

  wss.on('connection', (ws: WebSocket, reqUrl: URL) => {
    let joinedRoomCode: string | null = null;
    let joinedPlayerId: string | null = null;
    let explicitLeave = false;

    const completeJoin = (joinParams: Parameters<RoomManager['joinPlayer']>[1]) => {
      const result = roomManager.joinPlayer(ws, joinParams);
      if ('error' in result) {
        sendJson(ws, {
          type: 'room:error',
          code: result.code,
          error: result.error,
        });
        return;
      }
      joinedRoomCode = result.room.code;
      joinedPlayerId = result.player.id;
    };

    const queryRoom = reqUrl.searchParams.get('room');
    const autoJoin = reqUrl.searchParams.get('autoJoin') === '1';
    if (queryRoom && autoJoin) {
      completeJoin({
        roomCode: queryRoom,
        playerId: reqUrl.searchParams.get('playerId') || undefined,
        name: reqUrl.searchParams.get('name') || undefined,
        create: reqUrl.searchParams.get('create') === '1',
      });
    }

    ws.on('message', (data) => {
      let msg: unknown;
      try {
        msg = JSON.parse(typeof data === 'string' ? data : data.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      const record = msg as Record<string, unknown>;

      if (record.type === 'room:join') {
        completeJoin({
          roomCode: record.roomCode,
          playerId: record.playerId,
          name: record.name,
          create: Boolean(record.create),
          seed: typeof record.seed === 'string' ? record.seed : undefined,
          centralRegionTemplate:
            record.centralRegionTemplate && typeof record.centralRegionTemplate === 'object'
              ? (record.centralRegionTemplate as CentralRegionTemplatePayload)
              : null,
          destroyedBricks: Array.isArray(record.destroyedBricks)
            ? (record.destroyedBricks as string[])
            : undefined,
          extraBases: Array.isArray(record.extraBases)
            ? (record.extraBases as SharedExtraBase[])
            : undefined,
          colorCycleDirection:
            record.colorCycleDirection === 'to-blue' || record.colorCycleDirection === 'to-red'
              ? record.colorCycleDirection
              : undefined,
          colorCycleAnchorCount: Number.isFinite(Number(record.colorCycleAnchorCount))
            ? Number(record.colorCycleAnchorCount)
            : undefined,
          regionScales:
            record.regionScales && typeof record.regionScales === 'object'
              ? (record.regionScales as Record<string, number>)
              : undefined,
          entropyState:
            record.entropyState && typeof record.entropyState === 'object'
              ? (record.entropyState as Record<string, unknown>)
              : undefined,
        });
        return;
      }

      if (record.type === 'room:leave' && joinedRoomCode && joinedPlayerId) {
        explicitLeave = true;
        roomManager.disconnectPlayer(joinedRoomCode, joinedPlayerId, ws, true);
        joinedRoomCode = null;
        joinedPlayerId = null;
        return;
      }

      if (!joinedRoomCode || !joinedPlayerId) return;
      roomManager.handleMessage(joinedRoomCode, joinedPlayerId, record);
    });

    ws.on('close', () => {
      if (joinedRoomCode && joinedPlayerId) {
        roomManager.disconnectPlayer(joinedRoomCode, joinedPlayerId, ws, explicitLeave);
      }
    });

    ws.on('error', () => {
      if (joinedRoomCode && joinedPlayerId) {
        roomManager.disconnectPlayer(joinedRoomCode, joinedPlayerId, ws, explicitLeave);
      }
    });
  });

  wss.on('close', () => {
    clearInterval(cleanupTimer);
  });

  return wss;
}
