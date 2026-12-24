import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGameOverWorldSave,
  buildHydratedLoadState,
  buildSaveSnapshot,
  createInitialProfile,
  createInitialWorldState,
  CURRENT_SAVE_SCHEMA_VERSION,
  EMPTY_AMMO,
  migrateProfileToLatestSchema,
  resolveSafeRegion11HomeBase,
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
  // bestiAzul slows down when its celeste aura overlaps blue slow zones (0.52 / 0.36)
  const blueOnSlow = computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 1, auraSlowContacts: 0, auraSlowUntil: 0 }, 1000);
  assert.ok(blueOnSlow < 1 && blueOnSlow > 0.4);
  const oneContactSpeed = computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 0, auraSlowContacts: 1, auraSlowUntil: 0 }, 1000);
  const grazeSpeed = computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 0, auraSlowContacts: 0, auraSlowUntil: 1500 }, 1000);
  const multiContactSpeed = computeBlueBeastSpeedFactor({ type: 'blue', slowZonesCount: 1, auraSlowContacts: 1, auraSlowUntil: 0 }, 1000);
  assert.ok(oneContactSpeed < 1 && oneContactSpeed > 0.4);
  assert.ok(grazeSpeed < 1 && grazeSpeed > 0.4);
  assert.ok(multiContactSpeed < oneContactSpeed && multiContactSpeed >= 0.3);
  // Normal beasts stack slow zones up to cap 3 (min 12.5%, never stalled)
  assert.equal(computeBlueBeastSpeedFactor({ type: 'orange', slowZonesCount: 5 }, 1000), 0.125);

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
    spawn_start: 'sounds/spawn.mp3',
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

  // Multiple spawn_start instances (e.g. looped Black Turbo sonar + one-shot spawn): stop('spawn_start') must stop ALL
  SOUND_SYSTEM.play('spawn_start', 1.0, 1.5, true, false);
  SOUND_SYSTEM.play('spawn_start', 0.6, 1.0, false, false);
  assert.equal(SOUND_SYSTEM.voiceCounts.spawn_start, 2);
  SOUND_SYSTEM.stop('spawn_start');
  assert.equal(SOUND_SYSTEM.voiceCounts.spawn_start || 0, 0);

  // Priority-1 sounds (like organic_explosion, brick_hit, ammo_pickup) must STILL play!
  assert.ok(SOUND_SYSTEM.play('organic_explosion', 0.7, 1));
  assert.ok(SOUND_SYSTEM.play('brick_hit', 0.4, 1));
  assert.ok(SOUND_SYSTEM.play('ammo_pickup', 0.6, 1));
  assert.ok(resumeCount >= 1);

  // Simulate dying while looped sonar & weapon sounds are active -> stopAll except game_over, then play game_over
  SOUND_SYSTEM.play('spawn_start', 1.0, 1.5, true, false);
  SOUND_SYSTEM.play('shot_machinegun', 0.5, 1, true, true);
  SOUND_SYSTEM.play('turbo_on', 0.5, 1, true, true);
  SOUND_SYSTEM.stopAll({ except: ['game_over'] });
  assert.equal(SOUND_SYSTEM.voiceCounts.spawn_start || 0, 0);
  assert.equal(SOUND_SYSTEM.voiceCounts.shot_machinegun || 0, 0);
  assert.equal(SOUND_SYSTEM.voiceCounts.turbo_on || 0, 0);
  const overHandle = SOUND_SYSTEM.play('game_over', 0.6, 1);
  assert.ok(overHandle);

  // Simulate clicking Reintentar or exiting to title (stopAll) -> clears sonar & allows fresh sounds
  SOUND_SYSTEM.play('spawn_start', 1.0, 1.5, true, false);
  SOUND_SYSTEM.stopAll();
  assert.equal(SOUND_SYSTEM.voiceCounts.spawn_start || 0, 0);
  assert.ok(SOUND_SYSTEM.play('low_health_warn', 0.4, 1, true, false));
  assert.ok(SOUND_SYSTEM.play('brick_hit', 0.4, 1));
  SOUND_SYSTEM.stopAll();

  await Promise.all(
    SOUND_SYSTEM.ensureLoaded({
      ship_idle: 'assets/aistudio/IDLE_40739431.mp3',
      ship_move: 'assets/aistudio/IDLE_40739431.mp3',
      energy_recharge: 'assets/aistudio/recargaEnergetica_a00758fe.mp3',
    }),
  );

  // Verify idle/move background ducking and energy_recharge priority 2
  const idleHandle = SOUND_SYSTEM.play('ship_idle', 0.725, 1, true, false) as unknown as {
    gainNode: { gain: { value: number } };
  };
  assert.ok(idleHandle, 'ship_idle plays at full reduced base volume when nothing else is happening');
  assert.equal(idleHandle.gainNode.gain.value, 0.725);

  const rechargeHandle = SOUND_SYSTEM.play('energy_recharge', 1.15, 1, true, true) as unknown as {
    gainNode: { gain: { value: number } };
  };
  assert.ok(rechargeHandle, 'energy_recharge plays cleanly');
  assert.equal(rechargeHandle.gainNode.gain.value, 1.15);
  assert.ok(
    idleHandle.gainNode.gain.value < 0.25,
    'ship_idle ducks into background while energy_recharge is active'
  );

  SOUND_SYSTEM.stop('energy_recharge');
  // Simular que pasó la ventana de hold para recuperar protagonismo cuando no pasa nada
  (SOUND_SYSTEM as unknown as { lastForegroundEventTime: number; updateAmbientDucking: (t?: number) => number }).lastForegroundEventTime = 0;
  (SOUND_SYSTEM as unknown as { updateAmbientDucking: (t?: number) => number }).updateAmbientDucking(Date.now());
  assert.equal(
    idleHandle.gainNode.gain.value,
    0.725,
    'ship_idle regains prominence once foreground sounds finish'
  );
  SOUND_SYSTEM.stopAll();
});

test('violet permanent stains and violetHits persist cleanly across save and load', () => {
  const existing = createInitialProfile('violet_slayer', 'SEED-VIOLET');
  const { world, savedRun } = buildSaveSnapshot(
    {
      violetHits: 2,
      permanentStains: [
        { type: 'violet', x: 2640, y: 1120, size: 22.5, color: '#7b2cbf', opacity: 0.45, shape: 0.3 },
      ],
    },
    existing.world,
  );
  assert.equal(world.permanentStains.length, 1);
  assert.equal(world.permanentStains[0].type, 'violet');
  assert.equal(world.permanentStains[0].size, 22.5);
  assert.equal(savedRun.violetHits, 2);

  const hydrated = buildHydratedLoadState({ ...existing, world, savedRun });
  assert.equal(hydrated.violetHits, 2);
  assert.equal(hydrated.permanentStains[0].type, 'violet');
});

test('WEAPON_SYSTEM stops minigun cleanly on weapon switch during spin-up and active firing', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const weaponCode = fs.readFileSync(path.resolve(process.cwd(), 'public/weaponSystem.js'), 'utf8');

  let nextTimerId = 1;
  const timeouts = new Map<number, { fn: () => void; delay: number }>();
  const intervals = new Map<number, { fn: () => void; delay: number }>();
  const stoppedSounds: string[] = [];

  const gameState = {
    gameStarted: true,
    gameActive: true,
    isPaused: false,
    mergingEnemies: false,
    canShoot: true,
    playerX: 900,
    playerY: 900,
    playerRotation: 0,
    mouseX: 400,
    mouseY: 300,
    cameraX: 0,
    cameraY: 0,
    projectiles: [] as Array<{ weaponType: string }>,
    ammoCount: {
      rifle: 15,
      shotgun: 4,
      machinegun: 30,
      sniper: 1,
      bazooka: 1,
      minigun: 500,
    },
  };

  let fakeNow = 10_000;
  class FakeDate extends Date {
    static override now() {
      return fakeNow;
    }
  }

  const sandbox: Record<string, unknown> = {
    gameState,
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: { spawnParticle: () => {} },
    SOUND_SYSTEM: {
      play: () => ({}),
      stop: (name: string) => stoppedSounds.push(name),
    },
    COOLDOWN_SYSTEM: {
      incrementShots: () => false,
    },
    document: {
      createElement: () => ({
        className: '',
        style: { cssText: '', setProperty: () => {} },
        classList: { add: () => {}, remove: () => {} },
        remove: () => {},
      }),
      getElementById: (id: string) =>
        id === 'world-container'
          ? { appendChild: () => {}, style: {}, className: '', classList: { add: () => {}, remove: () => {} } }
          : null,
    },
    Math,
    Date: FakeDate,
    Set,
    setTimeout: (fn: () => void, delay = 0) => {
      const id = nextTimerId++;
      timeouts.set(id, { fn, delay });
      return id;
    },
    clearTimeout: (id: number) => {
      timeouts.delete(id);
    },
    setInterval: (fn: () => void, delay = 0) => {
      const id = nextTimerId++;
      intervals.set(id, { fn, delay });
      return id;
    },
    clearInterval: (id: number) => {
      intervals.delete(id);
    },
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${weaponCode}; this.__WEAPON_SYSTEM = WEAPON_SYSTEM;`, sandbox);
  const WEAPON_SYSTEM = sandbox.__WEAPON_SYSTEM as {
    init: () => void;
    switchWeapon: (id: number) => void;
    startMinigun: () => void;
    stopMinigun: () => void;
    shootMinigun: () => void;
    shoot: (x: number, y: number, tx: number, ty: number) => Array<{ weaponType: string }>;
    currentWeapon: { id: number; type: string };
    isMouseDown: boolean;
    minigunSpinning: boolean;
    minigunInterval: number | null;
    minigunSpinTimer: number | null;
  };

  WEAPON_SYSTEM.init();

  // Case 1: Start minigun -> switch away mid spin-up -> switch back & start -> switch away again
  WEAPON_SYSTEM.switchWeapon(6);
  WEAPON_SYSTEM.isMouseDown = true;
  WEAPON_SYSTEM.startMinigun();
  assert.equal(WEAPON_SYSTEM.minigunSpinning, true);
  assert.equal(timeouts.size, 1);

  WEAPON_SYSTEM.switchWeapon(1); // Rifle mid spin-up
  assert.equal(WEAPON_SYSTEM.minigunSpinning, false);
  assert.equal(WEAPON_SYSTEM.minigunSpinTimer, null);
  assert.equal(timeouts.size, 0);

  WEAPON_SYSTEM.switchWeapon(6);
  WEAPON_SYSTEM.startMinigun();
  WEAPON_SYSTEM.switchWeapon(0); // Contact mid spin-up while isMouseDown still true

  // Flush any timeouts/intervals that could exist: zero minigun projectiles may spawn
  for (const [, entry] of Array.from(timeouts.entries())) entry.fn();
  for (const [, entry] of Array.from(intervals.entries())) entry.fn();
  assert.equal(gameState.projectiles.length, 0);
  assert.equal(WEAPON_SYSTEM.minigunInterval, null);

  // Case 2: Spin up completely, fire several minigun bullets, then switch to Rifle while holding fire
  WEAPON_SYSTEM.switchWeapon(6);
  WEAPON_SYSTEM.isMouseDown = true;
  WEAPON_SYSTEM.startMinigun();
  assert.equal(timeouts.size, 1);
  const [[spinId, spinEntry]] = Array.from(timeouts.entries());
  timeouts.delete(spinId);
  fakeNow += 310;
  spinEntry.fn();

  assert.ok(WEAPON_SYSTEM.minigunInterval !== null);
  const fireInterval = intervals.get(WEAPON_SYSTEM.minigunInterval)!;
  assert.equal(fireInterval.delay, 22);

  for (let i = 0; i < 4; i++) {
    fakeNow += 25;
    fireInterval.fn();
  }
  const firedCount = gameState.projectiles.length;
  assert.equal(firedCount, 4);
  assert.equal(gameState.projectiles.every((p) => p.weaponType === 'minigun'), true);

  // Switch to Rifle without releasing mouse button
  WEAPON_SYSTEM.switchWeapon(1);
  assert.equal(WEAPON_SYSTEM.currentWeapon.type, 'rifle');
  assert.equal(WEAPON_SYSTEM.minigunSpinning, false);
  assert.equal(WEAPON_SYSTEM.minigunInterval, null);
  assert.equal(WEAPON_SYSTEM.minigunSpinTimer, null);
  assert.equal(stoppedSounds.includes('shot_minigun'), true);

  // Even if the old interval callback or shootMinigun were somehow invoked late, zero minigun bullets spawn
  fakeNow += 30;
  fireInterval.fn();
  WEAPON_SYSTEM.shootMinigun();
  assert.equal(gameState.projectiles.length, firedCount);

  // New weapon (Rifle) shoots rifle bullets normally
  const rifleProj = WEAPON_SYSTEM.shoot(900, 900, 1100, 900);
  assert.equal(rifleProj.length, 1);
  assert.equal(rifleProj[0].weaponType, 'rifle');
});

test('CANVAS_RENDER draws obstacles in strict order: blue slow zones, then walls, then black blocks', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

  const slowZone = { id: 'slow', x: 900, y: 900, width: 80, height: 80, isSlow: true, isBlack: false, isBrick: false };
  const brickWall = { id: 'wall', x: 910, y: 910, width: 16, height: 8, isBrick: true, isDestructible: true, isBlack: false, health: 5 };
  const blackBlock = { id: 'black', x: 905, y: 905, width: 60, height: 60, isBlack: true, isSlow: false, isBrick: false };

  const gameState = {
    cameraX: 600,
    cameraY: 600,
    obstacles: [blackBlock, brickWall, slowZone],
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    BRICK_SYSTEM: { BRICK_HEALTH: 5 },
    obstacleGrid: {
      // Deliberately scrambled spatial-hash cell order (black -> brick -> slow + duplicate brick)
      getNearbyObstacles: () => [blackBlock, brickWall, slowZone, brickWall],
    },
    document: { getElementById: () => null, createElement: () => ({}) },
    Math,
    Date,
    Set,
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${canvasCode}; this.__CANVAS_RENDER = CANVAS_RENDER;`, sandbox);
  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    logicalW: number;
    logicalH: number;
    getObstacleLayerRank: (o: unknown) => number;
    drawObstacle: (o: { id: string }) => void;
    drawObstacles: () => void;
  };
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  assert.equal(CANVAS_RENDER.getObstacleLayerRank(slowZone), 1);
  assert.equal(CANVAS_RENDER.getObstacleLayerRank(brickWall), 2);
  assert.equal(CANVAS_RENDER.getObstacleLayerRank(blackBlock), 3);

  const drawOrder: string[] = [];
  CANVAS_RENDER.drawObstacle = (o: { id: string }) => {
    drawOrder.push(o.id);
  };

  CANVAS_RENDER.drawObstacles();
  assert.deepEqual(drawOrder, ['slow', 'wall', 'black']);
});

test('createCollisionEffect and detectProjectileObstacleCollision draw collision-flash above black blocks using spatial grid and surface hit coords', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

  let domCreated = 0;
  const brickCalls: Array<{ x: number; y: number }> = [];
  const destroyedBricks: unknown[] = [];

  const brickFront = {
    id: 'brick-front',
    x: 920,
    y: 900,
    width: 8,
    height: 16,
    left: 916,
    right: 924,
    top: 892,
    bottom: 908,
    isBrick: true,
    isDestructible: true,
    health: 5,
  };
  const blackWall = {
    id: 'black-wall',
    x: 940,
    y: 900,
    width: 20,
    height: 40,
    left: 930,
    right: 950,
    top: 880,
    bottom: 920,
    isBlack: true,
    isDestructible: false,
  };
  const brickBehindBlack = {
    id: 'brick-behind',
    x: 958,
    y: 900,
    width: 8,
    height: 16,
    left: 954,
    right: 962,
    top: 892,
    bottom: 908,
    isBrick: true,
    isDestructible: true,
    health: 5,
  };

  let gridQueries = 0;
  const gameState = {
    cameraX: 600,
    cameraY: 600,
    obstacles: [brickFront, blackWall, brickBehindBlack],
    enemies: [],
    projectiles: [],
    acidSpits: [],
    acidPools: [],
    stains: [],
  };

  const drawOps: string[] = [];
  const fakeCtx = {
    clearRect: () => {},
    setTransform: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    arc: () => { drawOps.push('arc'); },
    rect: () => {},
    roundRect: () => {},
    fill: () => { drawOps.push('fill'); },
    stroke: () => {},
    fillRect: () => { drawOps.push('fillRect'); },
    strokeRect: () => {},
    drawImage: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const configCode = fs.readFileSync(path.resolve(process.cwd(), 'public/config.js'), 'utf8');
  const sandbox: Record<string, unknown> = {
    gameState,
    USE_CANVAS_RENDER: true,
    WEAPON_SYSTEM: { BAZOOKA: { areaDamage: 11 } },
    BRICK_SYSTEM: {
      BRICK_HEALTH: 5,
      createBrickImpactEffect: (x: number, y: number) => brickCalls.push({ x, y }),
      applyDamageVisual: () => {},
      destroyBrick: (obs: unknown) => destroyedBricks.push(obs),
    },
    obstacleGrid: {
      getNearbyObstacles: (_x: number, _y: number, _r: number, out?: unknown[]) => {
        gridQueries++;
        const list = [brickBehindBlack, blackWall, brickFront];
        if (Array.isArray(out)) {
          out.length = 0;
          out.push(...list);
          return out;
        }
        return list;
      },
    },
    worldContainer: { appendChild: () => { domCreated++; } },
    document: {
      createElement: () => {
        domCreated++;
        return { className: '', style: { cssText: '' }, remove: () => {} };
      },
      getElementById: () => null,
    },
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    setTimeout: () => 0,
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${configCode}; ${canvasCode}; ${gameFunctionsCode}; this.__CANVAS_RENDER = CANVAS_RENDER;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    particles: Array<{ x: number; y: number; shape: string; color: string }>;
    render: (dt: number) => void;
  };
  CANVAS_RENDER.ctx = fakeCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  const detectCollision = sandbox.detectProjectileObstacleCollision as (
    proj: { x: number; y: number; damage: number; penetrating: boolean; penetrationLoss: number },
    px: number,
    py: number
  ) => number;

  // Sniper shot passes through brickFront (x=916..924), hits blackWall front face at x=930,
  // and must stop there without hitting brickBehindBlack (x=954..962).
  const sniperProj = { x: 965, y: 900, damage: 10, penetrating: true, penetrationLoss: 2 };
  const hitResult = detectCollision(sniperProj, 900, 900);

  assert.equal(hitResult, 1);
  assert.equal(gridQueries, 1);
  assert.equal(domCreated, 0);
  assert.equal(brickFront.health, -5);
  assert.equal(destroyedBricks.includes(brickFront), true);
  assert.equal(brickBehindBlack.health, 5);
  assert.equal(CANVAS_RENDER.particles.length, 1);
  assert.equal(CANVAS_RENDER.particles[0].shape, 'collision-flash');
  assert.ok(Math.abs(CANVAS_RENDER.particles[0].x - 930) < 0.01);
  assert.equal(CANVAS_RENDER.particles[0].y, 900);

  // Rendering frame draws blackWall before drawing collision-flash particle
  drawOps.length = 0;
  CANVAS_RENDER.render(0.016);
  assert.ok(drawOps.includes('arc') && drawOps.includes('fill'));
});

test('WEAPON_SYSTEM creates zero DOM elements in canvas mode and CANVAS_RENDER stain tile cache handles appends and cleanup', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const weaponCode = fs.readFileSync(path.resolve(process.cwd(), 'public/weaponSystem.js'), 'utf8');
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

  let domCreated = 0;
  const offscreenDraws: number[] = [];
  const mainTileDraws: Array<{ dx: number; dy: number }> = [];

  const makeMockCtx = (isMain: boolean) => ({
    clearRect: () => {},
    setTransform: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => { if (!isMain) offscreenDraws.push(1); },
    fill: () => {},
    stroke: () => {},
    fillRect: () => { if (!isMain) offscreenDraws.push(2); },
    drawImage: (_img: unknown, dx: number, dy: number) => {
      if (isMain) mainTileDraws.push({ dx, dy });
    },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  });

  const gameState = {
    cameraX: 0,
    cameraY: 0,
    stains: [
      { type: 'violet', x: 120, y: 120, size: 6, color: '#2b0938', opacity: 0.6, shape: 0.2 },
      { type: 'brick', x: 750, y: 150, size: 0.5, shape: 0.8 },
    ] as Array<Record<string, unknown>>,
    enemies: [],
    projectiles: [],
    obstacles: [],
    acidSpits: [],
    acidPools: [],
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    USE_CANVAS_RENDER: true,
    SOUND_SYSTEM: null,
    COOLDOWN_SYSTEM: null,
    BRICK_SYSTEM: { BRICK_HEALTH: 5, createBrickImpactEffect: () => {}, applyDamageVisual: () => {}, destroyBrick: () => {} },
    document: {
      createElement: (tag: string) => {
        if (tag === 'canvas') {
          return {
            width: 0,
            height: 0,
            getContext: () => makeMockCtx(false),
          };
        }
        domCreated++;
        return { className: '', style: { cssText: '' }, remove: () => {} };
      },
      getElementById: () => null,
    },
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${canvasCode}; ${weaponCode}; this.__CANVAS_RENDER = CANVAS_RENDER; this.__WEAPON_SYSTEM = WEAPON_SYSTEM;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    particles: unknown[];
    drawStains: () => void;
    resetStainCache: () => void;
  };
  const WEAPON_SYSTEM = sandbox.__WEAPON_SYSTEM as {
    init: () => void;
    MINIGUN: unknown;
    SNIPER: unknown;
    BAZOOKA: unknown;
    SHOTGUN: unknown;
    createProjectile: (x: number, y: number, ang: number, w: unknown, i: number) => { element: unknown; x: number; y: number };
    updateProjectile: (p: unknown) => boolean;
    createBazookaExplosion: (x: number, y: number, r: number) => unknown;
    createSniperMuzzleEffect: (x: number, y: number, a: number) => void;
    createBazookaMuzzleEffect: (x: number, y: number, a: number) => void;
  };

  WEAPON_SYSTEM.init();
  const minigunProj = WEAPON_SYSTEM.createProjectile(100, 100, 0, WEAPON_SYSTEM.MINIGUN, 0);
  const bazookaProj = WEAPON_SYSTEM.createProjectile(100, 100, 0, WEAPON_SYSTEM.BAZOOKA, 0);
  WEAPON_SYSTEM.updateProjectile(minigunProj);
  WEAPON_SYSTEM.updateProjectile(bazookaProj);
  WEAPON_SYSTEM.createSniperMuzzleEffect(100, 100, 0);
  WEAPON_SYSTEM.createBazookaMuzzleEffect(100, 100, 0);
  WEAPON_SYSTEM.createBazookaExplosion(200, 200, 60);

  assert.equal(domCreated, 0);
  assert.equal(minigunProj.element, null);
  assert.equal(bazookaProj.element, null);
  assert.ok(CANVAS_RENDER.particles.length >= 35);

  // First drawStains renders visible tiles offscreen once; second frame reuses cache with 0 offscreen draws
  CANVAS_RENDER.ctx = makeMockCtx(true);
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;
  CANVAS_RENDER.drawStains();
  const drawsAfterFirst = offscreenDraws.length;
  const tilesDrawnFirst = mainTileDraws.length;
  assert.ok(drawsAfterFirst > 0);
  assert.equal(tilesDrawnFirst, 2);

  CANVAS_RENDER.drawStains();
  assert.equal(offscreenDraws.length, drawsAfterFirst);
  assert.equal(mainTileDraws.length, tilesDrawnFirst * 2);

  // Appending a new stain in tile (0,0) marks it dirty and redraws cleanly; removing stains also invalidates cache
  gameState.stains.push({ type: 'acid', x: 200, y: 200, size: 3, color: '#8cff00', opacity: 0.3 });
  CANVAS_RENDER.drawStains();
  assert.ok(offscreenDraws.length > drawsAfterFirst);

  const drawsBeforeCleanup = offscreenDraws.length;
  gameState.stains.shift();
  CANVAS_RENDER.drawStains();
  assert.ok(offscreenDraws.length > drawsBeforeCleanup);

  CANVAS_RENDER.resetStainCache();
});

test('violet beast core collision knocks player back and drains exact 1/10 of total health bar per hit', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const configCode = fs.readFileSync(path.resolve(process.cwd(), 'public/config.js'), 'utf8');
  const violetCode = fs.readFileSync(path.resolve(process.cwd(), 'public/violetBeastLogic.js'), 'utf8');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  let fakeNow = 10_000;
  class FakeDate extends Date {
    static now() {
      return fakeNow;
    }
  }

  let endGameCalls = 0;
  const healthBar = { style: { width: '100%', transform: '' } };
  const player = { style: { opacity: '1' } };
  const violet = {
    id: 'v1',
    type: 'violet',
    active: true,
    deadClass: '',
    x: 900,
    y: 900,
    prevX: 900,
    prevY: 900,
    speedX: 0,
    speedY: 0,
    coreRadius: 40,
    outerRadius: 160,
    radius: 160,
    nextContactDamageAt: 0,
  };

  const gameState = {
    gameActive: true,
    mergingEnemies: false,
    blackTurboActive: false,
    spawnInvulnerableUntil: 0,
    playerX: 930,
    playerY: 900,
    playerLives: 99,
    playerSpeed: 3.75,
    enemies: [violet],
    obstacles: [],
    acidSpits: [],
    acidPools: [],
    stains: [],
    projectiles: [],
    useSpatialHash: false,
    lowHealthSoundActive: false,
    lastVioletPoisonAt: fakeNow,
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    healthBar,
    player,
    worldContainer: { appendChild: () => {} },
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: null,
    WEAPON_SYSTEM: { BAZOOKA: { areaDamage: 11 } },
    SOUND_SYSTEM: null,
    BLUE_BEAST_LOGIC: undefined,
    TENTACLE_SYSTEM: { updateTentacles: () => {}, removeAllTentaclesForEnemy: () => {} },
    CollisionSystem: { sweepCircleAgainstObstacles: (_px: number, _py: number, x: number, y: number) => ({ x, y, collision: false, obstacle: null }) },
    obstacleGrid: { getNearbyObstacles: () => [] },
    getActiveEnemies: () => gameState.enemies,
    getEnemySpeedFactor: () => 0,
    separateBlueEnemyCores: () => {},
    detectBorderCollisions: () => {},
    endGame: () => {
      endGameCalls++;
      gameState.gameActive = false;
    },
    document: { createElement: () => ({ className: '', style: { cssText: '' }, remove: () => {} }), getElementById: () => null },
    Math,
    Date: FakeDate,
    Set,
    Map,
    Array,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(
    `${configCode}; ${violetCode}; ${gameFunctionsCode}; this.endGame = () => { this.__onEndGame(); }; this.__updateEnemies = updateEnemies;`,
    Object.assign(sandbox, {
      __onEndGame: () => {
        endGameCalls++;
        gameState.gameActive = false;
      },
    })
  );

  const updateEnemies = sandbox.__updateEnemies as (dt: number) => void;

  // Hit 1: player at x=930 overlaps violet core at x=900 (collision dist = 52).
  // Expect 28px knockback away from core + 10% energy bar reduction (99 -> 89.1, width -> 90%).
  updateEnemies(0.016);
  assert.ok(gameState.playerX > 950, 'violet core collision must push/reject player outward');
  assert.ok(Math.abs(gameState.playerLives - 89.1) < 1e-6);
  assert.equal(healthBar.style.width, '90%');
  assert.equal(endGameCalls, 0);

  // Hits 2..9 cleanly drain 10% per core knockback
  for (let hit = 2; hit <= 9; hit++) {
    fakeNow += 800;
    gameState.lastVioletPoisonAt = fakeNow;
    gameState.playerX = 930;
    gameState.playerY = 900;
    updateEnemies(0.016);
    const expectedPct = (10 - hit) * 10;
    assert.ok(Math.abs(parseFloat(healthBar.style.width) - expectedPct) < 1e-4);
    assert.equal(endGameCalls, 0);
  }

  // Hit 10 brings health cleanly to 0% (not float residue) and triggers endGame()
  fakeNow += 800;
  gameState.lastVioletPoisonAt = fakeNow;
  gameState.playerX = 930;
  gameState.playerY = 900;
  updateEnemies(0.016);
  assert.equal(gameState.playerLives, 0);
  assert.equal(healthBar.style.width, '0%');
  assert.equal(endGameCalls, 1);
});

test('home base renders white twin triangle with 1px periphery + 3 red beacons, recharges energy smoothly, and persists across saves', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const homeBaseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/homeBaseLogic.js'), 'utf8');
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

  const base = { x: 900, y: 900, recharging: true };
  const strokes: Array<{ strokeStyle: string; lineWidth: number }> = [];
  const fills: string[] = [];
  const arcs: Array<{ x: number; y: number; r: number }> = [];

  const ctx = {
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: (x: number, y: number, r: number) => arcs.push({ x, y, r }),
    fill: () => fills.push(ctx.fillStyle),
    stroke: () => strokes.push({ strokeStyle: ctx.strokeStyle, lineWidth: ctx.lineWidth }),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    miterLimit: 10,
  };

  const sandbox: Record<string, unknown> = {
    gameState: { cameraX: 600, cameraY: 600, homeBase: base },
    document: { getElementById: () => null, createElement: () => ({}) },
    Math,
    Date,
    Set,
    Map,
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${homeBaseCode}; ${canvasCode}; this.__HOME = HOME_BASE_LOGIC; this.__CANVAS_RENDER = CANVAS_RENDER;`, sandbox);

  const HOME_BASE_LOGIC = sandbox.__HOME as {
    HOME_BASE_SPEC: {
      halfWidth: number;
      height: number;
      extraPeripheryPx: number;
      triggerRadius: number;
      beaconIdleRadPerMs: number;
      beaconRechargeRadPerMs: number;
      beaconPulseHz: number;
      rechargeRatePerSec: number;
    };
    getHomeBaseVertices: (cx: number, cy: number, extra?: number) => { top: { x: number; y: number }; right: { x: number; y: number }; left: { x: number; y: number } };
    stepHomeBaseRecharge: (px: number, py: number, lives: number, max: number, b: unknown, dt: number) => { lives: number; recharging: boolean; onBase: boolean; full: boolean };
  };
  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    drawHomeBase: () => void;
  };

  assert.equal(HOME_BASE_LOGIC.HOME_BASE_SPEC.halfWidth, 8);
  assert.equal(HOME_BASE_LOGIC.HOME_BASE_SPEC.height, 16);
  assert.equal(HOME_BASE_LOGIC.HOME_BASE_SPEC.extraPeripheryPx, 1);
  assert.equal(HOME_BASE_LOGIC.HOME_BASE_SPEC.triggerRadius, 9);
  assert.equal(HOME_BASE_LOGIC.HOME_BASE_SPEC.beaconIdleRadPerMs, 0.0065);
  assert.equal(HOME_BASE_LOGIC.HOME_BASE_SPEC.beaconRechargeRadPerMs, HOME_BASE_LOGIC.HOME_BASE_SPEC.beaconIdleRadPerMs);
  const expectedBeaconHz = (HOME_BASE_LOGIC.HOME_BASE_SPEC.beaconIdleRadPerMs * 1000) / (2 * Math.PI);
  assert.ok(Math.abs(HOME_BASE_LOGIC.HOME_BASE_SPEC.rechargeRatePerSec - expectedBeaconHz) < 1e-9);
  assert.ok(HOME_BASE_LOGIC.HOME_BASE_SPEC.rechargeRatePerSec > 1 && HOME_BASE_LOGIC.HOME_BASE_SPEC.rechargeRatePerSec < 1.1);

  // Far away or merely near outer edge (12px > 9px) -> no recharge (requires being inside base)
  const farStep = HOME_BASE_LOGIC.stepHomeBaseRecharge(1200, 900, 50, 99, base, 0.5);
  assert.equal(farStep.onBase, false);
  assert.equal(farStep.recharging, false);
  assert.equal(farStep.lives, 50);

  const edgeStep = HOME_BASE_LOGIC.stepHomeBaseRecharge(912, 900, 50, 99, base, 0.5);
  assert.equal(edgeStep.onBase, false);
  assert.equal(edgeStep.recharging, false);
  assert.equal(edgeStep.lives, 50);

  // Inside the base triangle (~6.4px <= 9px) -> energy recharges slowly at idle beacon blink speed (~1.0345/sec)
  const healStep = HOME_BASE_LOGIC.stepHomeBaseRecharge(905, 904, 50, 99, base, 0.25);
  assert.equal(healStep.onBase, true);
  assert.equal(healStep.recharging, true);
  assert.ok(healStep.lives > 50.25 && healStep.lives < 50.3);

  // Already full -> stops recharging
  const fullStep = HOME_BASE_LOGIC.stepHomeBaseRecharge(900, 900, 99, 99, base, 0.5);
  assert.equal(fullStep.recharging, false);
  assert.equal(fullStep.full, true);

  // Dead -> never revives
  const deadStep = HOME_BASE_LOGIC.stepHomeBaseRecharge(900, 900, 0, 99, base, 0.5);
  assert.equal(deadStep.recharging, false);
  assert.equal(deadStep.lives, 0);

  // Canvas draws white triangle with 2px stroke (1px outward periphery) and 3 red beacons at vertices, WITHOUT any white aura circle
  CANVAS_RENDER.ctx = ctx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;
  CANVAS_RENDER.drawHomeBase();

  assert.ok(fills.includes('#ffffff'));
  assert.equal(strokes.length, 1);
  assert.deepEqual(strokes[0], { strokeStyle: '#ffffff', lineWidth: 2 });
  assert.ok(!arcs.some((a) => a.r >= 15));
  const redBeacons = fills.filter((c) => c === '#ff1e38');
  assert.equal(redBeacons.length, 3);

  // Also verify textured docking pad sprite is drawn cleanly underneath untouched red beacons when canvas APIs exist
  const drawnOps: string[] = [];
  const offscreenOps: string[] = [];
  const mockOffscreenCtx = {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => { offscreenOps.push('arc'); },
    clip: () => { offscreenOps.push('clip'); },
    fillRect: () => { offscreenOps.push('fillRect'); },
    fill: () => { offscreenOps.push('fill'); },
    stroke: () => { offscreenOps.push('stroke'); },
    createLinearGradient: () => ({ addColorStop: () => {} }),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };
  const texturedCtx = {
    ...ctx,
    arc: (x: number, y: number, r: number) => {
      drawnOps.push(`arc:${r.toFixed(1)}`);
      arcs.push({ x, y, r });
    },
    fill: () => {
      drawnOps.push(`fill:${texturedCtx.fillStyle}`);
    },
    drawImage: (_img: unknown, x: number, y: number, w: number, h: number) => {
      drawnOps.push(`drawImage:${w}x${h}`);
    },
    fillStyle: '',
    strokeStyle: '#ffffff',
  };
  const texSandbox: Record<string, unknown> = {
    gameState: { cameraX: 600, cameraY: 600, homeBase: base },
    document: {
      getElementById: () => null,
      createElement: (tag: string) =>
        tag === 'canvas' ? { width: 0, height: 0, getContext: () => mockOffscreenCtx } : {},
    },
    Math,
    Date,
    Set,
    Map,
  };
  texSandbox.window = texSandbox;
  vm.createContext(texSandbox);
  vm.runInContext(`${homeBaseCode}; ${canvasCode}; this.__CR = CANVAS_RENDER;`, texSandbox);
  const CR2 = texSandbox.__CR as { ctx: unknown; logicalW: number; logicalH: number; drawHomeBase: () => void };
  CR2.ctx = texturedCtx;
  CR2.logicalW = 600;
  CR2.logicalH = 600;
  CR2.drawHomeBase();

  const imgIdx = drawnOps.indexOf('drawImage:24x24');
  const firstBeaconIdx = drawnOps.indexOf('fill:#ff1e38');
  assert.ok(imgIdx >= 0, 'expected textured home base platform sprite drawn');
  assert.ok(firstBeaconIdx > imgIdx, 'expected 3 untouched red beacons drawn on top of platform sprite');
  assert.ok(offscreenOps.includes('clip') && offscreenOps.includes('arc'), 'expected clipped interior bay and emitter socket');

  // Verify persistence round-trip keeps homeBase anchored at initial spawn sector even when saving elsewhere
  const snap = buildSaveSnapshot({
    seed: 'T0-BASE',
    exploredRegions: ['1,1', '2,1'],
    homeBase: { x: 912.5, y: 888.25 },
    spawn: { x: 1500, y: 900, regionX: 2, regionY: 1 },
  });
  assert.deepEqual(snap.world.homeBase, { x: 912.5, y: 888.25 });
  const hydrated = buildHydratedLoadState({
    username: 'tester',
    world: snap.world,
    savedRun: snap.savedRun,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  assert.deepEqual(hydrated.homeBase, { x: 912.5, y: 888.25 });
  assert.equal(hydrated.spawn.x, 1500);
});

test('home base plays recargaEnergetica MP3 continuously while recharging and stops on exit or completion', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const configCode = fs.readFileSync(path.resolve(process.cwd(), 'public/config.js'), 'utf8');
  const homeBaseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/homeBaseLogic.js'), 'utf8');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');
  const mainJsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/main.js'), 'utf8');

  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'public/assets/aistudio/recargaEnergetica_a00758fe.mp3')),
    true
  );
  assert.match(
    mainJsCode,
    /'energy_recharge'\s*:\s*'\/?assets\/aistudio\/recargaEnergetica_a00758fe\.mp3'/
  );

  const plays: Array<{ name: string; vol: number; loop: boolean }> = [];
  const stops: string[] = [];
  const activeSounds: Record<string, unknown> = {};

  const SOUND_SYSTEM = {
    activeSounds,
    play(name: string, vol: number, _pitch: number, loop: boolean) {
      plays.push({ name, vol, loop: Boolean(loop) });
      const handle = { source: { stop: () => {} }, gainNode: {} };
      activeSounds[name] = handle;
      return handle;
    },
    stop(name: string) {
      stops.push(name);
      delete activeSounds[name];
    },
  };

  const gameState = {
    gameActive: true,
    playerX: 900,
    playerY: 900,
    playerLives: 60,
    lowHealthSoundActive: false,
    homeBase: { x: 900, y: 900, radius: 9, recharging: false, soundActive: false, lastSparkAt: 0 },
  };

  const spawnedParticles: Array<{ color: string }> = [];
  const sandbox: Record<string, unknown> = {
    gameState,
    healthBar: { style: { width: '60%', transform: '' } },
    SOUND_SYSTEM,
    WEAPON_SYSTEM: { BAZOOKA: { areaDamage: 11 } },
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: {
      spawnParticle(opts: { color: string }) {
        spawnedParticles.push(opts);
      },
    },
    document: { createElement: () => ({}), getElementById: () => null },
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${configCode}; ${homeBaseCode}; ${gameFunctionsCode}; this.__updateHomeBase = updateHomeBase;`, sandbox);
  const updateHomeBase = sandbox.__updateHomeBase as (dt: number) => void;

  // Frame 1 & 2 on base with low energy -> plays loop ONCE and emits multiple red regeneration particles
  updateHomeBase(0.1);
  assert.equal(spawnedParticles.length, 3);
  assert.ok(spawnedParticles.every((p) => p.color.startsWith('#ff')));
  updateHomeBase(0.1);
  assert.equal(plays.length, 1);
  assert.deepEqual(plays[0], { name: 'energy_recharge', vol: 1.15, loop: true });
  assert.equal(stops.length, 0);

  // Stepping off the base immediately stops the recharge sound
  gameState.playerX = 980;
  updateHomeBase(0.1);
  assert.deepEqual(stops, ['energy_recharge']);
  assert.equal(Boolean(activeSounds['energy_recharge']), false);

  // Returning to base restarts loop, then stops automatically once bar hits 100% (MAX_LIVES)
  gameState.playerX = 900;
  gameState.playerLives = 98.85;
  updateHomeBase(0.1); // ~98.95 (still recharging at ~1.0345/s)
  assert.equal(plays.length, 2);
  updateHomeBase(0.1); // reaches 99 (still recharging during that step)
  updateHomeBase(0.1); // already at 99 -> stops recharge loop
  assert.equal(stops.length, 2);
  assert.equal(Boolean(activeSounds['energy_recharge']), false);
});

test('migrateProfileToLatestSchema upgrades legacy v1 saves into schemaVersion 2 with safe homeBase in region (1,1)', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { ensureSafeHomeBaseInRegion11 } = require('../../public/homeBaseLogic.js');

  const initialWorld = createInitialWorldState('SEED-V2');
  assert.equal(initialWorld.schemaVersion, CURRENT_SAVE_SCHEMA_VERSION);
  assert.deepEqual(initialWorld.homeBase, { x: 900, y: 900 });

  // Simulate an existing MongoDB v1 document saved far away in region (4, 2) without schemaVersion or homeBase
  const legacyProfile = createInitialProfile('veteran', 'SEED-LEGACY');
  delete (legacyProfile.world as unknown as Record<string, unknown>).schemaVersion;
  delete (legacyProfile.world as unknown as Record<string, unknown>).homeBase;
  legacyProfile.world.exploredRegions = ['1,1', '2,1', '3,1', '4,1', '4,2'];
  legacyProfile.world.regionScales = { '1,1': 2, '4,2': 4 };
  legacyProfile.world.centralRegionTemplate.obstacles = [
    // Black block covering exact (900, 900) center in region (1,1)
    { isBlack: true, isSlow: false, width: 30, height: 30, relX: 0.5, relY: 0.5 },
  ];
  legacyProfile.savedRun.hasSavedRun = true;
  legacyProfile.savedRun.score = 8400;
  legacyProfile.savedRun.currentLevel = 4;
  legacyProfile.savedRun.ammoCount = { rifle: 12, shotgun: 3, machinegun: 20, sniper: 1, bazooka: 1, minigun: 350 };
  legacyProfile.savedRun.spawn = { x: 2700, y: 1500, regionX: 4, regionY: 2 };

  const firstMigration = migrateProfileToLatestSchema(legacyProfile);
  assert.equal(firstMigration.changed, true);
  assert.equal(firstMigration.profile.world.schemaVersion, CURRENT_SAVE_SCHEMA_VERSION);
  assert.ok(firstMigration.profile.world.homeBase);
  const migratedBase = firstMigration.profile.world.homeBase!;
  // Must stay inside region (1,1) [600..1200] and move clear of the black obstacle at (900, 900)
  assert.ok(migratedBase.x >= 624 && migratedBase.x <= 1176);
  assert.ok(migratedBase.y >= 624 && migratedBase.y <= 1176);
  assert.ok(Math.hypot(migratedBase.x - 900, migratedBase.y - 900) >= 16);
  // Preserves saved spawn and progress untouched
  assert.deepEqual(firstMigration.profile.savedRun.spawn, { x: 2700, y: 1500, regionX: 4, regionY: 2 });
  assert.equal(firstMigration.profile.savedRun.score, 8400);

  // Idempotent on second run (no redundant DB write)
  const secondMigration = migrateProfileToLatestSchema(firstMigration.profile);
  assert.equal(secondMigration.changed, false);

  // Brick wall blocking (900, 900) is avoided when intact, and (900, 900) is valid again if those bricks are destroyed
  const brickWorld = {
    regionScales: { '1,1': 2 },
    centralRegionTemplate: {
      obstacles: [
        {
          isBlack: false,
          isSlow: false,
          isDestructible: true,
          isBrickWall: true,
          wallType: 'principal',
          orientation: 'horizontal',
          length: 80,
          width: 80,
          height: 4,
          relX: 0.5,
          relY: 0.5,
        },
      ],
    },
    destroyedBricks: [] as string[],
    homeBase: null,
  };
  const aroundBrick = resolveSafeRegion11HomeBase(brickWorld);
  assert.notDeepEqual(aroundBrick, { x: 900, y: 900 });

  // Destroying all bricks of wall 0 frees (900, 900) again
  brickWorld.destroyedBricks = Array.from({ length: 12 }, (_, idx) => `1,1:0:${idx}`);
  const afterBrickDestroyed = resolveSafeRegion11HomeBase(brickWorld);
  assert.deepEqual(afterBrickDestroyed, { x: 900, y: 900 });

  // Hydrating an unmigrated legacy profile yields schemaVersion 2 + homeBase in (1,1)
  const hydrated = buildHydratedLoadState(legacyProfile);
  assert.equal(hydrated.schemaVersion, CURRENT_SAVE_SCHEMA_VERSION);
  assert.deepEqual(hydrated.homeBase, migratedBase);

  // Client ensureSafeHomeBaseInRegion11 moves base off a newly loaded obstacle in (1,1)
  const clientSafe = ensureSafeHomeBaseInRegion11(
    { x: 900, y: 900 },
    [{ isBlack: true, left: 870, right: 930, top: 870, bottom: 930 }],
    600,
    600,
  );
  assert.ok(clientSafe.x >= 624 && clientSafe.x <= 1176);
  assert.ok(clientSafe.y >= 624 && clientSafe.y <= 1176);
  assert.ok(Math.hypot(clientSafe.x - 900, clientSafe.y - 900) > 20);
});

test('orange (-3) and fuchsia (-7) player collisions deal exact damage and activate projectile-death corpse effects', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const configCode = fs.readFileSync(path.resolve(process.cwd(), 'public/config.js'), 'utf8');
  const corpseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/directedCorpseSystem.js'), 'utf8');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const worldChildren: Array<{ className: string; removed?: boolean }> = [];
  const makeMockEl = () => {
    const classes = new Set<string>();
    const el = {
      className: '',
      style: { cssText: '', setProperty: () => {}, opacity: '1' },
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
        contains: (c: string) => el.className.split(/\s+/).includes(c) || classes.has(c),
      },
      parentNode: null as unknown,
      removed: false,
      remove() {
        el.removed = true;
        el.parentNode = null;
      },
    };
    return el;
  };

  const worldContainer = {
    appendChild: (node: { className: string; parentNode: unknown }) => {
      node.parentNode = worldContainer;
      worldChildren.push(node);
    },
  };
  const gameContainer = { classList: { add: () => {}, remove: () => {} } };
  const healthBar = { style: { width: '100%', transform: '' } };
  const player = { style: { opacity: '1' } };
  const playedSounds: string[] = [];
  const createdEnemies: string[] = [];

  const orange = {
    id: 'o1',
    type: 'orange',
    active: true,
    deadClass: '',
    x: 900,
    y: 900,
    speedX: 0,
    speedY: 0,
    radius: 10,
    element: null,
  };
  const fuchsia = {
    id: 'f1',
    type: 'fuchsia',
    active: true,
    deadClass: '',
    x: 1200,
    y: 900,
    speedX: 0,
    speedY: 0,
    radius: 20,
    element: null,
  };

  const gameState = {
    gameActive: true,
    mergingEnemies: false,
    blackTurboActive: false,
    spawnInvulnerableUntil: 0,
    playerX: 905,
    playerY: 900,
    playerLives: 99,
    playerSpeed: 3.75,
    currentEnemyCount: 2,
    orangeEnemiesToCreate: 1,
    enemies: [orange, fuchsia],
    obstacles: [],
    acidSpits: [],
    acidPools: [],
    stains: [] as Array<{ type: string }>,
    projectiles: [],
    useSpatialHash: false,
    lowHealthSoundActive: false,
  };

  const spawnedParticles: Array<{ color: string }> = [];
  const sandbox: Record<string, unknown> = {
    gameState,
    healthBar,
    player,
    worldContainer,
    gameContainer,
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: {
      spawnParticle: (p: { color: string }) => spawnedParticles.push(p),
    },
    WEAPON_SYSTEM: { BAZOOKA: { areaDamage: 11 } },
    SOUND_SYSTEM: {
      play: (name: string) => {
        playedSounds.push(name);
        return {};
      },
    },
    BLUE_BEAST_LOGIC: undefined,
    TENTACLE_SYSTEM: { updateTentacles: () => {}, removeAllTentaclesForEnemy: () => {} },
    CollisionSystem: { sweepCircleAgainstObstacles: (_px: number, _py: number, x: number, y: number) => ({ x, y, collision: false, obstacle: null }) },
    obstacleGrid: { getNearbyObstacles: () => [] },
    getActiveEnemies: () => gameState.enemies,
    getEnemySpeedFactor: () => 0,
    separateBlueEnemyCores: () => {},
    detectBorderCollisions: () => {},
    createEnemy: (type: string) => createdEnemies.push(type),
    shouldCreateGreenEnemy: () => false,
    endGame: () => {
      gameState.gameActive = false;
    },
    document: {
      createElement: () => makeMockEl(),
      getElementById: (id: string) => (id === 'world-container' ? worldContainer : null),
    },
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(
    `${configCode}; ${corpseCode}; ${gameFunctionsCode}; this.createEnemy = this.__onCreateEnemy; this.__updateEnemies = updateEnemies; this.__CORPSE = DIRECTED_CORPSE_SYSTEM;`,
    Object.assign(sandbox, {
      __onCreateEnemy: (type: string) => createdEnemies.push(type),
    }),
  );
  const updateEnemies = sandbox.__updateEnemies as (dt: number) => void;
  const DIRECTED_CORPSE_SYSTEM = sandbox.__CORPSE as {
    activeCorpses: Array<{ variant: string; impactAngle: number; transformedEnemy: { className: string; removed?: boolean } }>;
  };

  // 1) Collide with orange beast: -3 HP + organic explosion/stains + orange corpse & splash particles + sound + removal
  updateEnemies(0.016);
  assert.equal(gameState.playerLives, 96);
  assert.equal(gameState.enemies.includes(orange), false);
  assert.equal(orange.deadClass, 'orange');
  assert.equal(DIRECTED_CORPSE_SYSTEM.activeCorpses.length, 1);
  assert.equal(DIRECTED_CORPSE_SYSTEM.activeCorpses[0].variant, 'orange');
  assert.equal(DIRECTED_CORPSE_SYSTEM.activeCorpses[0].transformedEnemy.className, 'enemy dead-orange');
  assert.equal(Boolean(DIRECTED_CORPSE_SYSTEM.activeCorpses[0].transformedEnemy.removed), false);
  assert.ok(spawnedParticles.length > 0, 'orange collision must emit directed splash particles');
  assert.equal(playedSounds.includes('organic_explosion'), true);
  assert.equal(worldChildren.some((n) => n.className === 'organic-shockwave'), true);
  assert.ok(gameState.stains.some((s) => s.type === 'orange'));

  // 2) Move player to collide with fuchsia beast: -7 HP (96 -> 89) + directed corpse activated (NOT removed!)
  playedSounds.length = 0;
  const particlesBeforeFuchsia = spawnedParticles.length;
  gameState.playerX = 1190;
  gameState.playerY = 900;
  updateEnemies(0.016);
  assert.equal(gameState.playerLives, 89);
  assert.equal(gameState.enemies.includes(fuchsia), false);
  assert.equal(fuchsia.deadClass, 'fuxia');
  assert.equal(DIRECTED_CORPSE_SYSTEM.activeCorpses.length, 2);
  assert.equal(DIRECTED_CORPSE_SYSTEM.activeCorpses[1].variant, 'fuchsia');
  assert.equal(DIRECTED_CORPSE_SYSTEM.activeCorpses[1].transformedEnemy.className, 'enemy dead-fuxia');
  assert.equal(Boolean(DIRECTED_CORPSE_SYSTEM.activeCorpses[1].transformedEnemy.removed), false);
  assert.ok(gameState.stains.some((s) => s.type === 'corpse-fuchsia'));
  assert.ok(spawnedParticles.length > particlesBeforeFuchsia);
  assert.equal(playedSounds.includes('organic_explosion'), true);
  assert.equal(createdEnemies.includes('fuchsia'), true);
});

test('all 7 weapons emit directional canvas muzzle flashes from triangle tip and render cleanly with zero DOM nodes', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');
  const weaponCode = fs.readFileSync(path.resolve(process.cwd(), 'public/weaponSystem.js'), 'utf8');

  let domCreated = 0;
  const ctxCalls: string[] = [];
  const fakeCtx = {
    clearRect: () => {},
    save: () => ctxCalls.push('save'),
    restore: () => ctxCalls.push('restore'),
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    ellipse: () => ctxCalls.push('ellipse'),
    arc: () => ctxCalls.push('arc'),
    fill: () => ctxCalls.push('fill'),
    stroke: () => ctxCalls.push('stroke'),
    fillRect: () => {},
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const gameState = {
    gameStarted: true,
    gameActive: true,
    isPaused: false,
    mergingEnemies: false,
    canShoot: true,
    playerX: 900,
    playerY: 900,
    playerRotation: 0,
    cameraX: 600,
    cameraY: 600,
    mouseX: 400, // world X = 1000 (0 rad right)
    mouseY: 300, // world Y = 900
    enemies: [],
    obstacles: [],
    projectiles: [] as unknown[],
    ammoCount: {
      rifle: 15,
      shotgun: 4,
      machinegun: 30,
      sniper: 2,
      bazooka: 2,
      minigun: 100,
    },
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    USE_CANVAS_RENDER: true,
    SOUND_SYSTEM: { play: () => ({}), stop: () => {} },
    COOLDOWN_SYSTEM: { incrementShots: () => false },
    RAYO: {
      crearBolt: () => ({ shape: 'bolt', x: 915, y: 900, life: 0.18, maxLife: 0.18 }),
      crearChispas: () => [],
      dibujarBolt: () => {},
    },
    document: {
      createElement: () => {
        domCreated++;
        return { className: '', style: { cssText: '' }, remove: () => {} };
      },
      getElementById: () => null,
    },
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${canvasCode}; ${weaponCode}; this.__CANVAS_RENDER = CANVAS_RENDER; this.__WEAPON_SYSTEM = WEAPON_SYSTEM;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    particles: Array<{ shape: string; x: number; y: number; color: string; length?: number; width?: number; angle?: number; ringRadius?: number; vx: number }>;
    drawParticles: (dt: number) => void;
  };
  CANVAS_RENDER.ctx = fakeCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  const WEAPON_SYSTEM = sandbox.__WEAPON_SYSTEM as {
    init: () => void;
    switchWeapon: (id: number) => void;
    shoot: (fx: number, fy: number, tx: number, ty: number) => unknown[];
    createMinigunMuzzleEffect: (x: number, y: number, angle: number, heat?: number) => void;
    lastContactShot: number;
  };
  WEAPON_SYSTEM.init();

  // Check each of the 7 weapons shooting right (angle = 0)
  for (let id = 0; id <= 6; id++) {
    CANVAS_RENDER.particles.length = 0;
    WEAPON_SYSTEM.switchWeapon(id);
    if (id === 0) WEAPON_SYSTEM.lastContactShot = 0;
    WEAPON_SYSTEM.shoot(900, 900, 1000, 900);

    const flashes = CANVAS_RENDER.particles.filter((p) => p.shape === 'muzzle-flash');
    assert.equal(flashes.length, 1, `weapon ${id} must emit 1 directional muzzle-flash`);
    assert.ok(flashes[0].x >= 907 && flashes[0].x <= 916, `weapon ${id} muzzle origin must start snugly at triangle tip`);

    if (id === 2 || id === 3 || id === 6) {
      // Shotgun, Machinegun, Minigun sit right on the 8px triangle tip and stay centered (y = 900, angle = 0)
      assert.equal(flashes[0].x, 908, `weapon ${id} flash must sit cleanly on the 8px tip`);
      assert.equal(flashes[0].y, 900, `weapon ${id} flash must stay vertically centered on aim vector`);
      assert.equal(flashes[0].angle, 0, `weapon ${id} flash must stay aligned to aim angle`);
    }
    if (id === 6) {
      assert.ok((flashes[0].length || 0) >= 16, 'minigun flash must be enlarged (>= 16px)');
      assert.ok((flashes[0].width || 0) >= 9, 'minigun flash width must be >= 9px');
    }

    if (id === 4) assert.ok((flashes[0].ringRadius || 0) > 0, 'sniper flash must include pressure ring');
    if (id === 5) {
      assert.ok((flashes[0].ringRadius || 0) > 0, 'bazooka flash must include pressure ring');
      const backblast = CANVAS_RENDER.particles.filter((p) => p.x < 900 && p.vx < 0);
      assert.equal(backblast.length, 5, 'bazooka must emit rear backblast exhaust particles');
    }

    // Draw frame cleanly with no errors and expire short-lived flashes after 250ms
    ctxCalls.length = 0;
    CANVAS_RENDER.drawParticles(0.016);
    assert.ok(ctxCalls.includes('ellipse') && ctxCalls.includes('fill'));
  }

  // Minigun alternates magenta and cyan tints across consecutive shots
  CANVAS_RENDER.particles.length = 0;
  WEAPON_SYSTEM.switchWeapon(6);
  WEAPON_SYSTEM.shoot(900, 900, 1000, 900);
  const c1 = CANVAS_RENDER.particles.find((p) => p.shape === 'muzzle-flash')?.color;
  CANVAS_RENDER.particles.length = 0;
  WEAPON_SYSTEM.shoot(900, 900, 1000, 900);
  const c2 = CANVAS_RENDER.particles.find((p) => p.shape === 'muzzle-flash')?.color;
  assert.notEqual(c1, c2);

  // Flashes expire completely within 0.15s
  CANVAS_RENDER.drawParticles(0.15);
  assert.equal(CANVAS_RENDER.particles.filter((p) => p.shape === 'muzzle-flash').length, 0);
  assert.equal(domCreated, 0);
});

test('muzzle-flash stays locked to triangle tip during movement/rotation and createBazookaExplosion uses radial gradient fireball', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const weaponCode = fs.readFileSync(path.resolve(process.cwd(), 'public/weaponSystem.js'), 'utf8');
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

  const translates: Array<{ x: number; y: number }> = [];
  const rotations: number[] = [];
  const gradientCalls: Array<{ r1: number; stops: number }> = [];

  const fakeCtx = {
    clearRect: () => {},
    setTransform: () => {},
    save: () => {},
    restore: () => {},
    translate: (x: number, y: number) => { translates.push({ x, y }); },
    scale: () => {},
    rotate: (a: number) => { rotations.push(a); },
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    arc: () => {},
    ellipse: () => {},
    rect: () => {},
    roundRect: () => {},
    fill: () => {},
    stroke: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    drawImage: () => {},
    createRadialGradient: (_x0: number, _y0: number, _r0: number, _x1: number, _y1: number, r1: number) => {
      const entry = { r1, stops: 0 };
      gradientCalls.push(entry);
      return { addColorStop: () => { entry.stops++; } };
    },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const gameState = {
    gameStarted: true,
    gameActive: true,
    isPaused: false,
    mergingEnemies: false,
    canShoot: true,
    playerX: 900,
    playerY: 900,
    playerRotation: 90, // facing right (angle = 0)
    cameraX: 600,
    cameraY: 600,
    mouseX: 400,
    mouseY: 300,
    enemies: [],
    obstacles: [],
    projectiles: [] as unknown[],
    ammoCount: { rifle: 15, shotgun: 4, machinegun: 30, sniper: 2, bazooka: 2, minigun: 100 },
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    USE_CANVAS_RENDER: true,
    SOUND_SYSTEM: { play: () => ({}), stop: () => {} },
    COOLDOWN_SYSTEM: { incrementShots: () => false },
    document: { createElement: () => ({ className: '', style: { cssText: '' }, remove: () => {} }), getElementById: () => null },
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(`${canvasCode}; ${weaponCode}; this.__CANVAS_RENDER = CANVAS_RENDER; this.__WEAPON_SYSTEM = WEAPON_SYSTEM;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    particles: Array<{ shape: string }>;
    drawParticles: (dt: number) => void;
  };
  CANVAS_RENDER.ctx = fakeCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  const WEAPON_SYSTEM = sandbox.__WEAPON_SYSTEM as {
    init: () => void;
    switchWeapon: (id: number) => void;
    shoot: (fx: number, fy: number, tx: number, ty: number) => unknown[];
    createBazookaExplosion: (x: number, y: number, r: number) => unknown;
  };
  WEAPON_SYSTEM.init();
  WEAPON_SYSTEM.switchWeapon(6); // Minigun
  WEAPON_SYSTEM.shoot(900, 900, 1000, 900);

  // Move player 45px sideways and rotate 90deg downwards (180deg) before drawing
  gameState.playerX = 945;
  gameState.playerY = 920;
  gameState.cameraX = 645;
  gameState.cameraY = 620;
  gameState.playerRotation = 180; // turned +90deg -> angle = +PI/2 (down)

  CANVAS_RENDER.drawParticles(0.016);
  // Screen center is (300,300); tip pointing down (+PI/2) at offset 8 -> (300, 308)
  assert.ok(translates.some((t) => Math.abs(t.x - 300) < 0.01 && Math.abs(t.y - 308) < 0.01));
  assert.ok(rotations.some((r) => Math.abs(r - Math.PI / 2) < 0.01));

  // Bazooka explosion uses smooth radial gradient plasma sphere + shockwaves + 50 particles
  CANVAS_RENDER.particles.length = 0;
  gradientCalls.length = 0;
  WEAPON_SYSTEM.createBazookaExplosion(950, 900, 60);
  assert.equal(CANVAS_RENDER.particles.length, 53);
  CANVAS_RENDER.drawParticles(0.1);
  assert.equal(gradientCalls.length, 1);
  assert.equal(gradientCalls[0].stops, 5);

  // Rapid mouse sweep before updatePlayerPosition must not double-count rotation delta
  CANVAS_RENDER.particles.length = 0;
  rotations.length = 0;
  translates.length = 0;
  gameState.playerX = 900;
  gameState.playerY = 900;
  gameState.cameraX = 600;
  gameState.cameraY = 600;
  gameState.playerRotation = 90; // stale previous frame (0 rad)
  WEAPON_SYSTEM.switchWeapon(2); // Shotgun
  // Sweep mouse UP (-PI/2 rad -> 0 deg) and shoot before rAF updates playerRotation
  WEAPON_SYSTEM.shoot(900, 900, 900, 800);
  CANVAS_RENDER.drawParticles(0.016);
  assert.equal(gameState.playerRotation, 0);
  assert.ok(translates.some((t) => Math.abs(t.x - 300) < 0.01 && Math.abs(t.y - 292) < 0.01));
  assert.ok(rotations.some((r) => Math.abs(r - (-Math.PI / 2)) < 0.01));

  const stylesCss = fs.readFileSync(path.resolve(process.cwd(), 'public/styles.css'), 'utf8');
  const containerBlock = stylesCss.match(/#game-container\s*\{[^}]*\}/)?.[0] || '';
  assert.match(containerBlock, /box-sizing:\s*content-box/);
});

test('extraBases transformed from exo-ship persist across save, load, and game over with deduplication', () => {
  const existing = createInitialProfile('exo_base_pilot', 'SEED-BASE');
  const { world, savedRun } = buildSaveSnapshot(
    {
      extraBases: [
        { x: 900, y: 900 }, // Primary base at (900, 900) should not duplicate into extraBases
        { x: 2450.25, y: 1620.5 },
        { x: 2454, y: 1623 }, // Within 12px -> deduplicated
        { x: 4100, y: -320 },
        { x: Number.NaN, y: 100 },
      ],
    },
    existing.world,
  );

  assert.deepEqual(world.extraBases, [
    { x: 2450.25, y: 1620.5 },
    { x: 4100, y: -320 },
  ]);

  const hydrated = buildHydratedLoadState({ ...existing, world, savedRun });
  assert.deepEqual(hydrated.extraBases, [
    { x: 2450.25, y: 1620.5 },
    { x: 4100, y: -320 },
  ]);

  // Extra bases remain in the explored world even after Game Over
  const afterDeath = buildGameOverWorldSave({ score: 5000 }, world);
  assert.deepEqual(afterDeath.world.extraBases, [
    { x: 2450.25, y: 1620.5 },
    { x: 4100, y: -320 },
  ]);
});

test('reversible entropy origin/scale and red-to-blue color cycle persist across save, load, and game over', () => {
  const existing = createInitialProfile('cycle_pilot', 'SEED-CYCLE');
  const { world, savedRun } = buildSaveSnapshot(
    {
      exploredRegions: ['1,1', '2,1', '3,1', '4,1'],
      decompressionMode: false,
      decompressionOrigin: null,
      contractionOrigin: { x: 12900.5, y: 900.25 },
      contractionBaseScale: 1.75,
      contractionRadiusOffset: 2,
      colorCycleDirection: 'to-blue',
      colorCycleAnchorCount: 40,
      colorCycleStartRgb: { r: 233, g: 69, b: 96 },
      bluePlayerActive: true,
    },
    existing.world,
  );

  assert.equal(world.decompressionMode, false);
  assert.deepEqual(world.contractionOrigin, { x: 12900.5, y: 900.25 });
  assert.equal(world.contractionBaseScale, 1.75);
  assert.equal(world.contractionRadiusOffset, 2);
  assert.equal(world.colorCycleDirection, 'to-blue');
  assert.equal(world.colorCycleAnchorCount, 40);
  assert.deepEqual(world.colorCycleStartRgb, { r: 233, g: 69, b: 96 });

  const hydrated = buildHydratedLoadState({ ...existing, world, savedRun });
  assert.deepEqual(hydrated.contractionOrigin, { x: 12900.5, y: 900.25 });
  assert.equal(hydrated.contractionBaseScale, 1.75);
  assert.equal(hydrated.contractionRadiusOffset, 2);
  assert.equal(hydrated.colorCycleDirection, 'to-blue');
  assert.equal(hydrated.colorCycleAnchorCount, 40);
  assert.deepEqual(hydrated.colorCycleStartRgb, { r: 233, g: 69, b: 96 });

  const afterDeath = buildGameOverWorldSave({ score: 9000 }, world);
  assert.deepEqual(afterDeath.world.contractionOrigin, { x: 12900.5, y: 900.25 });
  assert.equal(afterDeath.world.contractionBaseScale, 1.75);
  assert.equal(afterDeath.world.colorCycleDirection, 'to-blue');
  assert.equal(afterDeath.world.colorCycleAnchorCount, 40);
});

test('ship-wreck permanent stains persist across save, load, and game over', () => {
  const existing = createInitialProfile('wreck_pilot', 'SEED-WRECK');
  const { world, savedRun } = buildSaveSnapshot(
    {
      permanentStains: [
        {
          type: 'ship-wreck',
          x: 1120.5,
          y: 940.25,
          shape: 0.38,
          color: '#1f4280',
          size: 1.2,
          opacity: 0.92,
          grayValue: 110,
        },
      ],
    },
    existing.world,
  );

  assert.equal(world.permanentStains.length, 1);
  assert.equal(world.permanentStains[0].type, 'ship-wreck');
  assert.equal(world.permanentStains[0].shape, 0.38);
  assert.equal(world.permanentStains[0].color, '#1f4280');

  const hydrated = buildHydratedLoadState({ ...existing, world, savedRun });
  assert.equal(hydrated.permanentStains.length, 1);
  assert.equal(hydrated.permanentStains[0].type, 'ship-wreck');
  assert.equal(hydrated.permanentStains[0].x, 1120.5);

  const afterDeath = buildGameOverWorldSave({ score: 4000 }, world);
  assert.equal(afterDeath.world.permanentStains.length, 1);
  assert.equal(afterDeath.world.permanentStains[0].type, 'ship-wreck');
});

test('buildGameOverWorldSave respawns at the latest valid extra base when extra bases exist', () => {
  const existing = createInitialProfile('fortress_pilot', 'SEED-RESPAWN');
  const { world, savedRun } = buildGameOverWorldSave(
    {
      exploredRegions: ['1,1', '46,1'],
      extraBases: [
        { x: 12000, y: 900, defenseLevel: 1 },
        { x: 27840, y: 1260, defenseLevel: 2 },
      ],
      score: 12000,
    },
    existing.world,
  );

  assert.equal(world.extraBases?.length, 2);
  assert.equal(savedRun.hasSavedRun, true);
  assert.equal(savedRun.score, 0);
  assert.deepEqual(savedRun.ammoCount, EMPTY_AMMO);
  assert.deepEqual(savedRun.spawn, {
    x: 27840,
    y: 1260,
    regionX: Math.floor(27840 / 600),
    regionY: Math.floor(1260 / 600),
  });
});

test('SOUND_SYSTEM bounds concurrent fetches, deduplicates shared URLs, retries Failed to fetch, normalizes subpaths, and cools down play() retries', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const soundCode = fs.readFileSync(path.resolve(process.cwd(), 'public/soundSystem.js'), 'utf8');

  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    createGain() {
      return { gain: { value: 1 }, connect: () => {}, disconnect: () => {} };
    }
    decodeAudioData(buf: ArrayBuffer) {
      return Promise.resolve({ duration: 1, length: buf.byteLength });
    }
  }

  let activeFetches = 0;
  let maxConcurrentFetches = 0;
  const fetchCounts: Record<string, number> = {};
  const errorLogs: unknown[] = [];
  const warnLogs: unknown[] = [];

  const sandbox: Record<string, unknown> = {
    window: {
      AudioContext: FakeAudioContext,
      location: { pathname: '/juego/sala' },
    },
    fetch: async (url: string) => {
      activeFetches += 1;
      if (activeFetches > maxConcurrentFetches) maxConcurrentFetches = activeFetches;
      fetchCounts[url] = (fetchCounts[url] || 0) + 1;
      await new Promise((r) => setTimeout(r, 10));
      try {
        // Simulate transient "Failed to fetch" on first attempt for bazooka and permanent failure for missing_sfx
        if (url.includes('bazooka.mp3') && fetchCounts[url] === 1) {
          throw new TypeError('Failed to fetch');
        }
        if (url.includes('always_fail.mp3')) {
          throw new TypeError('Failed to fetch');
        }
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => new ArrayBuffer(8),
        };
      } finally {
        activeFetches -= 1;
      }
    },
    console: {
      log: () => {},
      warn: (...args: unknown[]) => warnLogs.push(args),
      error: (...args: unknown[]) => errorLogs.push(args),
    },
    Date,
    Math,
    Set,
    Object,
    Array,
    encodeURI,
    setTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(soundCode, sandbox);

  const SOUND_SYSTEM = (sandbox.window as { SOUND_SYSTEM: {
    init: () => void;
    ensureLoaded: (m: Record<string, string>) => Promise<unknown>[];
    buffers: Record<string, unknown>;
    play: (name: string) => unknown;
    retryBackoffMs: number[];
    maxConcurrentLoads: number;
  } }).SOUND_SYSTEM;

  SOUND_SYSTEM.retryBackoffMs = [1, 2];
  SOUND_SYSTEM.init();

  const catalog: Record<string, string> = {
    shot_bazooka: 'sounds/bazooka.mp3',
    shot_sniper: '/sounds/sniper.mp3',
    shot_contact: '/sounds/bolt.mp3',
    shot_machinegun: '/sounds/machinegun.mp3',
    shot_minigun: '/sounds/minigun.mp3',
    brick_hit: '/sounds/brick_hit.mp3',
    shot_rifle: '/sounds/rifle.mp3',
    shot_shotgun: '/sounds/shotgun.mp3',
    ship_idle: '/assets/aistudio/IDLE_40739431.mp3',
    ship_move: '/assets/aistudio/IDLE_40739431.mp3',
  };

  await Promise.all(SOUND_SYSTEM.ensureLoaded(catalog));

  // Nested subpath normalized relative URL to root-relative /sounds/bazooka.mp3 and retried once
  assert.equal(fetchCounts['/sounds/bazooka.mp3'], 2);
  assert.equal(Boolean(SOUND_SYSTEM.buffers.shot_bazooka), true);
  // Bounded concurrency respected
  assert.ok(maxConcurrentFetches <= SOUND_SYSTEM.maxConcurrentLoads, `expected <= ${SOUND_SYSTEM.maxConcurrentLoads}, got ${maxConcurrentFetches}`);
  // Shared ambient track fetched only once
  assert.equal(fetchCounts['/assets/aistudio/IDLE_40739431.mp3'], 1);
  assert.equal(Boolean(SOUND_SYSTEM.buffers.ship_idle), true);
  assert.equal(Boolean(SOUND_SYSTEM.buffers.ship_move), true);
  // Zero console.error logs for transient recovery
  assert.equal(errorLogs.length, 0);

  // Permanent failure logs warn (not error) and respects play() cooldown without spamming fetches
  await Promise.all(SOUND_SYSTEM.ensureLoaded({ broken_sfx: '/sounds/always_fail.mp3' }));
  assert.equal(fetchCounts['/sounds/always_fail.mp3'], 3); // 1 initial + 2 retries
  assert.equal(errorLogs.length, 0);
  SOUND_SYSTEM.play('broken_sfx');
  SOUND_SYSTEM.play('broken_sfx');
  SOUND_SYSTEM.play('broken_sfx');
  assert.equal(fetchCounts['/sounds/always_fail.mp3'], 3); // no extra fetch during cooldown
  assert.ok(warnLogs.length >= 1);
});

test('black blocks and slow zones receive deterministic brickKey, skip destroyed keys, and reload on remote region scale sync', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const path = await import('node:path');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const reloadedRegions: Array<[number, number]> = [];
  const gameState = {
    obstacles: [] as Array<Record<string, unknown>>,
    destroyedBricks: new Set<string>(['5,4:2:0']),
    decompressionMode: false,
    decompressionOrigin: null,
    contractionOrigin: null,
    contractionBaseScale: 1.0,
    contractionRadiusOffset: 2,
  };
  const regionState = {
    regionScales: new Map<string, number>([['5,4', 1.0]]),
    loadedRegions: new Map<string, boolean>([['5,4', true]]),
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    regionState,
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    USE_CANVAS_RENDER: true,
    worldContainer: { appendChild() {}, contains: () => false },
    obstacleGrid: { addObstacle() {}, removeObstacle() {} },
    BRICK_SYSTEM: {
      destroyBrick(obs: Record<string, unknown>, _idx: number, opts: { fromRemote?: boolean; silentScore?: boolean }) {
        assert.equal(opts.fromRemote, true);
        assert.equal(opts.silentScore, true);
        if (obs.brickKey) gameState.destroyedBricks.add(String(obs.brickKey));
        const i = gameState.obstacles.indexOf(obs);
        if (i >= 0) gameState.obstacles.splice(i, 1);
      },
    },
    document: { createElement: () => ({ className: '', classList: { add() {}, remove() {} }, style: {}, remove() {} }), getElementById: () => null },
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    Object,
    String,
    Boolean,
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  sandbox.window = {
    ...sandbox,
    reloadRegionObstacles: (rx: number, ry: number) => reloadedRegions.push([rx, ry]),
  };

  vm.createContext(sandbox);
  vm.runInContext(
    `${gameFunctionsCode}; this.__createScaled = createScaledObstacleFromTemplate; this.__applyRemoteBrickDestroyed = applyRemoteBrickDestroyed; this.__applyRemoteEntropy = applyRemoteEntropyUpdated;`,
    sandbox
  );

  const createScaled = sandbox.__createScaled as (tpl: Record<string, unknown>, rx: number, ry: number, scale: number, idx: number) => unknown;
  const applyDestroyed = sandbox.__applyRemoteBrickDestroyed as (bk: string) => void;
  const applyEntropy = sandbox.__applyRemoteEntropy as (e: Record<string, unknown>, s: Record<string, number>) => void;

  // Black block (index 0) is created with deterministic key "5,4:0:0"
  createScaled({ isBlack: true, isSlow: false, relX: 0.25, relY: 0.25, width: 40, height: 40 }, 5, 4, 1.0, 0);
  // Slow zone (index 2) is already in destroyedBricks -> skipped
  createScaled({ isBlack: false, isSlow: true, relX: 0.5, relY: 0.5, width: 80, height: 80 }, 5, 4, 1.0, 2);

  assert.equal(gameState.obstacles.length, 1);
  assert.equal(gameState.obstacles[0].brickKey, '5,4:0:0');
  assert.equal(gameState.obstacles[0].isBlack, true);

  // Remote destruction of a black block removes it from gameState.obstacles and records key
  applyDestroyed('5,4:0:0');
  assert.equal(gameState.obstacles.length, 0);
  assert.equal(gameState.destroyedBricks.has('5,4:0:0'), true);

  // Remote entropy + scale update updates state and triggers in-place reload for loaded region 5,4
  applyEntropy(
    {
      decompressionMode: true,
      decompressionOrigin: { x: 3300, y: 2700 },
      contractionOrigin: { x: 900, y: 900 },
      contractionBaseScale: 2.8,
      contractionRadiusOffset: 2,
    },
    { '5,4': 2.8, '7,7': 1.9 }
  );
  assert.equal(gameState.decompressionMode, true);
  assert.equal(regionState.regionScales.get('5,4'), 2.8);
  assert.equal(regionState.regionScales.get('7,7'), 1.9);
  assert.deepEqual(reloadedRegions, [[5, 4]]);
});

