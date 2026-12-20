import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const wormLogic = require('./duneWormLogic.js');

test('isDuneWormUnlocked unlocks strictly after the 3rd completed Black Turbo (or 3 extra bases)', () => {
  assert.equal(wormLogic.isDuneWormUnlocked(null), false);
  assert.equal(wormLogic.isDuneWormUnlocked({ blackTurboCount: 0 }), false);
  assert.equal(wormLogic.isDuneWormUnlocked({ blackTurboCount: 1 }), false);
  assert.equal(wormLogic.isDuneWormUnlocked({ blackTurboCount: 2 }), false);
  assert.equal(wormLogic.isDuneWormUnlocked({ blackTurboCount: 3 }), true);
  assert.equal(wormLogic.isDuneWormUnlocked({ blackTurboCount: 5 }), true);

  // Legacy save fallback: starter base + 3 transformed exo-ship bases = length 4
  assert.equal(wormLogic.isDuneWormUnlocked({ blackTurboCount: 0, homeBases: [{}, {}, {}] }), false);
  assert.equal(wormLogic.isDuneWormUnlocked({ blackTurboCount: 0, homeBases: [{}, {}, {}, {}] }), true);
});

test('computeDuneWormDamage removes exactly 3/4 of the player energy bar', () => {
  assert.equal(wormLogic.computeDuneWormDamage(100), 75);
  assert.ok(Math.abs(wormLogic.computeDuneWormDamage(99) - 74.25) < 0.0001);
  assert.equal(wormLogic.DUNE_WORM_SPEC.miniWorm.contactDamage, 2);
  assert.equal(wormLogic.DUNE_WORM_SPEC.miniWorm.hitsRequired, 1);
});

test('computeSlowZoneOverlaps detects exact AABB intersections between overlapping blue zones only', () => {
  const obstacles = [
    { isSlow: true, left: 100, top: 100, right: 260, bottom: 260 },
    { isSlow: true, left: 180, top: 170, right: 340, bottom: 320 },
    // Non-slow brick wall overlapping should be ignored
    { isSlow: false, isBrick: true, left: 100, top: 100, right: 300, bottom: 300 },
    // Far-away separate slow zone (no overlap)
    { isSlow: true, left: 500, top: 500, right: 620, bottom: 620 },
    // Tiny graze (< minOverlapDim 26) should be ignored
    { isSlow: true, left: 335, top: 170, right: 420, bottom: 260 },
  ];

  const overlaps = wormLogic.computeSlowZoneOverlaps(obstacles, 200, 200, 960, 26);
  assert.equal(overlaps.length, 1);
  assert.equal(overlaps[0].left, 180);
  assert.equal(overlaps[0].top, 170);
  assert.equal(overlaps[0].right, 260);
  assert.equal(overlaps[0].bottom, 260);
  assert.equal(overlaps[0].width, 80);
  assert.equal(overlaps[0].height, 90);
  assert.equal(overlaps[0].cx, 220);
  assert.equal(overlaps[0].cy, 215);
});

test('pickWormSpawnOverlap respects active worms and overlap cooldowns', () => {
  const overlaps = [
    { key: 'a', cx: 100, cy: 100, width: 80, height: 80, area: 6400, dist: 50 },
    { key: 'b', cx: 300, cy: 300, width: 80, height: 80, area: 6400, dist: 150 },
  ];
  const cooldowns = new Map([['a', 5000]]);
  const chosen = wormLogic.pickWormSpawnOverlap(overlaps, [], cooldowns, 3000, () => 0);
  assert.equal(chosen.key, 'b');

  const blocked = wormLogic.pickWormSpawnOverlap(overlaps, [{ overlapKey: 'b' }], cooldowns, 3000, () => 0);
  assert.equal(blocked, null);

  const afterCd = wormLogic.pickWormSpawnOverlap(overlaps, [{ overlapKey: 'b' }], cooldowns, 6000, () => 0);
  assert.equal(afterCd.key, 'a');
});

test('Dune worm lifecycle progresses heavily telegraph -> surge -> slam -> linger -> retreat -> done showing only front half', () => {
  const overlap = { key: 'x', cx: 200, cy: 200, width: 90, height: 90 };
  const t0 = 10_000;
  const worm = wormLogic.createDuneWorm(overlap, 420, 200, 'w1', t0, () => 0.5);
  assert.ok(worm.radius >= wormLogic.DUNE_WORM_SPEC.minRadius && worm.radius <= wormLogic.DUNE_WORM_SPEC.maxRadius);

  const t = wormLogic.DUNE_WORM_SPEC.timings;
  assert.ok(t.surgeMs >= 1400 && t.retreatMs >= 1900, 'giant worm must move heavily and slowly');

  const tele = wormLogic.computeWormSegmentChain(worm, t0 + t.telegraphMs * 0.4);
  assert.equal(tele.state.phase, 'telegraph');
  assert.equal(tele.segments.length, 0);

  const surge = wormLogic.computeWormSegmentChain(worm, t0 + t.telegraphMs + t.surgeMs * 0.55);
  assert.equal(surge.state.phase, 'surge');
  assert.ok(surge.state.emergence > 0.3 && surge.segments.length === wormLogic.DUNE_WORM_SPEC.segments);
  assert.ok(surge.head.x > worm.pitX, 'worm arcs out toward player side');

  const slam = wormLogic.computeWormSegmentChain(worm, t0 + t.telegraphMs + t.surgeMs + t.slamMs * 0.25);
  assert.equal(slam.state.phase, 'slam');
  assert.ok(slam.state.slamPulse > 0);
  assert.ok(slam.state.jawOpen >= 0.8);

  const linger = wormLogic.computeWormSegmentChain(worm, t0 + t.telegraphMs + t.surgeMs + t.slamMs + t.lingerMs * 0.4);
  assert.equal(linger.state.phase, 'linger');

  const retreat = wormLogic.computeWormSegmentChain(worm, t0 + t.telegraphMs + t.surgeMs + t.slamMs + t.lingerMs + t.retreatMs * 0.45);
  assert.equal(retreat.state.phase, 'retreat');
  assert.ok(retreat.state.emergence < 0.89);

  const done = wormLogic.computeWormSegmentChain(worm, t0 + wormLogic.TOTAL_CYCLE_MS + 50);
  assert.equal(done.state.phase, 'done');
  assert.equal(done.segments.length, 0);
});

test('createMiniWorm and stepMiniWorm produce 10-15 tiny, separated, aggressive blue-green filaments', () => {
  const miniSpec = wormLogic.DUNE_WORM_SPEC.miniWorm;
  assert.equal(miniSpec.minCountPerSpit, 10);
  assert.equal(miniSpec.maxCountPerSpit, 15);
  assert.ok(miniSpec.maxActiveCount >= 30, 'active cap must fit multiple vomits of 10-15 filaments');
  assert.equal(miniSpec.radius, 2.0, 'mini-worms must be extra-small lightning-filament scale');
  assert.ok(miniSpec.separationRadius >= 28 && miniSpec.separationStrength >= 2.5);

  const mLeft = wormLogic.createMiniWorm(100, 100, 280, 100, 'mw_l', () => 0.5, 1000, { fanIndex: 0, fanCount: 12 });
  const mRight = wormLogic.createMiniWorm(100, 100, 280, 100, 'mw_r', () => 0.5, 1000, { fanIndex: 11, fanCount: 12 });
  assert.equal(mLeft.type, 'mini-worm');
  assert.equal(mLeft.hitsRequired, 1);
  assert.ok(Math.hypot(mLeft.x - mRight.x, mLeft.y - mRight.y) > 25, 'fan burst separates filaments on spawn');

  const step1 = wormLogic.stepMiniWorm(mLeft, 280, 100, 1000, [mLeft, mRight]);
  const speed = Math.hypot(step1.vx, step1.vy);
  assert.ok(speed > 3.75, 'mini-worm must be faster than player base speed (3.75)');
  assert.ok(step1.vx > 0, 'mini-worm steers aggressively toward player');

  // Pairwise separation pushes two close filaments apart vertically so they never ball up
  const a = { ...mLeft, x: 100, y: 100, wigglePhase: 0 };
  const b = { ...mRight, x: 100, y: 108, wigglePhase: 0 };
  const stepA = wormLogic.stepMiniWorm(a, 280, 104, 1000, [a, b]);
  const stepB = wormLogic.stepMiniWorm(b, 280, 104, 1000, [a, b]);
  assert.ok(stepA.vy < stepB.vy - 1.5, 'separation must repel neighboring filaments away from each other');

  // Inside blue slow zone, mini-worm stays aggressive (barely slowed)
  a.slowZonesCount = 1;
  const stepSlow = wormLogic.stepMiniWorm(a, 280, 100, 1000, [a]);
  assert.ok(Math.hypot(stepSlow.vx, stepSlow.vy) > 3.8);
});

test('gameFunctions, canvasRender, and index wire procedural Dune worm textures cleanly', () => {
  const gf = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');
  assert.ok(gf.includes('updateDuneWorms'), 'updateDuneWorms must be defined');
  assert.ok(gf.includes("enemy.type === 'mini-worm'"), 'mini-worm combat and death must be wired');
  assert.ok(gf.includes('gameState.blackTurboCount = Math.max'), 'blackTurboCount must increment on Black Turbo finish');

  const cr = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');
  assert.ok(cr.includes('drawDuneWorms()'), 'render must draw Dune sandworms');
  assert.ok(cr.includes('drawMiniWorm('), 'render must draw aggressive mini-worms');
  assert.ok(cr.includes('DUNE_WORM_TEXTURES'), 'render must use procedural DUNE_WORM_TEXTURES');

  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.ok(html.includes('/duneWormTextures.js'), 'index.html must load procedural worm textures');
});
