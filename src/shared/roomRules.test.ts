import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyServerEnemyDamage,
  compactEnemySnapshotForWire,
  createSeededRng,
  createShipWreckRecord,
  generateRoomCode,
  getSquadPlayerColor,
  isValidRoomCode,
  mergeDamagedBrickState,
  mergeDestroyedBrickKey,
  mergeEnemyDeltaList,
  mergeSharedExtraBase,
  normalizeRoomCode,
  sanitizeEnemySyncList,
  sanitizePickupSpawn,
  sanitizePlayerName,
  sanitizePlayerStateInput,
  type SyncedEnemySnapshot,
} from './roomRules.ts';

test('normalizeRoomCode and isValidRoomCode validate 4-character alphanumeric room codes', () => {
  assert.equal(normalizeRoomCode(' ab3k '), 'AB3K');
  assert.equal(normalizeRoomCode('x-9_z1!'), 'X9Z1');
  assert.equal(isValidRoomCode(normalizeRoomCode(' ab3k ')), true);
  assert.equal(isValidRoomCode('AB3'), false);
});

test('generateRoomCode avoids collisions with existing active rooms', () => {
  const existing = new Set(['ABCD']);
  let step = 0;
  const deterministicRng = () => {
    step += 1;
    return ((step * 7) % 32) / 32;
  };
  const generated = generateRoomCode(existing, deterministicRng);
  assert.equal(generated.length, 4);
  assert.equal(isValidRoomCode(generated), true);
  assert.equal(existing.has(generated), false);
});

test('createSeededRng generates identical sequences for identical seeds', () => {
  const rngA = createSeededRng('COOP-K7M2');
  const rngB = createSeededRng('COOP-K7M2');
  const rngC = createSeededRng('COOP-ZZZZ');

  const seqA = Array.from({ length: 8 }, () => rngA());
  const seqB = Array.from({ length: 8 }, () => rngB());
  const seqC = Array.from({ length: 8 }, () => rngC());

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
});

test('sanitizePlayerName preserves clean callsigns and falls back for short or empty names', () => {
  assert.equal(sanitizePlayerName('  Alfa_01  '), 'Alfa_01');
  assert.equal(sanitizePlayerName('a', '9f2a'), 'Piloto-9F2A');
  assert.equal(sanitizePlayerName('', 'k7m2'), 'Piloto-K7M2');
});

test('sanitizePlayerStateInput clamps and preserves valid movement snapshots', () => {
  assert.equal(sanitizePlayerStateInput(null), null);
  assert.equal(sanitizePlayerStateInput({ x: Number.NaN, y: 100 }), null);

  const sanitized = sanitizePlayerStateInput({
    seq: 42,
    x: 912.345,
    y: 880.129,
    rot: 135,
    vx: 3.5,
    vy: -1.25,
    weaponId: 5,
    hp: 84,
    turboActive: true,
    blackTurboActive: false,
    bluePlayerActive: true,
    shipVisualState: { isIdle: false, isMoving: true, rearTrail: 0.9 },
  });

  assert.ok(sanitized);
  assert.equal(sanitized.seq, 42);
  assert.equal(sanitized.x, 912.35);
  assert.equal(sanitized.y, 880.13);
  assert.equal(sanitized.weaponId, 5);
  assert.equal(sanitized.turboActive, true);
  assert.equal(sanitized.bluePlayerActive, true);
  assert.equal(sanitized.shipVisualState.isMoving, true);
  assert.equal(sanitized.shipVisualState.rearTrail, 0.9);
});

test('mergeDestroyedBrickKey and mergeSharedExtraBase are idempotent', () => {
  const destroyed = new Set<string>();
  assert.equal(mergeDestroyedBrickKey(destroyed, '1,1:0:4'), '1,1:0:4');
  assert.equal(mergeDestroyedBrickKey(destroyed, '1,1:0:4'), null);
  assert.equal(mergeDestroyedBrickKey(destroyed, 'bad-key!'), null);

  const bases: Array<{ x: number; y: number }> = [];
  assert.deepEqual(mergeSharedExtraBase(bases, { x: 2450.2, y: 910.4 }), { x: 2450.2, y: 910.4 });
  assert.equal(mergeSharedExtraBase(bases, { x: 2455, y: 912 }), null);
  assert.deepEqual(mergeSharedExtraBase(bases, { x: 4200, y: 910 }), { x: 4200, y: 910 });
  assert.equal(bases.length, 2);
});

test('getSquadPlayerColor cycles cleanly across squad slots', () => {
  const c0 = getSquadPlayerColor(0);
  const c1 = getSquadPlayerColor(1);
  assert.notEqual(c0, c1);
  assert.equal(getSquadPlayerColor(4), c0);
});

test('sanitizeEnemySyncList filters killed enemies and preserves monotonic damage', () => {
  const killed = new Set(['re:1,1:0']);
  const existing = new Map<string, SyncedEnemySnapshot>([
    [
      're:1,1:1',
      {
        id: 're:1,1:1',
        type: 'fuchsia',
        x: 700,
        y: 800,
        vx: 1,
        vy: -1,
        hitsTaken: 14,
        hitsRequired: 25,
        active: true,
        auraSlowed: false,
        absorbedByVioletId: null,
      },
    ],
  ]);

  const synced = sanitizeEnemySyncList(
    [
      { id: 're:1,1:0', type: 'orange', x: 600, y: 600, vx: 0, vy: 0, hitsTaken: 0 },
      { id: 're:1,1:1', type: 'fuchsia', x: 710, y: 805, vx: 0.5, vy: 0.5, hitsTaken: 8 },
      { id: 'bad id!', type: 'orange', x: 100, y: 100 },
    ],
    killed,
    existing,
  );

  assert.equal(synced.has('re:1,1:0'), false);
  assert.equal(synced.size, 1);
  assert.equal(synced.get('re:1,1:1')?.hitsTaken, 14);
});

test('applyServerEnemyDamage handles multi-hit progression and idempotent kills', () => {
  const killed = new Set<string>();
  const enemies = new Map<string, SyncedEnemySnapshot>([
    [
      're:1,1:9',
      {
        id: 're:1,1:9',
        type: 'fuchsia',
        x: 820,
        y: 940,
        vx: 0,
        vy: 0,
        hitsTaken: 20,
        hitsRequired: 25,
        active: true,
        auraSlowed: false,
        absorbedByVioletId: null,
      },
    ],
  ]);

  const hit1 = applyServerEnemyDamage(enemies, killed, { enemyId: 're:1,1:9', amount: 3 });
  assert.equal(hit1.action, 'damaged');
  assert.equal(hit1.hitsTaken, 23);

  const hit2 = applyServerEnemyDamage(enemies, killed, { enemyId: 're:1,1:9', amount: 5 });
  assert.equal(hit2.action, 'killed');
  assert.equal(killed.has('re:1,1:9'), true);
  assert.equal(enemies.has('re:1,1:9'), false);

  const duplicateKill = applyServerEnemyDamage(enemies, killed, { enemyId: 're:1,1:9', amount: 5 });
  assert.equal(duplicateKill.action, 'ignored');
});

test('sanitizePickupSpawn validates ammo fields and rejects empty pickups', () => {
  assert.equal(sanitizePickupSpawn({ id: 'pk_1', startX: 100, startY: 200, ammo: {} }), null);
  const clean = sanitizePickupSpawn({
    id: 'pk_1',
    startX: 100.24,
    startY: 200.56,
    targetX: 125,
    targetY: 225,
    color: '#ff00ff',
    ammo: { rifle: 5, invalidWeapon: 99 },
  });
  assert.ok(clean);
  assert.deepEqual(clean.ammo, { rifle: 5 });
  assert.equal(clean.color, '#ff00ff');
});

test('mergeEnemyDeltaList updates active positions, adds spawns, removes unloaded ids, and blocks killed ids', () => {
  const killed = new Set<string>(['re:1,1:99']);
  const map = new Map<string, SyncedEnemySnapshot>([
    [
      're:1,1:1',
      {
        id: 're:1,1:1',
        type: 'fuchsia',
        x: 700,
        y: 800,
        vx: 0,
        vy: 0,
        hitsTaken: 5,
        hitsRequired: 25,
        active: true,
        auraSlowed: false,
        absorbedByVioletId: null,
      },
    ],
    [
      're:9,9:0',
      {
        id: 're:9,9:0',
        type: 'orange',
        x: 5500,
        y: 5500,
        vx: 0,
        vy: 0,
        hitsTaken: 0,
        hitsRequired: 1,
        active: false,
        auraSlowed: false,
        absorbedByVioletId: null,
      },
    ],
  ]);

  const res = mergeEnemyDeltaList(
    map,
    [
      { id: 're:1,1:1', type: 'fuchsia', x: 715, y: 805, vx: 1.5, vy: 0.2, hitsTaken: 2, hitsRequired: 25, active: true },
      { id: 're:1,1:99', type: 'orange', x: 100, y: 100, vx: 0, vy: 0, hitsTaken: 0, hitsRequired: 1, active: true },
      { id: 'dyn_2_blue', type: 'blue', x: 920, y: 940, vx: 0, vy: 0, hitsTaken: 0, hitsRequired: 65, active: true },
    ],
    ['re:9,9:0'],
    killed,
  );

  assert.deepEqual(res.removedIds, ['re:9,9:0']);
  assert.equal(map.has('re:9,9:0'), false);
  assert.equal(map.has('re:1,1:99'), false);
  assert.equal(map.get('re:1,1:1')?.x, 715);
  assert.equal(map.get('re:1,1:1')?.hitsTaken, 5);
  assert.equal(map.has('dyn_2_blue'), true);
});

test('sanitizePlayerStateInput marks dead players with alive=false when hp=0 or alive=false', () => {
  const deadByHp = sanitizePlayerStateInput({ seq: 1, x: 900, y: 900, hp: 0 });
  assert.ok(deadByHp);
  assert.equal(deadByHp.hp, 0);
  assert.equal(deadByHp.alive, false);

  const deadByFlag = sanitizePlayerStateInput({ seq: 2, x: 900, y: 900, hp: 40, alive: false });
  assert.ok(deadByFlag);
  assert.equal(deadByFlag.alive, false);

  const respawned = sanitizePlayerStateInput({ seq: 3, x: 900, y: 900, hp: 99, alive: true });
  assert.ok(respawned);
  assert.equal(respawned.hp, 99);
  assert.equal(respawned.alive, true);
});

test('mergeDamagedBrickState validates brick keys, clamps health monotonically, and ignores destroyed bricks', () => {
  const damaged = new Map<string, number>();
  const destroyed = new Set<string>(['1,1:0:9']);

  assert.equal(mergeDamagedBrickState(damaged, destroyed, '1,1:0:9', 3), null);
  assert.equal(mergeDamagedBrickState(damaged, destroyed, 'bad-key', 3), null);
  assert.equal(mergeDamagedBrickState(damaged, destroyed, '1,1:0:1', 0), null);
  assert.equal(mergeDamagedBrickState(damaged, destroyed, '1,1:0:1', 6), null);

  const firstHit = mergeDamagedBrickState(damaged, destroyed, '1,1:0:1', 3.456);
  assert.deepEqual(firstHit, { brickKey: '1,1:0:1', health: 3.46 });
  assert.equal(damaged.get('1,1:0:1'), 3.46);

  // Stale higher health is ignored monotonically
  assert.equal(mergeDamagedBrickState(damaged, destroyed, '1,1:0:1', 4), null);
  assert.equal(damaged.get('1,1:0:1'), 3.46);

  const secondHit = mergeDamagedBrickState(damaged, destroyed, '1,1:0:1', 1.2);
  assert.deepEqual(secondHit, { brickKey: '1,1:0:1', health: 1.2 });
});

test('createShipWreckRecord preserves orientation, ship variant color, and turbo scale', () => {
  const redState = sanitizePlayerStateInput({ seq: 1, x: 1000.24, y: 880.76, rot: 450, hp: 0, alive: false });
  assert.ok(redState);
  const redWreck = createShipWreckRecord(redState, '#4ecdc4', () => 0.5);
  assert.equal(redWreck.type, 'ship-wreck');
  assert.equal(redWreck.shape, 0.25);
  assert.equal(redWreck.color, '#e94560');
  assert.equal(redWreck.size, 1);
  assert.equal(redWreck.squadColor, '#4ecdc4');

  const blueState = sanitizePlayerStateInput({ seq: 2, x: 500, y: 500, rot: -90, hp: 0, alive: false, bluePlayerActive: true });
  assert.ok(blueState);
  const blueWreck = createShipWreckRecord(blueState, '#ff6b6b', () => 0.25);
  assert.equal(blueWreck.shape, 0.75);
  assert.equal(blueWreck.color, '#1f4280');

  const blackState = sanitizePlayerStateInput({ seq: 3, x: 600, y: 600, rot: 0, hp: 0, alive: false, blackTurboActive: true });
  assert.ok(blackState);
  const blackWreck = createShipWreckRecord(blackState, '#ff6b6b', () => 0);
  assert.equal(blackWreck.color, '#181a24');
  assert.equal(blackWreck.size, 1.2);
});

test('compactEnemySnapshotForWire strips default fields while preserving non-default state', () => {
  const full: SyncedEnemySnapshot = {
    id: 'dyn_aa11_1_orange',
    type: 'orange',
    x: 500.5,
    y: 600.2,
    vx: 0,
    vy: 0,
    hitsTaken: 0,
    hitsRequired: 1,
    active: true,
    auraSlowed: false,
    absorbedByVioletId: null,
  };
  const compact = compactEnemySnapshotForWire(full);
  assert.deepEqual(compact, { id: 'dyn_aa11_1_orange', type: 'orange', x: 500.5, y: 600.2 });
  assert.ok(JSON.stringify(compact).length < JSON.stringify(full).length * 0.45);

  const blue: SyncedEnemySnapshot = {
    id: 'dyn_aa11_2_blue',
    type: 'blue',
    x: 800,
    y: 900,
    vx: 372.4,
    vy: -120.8,
    hitsTaken: 12,
    hitsRequired: 65,
    active: false,
    auraSlowed: true,
    absorbedByVioletId: 'v1',
  };
  assert.deepEqual(compactEnemySnapshotForWire(blue), {
    id: 'dyn_aa11_2_blue',
    type: 'blue',
    x: 800,
    y: 900,
    vx: 372,
    vy: -121,
    hitsTaken: 12,
    active: false,
    auraSlowed: true,
    absorbedByVioletId: 'v1',
  });
});


