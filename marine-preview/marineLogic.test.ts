import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MARINE_SPEC,
  WEAPON_SPECS,
  computeCenitalCameraPose,
  computeMarineArmPose,
  computeMarineFootOffsets,
  computeObstacleShadowPolygons,
  createInitialPreviewState,
  findSmartgunTarget,
  getMotionTrackerBlips,
  normalizeAngle,
  pointInAnyPuddle,
  resolveCircleObstacles,
  selectWeapon,
  simToWorld3D,
  stepPreviewSimulation,
  world3DToSim,
} from './marineLogic.js';

test('Colonial Marine moves smoothly, advances distance-synced walkCycle, and strafes without twisting legs 90 degrees', () => {
  const state = createInitialPreviewState();
  const startX = state.marine.x;

  // Walk right while aiming straight up (pure lateral strafe)
  let minGap = Infinity;
  let maxLateralStep = 0;
  for (let i = 0; i < 24; i++) {
    stepPreviewSimulation(
      state,
      {
        up: false,
        down: false,
        left: false,
        right: true,
        firing: false,
        mouseWorldX: state.marine.x,
        mouseWorldY: state.marine.y - 220,
      },
      0.016,
      () => 0.5
    );
    const feet = computeMarineFootOffsets(state.marine);
    minGap = Math.min(minGap, feet.rightY - feet.leftY);
    maxLateralStep = Math.max(maxLateralStep, Math.abs(feet.rightY - 4.8));
  }

  assert.ok(state.marine.x > startX + 35, 'Marine moves right under WASD input');
  assert.ok(state.marine.walkPhase > 5, 'Walk cycle advances proportional to travel distance');
  assert.ok(state.marine.strideBlend > 0.7, 'Stride blend engages during movement');
  assert.ok(Math.abs(state.marine.aimAngle + Math.PI / 2) < 0.08, 'Torso and rifle stay aimed at cursor');
  const hipTwist = Math.abs(normalizeAngle(state.marine.legAngle - state.marine.aimAngle));
  assert.ok(hipTwist < 0.35, `Pelvis/legs stay aligned with torso stance instead of turning 90deg (got ${hipTwist.toFixed(2)} rad)`);
  assert.ok(minGap >= 5.5, `Boots stay cleanly separated during lateral steps (minGap=${minGap.toFixed(2)})`);
  assert.ok(maxLateralStep > 2.2 && maxLateralStep <= 5.2, 'Lateral steps clearly extend outward as short tactical side-steps');

  // Backpedaling also keeps pelvis aligned with torso
  for (let i = 0; i < 18; i++) {
    stepPreviewSimulation(
      state,
      {
        up: false,
        down: true,
        left: false,
        right: false,
        firing: false,
        mouseWorldX: state.marine.x,
        mouseWorldY: state.marine.y - 220,
      },
      0.016,
      () => 0.5
    );
  }
  const backTwist = Math.abs(normalizeAngle(state.marine.legAngle - state.marine.aimAngle));
  assert.ok(backTwist < 0.2, 'Backpedaling keeps legs aligned with forward weapon stance');
});

test('Marine slides along bulkheads and crates without penetrating obstacles', () => {
  const state = createInitialPreviewState();
  const crate = state.obstacles.find((o) => o.id === 'crate-nw')!;
  const resolved = resolveCircleObstacles(
    crate.x + crate.w * 0.5,
    crate.y + crate.h * 0.5,
    MARINE_SPEC.radius,
    state.obstacles
  );

  const insideX = resolved.x > crate.x && resolved.x < crate.x + crate.w;
  const insideY = resolved.y > crate.y && resolved.y < crate.y + crate.h;
  assert.equal(insideX && insideY, false, 'Circle collision ejects Marine outside crate bounds');
});

test('M41A Pulse Rifle, M56 Smartgun, and M240 Incinerator fire projectiles, eject shells, and damage Xenomorphs with acid splatters', () => {
  const state = createInitialPreviewState();
  const targetXeno = state.xenos[0];
  targetXeno.x = state.marine.x + 85;
  targetXeno.y = state.marine.y;
  targetXeno.hp = 20;

  stepPreviewSimulation(
    state,
    {
      up: false,
      down: false,
      left: false,
      right: false,
      firing: true,
      mouseWorldX: targetXeno.x,
      mouseWorldY: targetXeno.y,
    },
    0.016,
    () => 0.5
  );

  assert.equal(state.shotsFired, 1);
  assert.equal(state.ammo.pulse, WEAPON_SPECS.pulse.magSize - 1);
  assert.equal(state.casings.length, 1, 'Pulse rifle ejects spinning brass shell casing');
  assert.equal(state.projectiles.length, 1);

  // Step forward until bullet impacts Xenomorph and creates acid splatter
  for (let i = 0; i < 12; i++) {
    stepPreviewSimulation(
      state,
      {
        up: false,
        down: false,
        left: false,
        right: false,
        firing: false,
        mouseWorldX: targetXeno.x,
        mouseWorldY: targetXeno.y,
      },
      0.016,
      () => 0.5
    );
  }

  assert.ok(targetXeno.hp < 20, 'Bullet hits Xenomorph and deals damage');
  assert.ok(state.acidStains.length > 0, 'Acid blood splatters stain the deck');

  assert.equal(selectWeapon(state, 'flamer'), true);
  state.timeMs += 100;
  stepPreviewSimulation(
    state,
    {
      up: false,
      down: false,
      left: false,
      right: false,
      firing: true,
      mouseWorldX: state.marine.x + 120,
      mouseWorldY: state.marine.y,
    },
    0.016,
    () => 0.5
  );
  assert.ok(
    (state.projectiles as Array<{ kind: string }>).some((p) => p.kind === 'flame'),
    'M240 Incinerator spawns flame projectiles'
  );
});

test('Motion Tracker returns proximity blips only within radar range', () => {
  const state = createInitialPreviewState();
  state.xenos[0].x = state.marine.x + 140;
  state.xenos[0].y = state.marine.y;
  state.xenos[0].movingSpeed = 95;

  const blips = getMotionTrackerBlips(state, 540);
  assert.ok(blips.length >= 1);
  assert.ok(blips[0].distMeters > 0);
  assert.equal(blips[0].moving, true);
});

test('computeObstacleShadowPolygons projects shadow quads only from edges facing away from light', () => {
  const quads = computeObstacleShadowPolygons(
    100,
    100,
    [
      { id: 'wall-n', x: 0, y: 0, w: 1200, h: 28, kind: 'bulkhead' },
      { id: 'crate-test', x: 200, y: 200, w: 40, h: 40, kind: 'crate' },
    ],
    200
  );

  // Light is top-left of crate (100, 100): only right (x=240) and bottom (y=240) edges face away
  assert.equal(quads.length, 2);
  for (const q of quads) {
    assert.equal(q.length, 4);
    assert.ok(q[2][0] > 240 || q[2][1] > 240, 'Projected shadow vertices extend away from light');
  }
});

test('Puddles trigger wet footsteps and ripples, Smartgun locks targets, and camera leads along aim angle', () => {
  const state = createInitialPreviewState();
  const puddle = state.puddles[0];
  state.marine.x = puddle.x - 10;
  state.marine.y = puddle.y;

  assert.equal(pointInAnyPuddle(puddle.x, puddle.y, state.puddles), true);

  for (let i = 0; i < 16; i++) {
    stepPreviewSimulation(
      state,
      {
        up: false,
        down: false,
        left: false,
        right: true,
        firing: false,
        mouseWorldX: state.marine.x + 250,
        mouseWorldY: state.marine.y,
      },
      0.016,
      () => 0.5
    );
  }

  assert.ok(state.marine.wetBootMs > 0, 'Walking through puddle wets Marine boots');
  assert.ok(state.footprints.length > 0, 'Wet boots leave fading boot footprints on steel deck');
  assert.ok(state.ripples.length > 0, 'Walking in puddle emits expanding water ripples');
  assert.ok(state.camera.x > state.marine.x + 10, 'Camera smoothly leads toward aim direction');

  selectWeapon(state, 'smartgun');
  state.xenos[0].x = state.marine.x + 160;
  state.xenos[0].y = state.marine.y + 12;
  const locked = findSmartgunTarget(state.marine.x, state.marine.y, 0, state.xenos, WEAPON_SPECS.smartgun.autoTrackRad);
  assert.ok(locked !== null && locked.id === state.xenos[0].id, 'Smartgun acquires target inside tracking arc');
});

test('Marine arms anchor cleanly at shoulders with restrained recoil and wide hand grip separation', () => {
  for (const weaponId of ['pulse', 'smartgun', 'flamer']) {
    const rest = computeMarineArmPose(0, weaponId);
    const kicked = computeMarineArmPose(7, weaponId);
    const handSep = Math.hypot(
      rest.leftArm[2][0] - rest.rightArm[2][0],
      rest.leftArm[2][1] - rest.rightArm[2][1]
    );
    assert.ok(handSep >= 9.5, `Hands stay clearly separated for ${weaponId} (sep=${handSep.toFixed(2)})`);
    assert.equal(kicked.rightArm[0][0], rest.rightArm[0][0], 'Right shoulder stays anchored');
    assert.equal(kicked.leftArm[0][0], rest.leftArm[0][0], 'Left shoulder stays anchored');
    assert.ok(Math.abs(kicked.gunKickX) <= 1.65, `Weapon kick stays restrained (got ${kicked.gunKickX})`);
  }
});

test('Procedural projectiles and particles carry turbulence, rotation, and velocity trail metadata', () => {
  const state = createInitialPreviewState();
  selectWeapon(state, 'flamer');
  stepPreviewSimulation(
    state,
    {
      up: false,
      down: false,
      left: false,
      right: false,
      firing: true,
      mouseWorldX: state.marine.x + 150,
      mouseWorldY: state.marine.y,
    },
    0.016,
    () => 0.4
  );

  const flame = (state.projectiles as Array<{ kind: string; seed?: number; rot?: number; variant?: number }>).find(
    (p) => p.kind === 'flame'
  );
  assert.ok(flame, 'Flamer spawns flame projectiles');
  assert.equal(typeof flame.seed, 'number');
  assert.equal(typeof flame.rot, 'number');
  assert.equal(typeof flame.variant, 'number');

  const ember = (state.particles as Array<{ kind: string; prevX?: number }>).find((pt) => pt.kind === 'ember');
  assert.ok(ember, 'Flamer emits incandescent ember sparks');
  assert.equal(typeof ember.prevX, 'number');
});

test('3D cenital coordinate mapping round-trips cleanly and camera tilt distinguishes 3D vs 90deg mode', () => {
  const wp = simToWorld3D(720, 310, 0.78);
  const back = world3DToSim(wp.x, wp.z);
  assert.ok(Math.abs(back.x - 720) < 1e-6);
  assert.ok(Math.abs(back.y - 310) < 1e-6);
  assert.equal(wp.y, 0.78);

  const pose3d1 = computeCenitalCameraPose(600, 410, 1, '3d');
  const pose3d2 = computeCenitalCameraPose(600, 410, 2, '3d');
  const pose3d3 = computeCenitalCameraPose(600, 410, 3, '3d');
  assert.ok(pose3d1.height > pose3d2.height && pose3d2.height > pose3d3.height, 'Zoom presets step camera closer');
  assert.ok(pose3d2.position.z > pose3d2.target.z + 2.5, 'Cenital 3D mode maintains clear tilt parallax');

  const poseTop = computeCenitalCameraPose(600, 410, 2, 'top');
  assert.ok(poseTop.position.z < pose3d2.position.z, 'Cenital 90deg mode positions camera nearly vertically overhead');
});


