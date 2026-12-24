import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const mpCode = fs.readFileSync(path.resolve(process.cwd(), 'public/multiplayerClient.js'), 'utf8');
const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

function extractSlice(src: string, startMarker: string, endMarker: string): string {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `Missing marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `Missing end marker: ${endMarker}`);
  return src.slice(start, end);
}

test('Remote player WAN sync ignores duplicates, preserves TCP bursts, and never steps backward under jitter', () => {
  let fakeNow = 1000;
  const angleBlock = extractSlice(mpCode, 'function lerpAngleDeg(', 'const listeners = new Set();');
  const mapBlock = extractSlice(mpCode, 'function mapServerTimeToLocal(', 'function getSummary(');
  const sampleBlock = extractSlice(mpCode, 'const MAX_REMOTE_SAMPLES =', 'function syncRemotePlayersFromRoster(');
  const interpBlock = extractSlice(mpCode, 'function interpolateEntry(', 'function sendRaw(');

  const state = {
    serverClockOffsetMs: null as number | null,
  };
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Array,
    SNAPSHOT_INTERVAL_MS: 33,
    state,
    performance: { now: () => fakeNow },
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `
    ${angleBlock}
    ${mapBlock}
    ${sampleBlock}
    ${interpBlock}
    this.mapServerTimeToLocal = mapServerTimeToLocal;
    this.pushRemoteSample = pushRemoteSample;
    this.interpolateEntry = interpolateEntry;
    `,
    sandbox,
  );

  const mapTime = sandbox.mapServerTimeToLocal as (st: number, now: number, updateOffset?: boolean) => number;
  const push = sandbox.pushRemoteSample as (
    entry: Record<string, unknown>,
    x: number,
    y: number,
    rot: number,
    vx: number,
    vy: number,
    t: number,
    seq: number,
    updatedAt: number,
  ) => void;
  const interp = sandbox.interpolateEntry as (entry: Record<string, unknown>, nowMs: number) => {
    x: number;
    y: number;
    rot: number;
  };

  // Calibrate server offset once from packet serverTime (server clock = 50000 when local = 1000 => offset = -49000)
  const t0 = mapTime(50000, 1000, true);
  assert.equal(state.serverClockOffsetMs, -49000);
  assert.equal(t0, 1000);

  // An idle player whose updatedAt is 400ms old MUST NOT drag serverClockOffsetMs
  const idleSampleTime = mapTime(49600, 1000, false);
  assert.equal(idleSampleTime, 600);
  assert.equal(state.serverClockOffsetMs, -49000);

  // Simulate moving player arriving with TCP micro-bursts (server updatedAt spaced 33ms, client receives 3 packets within 1ms)
  const entry: Record<string, unknown> = {
    samples: [],
    emaIntervalMs: 33,
    jitterMs: 16,
    smoothDelayMs: 92,
    lastRenderTime: null,
    lastEvalNowMs: 1000,
  };

  const serverBase = 50000;
  for (let seq = 1; seq <= 3; seq++) {
    const serverUpdatedAt = serverBase + seq * 33;
    const mapped = mapTime(serverUpdatedAt, 1100 + seq, false);
    push(entry, seq * 10, 100, 0, 300, 0, mapped, seq, serverUpdatedAt);
  }
  assert.equal((entry.samples as unknown[]).length, 3, 'TCP micro-burst with distinct seq must keep all 3 samples');

  // Exact duplicate snapshot (same seq & updatedAt) must be ignored
  const dupMapped = mapTime(serverBase + 99, 1140, false);
  push(entry, 30, 100, 0, 300, 0, dupMapped, 3, serverBase + 99);
  assert.equal((entry.samples as unknown[]).length, 3, 'Duplicate (seq, updatedAt) must be ignored');

  // Out-of-order older seq must be ignored
  push(entry, 5, 100, 0, 300, 0, mapTime(serverBase + 33, 1145, false), 1, serverBase + 33);
  assert.equal((entry.samples as unknown[]).length, 3, 'Out-of-order seq must be ignored');

  // Feed additional samples with heavy WAN jitter spikes and verify strictly monotonic X movement (zero snap-backs)
  const arrivalSchedule = [
    { seq: 4, srv: 132, local: 1180 },
    { seq: 5, srv: 165, local: 1290 }, // sudden 110ms spike
    { seq: 6, srv: 198, local: 1291 }, // burst right after spike
    { seq: 7, srv: 231, local: 1292 },
    { seq: 8, srv: 264, local: 1350 },
    { seq: 9, srv: 297, local: 1383 },
    { seq: 10, srv: 330, local: 1416 },
  ];
  let schedIdx = 0;
  let prevX = -Infinity;
  for (let now = 1120; now <= 1460; now += 16) {
    fakeNow = now;
    while (schedIdx < arrivalSchedule.length && arrivalSchedule[schedIdx].local <= now) {
      const ev = arrivalSchedule[schedIdx++];
      const pktTime = mapTime(serverBase + ev.srv, now, true);
      push(entry, ev.seq * 10, 100, 0, 300, 0, pktTime, ev.seq, serverBase + ev.srv);
    }
    const pose = interp(entry, now);
    assert.ok(pose.x >= prevX - 1e-6, `Expected monotonic X at t=${now}, got ${pose.x} after ${prevX}`);
    prevX = pose.x;
  }
  assert.ok(prevX >= 80, `Expected remote player to progress smoothly near x=100, got ${prevX}`);
});

test('Shared enemy sync timeline moves monotonically under jitter and stops cleanly when vx=vy=0', () => {
  const timelineBlock = extractSlice(
    gameFunctionsCode,
    'const ENEMY_SYNC_MAX_SAMPLES =',
    'function updateEnemies(',
  );

  let fakeNow = 1000;
  const gameState = {
    enemies: [] as Array<Record<string, unknown>>,
    gameActive: true,
    playerLives: 10,
  };
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Array,
    Map,
    Set,
    gameState,
    _finalizedRemoteKillIds: new Set(),
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    performance: { now: () => fakeNow },
    moveEnemyVisualOnly: () => {},
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `
    ${timelineBlock}
    this.recordEnemySyncPacket = recordEnemySyncPacket;
    this.pushEnemySyncSample = pushEnemySyncSample;
    this.stepSyncedRemoteEnemies = stepSyncedRemoteEnemies;
    this.resetEnemySyncTimeline = resetEnemySyncTimeline;
    this._enemySyncTimeline = _enemySyncTimeline;
    `,
    sandbox,
  );

  const record = sandbox.recordEnemySyncPacket as (t: number) => void;
  const push = sandbox.pushEnemySyncSample as (
    enemy: Record<string, unknown>,
    x: number,
    y: number,
    vx: number,
    vy: number,
    t: number,
  ) => void;
  const step = sandbox.stepSyncedRemoteEnemies as (dtSec: number) => void;
  const reset = sandbox.resetEnemySyncTimeline as () => void;
  const timeline = sandbox._enemySyncTimeline as { lastPacketTime: number | null; lastRenderTime: number | null };

  const enemyA: Record<string, unknown> = { id: 're:1,1:0', x: 100, y: 200, vx: 300, vy: 0, _syncSamples: [] };
  const enemyB: Record<string, unknown> = { id: 're:1,1:1', x: 300, y: 200, vx: 300, vy: 0, _syncSamples: [] };
  gameState.enemies = [enemyA, enemyB];

  // Feed samples spaced 33ms in logical time, delivered with burst/jitter
  const packets = [
    { t: 1000, local: 1000, step: 0 },
    { t: 1033, local: 1033, step: 1 },
    { t: 1066, local: 1066, step: 2 },
    { t: 1099, local: 1180, step: 3 }, // jitter spike
    { t: 1132, local: 1181, step: 4 }, // TCP burst
    { t: 1165, local: 1182, step: 5 }, // TCP burst
    { t: 1198, local: 1215, step: 6 },
    { t: 1231, local: 1248, step: 7 },
    { t: 1264, local: 1281, step: 8 },
  ];

  let pIdx = 0;
  let prevAx = 100;
  for (let now = 1000; now <= 1360; now += 16) {
    fakeNow = now;
    while (pIdx < packets.length && packets[pIdx].local <= now) {
      const ev = packets[pIdx++];
      record(ev.t);
      push(enemyA, 100 + ev.step * 10, 200, 300, 0, ev.t);
      push(enemyB, 300 + ev.step * 10, 200, 300, 0, ev.t);
    }
    step(0.016);
    const curAx = enemyA.x as number;
    const curBx = enemyB.x as number;
    assert.ok(curAx >= prevAx - 1e-6, `Enemy A stepped backward at t=${now}: ${prevAx} -> ${curAx}`);
    // Both enemies share one timeline, so they must stay perfectly locked 200px apart
    assert.ok(Math.abs((curBx - curAx) - 200) < 1e-6, `Enemies drifted apart: dx=${curBx - curAx}`);
    prevAx = curAx;
  }

  // Stop packet (vx=0, vy=0): enemy must NOT extrapolate past stopped coordinate
  fakeNow = 1400;
  record(1400);
  push(enemyA, 180, 200, 0, 0, 1400);
  for (let now = 1416; now <= 1700; now += 16) {
    fakeNow = now;
    step(0.016);
  }
  assert.equal(Math.round(enemyA.x as number), 180);

  // resetEnemySyncTimeline clears state cleanly for room leave/rejoin
  reset();
  assert.equal(timeline.lastPacketTime, null);
  assert.equal(timeline.lastRenderTime, null);
});

test('applyRemoteEnemyKilled synthesizes corpse when pruned early by delta/full sync and never double-spawns', () => {
  const helperBlock = extractSlice(
    gameFunctionsCode,
    'function buildFallbackKilledEnemy(',
    'function applyRemoteAcidVolley(',
  );

  const deathCalls: Array<{ id: string; type: string; x: number; y: number; runHostSpawns: boolean; allowSpecialEvent: boolean }> = [];
  const finalized = new Set<string>();
  const gameState = {
    enemies: [] as Array<Record<string, unknown>>,
    currentEnemyCount: 0,
  };
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Array,
    Set,
    gameState,
    window: {
      gameState,
      MULTIPLAYER_CLIENT: {
        isHost: () => false,
        getLocalPlayerId: () => 'p_guest1',
      },
    },
    _finalizedRemoteKillIds: finalized,
    finalizeEnemyDeathEffects: (enemy: Record<string, unknown>, _angle: number, runHostSpawns: boolean, allowSpecialEvent = true) => {
      const id = String(enemy.id || '');
      if (id && finalized.has(id)) return;
      if (id) finalized.add(id);
      deathCalls.push({
        id,
        type: String(enemy.type),
        x: Number(enemy.x),
        y: Number(enemy.y),
        runHostSpawns,
        allowSpecialEvent,
      });
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `
    ${helperBlock}
    this.applyRemoteEnemyKilled = applyRemoteEnemyKilled;
    `,
    sandbox,
  );

  const applyKilled = sandbox.applyRemoteEnemyKilled as (msg: Record<string, unknown>) => void;

  // 1. Enemy already removed by enemies:delta before enemy:killed arrives -> corpse STILL spawns at exact coords
  applyKilled({
    enemyId: 'dyn_ab12_7_fuchsia',
    enemyType: 'fuchsia',
    killerId: 'p_host1',
    impactAngle: 0.7,
    x: 840,
    y: 920,
  });
  assert.equal(deathCalls.length, 1);
  assert.equal(deathCalls[0].type, 'fuchsia');
  assert.equal(deathCalls[0].x, 840);
  assert.equal(deathCalls[0].y, 920);
  assert.equal(deathCalls[0].runHostSpawns, false);
  assert.equal(deathCalls[0].allowSpecialEvent, false);

  // 2. Duplicate enemy:killed echo must NOT spawn a second corpse
  applyKilled({
    enemyId: 'dyn_ab12_7_fuchsia',
    enemyType: 'fuchsia',
    killerId: 'p_host1',
    impactAngle: 0.7,
    x: 840,
    y: 920,
  });
  assert.equal(deathCalls.length, 1);

  // 3. Normal kill when enemy is still alive in gameState.enemies removes it and spawns corpse once
  gameState.enemies.push({ id: 'dyn_ab12_8_blue', type: 'blue', x: 1000, y: 1100, radius: 45, deadClass: false });
  gameState.currentEnemyCount = 1;
  applyKilled({
    enemyId: 'dyn_ab12_8_blue',
    enemyType: 'blue',
    killerId: 'p_host1',
    impactAngle: 1.2,
    x: 1000,
    y: 1100,
  });
  assert.equal(gameState.enemies.length, 0);
  assert.equal(deathCalls.length, 2);
  assert.equal(deathCalls[1].id, 'dyn_ab12_8_blue');
  assert.equal(deathCalls[1].allowSpecialEvent, false);

  // 4. Local kill marked fromNonPlayer (turret/shockwave) must NOT trigger Special Event either
  applyKilled({
    enemyId: 'dyn_ab12_9_orange',
    enemyType: 'orange',
    killerId: 'p_guest1',
    fromNonPlayer: true,
    impactAngle: 0.2,
    x: 1050,
    y: 1150,
  });
  assert.equal(deathCalls.length, 3);
  assert.equal(deathCalls[2].allowSpecialEvent, false);
});

test('endGame clears blackTurboActive before maybeSendPlayerState and fireBaseTurretWeapon broadcasts fx:muzzle', () => {
  const endGameSlice = extractSlice(gameFunctionsCode, 'function endGame()', 'gameState.keys = {};');
  const clearIdx = endGameSlice.indexOf('gameState.blackTurboActive = false;');
  const sendIdx = endGameSlice.indexOf('maybeSendPlayerState(');
  assert.ok(clearIdx > 0, 'endGame must clear blackTurboActive');
  assert.ok(sendIdx > 0, 'endGame must call maybeSendPlayerState');
  assert.ok(clearIdx < sendIdx, 'endGame must clear blackTurboActive BEFORE sending final player state');

  const turretSlice = extractSlice(gameFunctionsCode, 'function fireBaseTurretWeapon(', 'function pulseNearestBaseTurretVisual(');
  assert.ok(turretSlice.includes('fromBaseDefense: true'), 'turret must broadcast fromBaseDefense: true');
  assert.ok(turretSlice.includes('sendMuzzleFx('), 'turret must call sendMuzzleFx for guests');
});

