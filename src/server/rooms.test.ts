import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createApiApp } from './app.ts';
import { attachRoomWebSocketServer, RoomManager } from './rooms.ts';
import { buildExoShipFortressSlots } from '../shared/roomRules.ts';

interface MessageQueue {
  next: (predicate?: (msg: Record<string, unknown>) => boolean, timeoutMs?: number) => Promise<Record<string, unknown>>;
}

function createMessageQueue(ws: WebSocket): MessageQueue {
  const buffer: Record<string, unknown>[] = [];
  const waiters: Array<{
    predicate: (msg: Record<string, unknown>) => boolean;
    resolve: (msg: Record<string, unknown>) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
    const idx = waiters.findIndex((w) => w.predicate(msg));
    if (idx !== -1) {
      const waiter = waiters.splice(idx, 1)[0];
      clearTimeout(waiter.timer);
      waiter.resolve(msg);
    } else {
      buffer.push(msg);
    }
  });

  return {
    next(predicate = () => true, timeoutMs = 4000) {
      const bufferedIdx = buffer.findIndex(predicate);
      if (bufferedIdx !== -1) {
        return Promise.resolve(buffer.splice(bufferedIdx, 1)[0]);
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const i = waiters.findIndex((w) => w.resolve === resolve);
          if (i !== -1) waiters.splice(i, 1);
          reject(new Error('Timeout esperando mensaje WS'));
        }, timeoutMs);
        waiters.push({ predicate, resolve, reject, timer });
      });
    },
  };
}

test('Co-op rooms support REST creation, 2-client WebSocket sync, monotonic seq, and idempotent deltas', async () => {
  const roomManager = new RoomManager();
  const app = createApiApp(roomManager);
  const server = http.createServer(app);
  attachRoomWebSocketServer(server, roomManager);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseHttp = `http://127.0.0.1:${address.port}`;
  const baseWs = `ws://127.0.0.1:${address.port}/ws/room`;

  const ws1 = new WebSocket(baseWs);
  const ws2 = new WebSocket(baseWs);

  try {
    const createRes = await fetch(`${baseHttp}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seed: 'T0-TEST-SEED' }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { room: { code: string; seed: string } };
    assert.equal(created.room.seed, 'T0-TEST-SEED');
    assert.match(created.room.code, /^[A-Z0-9]{4}$/);

    await Promise.all([
      new Promise<void>((resolve) => (ws1.readyState === WebSocket.OPEN ? resolve() : ws1.once('open', () => resolve()))),
      new Promise<void>((resolve) => (ws2.readyState === WebSocket.OPEN ? resolve() : ws2.once('open', () => resolve()))),
    ]);

    const q1 = createMessageQueue(ws1);
    const q2 = createMessageQueue(ws2);

    ws1.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Alfa', playerId: 'p_alfa' }));
    const welcome1 = await q1.next((m) => m.type === 'room:welcome');
    assert.equal(welcome1.seed, 'T0-TEST-SEED');
    assert.equal(welcome1.playerId, 'p_alfa');
    assert.equal(typeof welcome1.serverTime, 'number');

    ws2.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Bravo', playerId: 'p_bravo' }));
    const [welcome2, presence1] = await Promise.all([
      q2.next((m) => m.type === 'room:welcome'),
      q1.next((m) => m.type === 'room:presence' && m.action === 'joined'),
    ]);
    assert.equal(welcome2.seed, 'T0-TEST-SEED');
    assert.equal((welcome2.players as unknown[]).length, 2);
    assert.equal((presence1.players as unknown[]).length, 2);

    // State sync + seq monotonicity (out-of-order seq 3 after seq 5 should be ignored)
    ws1.send(JSON.stringify({ type: 'player:state', seq: 5, x: 1050, y: 920, rot: 45 }));
    ws1.send(JSON.stringify({ type: 'player:state', seq: 3, x: 9999, y: 9999, rot: 0 }));

    const snap2 = await q2.next(
      (m) =>
        m.type === 'room:snapshot' &&
        Array.isArray(m.players) &&
        m.players.some((p: unknown) => (p as { id: string; x: number }).id === 'p_alfa' && (p as { x: number }).x === 1050),
    );
    assert.equal(typeof snap2.serverTime, 'number');
    const alfa = (snap2.players as Array<{ id: string; x: number; seq: number; updatedAt: number }>).find((p) => p.id === 'p_alfa');
    assert.equal(alfa?.x, 1050);
    assert.equal(alfa?.seq, 5);
    assert.equal(typeof alfa?.updatedAt, 'number');

    // Idempotent brick destruction & base creation
    ws1.send(JSON.stringify({ type: 'brick:destroy', brickKey: '1,1:0:2' }));
    ws1.send(JSON.stringify({ type: 'brick:destroy', brickKey: '1,1:0:2' }));
    const brickMsg = await q2.next((m) => m.type === 'brick:destroyed');
    assert.equal(brickMsg.brickKey, '1,1:0:2');

    ws2.send(JSON.stringify({ type: 'base:create', x: 2500, y: 900, colorCycleDirection: 'to-blue' }));
    const baseMsg = await q1.next((m) => m.type === 'base:created');
    assert.equal(baseMsg.x, 2500);
    assert.equal(baseMsg.colorCycleDirection, 'to-blue');

    // Late lookup matches accumulated room deltas
    const lookupRes = await fetch(`${baseHttp}/api/rooms/${created.room.code}`);
    assert.equal(lookupRes.status, 200);
    const summary = (await lookupRes.json()) as { room: { playerCount: number } };
    assert.equal(summary.room.playerCount, 2);

    // Host syncs full room enemies; non-host sync is rejected; Guest receives immediate enemies:full
    ws1.send(
      JSON.stringify({
        type: 'enemies:sync',
        mode: 'full',
        enemies: [
          { id: 're:1,1:0', type: 'fuchsia', x: 750, y: 820, vx: 1.2, vy: -0.4, hitsTaken: 0, hitsRequired: 25, active: true },
          { id: 're:1,1:1', type: 'orange', x: 640, y: 690, vx: 0, vy: 0, hitsTaken: 0, hitsRequired: 1, active: true },
        ],
      }),
    );
    ws2.send(
      JSON.stringify({
        type: 'enemies:sync',
        mode: 'full',
        enemies: [{ id: 'fake:9,9:0', type: 'green', x: 1, y: 1, vx: 0, vy: 0, hitsTaken: 0 }],
      }),
    );

    const enemyFull = await q2.next((m) => m.type === 'enemies:full');
    assert.equal(typeof enemyFull.serverTime, 'number');
    const syncedEnemies = enemyFull.enemies as Array<{ id: string }>;
    assert.equal(syncedEnemies.some((e) => e.id === 're:1,1:0'), true);
    assert.equal(syncedEnemies.some((e) => e.id === 'fake:9,9:0'), false);

    // Host sends compact movement delta -> Guest receives immediate enemies:delta
    ws1.send(
      JSON.stringify({
        type: 'enemies:sync',
        mode: 'delta',
        enemies: [
          { id: 're:1,1:0', type: 'fuchsia', x: 765, y: 825, vx: 2.0, vy: 0.1, hitsTaken: 0, hitsRequired: 25, active: true },
        ],
        removedIds: [],
      }),
    );
    const enemyDelta = await q2.next((m) => m.type === 'enemies:delta');
    assert.equal(typeof enemyDelta.serverTime, 'number');
    const deltaList = enemyDelta.enemies as Array<{ id: string; x: number }>;
    assert.equal(deltaList.length, 1);
    assert.equal(deltaList[0].x, 765);

    // Guest damages fuchsia beast -> server broadcasts enemy:damaged to everyone
    ws2.send(JSON.stringify({ type: 'enemy:hit', enemyId: 're:1,1:0', amount: 10, impactAngle: 0.5 }));
    const [dmgHost, dmgGuest] = await Promise.all([
      q1.next((m) => m.type === 'enemy:damaged' && m.enemyId === 're:1,1:0'),
      q2.next((m) => m.type === 'enemy:damaged' && m.enemyId === 're:1,1:0'),
    ]);
    assert.equal(dmgHost.hitsTaken, 10);
    assert.equal(dmgGuest.hitsTaken, 10);

    // Guest finishes off orange enemy -> server broadcasts enemy:killed once (second hit ignored)
    ws2.send(JSON.stringify({ type: 'enemy:hit', enemyId: 're:1,1:1', amount: 1, impactAngle: 1.2 }));
    ws1.send(JSON.stringify({ type: 'enemy:hit', enemyId: 're:1,1:1', amount: 1, impactAngle: 1.2 }));
    const [killHost, killGuest] = await Promise.all([
      q1.next((m) => m.type === 'enemy:killed' && m.enemyId === 're:1,1:1'),
      q2.next((m) => m.type === 'enemy:killed' && m.enemyId === 're:1,1:1'),
    ]);
    assert.equal(killHost.killerId, 'p_bravo');
    assert.equal(killGuest.killerId, 'p_bravo');

    // Fast blue beast velocity (>200 px/s) is preserved without clipping, and Guest fatal:true kills immediately on both Host & Guest
    ws1.send(
      JSON.stringify({
        type: 'enemies:sync',
        mode: 'delta',
        enemies: [
          { id: 're:2,2:blue', type: 'blue', x: 950, y: 950, vx: 372, vy: -180, hitsTaken: 10, hitsRequired: 65, active: true },
        ],
        removedIds: [],
      }),
    );
    const blueDelta = await q2.next(
      (m) => m.type === 'enemies:delta' && Array.isArray(m.enemies) && m.enemies.some((e: unknown) => (e as { id: string }).id === 're:2,2:blue'),
    );
    const blueSnap = (blueDelta.enemies as Array<{ id: string; vx: number; vy: number }>).find((e) => e.id === 're:2,2:blue');
    assert.equal(blueSnap?.vx, 372);
    assert.equal(blueSnap?.vy, -180);

    ws2.send(JSON.stringify({
      type: 'enemy:hit',
      enemyId: 're:2,2:blue',
      amount: 1,
      fatal: true,
      handledOnHost: false,
      enemyType: 'blue',
      x: 950,
      y: 950,
      hitsRequired: 65,
      impactAngle: 0.4,
    }));
    const [blueKillHost, blueKillGuest] = await Promise.all([
      q1.next((m) => m.type === 'enemy:killed' && m.enemyId === 're:2,2:blue'),
      q2.next((m) => m.type === 'enemy:killed' && m.enemyId === 're:2,2:blue'),
    ]);
    assert.equal(blueKillHost.enemyType, 'blue');
    assert.equal(blueKillGuest.killerId, 'p_bravo');

    // Host spawns ammo pickup -> first collector wins atomically
    ws1.send(
      JSON.stringify({
        type: 'pickup:spawn',
        id: 'pk_test_1',
        startX: 640,
        startY: 690,
        targetX: 670,
        targetY: 710,
        color: '#ffff00',
        ammo: { rifle: 10 },
      }),
    );
    const spawned = await q2.next((m) => m.type === 'pickup:spawned' && m.id === 'pk_test_1');
    assert.equal(spawned.targetX, 670);

    ws2.send(JSON.stringify({ type: 'pickup:collect', pickupId: 'pk_test_1' }));
    const [c1, c2] = await Promise.all([
      q1.next((m) => m.type === 'pickup:collected' && m.pickupId === 'pk_test_1'),
      q2.next((m) => m.type === 'pickup:collected' && m.pickupId === 'pk_test_1'),
    ]);
    assert.equal(c1.collectorId, 'p_bravo');
    assert.equal(c2.collectorId, 'p_bravo');

    // Non-fatal brick damage broadcasts brick:damaged and persists for late joiners; subsequent brick:destroy prunes it
    ws1.send(JSON.stringify({ type: 'brick:damage', brickKey: '1,1:0:5', health: 3, hitX: 720, hitY: 640 }));
    const brickDmgMsg = await q2.next((m) => m.type === 'brick:damaged' && m.brickKey === '1,1:0:5');
    assert.equal(brickDmgMsg.health, 3);
    assert.equal(brickDmgMsg.hitX, 720);

    ws1.send(JSON.stringify({ type: 'brick:damage', brickKey: '1,1:0:6', health: 2, hitX: 740, hitY: 640 }));
    await q2.next((m) => m.type === 'brick:damaged' && m.brickKey === '1,1:0:6');
    ws1.send(JSON.stringify({ type: 'brick:destroy', brickKey: '1,1:0:6' }));
    await q2.next((m) => m.type === 'brick:destroyed' && m.brickKey === '1,1:0:6');

    ws2.send(JSON.stringify({
      type: 'player:state',
      seq: 5,
      x: 880,
      y: 910,
      rot: 90,
      hp: 0,
      alive: false,
      bluePlayerActive: true,
    }));
    const [deadSnap, destroyedBroadcast] = await Promise.all([
      q1.next((m) => {
        if (m.type !== 'room:snapshot' || !Array.isArray(m.players)) return false;
        const bravo = (m.players as Array<Record<string, unknown>>).find((p) => p.id === 'p_bravo');
        return Boolean(bravo && bravo.alive === false && bravo.hp === 0);
      }),
      q1.next((m) => m.type === 'player:destroyed' && m.playerId === 'p_bravo'),
    ]);
    assert.ok(deadSnap);
    assert.equal(destroyedBroadcast.type, 'player:destroyed');
    assert.equal(destroyedBroadcast.x, 880);
    assert.equal(destroyedBroadcast.color, '#1f4280');

    // Late joiner receives persisted damagedBricks (pruned of destroyed ones) and permanent shipWrecks
    const ws3 = new WebSocket(baseWs);
    try {
      await new Promise<void>((resolve) => (ws3.readyState === WebSocket.OPEN ? resolve() : ws3.once('open', () => resolve())));
      const q3 = createMessageQueue(ws3);
      ws3.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Charlie', playerId: 'p_charlie' }));
      const welcome3 = await q3.next((m) => m.type === 'room:welcome');
      const damagedBricks = welcome3.damagedBricks as Record<string, number>;
      assert.equal(damagedBricks['1,1:0:5'], 3);
      assert.equal(damagedBricks['1,1:0:6'], undefined);
      const wrecks = welcome3.shipWrecks as Array<Record<string, unknown>>;
      assert.equal(wrecks.length, 1);
      assert.equal(wrecks[0].type, 'ship-wreck');
      assert.equal(wrecks[0].x, 880);
    } finally {
      ws3.close();
    }

    ws2.send(JSON.stringify({
      type: 'player:state',
      seq: 6,
      x: 900,
      y: 900,
      hp: 99,
      alive: true,
    }));
    const respawnSnap = await q1.next((m) => {
      if (m.type !== 'room:snapshot' || !Array.isArray(m.players)) return false;
      const bravo = (m.players as Array<Record<string, unknown>>).find((p) => p.id === 'p_bravo');
      return Boolean(bravo && bravo.alive === true && bravo.hp === 99);
    });
    assert.ok(respawnSnap);
  } finally {
    ws1.close();
    ws2.close();
    roomManager.disposeAll();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('buildExoShipSquadPositions lays out compact squad formations with identical angle and safe spacing', async () => {
  const { buildExoShipSquadPositions } = await import('../shared/roomRules.ts');
  const anchorX = 1200;
  const anchorY = 800;
  const angle = Math.PI / 4;

  for (const count of [1, 2, 3, 4]) {
    const ships = buildExoShipSquadPositions(anchorX, anchorY, angle, count, 46);
    assert.equal(ships.length, count, `expected ${count} ships`);
    for (const s of ships) {
      assert.equal(s.angle, Math.round(angle * 10000) / 10000, 'all ships share exact launch angle');
      assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y));
    }
    for (let i = 0; i < ships.length; i += 1) {
      for (let j = i + 1; j < ships.length; j += 1) {
        const dist = Math.hypot(ships[i].x - ships[j].x, ships[i].y - ships[j].y);
        assert.ok(dist >= 42, `ships ${i} and ${j} for N=${count} must be >= 42px apart (got ${dist.toFixed(1)})`);
      }
    }
  }
});

test('Co-op exo-ship squad spawns N=players from any trigger without duplication, consumes one-by-one until exhausted, and syncs late joiners', async () => {
  const roomManager = new RoomManager();
  const app = createApiApp(roomManager);
  const server = http.createServer(app);
  attachRoomWebSocketServer(server, roomManager);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseHttp = `http://127.0.0.1:${address.port}`;
  const baseWs = `ws://127.0.0.1:${address.port}/ws/room`;

  const ws1 = new WebSocket(baseWs);
  const ws2 = new WebSocket(baseWs);
  const ws3 = new WebSocket(baseWs);

  try {
    const createRes = await fetch(`${baseHttp}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seed: 'T0-EXO-SQUAD' }),
    });
    const created = (await createRes.json()) as { room: { code: string } };

    await Promise.all([
      new Promise<void>((r) => (ws1.readyState === WebSocket.OPEN ? r() : ws1.once('open', () => r()))),
      new Promise<void>((r) => (ws2.readyState === WebSocket.OPEN ? r() : ws2.once('open', () => r()))),
    ]);

    const q1 = createMessageQueue(ws1);
    const q2 = createMessageQueue(ws2);

    ws1.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Host', playerId: 'p_exo_1' }));
    await q1.next((m) => m.type === 'room:welcome');
    ws2.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Guest', playerId: 'p_exo_2' }));
    await Promise.all([
      q2.next((m) => m.type === 'room:welcome'),
      q1.next((m) => m.type === 'room:presence' && m.action === 'joined'),
    ]);

    // Guest triggers first; Host sends duplicate immediately -> server must spawn EXACTLY 2 ships (once!)
    ws2.send(JSON.stringify({ type: 'exo:spawn', x: 1500, y: 1100, angle: 0.6 }));
    ws1.send(JSON.stringify({ type: 'exo:spawn', x: 2500, y: 2100, angle: -1.2 }));

    const [spawn1, spawn2] = await Promise.all([
      q1.next((m) => m.type === 'exo:spawned'),
      q2.next((m) => m.type === 'exo:spawned'),
    ]);
    assert.ok(spawn1.triggeredBy === 'p_exo_1' || spawn1.triggeredBy === 'p_exo_2');
    assert.equal(spawn1.triggeredBy, spawn2.triggeredBy);
    const squad = spawn1.exitTriangles as Array<{ id: string; x: number; y: number; angle: number }>;
    assert.equal(squad.length, 2, 'room with 2 players must spawn 2 exo-ships');
    assert.equal(squad[0].angle, squad[1].angle, 'both exo-ships share exact launch angle');
    assert.deepEqual(spawn1.exitTriangles, spawn2.exitTriangles, 'host and guest receive identical IDs & coords');

    // Verify duplicate spawn was ignored (no second exo:spawned arrives)
    await assert.rejects(
      () => q1.next((m) => m.type === 'exo:spawned', 180),
      /Timeout/,
    );

    // Both players race to claim ship #0 -> only ONE claim succeeds, ship #1 stays active
    ws1.send(JSON.stringify({ type: 'exo:claim', id: squad[0].id }));
    ws2.send(JSON.stringify({ type: 'exo:claim', id: squad[0].id }));
    const [claim1, claim2] = await Promise.all([
      q1.next((m) => m.type === 'exo:claimed' && m.id === squad[0].id),
      q2.next((m) => m.type === 'exo:claimed' && m.id === squad[0].id),
    ]);
    assert.equal(claim1.claimerId, claim2.claimerId);
    assert.equal(claim1.remainingCount, 1);
    assert.equal((claim1.exitTriangles as unknown[]).length, 1);

    // Late joiner receives the 1 remaining active exo-ship in room:welcome
    await new Promise<void>((r) => (ws3.readyState === WebSocket.OPEN ? r() : ws3.once('open', () => r())));
    const q3 = createMessageQueue(ws3);
    ws3.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Late', playerId: 'p_exo_3' }));
    const welcome3 = await q3.next((m) => m.type === 'room:welcome');
    const welcomeShips = welcome3.exitTriangles as Array<{ id: string }>;
    assert.equal(welcomeShips.length, 1);
    assert.equal(welcomeShips[0].id, squad[1].id);

    // Last remaining ship is claimed -> room exhausted (remainingCount === 0)
    ws2.send(JSON.stringify({ type: 'exo:claim', id: squad[1].id }));
    const finalClaim = await q1.next((m) => m.type === 'exo:claimed' && m.id === squad[1].id);
    assert.equal(finalClaim.remainingCount, 0);

    // Once exhausted, a new exo:spawn succeeds and now spawns 3 ships for 3 connected players
    ws1.send(JSON.stringify({ type: 'exo:spawn', x: 900, y: 900, angle: -0.5 }));
    const secondWave = await q3.next((m) => m.type === 'exo:spawned');
    assert.equal((secondWave.exitTriangles as unknown[]).length, 3);
  } finally {
    ws1.close();
    ws2.close();
    ws3.close();
    roomManager.disposeAll();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Room endpoints return 503 MP_SERVER_NOT_CONFIGURED on Vercel serverless instead of ephemeral 201/404', async () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  const app = createApiApp(new RoomManager());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseHttp = `http://127.0.0.1:${address.port}`;
  try {
    const createRes = await fetch(`${baseHttp}/api/rooms`, { method: 'POST' });
    assert.equal(createRes.status, 503);
    const createJson = (await createRes.json()) as { code?: string };
    assert.equal(createJson.code, 'MP_SERVER_NOT_CONFIGURED');

    const getRes = await fetch(`${baseHttp}/api/rooms/ABCD`);
    assert.equal(getRes.status, 503);
    const getJson = (await getRes.json()) as { code?: string };
    assert.equal(getJson.code, 'MP_SERVER_NOT_CONFIGURED');
  } finally {
    if (prevVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = prevVercel;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('buildExoShipFortressSlots keeps slot 0 at anchor, aligns headings, and separates all bases >= 68 px', () => {
  for (let n = 1; n <= 4; n += 1) {
    const slots = buildExoShipFortressSlots(1200, -450, 0.7, n, 68);
    assert.equal(slots.length, n);
    assert.equal(slots[0].slotIndex, 0);
    assert.equal(slots[0].x, 1200);
    assert.equal(slots[0].y, -450);
    for (let i = 0; i < slots.length; i += 1) {
      assert.equal(slots[i].slotIndex, i);
      assert.equal(slots[i].angle, 0.7);
      for (let j = i + 1; j < slots.length; j += 1) {
        const dist = Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y);
        assert.ok(dist >= 67.5, `Expected spacing >= 68px for n=${n}, got ${dist}`);
      }
    }
  }
});

test('Mini-fortress WS flow locks first-finisher anchor, guides late boarders, and forwards defenseLevel on base:created', async () => {
  const roomManager = new RoomManager();
  const app = createApiApp(roomManager);
  const server = http.createServer(app);
  attachRoomWebSocketServer(server, roomManager);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseHttp = `http://127.0.0.1:${address.port}`;
  const wsUrl = `ws://127.0.0.1:${address.port}/ws/room`;

  const createRes = await fetch(`${baseHttp}/api/rooms`, { method: 'POST' });
  const created = (await createRes.json()) as { room: { code: string } };

  const ws1 = new WebSocket(wsUrl);
  const ws2 = new WebSocket(wsUrl);
  const ws3 = new WebSocket(wsUrl);
  try {
    await Promise.all([ws1, ws2, ws3].map((ws) => new Promise<void>((r) => ws.once('open', () => r()))));
    const q1 = createMessageQueue(ws1);
    const q2 = createMessageQueue(ws2);
    const q3 = createMessageQueue(ws3);

    ws1.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Leader', playerId: 'p_fort_1' }));
    await q1.next((m) => m.type === 'room:welcome');
    ws2.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Wing', playerId: 'p_fort_2' }));
    await q2.next((m) => m.type === 'room:welcome');
    ws3.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Late', playerId: 'p_fort_3' }));
    await q3.next((m) => m.type === 'room:welcome');

    // Spawn 3 exo-ships sharing one batchId
    ws1.send(JSON.stringify({ type: 'exo:spawn', x: 500, y: 600, angle: 0.4 }));
    const spawned = await q1.next((m) => m.type === 'exo:spawned');
    const batchId = spawned.batchId as string;
    assert.ok(typeof batchId === 'string' && batchId.length > 0);
    const ships = spawned.exitTriangles as Array<{ id: string; batchId: string }>;
    assert.equal(ships.length, 3);
    assert.equal(ships[0].batchId, batchId);

    // Players 1 & 2 board ships 0 & 1 (Player 3 hasn't boarded yet)
    ws1.send(JSON.stringify({ type: 'exo:claim', id: ships[0].id }));
    await q1.next((m) => m.type === 'exo:claimed' && m.id === ships[0].id);
    ws2.send(JSON.stringify({ type: 'exo:claim', id: ships[1].id }));
    await q2.next((m) => m.type === 'exo:claimed' && m.id === ships[1].id);

    // Player 1 finishes Black Turbo FIRST -> sets authoritative anchor
    ws1.send(JSON.stringify({ type: 'exo:anchor', batchId, x: 2400, y: -1200, angle: 0.4 }));
    const anchored1 = await q1.next((m) => m.type === 'exo:anchored');
    const anchored2 = await q2.next((m) => m.type === 'exo:anchored');
    assert.equal(anchored1.leaderId, 'p_fort_1');
    assert.equal(anchored1.anchorX, 2400);
    assert.equal(anchored1.anchorY, -1200);
    const assigned = anchored2.assignedByPlayerId as Record<string, number>;
    assert.equal(assigned.p_fort_1, 0);
    assert.equal(assigned.p_fort_2, 1);
    const slots = anchored2.slots as Array<{ slotIndex: number; x: number; y: number; angle: number }>;
    assert.ok(Math.hypot(slots[1].x - 2400, slots[1].y - -1200) >= 67.5);

    // Player 2 sending a competing exo:anchor MUST NOT overwrite the first anchor
    ws2.send(JSON.stringify({ type: 'exo:anchor', batchId, x: 9999, y: 9999, angle: 1.5 }));
    const anchoredAgain = await q1.next((m) => m.type === 'exo:anchored');
    assert.equal(anchoredAgain.leaderId, 'p_fort_1');
    assert.equal(anchoredAgain.anchorX, 2400);
    assert.equal(anchoredAgain.anchorY, -1200);

    // Late Player 3 claims ship #2 AFTER anchor exists -> gets fortressTarget right inside exo:claimed
    ws3.send(JSON.stringify({ type: 'exo:claim', id: ships[2].id }));
    const lateClaim = await q3.next((m) => m.type === 'exo:claimed' && m.id === ships[2].id);
    const target = lateClaim.fortressTarget as { batchId: string; slotIndex: number; x: number; y: number; angle: number };
    assert.ok(target);
    assert.equal(target.batchId, batchId);
    assert.equal(target.slotIndex, 2);
    assert.equal(target.angle, 0.4);
    assert.ok(Math.hypot(target.x - 2400, target.y - -1200) >= 67.5);

    // base:create forwards defenseLevel in base:created so allies render the true turret tier
    ws1.send(JSON.stringify({ type: 'base:create', x: 2400, y: -1200, defenseLevel: 4 }));
    const baseCreated = await q2.next((m) => m.type === 'base:created');
    assert.equal(baseCreated.defenseLevel, 4);
  } finally {
    ws1.close();
    ws2.close();
    ws3.close();
    roomManager.disposeAll();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Co-op syncs turret muzzle fx, corpse history on late join, and clears dead player Black Turbo & excess exo-ships', async () => {
  const roomManager = new RoomManager();
  const app = createApiApp(roomManager);
  const server = http.createServer(app);
  attachRoomWebSocketServer(server, roomManager);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseHttp = `http://127.0.0.1:${address.port}`;
  const wsUrl = `ws://127.0.0.1:${address.port}/ws/room`;

  const createRes = await fetch(`${baseHttp}/api/rooms`, { method: 'POST' });
  const created = (await createRes.json()) as { room: { code: string } };

  const ws1 = new WebSocket(wsUrl);
  const ws2 = new WebSocket(wsUrl);
  const ws3 = new WebSocket(wsUrl);
  try {
    await Promise.all([ws1, ws2].map((ws) => new Promise<void>((r) => ws.once('open', () => r()))));
    const q1 = createMessageQueue(ws1);
    const q2 = createMessageQueue(ws2);

    ws1.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Host', playerId: 'p_sync_1' }));
    await q1.next((m) => m.type === 'room:welcome');
    ws2.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Guest', playerId: 'p_sync_2' }));
    await Promise.all([
      q2.next((m) => m.type === 'room:welcome'),
      q1.next((m) => m.type === 'room:presence' && m.action === 'joined'),
    ]);

    // 1. Turret fx:muzzle forwards fromBaseDefense and explosionRadius
    ws1.send(JSON.stringify({
      type: 'fx:muzzle',
      fromBaseDefense: true,
      weaponType: 'bazooka',
      x: 910,
      y: 905,
      angle: 0.3,
      speed: 14,
      maxDistance: 280,
      explosionRadius: 72,
      color: '#ff9944',
    }));
    const turretFx = await q2.next((m) => m.type === 'fx:muzzle');
    assert.equal(turretFx.fromBaseDefense, true);
    assert.equal(turretFx.weaponType, 'bazooka');
    assert.equal(turretFx.explosionRadius, 72);
    assert.equal(turretFx.speed, 14);
    assert.equal(turretFx.maxDistance, 280);

    // 2. Host kills enemy (marked fromNonPlayer turret kill) -> broadcast preserves fromNonPlayer and persists corpse for late joiner
    ws1.send(JSON.stringify({
      type: 'enemy:hit',
      enemyId: 'e_turret_1',
      amount: 10,
      fatal: true,
      fromNonPlayer: true,
      handledOnHost: false,
      enemyType: 'fuchsia',
      x: 1120,
      y: 980,
      impactAngle: 0.5,
    }));
    const killedGuest = await q2.next((m) => m.type === 'enemy:killed' && m.enemyId === 'e_turret_1');
    assert.equal(killedGuest.fromNonPlayer, true);

    await new Promise<void>((r) => (ws3.readyState === WebSocket.OPEN ? r() : ws3.once('open', () => r())));
    const q3 = createMessageQueue(ws3);
    ws3.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Late', playerId: 'p_sync_3' }));
    const welcome3 = await q3.next((m) => m.type === 'room:welcome');
    const corpses = welcome3.corpses as Array<{ id: string; enemyType: string; x: number; y: number }>;
    assert.equal(corpses.length, 1);
    assert.equal(corpses[0].id, 'e_turret_1');
    assert.equal(corpses[0].enemyType, 'fuchsia');
    assert.equal(corpses[0].x, 1120);
    assert.equal(corpses[0].y, 980);

    // 3. Spawn 3 exo-ships, Player 1 claims ship 0 (Black Turbo active), Player 2 dies while claiming -> server clears blackTurboActive and trims unclaimed ships
    ws1.send(JSON.stringify({ type: 'exo:spawn', x: 1000, y: 1000, angle: 0 }));
    const spawned = await q1.next((m) => m.type === 'exo:spawned');
    const ships = spawned.exitTriangles as Array<{ id: string }>;
    assert.equal(ships.length, 3);

    ws1.send(JSON.stringify({ type: 'exo:claim', id: ships[0].id }));
    const claimed1 = await q2.next((m) => m.type === 'exo:claimed' && m.id === ships[0].id);
    assert.equal((claimed1.exitTriangles as unknown[]).length, 2);
    assert.equal((claimed1.activeBlackTurbos as Array<{ playerId: string }>)[0].playerId, 'p_sync_1');

    // Player 1 dies while sending blackTurboActive: true -> server MUST force blackTurboActive=false and emit exo:updated
    ws1.send(JSON.stringify({
      type: 'player:state',
      seq: 10,
      x: 1300,
      y: 1000,
      hp: 0,
      alive: false,
      blackTurboActive: true,
      turboActive: true,
    }));
    const exoUpdated1 = await q2.next((m) => m.type === 'exo:updated' && m.cancelledPlayerId === 'p_sync_1');
    assert.equal(exoUpdated1.reason, 'player_died');
    assert.equal((exoUpdated1.activeBlackTurbos as unknown[]).length, 0);
    const snapAfterDeath = await q2.next(
      (m) => m.type === 'room:snapshot' && Array.isArray(m.players)
        && (m.players as Array<{ id: string; alive: boolean }>).some((p) => p.id === 'p_sync_1' && !p.alive),
    );
    const p1Snap = (snapAfterDeath.players as Array<{ id: string; blackTurboActive: boolean; turboActive: boolean }>).find((p) => p.id === 'p_sync_1');
    assert.equal(p1Snap?.blackTurboActive, false);
    assert.equal(p1Snap?.turboActive, false);

    // Dead Player 1 cannot claim remaining exo-ship
    ws1.send(JSON.stringify({ type: 'exo:claim', id: ships[1].id }));
    await assert.rejects(
      () => q2.next((m) => m.type === 'exo:claimed' && m.id === ships[1].id, 150),
      /Timeout/,
    );

    // Remaining two alive players die -> exitTriangles trimmed all the way to 0 so future spawns are never blocked
    ws2.send(JSON.stringify({ type: 'player:state', seq: 11, x: 900, y: 900, hp: 0, alive: false }));
    await q3.next((m) => m.type === 'exo:updated' && m.cancelledPlayerId === 'p_sync_2');
    ws3.send(JSON.stringify({ type: 'player:state', seq: 12, x: 900, y: 900, hp: 0, alive: false }));
    const exoCleared = await q1.next((m) => m.type === 'exo:updated' && m.cancelledPlayerId === 'p_sync_3');
    assert.equal((exoCleared.exitTriangles as unknown[]).length, 0);
  } finally {
    ws1.close();
    ws2.close();
    ws3.close();
    roomManager.disposeAll();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('room syncs regionScales, entropyState, and destroyed black/slow obstacle keys to late joiners after Black Turbo base creation', async () => {
  const roomManager = new RoomManager();
  const app = createApiApp(roomManager);
  const server = http.createServer(app);
  attachRoomWebSocketServer(server, roomManager);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const port = address.port;

  const created = await fetch(`http://127.0.0.1:${port}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      seed: 'SYNC-MAP-1',
      regionScales: { '1,1': 1.0 },
    }),
  }).then((r) => r.json() as Promise<{ room: { code: string } }>);

  const wsHost = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
  const wsPeer = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);
  const wsLate = new WebSocket(`ws://127.0.0.1:${port}/ws/room`);

  try {
    await new Promise<void>((r) => wsHost.once('open', () => r()));
    await new Promise<void>((r) => wsPeer.once('open', () => r()));
    const qHost = createMessageQueue(wsHost);
    const qPeer = createMessageQueue(wsPeer);

    wsHost.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Host', playerId: 'p_map_host' }));
    const wHost = await qHost.next((m) => m.type === 'room:welcome');
    assert.deepEqual(wHost.regionScales, { '1,1': 1.0 });
    assert.equal((wHost.entropyState as { decompressionMode: boolean }).decompressionMode, false);

    wsPeer.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'Peer', playerId: 'p_map_peer' }));
    await qPeer.next((m) => m.type === 'room:welcome');

    // Host seals a region scale and broadcasts it
    wsHost.send(JSON.stringify({ type: 'region:scales', scales: { '2,1': 1.35, '5,4': 2.8 } }));
    const peerScales = await qPeer.next((m) => m.type === 'region:scales');
    assert.deepEqual(peerScales.scales, { '2,1': 1.35, '5,4': 2.8 });

    // Peer submits a conflicting scale for already-sealed 5,4 -> server rejects overwrite and sends authoritative 2.8 back
    wsPeer.send(JSON.stringify({ type: 'region:scales', scales: { '5,4': 0.9, '6,4': 2.2 } }));
    const peerCorrection = await qPeer.next((m) => m.type === 'region:scales' && m.playerId === 'server');
    assert.deepEqual(peerCorrection.scales, { '5,4': 2.8 });
    const hostNewScale = await qHost.next((m) => m.type === 'region:scales');
    assert.deepEqual(hostNewScale.scales, { '6,4': 2.2 });

    // Host finishes Black Turbo: flips entropyState and destroys a black block (0) and slow zone (2) in region 5,4
    const entropy = {
      decompressionMode: true,
      decompressionOrigin: { x: 3300, y: 2700 },
      contractionOrigin: { x: 900, y: 900 },
      contractionBaseScale: 2.8,
      contractionRadiusOffset: 2,
    };
    wsHost.send(JSON.stringify({ type: 'entropy:update', entropyState: entropy, scales: { '5,5': 2.8 } }));
    const peerEntropy = await qPeer.next((m) => m.type === 'entropy:updated');
    assert.deepEqual(peerEntropy.entropyState, entropy);
    assert.deepEqual(peerEntropy.scales, { '5,5': 2.8 });

    wsHost.send(JSON.stringify({ type: 'brick:destroy', brickKey: '5,4:0:0' }));
    wsHost.send(JSON.stringify({ type: 'brick:destroy', brickKey: '5,4:2:0' }));
    await qPeer.next((m) => m.type === 'brick:destroyed' && m.brickKey === '5,4:0:0');
    await qPeer.next((m) => m.type === 'brick:destroyed' && m.brickKey === '5,4:2:0');

    // Host creates new base far away carrying entropyState + regionScales
    wsHost.send(JSON.stringify({
      type: 'base:create',
      x: 3300,
      y: 2700,
      defenseLevel: 1,
      entropyState: entropy,
      regionScales: { '5,4': 1.1, '5,6': 2.5 },
    }));
    const peerBase = await qPeer.next((m) => m.type === 'base:created');
    assert.equal(peerBase.x, 3300);
    assert.equal(peerBase.y, 2700);
    assert.deepEqual(peerBase.entropyState, entropy);
    assert.deepEqual(peerBase.regionScales, { '5,6': 2.5 }); // 5,4 was already sealed at 2.8

    // Late joiner opens room -> receives exact sealed scales, entropyState, extra base, and destroyed black/slow keys
    await new Promise<void>((r) => (wsLate.readyState === WebSocket.OPEN ? r() : wsLate.once('open', () => r())));
    const qLate = createMessageQueue(wsLate);
    wsLate.send(JSON.stringify({ type: 'room:join', roomCode: created.room.code, name: 'LatePC', playerId: 'p_map_late' }));
    const wLate = await qLate.next((m) => m.type === 'room:welcome');
    assert.deepEqual(wLate.regionScales, { '1,1': 1.0, '2,1': 1.35, '5,4': 2.8, '6,4': 2.2, '5,5': 2.8, '5,6': 2.5 });
    assert.deepEqual(wLate.entropyState, entropy);
    assert.deepEqual(wLate.destroyedBricks, ['5,4:0:0', '5,4:2:0']);
    assert.equal((wLate.extraBases as Array<{ x: number; y: number }>).length, 1);
    assert.equal((wLate.extraBases as Array<{ x: number; y: number }>)[0].x, 3300);
  } finally {
    wsHost.close();
    wsPeer.close();
    wsLate.close();
    roomManager.disposeAll();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

