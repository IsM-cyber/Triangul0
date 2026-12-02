import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGameOverWorldSave,
  buildHydratedLoadState,
  buildSaveSnapshot,
  createInitialProfile,
  EMPTY_AMMO,
  START_SPAWN,
  validatePassword,
  validateUsername,
} from './saveRules.ts';

test('validateUsername accepts valid handles and rejects invalid ones', () => {
  assert.deepEqual(validateUsername('Player_01'), { ok: true, value: 'Player_01' });
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('bad user!').ok, false);
  assert.equal(validateUsername({ $gt: '' }).ok, false);
});

test('validatePassword enforces length and string type', () => {
  assert.equal(validatePassword('secret123').ok, true);
  assert.equal(validatePassword('12345').ok, false);
  assert.equal(validatePassword(123456).ok, false);
});

test('buildSaveSnapshot keeps map exploration, ammo, exact spawn, and permanent stains on G press', () => {
  const existing = createInitialProfile('cyber_hero', 'SEED-1');
  const { world, savedRun } = buildSaveSnapshot(
    {
      seed: 'SEED-1',
      exploredRegions: ['1,1', '1,2', '2,2', 'invalid-region'],
      regionScales: { '1,1': 2, '1,2': 2.5, '2,2': 3 },
      score: 4250,
      hits: 89,
      wallsDestroyed: 14,
      playerLives: 74,
      turboCurrent: 8.5,
      currentLevel: 2,
      maxLevelReached: 3,
      currentWeaponId: 6,
      centralRegionTemplate: {
        obstacles: [
          {
            isDestructible: true,
            isBrickWall: true,
            wallType: 'principal',
            orientation: 'horizontal',
            length: 105,
            relX: 0.25,
            relY: 0.75,
          },
        ],
      },
      permanentStains: [
        { type: 'orange', x: 1412.5, y: 1310.2, size: 'large', color: '#ff6600' },
        { type: 'corpse-green', x: 1460, y: 1330, size: 4.5, color: '#00ff00', opacity: 0.3 },
      ],
      ammoCount: { rifle: 15, shotgun: 4, machinegun: 30, sniper: 1, bazooka: 1, minigun: 480 },
      spawn: { x: 1450, y: 1320, regionX: 2, regionY: 2 },
    },
    existing.world,
  );

  assert.deepEqual(world.exploredRegions, ['1,1', '1,2', '2,2']);
  assert.deepEqual(world.regionScales, { '1,1': 2, '1,2': 2.5, '2,2': 3 });
  assert.equal(world.centralRegionTemplate.obstacles[0].length, 105);
  assert.equal(world.centralRegionTemplate.obstacles[0].isDestructible, true);
  assert.equal(world.permanentStains.length, 2);
  assert.equal(world.permanentStains[1].type, 'corpse-green');
  assert.equal(savedRun.hasSavedRun, true);
  assert.equal(savedRun.score, 4250);
  assert.equal(savedRun.hits, 89);
  assert.equal(savedRun.playerLives, 74);
  assert.equal(savedRun.currentLevel, 2);
  assert.equal(savedRun.maxLevelReached, 3);
  assert.equal(savedRun.currentWeaponId, 6);
  // Manual G save keeps ammo and exact player position
  assert.deepEqual(savedRun.ammoCount, {
    rifle: 15,
    shotgun: 4,
    machinegun: 30,
    sniper: 1,
    bazooka: 1,
    minigun: 480,
  });
  assert.deepEqual(savedRun.spawn, { x: 1450, y: 1320, regionX: 2, regionY: 2 });
});

test('buildHydratedLoadState restores saved spawn, ammo, and permanent stains from profile', () => {
  const profile = createInitialProfile('tester', 'SEED-2');
  profile.world.exploredRegions = ['1,1', '0,1', '0,0'];
  profile.world.regionScales = { '1,1': 2, '0,1': 1.5, '0,0': 1 };
  profile.world.permanentStains = [
    { type: 'corpse-fuchsia', x: 220, y: 310, size: 3.2, color: '#ff0066', opacity: 0.25 },
  ];
  profile.savedRun.hasSavedRun = true;
  profile.savedRun.score = 1900;
  profile.savedRun.currentLevel = 2;
  profile.savedRun.ammoCount = { rifle: 10, shotgun: 2, machinegun: 9, sniper: 1, bazooka: 1, minigun: 200 };
  profile.savedRun.spawn = { x: 200, y: 300, regionX: 0, regionY: 0 };

  const hydrated = buildHydratedLoadState(profile);
  assert.deepEqual(hydrated.exploredRegions, ['1,1', '0,1', '0,0']);
  assert.equal(hydrated.score, 1900);
  assert.equal(hydrated.currentLevel, 2);
  assert.deepEqual(hydrated.ammoCount, { rifle: 10, shotgun: 2, machinegun: 9, sniper: 1, bazooka: 1, minigun: 200 });
  assert.deepEqual(hydrated.spawn, { x: 200, y: 300, regionX: 0, regionY: 0 });
  assert.equal(hydrated.permanentStains.length, 1);
  assert.equal(hydrated.permanentStains[0].type, 'corpse-fuchsia');
});

test('buildGameOverWorldSave keeps explored map and permanent stains while resetting run, ammo, and start spawn', () => {
  const existing = createInitialProfile('runner', 'SEED-3');
  const { world, savedRun } = buildGameOverWorldSave(
    {
      exploredRegions: ['1,1', '1,0', '2,0'],
      regionScales: { '1,1': 2, '1,0': 1.5, '2,0': 2 },
      permanentStains: [
        { type: 'orange', x: 880, y: 890, size: 'medium', color: '#ff9900' },
        { type: 'corpse-green', x: 1320, y: 310, size: 4, color: '#00ff00', opacity: 0.3 },
      ],
      spawn: { x: 1320, y: 310, regionX: 2, regionY: 0 },
      ammoCount: { rifle: 5, shotgun: 3, machinegun: 10, sniper: 1, bazooka: 1, minigun: 150 },
      score: 9999,
      maxLevelReached: 4,
    },
    existing.world,
  );

  assert.deepEqual(world.exploredRegions, ['1,1', '1,0', '2,0']);
  assert.equal(world.permanentStains.length, 2);
  assert.equal(savedRun.score, 0);
  assert.equal(savedRun.playerLives, 99);
  assert.deepEqual(savedRun.ammoCount, EMPTY_AMMO);
  assert.deepEqual(savedRun.spawn, START_SPAWN);
  assert.equal(savedRun.maxLevelReached, 4);
});

test('buildSaveSnapshot upgrades currentLevel when exploredRegions grew right before G press', () => {
  const existing = createInitialProfile('explorer', 'SEED-4');
  const { savedRun } = buildSaveSnapshot(
    {
      exploredRegions: ['1,1', '0,1', '0,0'],
      currentLevel: 0,
      maxLevelReached: 0,
      score: 150,
    },
    existing.world,
  );

  assert.equal(savedRun.currentLevel, 2);
  assert.equal(savedRun.maxLevelReached, 2);
  assert.equal(savedRun.score, 150);
});

test('buildSaveSnapshot preserves corpse stains even when thousands of brick stains exist', () => {
  const existing = createInitialProfile('slayer', 'SEED-5');
  const corpseStain = { type: 'corpse-fuchsia' as const, x: 1460, y: 920, size: 3.1, color: '#ff0066', opacity: 0.3 };
  const orangeStain = { type: 'orange' as const, x: 1420, y: 880, size: 'large' as const, color: '#ff6600' };
  const brickFlood = Array.from({ length: 2200 }, (_, i) => ({
    type: 'brick' as const,
    x: 100 + i,
    y: 200,
    size: 0.5,
  }));

  const { world } = buildSaveSnapshot(
    {
      permanentStains: [corpseStain, orangeStain, ...brickFlood],
    },
    existing.world,
  );

  assert.equal(world.permanentStains.length, 1800);
  assert.equal(world.permanentStains.some((s) => s.type === 'corpse-fuchsia'), true);
  assert.equal(world.permanentStains.some((s) => s.type === 'orange'), true);
});

test('buildHydratedLoadState handles legacy profiles missing permanentStains and destroyedBricks cleanly', () => {
  const legacyProfile = createInitialProfile('legacy', 'SEED-6');
  delete (legacyProfile.world as unknown as Record<string, unknown>).permanentStains;
  delete (legacyProfile.world as unknown as Record<string, unknown>).destroyedBricks;
  const hydrated = buildHydratedLoadState(legacyProfile);
  assert.deepEqual(hydrated.permanentStains, []);
  assert.deepEqual(hydrated.destroyedBricks, []);
  assert.equal(hydrated.currentWeaponId, 0);
});

test('destroyedBricks persist across both manual save and Game Over, while death resets weapon to CONTACT (0)', () => {
  const existing = createInitialProfile('builder', 'SEED-7');
  const { world } = buildSaveSnapshot(
    {
      destroyedBricks: ['1,1:3:0', '1,1:3:1', 'bad-key'],
      currentWeaponId: 6,
    },
    existing.world,
  );
  assert.deepEqual(world.destroyedBricks, ['1,1:3:0', '1,1:3:1']);

  const afterDeath = buildGameOverWorldSave(
    {
      destroyedBricks: ['1,1:3:2'],
      currentWeaponId: 6,
    },
    world,
  );
  assert.deepEqual(afterDeath.world.destroyedBricks, ['1,1:3:0', '1,1:3:1', '1,1:3:2']);
  assert.equal(afterDeath.savedRun.hasSavedRun, true);
  assert.equal(afterDeath.savedRun.currentWeaponId, 0);
  assert.equal(afterDeath.savedRun.bluePlayerActive, false);
});

test('bluePlayerActive persists on manual G save and resets on Game Over', () => {
  const existing = createInitialProfile('blue', 'SEED-8');
  const { world, savedRun } = buildSaveSnapshot(
    {
      bluePlayerActive: true,
      currentWeaponId: 2,
    },
    existing.world,
  );
  assert.equal(savedRun.bluePlayerActive, true);

  const hydrated = buildHydratedLoadState({
    ...existing,
    world,
    savedRun,
  });
  assert.equal(hydrated.bluePlayerActive, true);

  const afterDeath = buildGameOverWorldSave(
    { bluePlayerActive: true, blackTurboActive: true, decompressionMode: true },
    world,
  );
  assert.equal(afterDeath.savedRun.bluePlayerActive, false);
  assert.equal(afterDeath.savedRun.blackTurboActive, false);
});

test('corpse-blue stains and blueHits persist cleanly across save and load', () => {
  const existing = createInitialProfile('blue_slayer', 'SEED-9');
  const { world, savedRun } = buildSaveSnapshot(
    {
      bluePlayerActive: true,
      blueHits: 3,
      permanentStains: [
        { type: 'corpse-blue', x: 1120, y: 980, size: 3.4, color: '#1e90ff', opacity: 0.3 },
      ],
    },
    existing.world,
  );
  assert.equal(world.permanentStains.length, 1);
  assert.equal(world.permanentStains[0].type, 'corpse-blue');
  assert.equal(savedRun.blueHits, 3);

  const hydrated = buildHydratedLoadState({ ...existing, world, savedRun });
  assert.equal(hydrated.blueHits, 3);
  assert.equal(hydrated.permanentStains[0].type, 'corpse-blue');
});

test('bestiAzul rules: only spawns when blue, intermediate size, longer tentacles, faster pursuit, 3-glob acid spit', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const {
    BLUE_BEAST_SPEC,
    shouldSpawnBlueBeast,
    getBlueBeastRegionPool,
    selectBlueBeastCandidateRegions,
    isBlueSpawnSeparated,
    segmentHitsRect,
    computeBlueBeastVelocity,
    createAcidSpitVolley,
    createAcidPoolShape,
    createPermanentAcidStains,
  } = require('../../public/blueBeastLogic.js');

  assert.equal(BLUE_BEAST_SPEC.maxCount, 10);
  assert.equal(shouldSpawnBlueBeast({ bluePlayerActive: false, blueEnemiesCount: 0 }), false);
  assert.equal(shouldSpawnBlueBeast({ bluePlayerActive: true, blueEnemiesCount: 0 }), true);
  assert.equal(shouldSpawnBlueBeast({ bluePlayerActive: true, blueEnemiesCount: 9 }), true);
  assert.equal(shouldSpawnBlueBeast({ bluePlayerActive: true, blueEnemiesCount: 10 }), false);

  const regionPool = getBlueBeastRegionPool(1, 1);
  assert.equal(regionPool.length, 25);
  const candidateRegions = selectBlueBeastCandidateRegions(
    1,
    1,
    [{ x: 900, y: 900 }, { x: 1500, y: 900 }],
    600,
    600,
  );
  assert.equal(candidateRegions.length, 25);
  // Empty regions appear before occupied regions (1,1) and (2,1)
  assert.equal(
    (candidateRegions[0].x === 1 && candidateRegions[0].y === 1) ||
      (candidateRegions[0].x === 2 && candidateRegions[0].y === 1),
    false,
  );
  assert.equal(isBlueSpawnSeparated(900, 900, 900, 900, []), false);
  assert.equal(isBlueSpawnSeparated(1300, 900, 900, 900, [{ x: 1500, y: 900 }]), false);
  assert.equal(isBlueSpawnSeparated(1300, 900, 900, 900, [{ x: 2000, y: 1600 }]), true);

  assert.ok(BLUE_BEAST_SPEC.radius > 20 && BLUE_BEAST_SPEC.radius < 80);
  assert.ok(BLUE_BEAST_SPEC.tentacles.length > 60);
  assert.ok(BLUE_BEAST_SPEC.tentacles.count >= 6);
  assert.ok(BLUE_BEAST_SPEC.tentacles.reactionDistance > 300);
  assert.ok(BLUE_BEAST_SPEC.baseSpeed > 5.0);

  const enemy = { x: 100, y: 100, nextLungeAt: 0, lungeUntil: 0 };
  const vel = computeBlueBeastVelocity(enemy, 300, 100, 3, 0, 1000);
  const speed = Math.hypot(vel.vx, vel.vy);
  assert.equal(vel.isLunging, true);
  assert.ok(speed > 5.0);

  const volley = createAcidSpitVolley(100, 100, BLUE_BEAST_SPEC.radius, 300, 100, 1000);
  assert.equal(volley.length, 3);
  assert.ok(volley[1].vx > BLUE_BEAST_SPEC.lungeSpeed);
  assert.ok(volley[1].damage > 0);
  assert.ok(volley[0].tailScale > 1.8);
  assert.ok(Array.isArray(volley[0].trailDots) && volley[0].trailDots.length >= 2);

  // Swept collision catches fast acid crossing a thin 2px brick wall
  const thinBrick = { left: 200, right: 202, top: 80, bottom: 120 };
  const hitT = segmentHitsRect(190, 100, 212, 100, thinBrick, 5);
  assert.ok(hitT >= 0 && hitT < 1);
  assert.equal(segmentHitsRect(190, 200, 212, 200, thinBrick, 5), -1);

  const poolShape = createAcidPoolShape(22);
  assert.ok(Array.isArray(poolShape.clusters) && poolShape.clusters.length >= 8);
  assert.ok(Array.isArray(poolShape.satellites) && poolShape.satellites.length >= 5);

  const stains = createPermanentAcidStains(500, 500, 22);
  assert.ok(stains.length >= 12 && stains.length <= 20);
  assert.equal(stains.every((s: { type: string }) => s.type === 'acid'), true);

  const profile = createInitialProfile('acid_saver', 'SEED-ACID');
  const saved = buildSaveSnapshot({ permanentStains: stains }, profile.world);
  assert.equal(saved.world.permanentStains.length, stains.length);
  assert.equal(saved.world.permanentStains[0].type, 'acid');
});

test('bestiAzul dual-circle: inner core handles collisions while outer celeste aura slows the beast', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const {
    BLUE_BEAST_SPEC,
    getBlueBeastCollisionRadius,
    getBlueBeastOuterRadius,
    circleOverlapsRect,
    computeBlueBeastSpeedFactor,
    resolveBlueBeastCoreSeparation,
  } = require('../../public/blueBeastLogic.js');

  assert.ok(BLUE_BEAST_SPEC.coreRadius > 20 && BLUE_BEAST_SPEC.coreRadius < BLUE_BEAST_SPEC.outerRadius);
  assert.equal(getBlueBeastCollisionRadius({ type: 'blue', radius: 45, coreRadius: 24 }), 24);
  assert.equal(getBlueBeastOuterRadius({ type: 'blue', radius: 45 }), 45);
  assert.equal(getBlueBeastCollisionRadius({ type: 'fuchsia', radius: 20 }), 20);
  assert.equal(getBlueBeastCollisionRadius({ type: 'green', radius: 80 }), 80);

  const wall = { left: 135, right: 160, top: 80, bottom: 120 };
  // Distance from center (100, 100) to wall left (135) is 35px:
  // Outer celeste circle (45px) overlaps wall, inner core (24px) does NOT collide!
  assert.equal(circleOverlapsRect(100, 100, BLUE_BEAST_SPEC.outerRadius, wall), true);
  assert.equal(circleOverlapsRect(100, 100, BLUE_BEAST_SPEC.coreRadius, wall), false);

  assert.equal(computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 0, auraSlowContacts: 0, auraSlowUntil: 0 }, 1000), 1);
  const oneContactSpeed = computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 0, auraSlowContacts: 1, auraSlowUntil: 0 }, 1000);
  const grazeSpeed = computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 0, auraSlowContacts: 0, auraSlowUntil: 1500 }, 1000);
  const multiContactSpeed = computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 1, auraSlowContacts: 1, auraSlowUntil: 0 }, 1000);
  assert.ok(oneContactSpeed < 1 && oneContactSpeed > 0.4);
  assert.ok(grazeSpeed < 1 && grazeSpeed > 0.4);
  assert.ok(multiContactSpeed < oneContactSpeed && multiContactSpeed >= 0.3);

  // Only outer celeste circles overlap (dist = 60 < 90), cores (24+24=48) do NOT collide -> no push
  const aFar = { type: 'blue', x: 100, y: 100, coreRadius: 24 };
  const bFar = { type: 'blue', x: 160, y: 100, coreRadius: 24 };
  assert.equal(resolveBlueBeastCoreSeparation([aFar, bFar]), 0);
  assert.equal(aFar.x, 100);
  assert.equal(bFar.x, 160);

  // Inner cores overlap (dist = 30 < 48) -> cores separate cleanly
  const aClose = { type: 'blue', x: 100, y: 100, coreRadius: 24 };
  const bClose = { type: 'blue', x: 130, y: 100, coreRadius: 24 };
  assert.equal(resolveBlueBeastCoreSeparation([aClose, bClose]), 1);
  assert.ok(bClose.x - aClose.x >= 47.99);
});

test('green beast tentacle destruction mid-frame never throws TypeError or breaks updateTentacles', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const tentacleCode = fs.readFileSync(path.resolve(process.cwd(), 'public/tentacleSystem.js'), 'utf8');

  const greenEnemy = {
    id: 'green_test_1',
    type: 'green',
    x: 500,
    y: 500,
    radius: 80,
    active: true,
    speedX: 5,
    speedY: 0,
    tentacleWavePhase: 0,
    tentacleSlowApplied: false,
  };

  const gameState = {
    gameActive: true,
    playerLives: 99,
    playerX: 1200,
    playerY: 1200,
    playerSpeed: 3.75,
    score: 0,
    enemies: [greenEnemy],
    projectiles: [],
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: { spawnParticle: () => {} },
    WEAPON_SYSTEM: { removeProjectile: () => {} },
    SOUND_SYSTEM: null,
    updateScoreDisplay: () => {},
    updateHealthBar: () => {},
    endGame: () => {},
    window: { SOUND_SYSTEM: null, CANVAS_RENDER: { spawnParticle: () => {} } },
    document: {
      createElement: () => ({ className: '', style: { cssText: '' }, classList: { add: () => {}, remove: () => {} }, remove: () => {} }),
      getElementById: () => ({ appendChild: () => {} }),
    },
    Math,
    Date,
    Set,
    Map,
    setTimeout: () => 0,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${tentacleCode}; this.__TENTACLE_SYSTEM = TENTACLE_SYSTEM;`, sandbox);
  const TENTACLE_SYSTEM = sandbox.__TENTACLE_SYSTEM as {
    activeTentacles: Map<string, Array<{ segments: Array<{ x: number; y: number }> }>>;
    createTentaclesForGreenEnemy: (e: typeof greenEnemy) => unknown;
    updateTentacles: (e: typeof greenEnemy, dt: number) => void;
    removeAllTentaclesForEnemy: (id: string) => void;
  };

  TENTACLE_SYSTEM.createTentaclesForGreenEnemy(greenEnemy);
  TENTACLE_SYSTEM.updateTentacles(greenEnemy, 0);

  const tentacles = TENTACLE_SYSTEM.activeTentacles.get(greenEnemy.id)!;
  assert.equal(tentacles.length, 5);
  const seg0 = tentacles[0].segments[0];
  const segLast = tentacles[0].segments[tentacles[0].segments.length - 1];

  // Fire lethal projectiles directly onto segment 0 and the last segment simultaneously
  gameState.projectiles.push(
    { x: seg0.x, y: seg0.y, damage: 50, weaponType: 'rifle', penetrating: false } as never,
    { x: segLast.x, y: segLast.y, damage: 50, weaponType: 'rifle', penetrating: false } as never,
  );

  // Previously this threw TypeError: Cannot set properties of undefined (setting 'targetX')
  assert.doesNotThrow(() => {
    TENTACLE_SYSTEM.updateTentacles(greenEnemy, 0.016);
    TENTACLE_SYSTEM.updateTentacles(greenEnemy, 0.016);
  });
  assert.equal(tentacles[0].segments.length, 4);

  // Destroy every remaining segment across all tentacles via updateTentacles
  while (TENTACLE_SYSTEM.activeTentacles.has(greenEnemy.id)) {
    const aliveList = TENTACLE_SYSTEM.activeTentacles.get(greenEnemy.id)!;
    if (aliveList.length === 0) break;
    const firstSeg = aliveList[0].segments[0];
    gameState.projectiles.push({ x: firstSeg.x, y: firstSeg.y, damage: 99, weaponType: 'bazooka', penetrating: false } as never);
    assert.doesNotThrow(() => {
      TENTACLE_SYSTEM.updateTentacles(greenEnemy, 0.016);
    });
  }

  // Ensure speed restoration cannot run twice
  greenEnemy.tentacleSlowApplied = true;
  TENTACLE_SYSTEM.removeAllTentaclesForEnemy(greenEnemy.id);
  const speedOnce = gameState.playerSpeed;
  TENTACLE_SYSTEM.removeAllTentaclesForEnemy(greenEnemy.id);
  assert.equal(gameState.playerSpeed, speedOnce);
});

test('SOUND_SYSTEM does not leak voices on looped/stopped sounds and recovers cleanly across death and restart', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const soundCode = fs.readFileSync(path.resolve(process.cwd(), 'public/soundSystem.js'), 'utf8');

  let resumeCount = 0;
  class FakeAudioContext {
    state = 'suspended';
    destination = {};
    resume() {
      resumeCount++;
      this.state = 'running';
      return Promise.resolve();
    }
    createGain() {
      return {
        gain: { value: 1 },
        connect: () => {},
        disconnect: () => {},
      };
    }
    createBufferSource() {
      const src = {
        buffer: null,
        playbackRate: { value: 1 },
        loop: false,
        onended: null as null | (() => void),
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: () => {
          if (typeof src.onended === 'function') src.onended();
        },
      };
      return src;
    }
    decodeAudioData(buf: ArrayBuffer) {
      return Promise.resolve({ duration: 1, length: buf.byteLength });
    }
  }

  let failBrickOnce = true;
  const requestedUrls: string[] = [];
  const sandbox: Record<string, unknown> = {
    window: { AudioContext: FakeAudioContext },
    fetch: async (url: string) => {
      requestedUrls.push(url);
      if (url.includes('brick_hit') && failBrickOnce) {
        failBrickOnce = false;
        throw new Error('transient network error');
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(16),
      };
    },
    console: { log: () => {}, warn: () => {}, error: () => {} },
    Date,
    Math,
    Set,
    Object,
    Array,
    encodeURI,
  };
  vm.createContext(sandbox);
  vm.runInContext(soundCode, sandbox);
  const SOUND_SYSTEM = (sandbox.window as { SOUND_SYSTEM: {
    init: () => void;
    ensureLoaded: (m: Record<string, string>) => Promise<unknown>[];
    buffers: Record<string, unknown>;
    voiceCounts: Record<string, number>;
    play: (name: string, vol?: number, pitch?: number, loop?: boolean, forceStop?: boolean) => { source: unknown } | null;
    stop: (name: string) => void;
    stopAll: (opts?: { except?: string[] }) => void;
  } }).SOUND_SYSTEM;

  SOUND_SYSTEM.init();
  const catalog = {
    turbo_on: 'sounds/turbo.mp3',
    shot_machinegun: 'sounds/machinegun.mp3',
    low_health_warn: 'sounds/vidaBaja.mp3',
    organic_explosion: 'sounds/explosionOrganica.mp3',
    brick_hit: 'sounds/brick_hit.mp3',
    ammo_pickup: 'sounds/AMMO PICKUP.mp3',
    game_over: 'sounds/game_over.mp3',
  };
  await Promise.all(SOUND_SYSTEM.ensureLoaded(catalog));
  // brick_hit failed transiently on first pass -> ensureLoaded retries and succeeds on respawn
  assert.equal(Boolean(SOUND_SYSTEM.buffers.brick_hit), false);
  assert.equal(requestedUrls.includes('sounds/AMMO%20PICKUP.mp3'), true);
  await Promise.all(SOUND_SYSTEM.ensureLoaded(catalog));
  assert.equal(Boolean(SOUND_SYSTEM.buffers.brick_hit), true);

  // Simulate 25 turbo + machinegun + low-health cycles that previously leaked voiceCounts forever
  for (let i = 0; i < 25; i++) {
    SOUND_SYSTEM.play('turbo_on', 0.5, 1, true, true);
    SOUND_SYSTEM.play('shot_machinegun', 0.5, 1, true, true);
    SOUND_SYSTEM.play('low_health_warn', 0.4, 1, true, false);
    SOUND_SYSTEM.stop('turbo_on');
    SOUND_SYSTEM.stop('shot_machinegun');
    SOUND_SYSTEM.stop('low_health_warn');
  }
  assert.equal(SOUND_SYSTEM.voiceCounts.turbo_on || 0, 0);
  assert.equal(SOUND_SYSTEM.voiceCounts.shot_machinegun || 0, 0);
  assert.equal(SOUND_SYSTEM.voiceCounts.low_health_warn || 0, 0);

  // Priority-1 sounds (like organic_explosion, brick_hit, ammo_pickup) must STILL play!
  assert.ok(SOUND_SYSTEM.play('organic_explosion', 0.7, 1));
  assert.ok(SOUND_SYSTEM.play('brick_hit', 0.4, 1));
  assert.ok(SOUND_SYSTEM.play('ammo_pickup', 0.6, 1));
  assert.ok(resumeCount >= 1);

  // Simulate dying while looped sounds are active -> stopAll except game_over, then play game_over
  SOUND_SYSTEM.play('shot_machinegun', 0.5, 1, true, true);
  SOUND_SYSTEM.play('turbo_on', 0.5, 1, true, true);
  SOUND_SYSTEM.stopAll({ except: ['game_over'] });
  assert.equal(SOUND_SYSTEM.voiceCounts.shot_machinegun || 0, 0);
  assert.equal(SOUND_SYSTEM.voiceCounts.turbo_on || 0, 0);
  const overHandle = SOUND_SYSTEM.play('game_over', 0.6, 1);
  assert.ok(overHandle);

  // Simulate clicking Reintentar (stopAll) -> all sounds including low_health_warn & brick_hit play cleanly
  SOUND_SYSTEM.stopAll();
  assert.ok(SOUND_SYSTEM.play('low_health_warn', 0.4, 1, true, false));
  assert.ok(SOUND_SYSTEM.play('brick_hit', 0.4, 1));
});



