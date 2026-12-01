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
  assert.equal(regionPool.length, 9);
  assert.equal(isBlueSpawnSeparated(900, 900, 900, 900, []), false);
  assert.equal(isBlueSpawnSeparated(1200, 900, 900, 900, [{ x: 1220, y: 920 }]), false);
  assert.equal(isBlueSpawnSeparated(1200, 900, 900, 900, [{ x: 1500, y: 1200 }]), true);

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
