import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const logicPath = path.resolve(process.cwd(), 'public/shipEffectsLogic.js');
const logicCode = fs.readFileSync(logicPath, 'utf8');

function loadShipEffects() {
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(logicCode, sandbox);
  return sandbox.SHIP_EFFECTS_LOGIC as {
    SHIP_EFFECTS_SPEC: {
      hoverAmpX: number;
      hoverAmpY: number;
      glowCycleMs: number;
      baseRearTrailAtRest: number;
      idleAudioVolume: number;
      moveAudioVolume: number;
    };
    SHIP_HULL_SPEC: {
      halfWidth: number;
      height: number;
      wingRootX: number;
      cockpitOffsetY: number;
      cockpitRx: number;
      cockpitRy: number;
    };
    computeShipLocalMove: (mx: number, my: number, ang: number) => {
      moving: boolean;
      forwardAmount: number;
      rightAmount: number;
    };
    computeDirectionalTrails: (
      mx: number,
      my: number,
      ang: number,
      opts?: { turboActive?: boolean; blackTurboActive?: boolean }
    ) => {
      moving: boolean;
      forwardAmount: number;
      rightAmount: number;
      rear: number;
      left: number;
      right: number;
      leftReverseBlend: number;
      rightReverseBlend: number;
      isReversing: boolean;
    };
    computeIdleHoverOffset: (nowMs: number, idleBlend?: number, allowHover?: boolean) => { x: number; y: number };
    computeIdleRedGlow: (nowMs: number, idleBlend?: number) => {
      phase: number;
      shadowBlurPx: number;
      shadowAlpha: number;
      outerShadowBlurPx: number;
      outerShadowAlpha: number;
    };
    getPlayerShipHullGeometry: () => {
      outline: Array<{ x: number; y: number }>;
      fuselage: Array<{ x: number; y: number }>;
      leftWing: Array<{ x: number; y: number }>;
      rightWing: Array<{ x: number; y: number }>;
      wingRootX: number;
      seamY: number;
      baseY: number;
      cockpit: { cx: number; cy: number; rx: number; ry: number };
    };
    getPlayerShipPalette: (state?: Record<string, unknown>) => {
      spine: string;
      mid: string;
      edge: string;
      wingFlat: string;
      cockpitMid: string;
    };
    resolveShipAudioMode: (state: Record<string, unknown>) => 'idle' | 'move' | 'none';
  };
}

test('SHIP_EFFECTS_SPEC audio volumes reduce 50% and scale +50% on move while idle hover floats gently', () => {
  const logic = loadShipEffects();
  assert.ok(logic.SHIP_EFFECTS_SPEC.idleAudioVolume >= 0.65 && logic.SHIP_EFFECTS_SPEC.idleAudioVolume <= 0.8);
  assert.ok(
    Math.abs(logic.SHIP_EFFECTS_SPEC.moveAudioVolume - logic.SHIP_EFFECTS_SPEC.idleAudioVolume * 1.5) < 0.02
  );
  assert.ok(logic.SHIP_EFFECTS_SPEC.hoverAmpX >= 0.6 && logic.SHIP_EFFECTS_SPEC.hoverAmpX <= 0.78);
  assert.ok(logic.SHIP_EFFECTS_SPEC.hoverAmpY >= 0.68 && logic.SHIP_EFFECTS_SPEC.hoverAmpY <= 0.85);

  const xs: number[] = [];
  const ys: number[] = [];
  for (let t = 0; t < 5000; t += 100) {
    const pos = logic.computeIdleHoverOffset(t, 1, true);
    assert.ok(Math.abs(pos.x) <= logic.SHIP_EFFECTS_SPEC.hoverAmpX + 1e-6);
    assert.ok(Math.abs(pos.y) <= logic.SHIP_EFFECTS_SPEC.hoverAmpY + 1e-6);
    xs.push(pos.x);
    ys.push(pos.y);
  }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 1.1);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 1.2);

  assert.deepEqual({ ...logic.computeIdleHoverOffset(1000, 0, true) }, { x: 0, y: 0 });
  assert.deepEqual({ ...logic.computeIdleHoverOffset(1000, 1, false) }, { x: 0, y: 0 });
});

test('computeIdleRedGlow varies the faint circular halo softly without solid circle artifacts', () => {
  const logic = loadShipEffects();
  const blurs: number[] = [];
  const outerAlphas: number[] = [];
  for (let t = 0; t <= 2400; t += 300) {
    const g = logic.computeIdleRedGlow(t, 1);
    assert.ok(g.shadowBlurPx >= 5 && g.shadowBlurPx <= 7.2);
    assert.ok(g.shadowAlpha >= 0.7 && g.shadowAlpha <= 0.92);
    assert.ok(g.outerShadowAlpha >= 0.12 && g.outerShadowAlpha <= 0.32);
    blurs.push(g.shadowBlurPx);
    outerAlphas.push(g.outerShadowAlpha);
  }
  assert.ok(Math.max(...blurs) > Math.min(...blurs));
  assert.ok(Math.max(...outerAlphas) > Math.min(...outerAlphas));

  const off = logic.computeIdleRedGlow(500, 0);
  assert.equal(off.shadowBlurPx, 6);
  assert.equal(off.shadowAlpha, 0.8);
  assert.equal(off.outerShadowAlpha, 0);
});

test('computeDirectionalTrails has zero flame at rest and maps forward, right, left, and reverse relative to ship aim angle', () => {
  const logic = loadShipEffects();

  // At rest: zero continuous flame
  const rest = logic.computeDirectionalTrails(0, 0, -Math.PI / 2);
  assert.equal(rest.moving, false);
  assert.equal(rest.rear, 0);
  assert.equal(rest.left, 0);
  assert.equal(rest.right, 0);

  // Facing UP (-PI/2): W (0, -1) is forward -> rear trail increases strongly
  const fwdUp = logic.computeDirectionalTrails(0, -1, -Math.PI / 2);
  assert.ok(fwdUp.rear >= 0.99);
  assert.equal(fwdUp.left, 0);
  assert.equal(fwdUp.right, 0);
  assert.equal(fwdUp.isReversing, false);

  // Facing RIGHT (0): D (1, 0) is forward -> rear trail increases strongly
  const fwdRight = logic.computeDirectionalTrails(1, 0, 0);
  assert.ok(fwdRight.rear >= 0.99);
  assert.equal(fwdRight.left, 0);
  assert.equal(fwdRight.right, 0);

  // Facing UP (-PI/2): D (1, 0) goes RIGHT -> LEFT trail fires ("la izquierda cuando va hacia la derecha")
  const strafeRight = logic.computeDirectionalTrails(1, 0, -Math.PI / 2);
  assert.ok(strafeRight.left >= 0.99);
  assert.equal(strafeRight.right, 0);
  assert.equal(strafeRight.leftReverseBlend, 0);

  // Facing UP (-PI/2): A (-1, 0) goes LEFT -> RIGHT trail fires
  const strafeLeft = logic.computeDirectionalTrails(-1, 0, -Math.PI / 2);
  assert.ok(strafeLeft.right >= 0.99);
  assert.equal(strafeLeft.left, 0);
  assert.equal(strafeLeft.rightReverseBlend, 0);

  // Facing UP (-PI/2): S (0, 1) goes BACKWARD -> BOTH left and right trails fire, no rear flame
  const reverse = logic.computeDirectionalTrails(0, 1, -Math.PI / 2);
  assert.ok(reverse.left >= 0.99);
  assert.ok(reverse.right >= 0.99);
  assert.equal(reverse.leftReverseBlend, 1);
  assert.equal(reverse.rightReverseBlend, 1);
  assert.equal(reverse.isReversing, true);
  assert.equal(reverse.rear, 0);

  // Facing RIGHT (0): S (0, 1) goes RIGHT relative to ship -> LEFT trail fires
  const rightRelative = logic.computeDirectionalTrails(0, 1, 0);
  assert.ok(rightRelative.left >= 0.99);
  assert.equal(rightRelative.right, 0);

  // Turbo boosts rear trail cleanly
  const turbo = logic.computeDirectionalTrails(0, 0, 0, { turboActive: true });
  assert.ok(turbo.rear >= 1.15);
  assert.equal(turbo.left, 0);
  assert.equal(turbo.right, 0);
});

test('resolveShipAudioMode distinguishes idle, move, and inactive states', () => {
  const logic = loadShipEffects();
  assert.equal(logic.resolveShipAudioMode({ gameStarted: true, gameActive: true, isPaused: false, isMoving: false }), 'idle');
  assert.equal(logic.resolveShipAudioMode({ gameStarted: true, gameActive: true, isPaused: false, isMoving: true }), 'move');
  assert.equal(logic.resolveShipAudioMode({ gameStarted: true, gameActive: true, isPaused: false, turboActive: true }), 'move');
  assert.equal(logic.resolveShipAudioMode({ gameStarted: true, gameActive: true, isPaused: true, isMoving: false }), 'none');
  assert.equal(logic.resolveShipAudioMode({ gameStarted: true, gameActive: false, isPaused: false, isMoving: false }), 'none');
  assert.equal(logic.resolveShipAudioMode({ gameStarted: false, gameActive: true, isPaused: false, isMoving: false }), 'none');
});

test('CANVAS_RENDER.drawPlayerEffects draws zero idle flame/solid circle at rest, draws trails when moving, and keeps muzzle aligned', () => {
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');
  const weaponCode = fs.readFileSync(path.resolve(process.cwd(), 'public/weaponSystem.js'), 'utf8');

  const ops: string[] = [];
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
    quadraticCurveTo: () => { ops.push('quad'); },
    arcTo: () => {},
    arc: () => { ops.push('arc'); },
    ellipse: () => { ops.push('ellipse'); },
    rect: () => {},
    roundRect: () => {},
    fill: () => { ops.push('fill'); },
    stroke: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    drawImage: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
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
    playerRotation: 90,
    playerVisualOffsetX: 0.2,
    playerVisualOffsetY: -0.2,
    cameraX: 600,
    cameraY: 600,
    mouseX: 400,
    mouseY: 300,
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
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${logicCode}; ${canvasCode}; ${weaponCode}; this.__CANVAS_RENDER = CANVAS_RENDER; this.__WEAPON_SYSTEM = WEAPON_SYSTEM;`,
    sandbox
  );

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    drawPlayerEffects: () => void;
    particles: Array<{ shape: string; x: number; y: number }>;
  };
  CANVAS_RENDER.ctx = fakeCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  // At rest: no solid circle and no flame
  CANVAS_RENDER.drawPlayerEffects();
  assert.equal(ops.includes('arc'), false, 'must NOT draw solid circle arc at rest');
  assert.equal(ops.includes('quad'), false, 'must NOT draw continuous flame at rest');

  // Moving: directional thruster plumes draw cleanly
  gameState.shipVisualState.leftTrail = 0.9;
  gameState.shipVisualState.rightTrail = 0.9;
  gameState.shipVisualState.leftReverseBlend = 1;
  gameState.shipVisualState.rightReverseBlend = 1;
  CANVAS_RENDER.drawPlayerEffects();
  assert.ok(ops.includes('quad'), 'drawPlayerEffects must render directional thruster plumes when moving');

  const WEAPON_SYSTEM = sandbox.__WEAPON_SYSTEM as {
    init: () => void;
    switchWeapon: (id: number) => void;
    shoot: (fx: number, fy: number, tx: number, ty: number) => unknown[];
  };
  WEAPON_SYSTEM.init();
  WEAPON_SYSTEM.switchWeapon(2);
  WEAPON_SYSTEM.shoot(900, 900, 1000, 900);
  const flash = CANVAS_RENDER.particles.find((p) => p.shape === 'muzzle-flash');
  assert.ok(flash);
  assert.ok(Math.abs(flash.x - 908.2) < 0.01);
  assert.ok(Math.abs(flash.y - 899.8) < 0.01);
  assert.ok(ops.includes('ellipse'), 'player spaceship cockpit ellipse rendered cleanly');
});

test('getPlayerShipHullGeometry builds symmetric fuselage, exact right-triangle wings, and base-shifted cyan cockpit', () => {
  const logic = loadShipEffects();
  const geom = logic.getPlayerShipHullGeometry();

  // Exact right triangles at the base ends: vertical leg x = ±wingRootX, horizontal base y = baseY
  assert.equal(geom.leftWing.length, 3);
  assert.equal(geom.rightWing.length, 3);
  assert.equal(geom.leftWing[0].x, geom.leftWing[1].x);
  assert.equal(geom.leftWing[1].y, geom.leftWing[2].y);
  assert.equal(geom.rightWing[0].x, geom.rightWing[1].x);
  assert.equal(geom.rightWing[1].y, geom.rightWing[2].y);
  assert.equal(geom.leftWing[2].x, -8);
  assert.equal(geom.rightWing[2].x, 8);

  // Cockpit ellipse centered on X and displaced slightly toward base (y > 0)
  assert.equal(geom.cockpit.cx, 0);
  assert.ok(geom.cockpit.cy > 0 && geom.cockpit.cy < geom.baseY);
  assert.ok(geom.cockpit.rx > 0 && geom.cockpit.ry > geom.cockpit.rx);

  // Palette distinguishes center fuselage highlight from flat wings across states
  const basePal = logic.getPlayerShipPalette({});
  assert.notEqual(basePal.spine, basePal.edge);
  assert.notEqual(basePal.wingFlat, basePal.spine);
  assert.ok(basePal.cockpitMid.toLowerCase().includes('#24'));

  const turboPal = logic.getPlayerShipPalette({ turboActive: true });
  assert.equal(turboPal.mid, '#ffcc00');
});
