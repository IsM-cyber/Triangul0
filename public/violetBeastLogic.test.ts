import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  VIOLET_BEAST_SPEC,
  isVioletSpawnRegion,
  shouldSpawnVioletBeast,
  getVioletBeastCollisionRadius,
  getVioletBeastOuterRadius,
  computeAdaptiveAuraPolygon,
  blendAdaptiveAuraRadii,
  isPointInsideAdaptiveAura,
  computeVioletBeastVelocity,
  canVioletAbsorbEnemy,
  computeAbsorbedTargetStep,
  releaseAbsorbedBeastsForViolet,
  createVioletDeathStains,
  createVioletExplosionParticles,
  isPlayerOnVioletStain,
  computeVioletSlipStep,
  computeVioletCoreContactDamage,
} = require('./violetBeastLogic.js');

test('violet beast spec matches exact size, HP, speed, poison, and 4-beast distance 4..5 spawn rules', () => {
  // Double green beast size (80 * 2 = 160), 1/4 center (40) + 3/4 aura (120)
  assert.equal(VIOLET_BEAST_SPEC.outerRadius, 160);
  assert.equal(VIOLET_BEAST_SPEC.coreRadius, 40);
  assert.equal(VIOLET_BEAST_SPEC.coreRadius / VIOLET_BEAST_SPEC.outerRadius, 0.25);

  // Double fuchsia HP (25 * 2 = 50), max 4 beasts
  assert.equal(VIOLET_BEAST_SPEC.hitsRequired, 50);
  assert.equal(VIOLET_BEAST_SPEC.maxCount, 4);

  // Poison half of fuchsia corpse base splash (2 / 2 = 1)
  assert.equal(VIOLET_BEAST_SPEC.poisonDamage, 1);

  // Core knockback contact damage equals 1/10 of total energy bar (99 -> 9.9)
  assert.equal(VIOLET_BEAST_SPEC.contactDamage, 9.9);
  assert.equal(computeVioletCoreContactDamage(99), 9.9);
  assert.equal(computeVioletCoreContactDamage(100), 10);

  // Slowest beast (< 1.0 px/frame, slower than fuchsia, orange, green, blue)
  assert.ok(VIOLET_BEAST_SPEC.baseSpeed < 1.0);

  // Distance 4..5 only
  assert.equal(isVioletSpawnRegion(1, 1), false); // d = 2
  assert.equal(isVioletSpawnRegion(2, 1), false); // d = 3
  assert.equal(isVioletSpawnRegion(3, 1), true);  // d = 4
  assert.equal(isVioletSpawnRegion(-2, 3), true); // d = 5
  assert.equal(isVioletSpawnRegion(3, 3), false); // d = 6

  assert.equal(shouldSpawnVioletBeast(3, 1, { violetEnemiesCount: 0, violetHits: 0 }), true);
  assert.equal(shouldSpawnVioletBeast(3, 2, { violetEnemiesCount: 3, violetHits: 0 }), true);
  assert.equal(shouldSpawnVioletBeast(3, 2, { violetEnemiesCount: 4, violetHits: 0 }), false);
  assert.equal(shouldSpawnVioletBeast(3, 2, { violetEnemiesCount: 2, violetHits: 2 }), false);
  assert.equal(shouldSpawnVioletBeast(1, 1, { violetEnemiesCount: 0, violetHits: 0 }), false);
});

test('violet beast core-only collision and obstacle-adaptive deformable aura', () => {
  const violet = { type: 'violet', radius: 160, outerRadius: 160, coreRadius: 40, x: 500, y: 500 };
  assert.equal(getVioletBeastCollisionRadius(violet), 40);
  assert.equal(getVioletBeastOuterRadius(violet), 160);

  // Black block placed to the right at x = 570..640 (70px from center -> inside 160px aura)
  const blackBlock = { isBlack: true, left: 570, right: 640, top: 460, bottom: 540 };
  // Blue slow zone placed above at y = 400..440 (60px from center)
  const slowZone = { isSlow: true, left: 460, right: 540, top: 400, bottom: 440 };
  // Brick wall placed to the left at x = 400..420
  const brickWall = { isDestructible: true, isBrick: true, left: 400, right: 420, top: 450, bottom: 550 };

  const poly = computeAdaptiveAuraPolygon(500, 500, 160, 40, [blackBlock, slowZone, brickWall], 48);
  assert.equal(poly.radii.length, 48);

  // Player standing directly behind the black block at (660, 500) is shielded by obstacle wrap!
  assert.equal(isPointInsideAdaptiveAura(660, 500, 500, 500, poly.radii, 160, 0), false);
  // Player at (555, 500) in front of the black block is inside adapted aura
  assert.equal(isPointInsideAdaptiveAura(555, 500, 500, 500, poly.radii, 160, 0), true);
  // Passable blue slow zone above does NOT block/clip the aura before core enters (it slows instead)
  assert.equal(isPointInsideAdaptiveAura(500, 380, 500, 500, poly.radii, 160, 0), true);
  // Diagonal unobstructed direction still extends out toward ~150px
  assert.equal(isPointInsideAdaptiveAura(600, 600, 500, 500, poly.radii, 160, 0), true);

  // Overlapping blue slow zone at center (500, 500) must NEVER collapse the entire aura to 0
  const overlappingSlow = { isSlow: true, left: 420, right: 580, top: 420, bottom: 580 };
  const polySelfSlow = computeAdaptiveAuraPolygon(500, 500, 160, 40, [overlappingSlow, blackBlock], 48);
  assert.ok(Math.max(...polySelfSlow.radii) >= 140, 'aura must remain active when center crosses a blue slow zone');
  assert.equal(isPointInsideAdaptiveAura(660, 500, 500, 500, polySelfSlow.radii, 160, 0), false);

  // Fluid temporal seeping: when a ray opens from 50 -> 160 past a slit/corner,
  // it seeps gradually outward instead of snapping 110px in 1 frame, while still clamping <= target.
  const prevRadii = new Array(72).fill(50);
  const openTarget = new Array(72).fill(160);
  const seeped = blendAdaptiveAuraRadii(prevRadii, openTarget, 40, 1);
  assert.ok(seeped[0] > 50 && seeped[0] < 70, 'fluid aura should seep smoothly instead of jumping abruptly');
  assert.ok(seeped.every((r: number, idx: number) => r <= openTarget[idx] + 1e-6));

  // Approaching obstacle clamps fast without exceeding target wall limit
  const closingTarget = openTarget.slice();
  closingTarget[0] = 45;
  const shrunk = blendAdaptiveAuraRadii(new Array(72).fill(140), closingTarget, 40, 1);
  assert.ok(shrunk[0] <= 45 + 1e-6, 'fluid aura must never penetrate inside obstacle wall');

  // Also test slow pursuit velocity
  const vel = computeVioletBeastVelocity(violet, 800, 500);
  assert.ok(Math.abs(vel.vx - VIOLET_BEAST_SPEC.baseSpeed) < 1e-6);
  assert.ok(Math.abs(vel.vy) < 1e-6);
});

test('violet beast absorbs orange & fuchsia beasts, drags them inside aura, and releases on death', () => {
  const violet = { id: 'v1', type: 'violet', x: 1000, y: 1000, radius: 160, outerRadius: 160, coreRadius: 40 };
  const poly = computeAdaptiveAuraPolygon(violet.x, violet.y, 160, 40, [], 48);

  const orangeIn: { id: string; type: string; x: number; y: number; radius: number; speedX: number; speedY: number; absorbedByVioletId?: string | null } = { id: 'o1', type: 'orange', x: 1100, y: 1000, radius: 10, speedX: 0, speedY: 0 };
  const fuchsiaIn: { id: string; type: string; x: number; y: number; radius: number; speedX: number; speedY: number; absorbedByVioletId?: string | null } = { id: 'f1', type: 'fuchsia', x: 920, y: 1040, radius: 20, speedX: 0, speedY: 0 };
  const greenOut = { id: 'g1', type: 'green', x: 1080, y: 1000, radius: 80, speedX: 0, speedY: 0 };
  const orangeFar = { id: 'o2', type: 'orange', x: 1300, y: 1000, radius: 10, speedX: 0, speedY: 0 };

  assert.equal(canVioletAbsorbEnemy(violet, orangeIn, poly.radii, 0), true);
  assert.equal(canVioletAbsorbEnemy(violet, fuchsiaIn, poly.radii, 1), true);
  assert.equal(canVioletAbsorbEnemy(violet, greenOut, poly.radii, 2), false);
  assert.equal(canVioletAbsorbEnemy(violet, orangeFar, poly.radii, 2), false);

  orangeIn.absorbedByVioletId = violet.id;
  fuchsiaIn.absorbedByVioletId = violet.id;

  // Move violet beast forward and verify dragged positions follow
  violet.x += 50;
  const step1 = computeAbsorbedTargetStep(violet, orangeIn, poly.radii, 1, () => 0.25);
  assert.ok(Math.hypot(step1.x - violet.x, step1.y - violet.y) <= 160);

  // On Violet beast kill, absorbed beasts are released with outward scatter speed
  const released = releaseAbsorbedBeastsForViolet(violet.id, [orangeIn, fuchsiaIn, orangeFar], violet.x, violet.y, 3.5);
  assert.equal(released, 2);
  assert.equal(orangeIn.absorbedByVioletId, null);
  assert.equal(fuchsiaIn.absorbedByVioletId, null);
  assert.ok(Math.hypot(orangeIn.speedX, orangeIn.speedY) > 1.0);
});

test('violet death produces proportional explosion + permanent slippery stains that cause chaotic skidding', () => {
  const stains = createVioletDeathStains(1000, 1000, 160, () => 0.42);
  assert.equal(stains.length, VIOLET_BEAST_SPEC.stainCount);
  assert.ok(stains.length >= 400, 'should densely fill the splattered area with small dirty droplets');
  assert.equal(stains.every((s: { type: string }) => s.type === 'violet'), true);
  assert.equal(stains.every((s: { size: number }) => s.size <= 10), true, 'individual grime droplets must be small');
  assert.ok(stains.some((s: { x: number; y: number }) => Math.hypot(s.x - 1000, s.y - 1000) > 60));

  const explosion = createVioletExplosionParticles(1000, 1000, 160, 0.5, () => 0.5);
  assert.ok(explosion.length >= 60);
  assert.equal(explosion[0].shape, 'shockwave');
  assert.ok(explosion[0].size >= 90);

  assert.equal(isPlayerOnVioletStain(stains[0].x, stains[0].y, stains, 10), true);
  assert.equal(isPlayerOnVioletStain(5000, 5000, stains, 10), false);

  // On permanent violet stains: chaotic acceleration / speed boost + lateral fishtailing + prolonged inertia
  let slip = { vx: 0, vy: 0, phase: 0, active: false };
  for (let i = 0; i < 8; i++) {
    slip = computeVioletSlipStep(1, 0, 3.75, slip, true, 1, () => (i % 2 === 0 ? 0.92 : 0.08));
  }
  assert.equal(slip.active, true);
  assert.ok(Math.abs(slip.vy) > 0.6, 'slip should introduce radical lateral skid perpendicular to input');
  assert.ok(Math.hypot(slip.vx, slip.vy) > 4.0, 'slip on stains should boost player speed and chaotic momentum');

  // Releasing movement keys on the slime still coasts far forward with high momentum retention
  const coastStep = computeVioletSlipStep(0, 0, 3.75, slip, true, 1, () => 0.5);
  assert.ok(Math.hypot(coastStep.vx, coastStep.vy) >= Math.hypot(slip.vx, slip.vy) * 0.72);

  // Stepping off the stain onto normal ground while holding a key immediately returns standard player control
  const exitStep = computeVioletSlipStep(1, 0, 3.75, slip, false, 1, () => 0.5);
  assert.equal(exitStep.active, false);

  // Blue slow zones slow Violet beasts gently (0.80 for 1 zone) and cap at 0.70 floor so superposition never stalls them
  const blueLogic = require('./blueBeastLogic.js');
  assert.equal(blueLogic.computeBlueBeastSpeedFactor({ type: 'violet', slowZonesCount: 1 }, Date.now()), 0.80);
  assert.equal(blueLogic.computeBlueBeastSpeedFactor({ type: 'violet', slowZonesCount: 3 }, Date.now()), 0.70);
});
