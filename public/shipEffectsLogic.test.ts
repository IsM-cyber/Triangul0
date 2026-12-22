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
    Set,
    Map,
    Array,
    Object,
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
    EXO_BOOSTER_SPEC: {
      worldSize: number;
      outerHalfWidth: number;
      nozzleOffsetX: number;
      cradleHalfWidth: number;
      collisionRadius: number;
      blackTurboDurationMs: number;
      postReleaseInvulnMs: number;
    };
    getExoBoosterGeometry: () => {
      cradle: Array<{ x: number; y: number }>;
      nozzles: Array<{ x: number; topY: number; bottomY: number }>;
      clamps: Array<{ x: number; y: number }>;
      leftWingPod: Array<{ x: number; y: number }>;
      rightWingPod: Array<{ x: number; y: number }>;
    };
    buildExitTriangleExoShipCanvas: (docked?: boolean) => unknown;
    pickExoShipLaunchAngle: (rng?: () => number) => number;
    resolveExoShipCanvasRotationRad: (angle?: number) => number;
    resolveBlackTurboLaunchAngle: (params?: {
      exoAngle?: number;
      playerX?: number;
      playerY?: number;
      mouseWorldX?: number;
      mouseWorldY?: number;
    }) => number;
    createDetachedExoShipState: (
      x: number,
      y: number,
      launchAngle: number
    ) => {
      x: number;
      y: number;
      angle: number;
      vx: number;
      vy: number;
      rotVel: number;
      life: number;
      maxLife: number;
    };
    stepDetachedExoShipState: (
      state: {
        x: number;
        y: number;
        angle: number;
        vx: number;
        vy: number;
        rotVel: number;
        life: number;
        maxLife: number;
      } | null,
      deltaTime: number
    ) => unknown;
    resolveShipAudioMode: (state: Record<string, unknown>) => 'idle' | 'move' | 'none';
    EXO_SPAWN_SPEC: {
      exoClearancePx: number;
      minBlackClearancePx: number;
      playerPathRadiusPx: number;
      bfsStepPx: number;
      dockTriggerRadiusPx: number;
      maxSearchNodes: number;
    };
    isPointClearForExoShip: (
      x: number,
      y: number,
      obstacles: Array<Record<string, unknown>>,
      clearance?: number,
      options?: { includeBlack?: boolean; includeDestructible?: boolean; includeSlow?: boolean }
    ) => boolean;
    isSegmentClearForExoPath: (
      ax: number,
      ay: number,
      bx: number,
      by: number,
      obstacles: Array<Record<string, unknown>>,
      pad?: number,
      options?: { includeBlack?: boolean; includeDestructible?: boolean; includeSlow?: boolean }
    ) => boolean;
    isExoPointReachableFromPlayer: (params: {
      playerX: number;
      playerY: number;
      targetX: number;
      targetY: number;
      obstacles: Array<Record<string, unknown>>;
      bounds?: { minX: number; maxX: number; minY: number; maxY: number };
      clearance?: number;
      playerRadius?: number;
      stepPx?: number;
      maxNodes?: number;
    }) => boolean;
    findAccessibleExoSpawnPoint: (params: {
      playerX: number;
      playerY: number;
      targetPoint?: { x: number; y: number };
      obstacles: Array<Record<string, unknown>>;
      bounds?: { minX: number; maxX: number; minY: number; maxY: number };
      clearance?: number;
      playerRadius?: number;
      stepPx?: number;
    }) => { x: number; y: number; pass: string } | null;
    computeRegionScaleFactor: (
      regionX: number,
      regionY: number,
      opts?: Record<string, unknown>
    ) => number;
    createContractiveReversionState: (params: Record<string, unknown>) => {
      decompressionMode: boolean;
      decompressionOrigin: null;
      contractionOrigin: { x: number; y: number };
      contractionBaseScale: number;
      contractionRadiusOffset: number;
    };
    resolvePostBlackTurboShipState: (params?: {
      nextColorCycleDirection?: string | null;
      preBlackTurboBlueActive?: boolean;
    }) => {
      bluePlayerActive: boolean;
      shipColorHex: string;
    };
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

test('EXO_BOOSTER_SPEC & drawExitTriangle render modular exo-ship with recessed 16x16 cradle and docked twin boosters', () => {
  const logic = loadShipEffects();
  const exoGeom = logic.getExoBoosterGeometry();
  assert.equal(exoGeom.nozzles.length, 2);
  assert.equal(exoGeom.clamps.length, 3);
  assert.ok(logic.EXO_BOOSTER_SPEC.cradleHalfWidth >= logic.SHIP_HULL_SPEC.halfWidth);
  assert.ok(logic.EXO_BOOSTER_SPEC.outerHalfWidth > logic.EXO_BOOSTER_SPEC.cradleHalfWidth);

  const offscreenOps: string[] = [];
  const createOffscreenCtx = () => ({
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    fillRect: () => { offscreenOps.push('fillRect'); },
    fill: () => { offscreenOps.push('fill'); },
    stroke: () => { offscreenOps.push('stroke'); },
    createLinearGradient: () => ({ addColorStop: () => {} }),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  });

  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');
  const drawnOps: string[] = [];
  const mainCtx = {
    clearRect: () => {},
    setTransform: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    rotate: (_rad: number) => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => { drawnOps.push('quad'); },
    arc: () => {},
    ellipse: () => { drawnOps.push('ellipse'); },
    fillRect: () => { drawnOps.push('fillRect'); },
    fill: () => { drawnOps.push('fill'); },
    stroke: () => { drawnOps.push('stroke'); },
    drawImage: (_img: unknown, x: number, y: number, w: number, h: number) => {
      drawnOps.push(`drawImage:${w}x${h}@${x},${y}`);
    },
    createRadialGradient: () => ({ addColorStop: () => {} }),
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const domElement = { style: { display: 'block' } };
  const gameState = {
    gameStarted: true,
    gameActive: true,
    blackTurboActive: false,
    playerX: 900,
    playerY: 900,
    playerRotation: 0,
    cameraX: 600,
    cameraY: 600,
    shipVisualState: { rearTrail: 1.25, leftTrail: 0, rightTrail: 0 },
    exitTriangle: { x: 960, y: 900, element: domElement },
  };

  const sandbox: Record<string, unknown> = {
    gameState,
    document: {
      getElementById: () => null,
      createElement: (tag: string) =>
        tag === 'canvas' ? { width: 0, height: 0, getContext: () => createOffscreenCtx() } : {},
    },
    Math,
    Date,
    Set,
    Map,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${logicCode}; ${canvasCode}; this.__CR = CANVAS_RENDER; this.__LOGIC = SHIP_EFFECTS_LOGIC;`, sandbox);

  const SANDBOX_LOGIC = sandbox.__LOGIC as {
    buildExitTriangleExoShipCanvas: (docked?: boolean) => unknown;
  };
  const openFillCountBefore = offscreenOps.filter((o) => o === 'fill').length;
  assert.ok(SANDBOX_LOGIC.buildExitTriangleExoShipCanvas(false));
  const openFillCount = offscreenOps.filter((o) => o === 'fill').length - openFillCountBefore;

  const dockedFillCountBefore = offscreenOps.filter((o) => o === 'fill').length;
  assert.ok(SANDBOX_LOGIC.buildExitTriangleExoShipCanvas(true));
  const dockedFillCount = offscreenOps.filter((o) => o === 'fill').length - dockedFillCountBefore;
  assert.equal(openFillCount, dockedFillCount + 1, 'open cradle draws recessed bay fill while docked harness leaves interior open for ship');

  const CR = sandbox.__CR as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    drawExitTriangle: () => void;
    drawPlayerEffects: () => void;
  };
  CR.ctx = mainCtx;
  CR.logicalW = 600;
  CR.logicalH = 600;

  // Floating exitTriangle hides DOM duplicate, rotates to match et.angle, draws exo-ship 32x32 sprite + twin idle nozzles
  const rotations: number[] = [];
  mainCtx.rotate = (rad: number) => {
    rotations.push(rad);
  };
  (gameState.exitTriangle as { angle?: number }).angle = 0.75;
  CR.drawExitTriangle();
  assert.equal(domElement.style.display, 'none');
  assert.ok(drawnOps.includes('drawImage:32x32@-16,-16'));
  assert.ok(drawnOps.filter((o) => o === 'quad').length >= 4, 'expected twin idle pre-ignition thruster cones');
  assert.ok(Math.abs(rotations[0] - (0.75 + Math.PI * 0.5)) < 1e-6, 'expected exo-ship sprite rotated to match exitTriangle.angle');

  // Docked state (blackTurboActive): draws docked exo-harness around player ship + twin rear booster plumes
  drawnOps.length = 0;
  gameState.blackTurboActive = true;
  CR.drawPlayerEffects();
  assert.ok(drawnOps.includes('drawImage:32x32@-16,-16'), 'expected docked exo-harness sprite attached to player ship');
  assert.ok(drawnOps.includes('ellipse'), 'expected ship cockpit rendered inside docked cradle');
  assert.ok(drawnOps.filter((o) => o === 'quad').length >= 4, 'expected dual rear booster plumes during black turbo');
});

test('exo-ship chooses a random launch angle and Black Turbo launches in that direction instead of mouse aim', () => {
  const logic = loadShipEffects();

  const angWest = logic.pickExoShipLaunchAngle(() => 0);
  const angRight = logic.pickExoShipLaunchAngle(() => 0.5);
  const angDown = logic.pickExoShipLaunchAngle(() => 0.75);
  assert.ok(Math.abs(angWest - (-Math.PI)) < 1e-9);
  assert.ok(Math.abs(angRight - 0) < 1e-9);
  assert.ok(Math.abs(angDown - Math.PI * 0.5) < 1e-9);

  // Canvas sprite faces -Y at rotRad=0 -> world angle 0 (+X) rotates +PI/2, world angle -PI/2 (-Y) rotates 0
  assert.ok(Math.abs(logic.resolveExoShipCanvasRotationRad(0) - Math.PI * 0.5) < 1e-9);
  assert.ok(Math.abs(logic.resolveExoShipCanvasRotationRad(-Math.PI * 0.5) - 0) < 1e-9);

  // Even if mouse aims right (0 rad), Black Turbo fires strictly in the exo-ship's direction (-2.1 rad)
  const resolved = logic.resolveBlackTurboLaunchAngle({
    exoAngle: -2.1,
    playerX: 900,
    playerY: 900,
    mouseWorldX: 1200,
    mouseWorldY: 900,
  });
  assert.equal(resolved, -2.1);

  // Fallback to mouse aim only if no exoAngle was supplied
  const fallback = logic.resolveBlackTurboLaunchAngle({
    playerX: 900,
    playerY: 900,
    mouseWorldX: 900,
    mouseWorldY: 1200,
  });
  assert.ok(Math.abs(fallback - Math.PI * 0.5) < 1e-9);
});

test('CollisionSystem.collectObstaclesHitAlongSegment catches every brick and black block along high-speed path', () => {
  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const sandbox: Record<string, unknown> = { Math, Number, Set };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(collisionCode, sandbox);
  const cs = sandbox.CollisionSystem as {
    collectObstaclesHitAlongSegment: (
      px: number,
      py: number,
      x: number,
      y: number,
      r: number,
      obs: Array<Record<string, unknown>>
    ) => Array<Record<string, unknown>>;
    segmentHitsCircle: (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      cx: number,
      cy: number,
      r: number
    ) => boolean;
  };

  const b1 = { id: 'b1', x: 105, y: 100, width: 6, height: 10, left: 102, right: 108, top: 95, bottom: 105, isBrick: true };
  const b2 = { id: 'b2', x: 112, y: 100, width: 6, height: 10, left: 109, right: 115, top: 95, bottom: 105, isBrick: true };
  const blk = { id: 'blk', x: 122, y: 100, width: 10, height: 24, left: 117, right: 127, top: 88, bottom: 112, isBlack: true };
  const far = { id: 'far', x: 200, y: 200, width: 10, height: 10, left: 195, right: 205, top: 195, bottom: 205, isBlack: true };

  // Single high-speed step from x=85 (radius 15 covers edge up to 100) crosses b1 (102..108), b2 (109..115), and blk (117..127) in strict entry order
  const hits = cs.collectObstaclesHitAlongSegment(85, 100, 130, 100, 15, [blk, b2, b1, far, b1]);
  assert.deepEqual(
    Array.from(hits, (h) => h.id),
    ['b1', 'b2', 'blk']
  );

  // Swept segment-circle hit catches fast small enemies anywhere in sub-step
  assert.equal(cs.segmentHitsCircle(95, 100, 130, 100, 112, 106, 21), true);
  assert.equal(cs.segmentHitsCircle(95, 100, 130, 100, 112, 160, 21), false);
});

test('Black Turbo survives green beast collision, clears tentacles/corpses safely, flies full 86.136s without stopping, and cleanly releases blue ship', () => {
  const logic = loadShipEffects();
  const detachedInit = logic.createDetachedExoShipState(1200, 900, 0);
  assert.ok(detachedInit.vx < 0, 'detached exo-ship drifts backward opposite flight direction');
  const stepped = logic.stepDetachedExoShipState({ ...detachedInit }, 0.08) as { x: number; life: number; phase: string; elapsed: number };
  assert.ok(stepped && stepped.x < detachedInit.x && stepped.life < detachedInit.life);
  assert.equal(stepped.phase, 'braking');
  let expiring: unknown = { ...detachedInit };
  for (let i = 0; i < 19; i++) {
    expiring = logic.stepDetachedExoShipState(
      expiring as {
        x: number;
        y: number;
        angle: number;
        vx: number;
        vy: number;
        rotVel: number;
        life: number;
        maxLife: number;
      } | null,
      0.1
    );
  }
  assert.equal(expiring, null);

  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const tentacleCode = fs.readFileSync(path.resolve(process.cwd(), 'public/tentacleSystem.js'), 'utf8');
  const corpseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/directedCorpseSystem.js'), 'utf8');
  const brickCode = fs.readFileSync(path.resolve(process.cwd(), 'public/brickSystem.js'), 'utf8');
  const obstacleGridCode = fs.readFileSync(path.resolve(process.cwd(), 'public/obstacleGrid.js'), 'utf8');
  const homeBaseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/homeBaseLogic.js'), 'utf8');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const classSet = new Set<string>();
  const fakePlayerEl = {
    style: { cssText: '', borderBottomColor: '', opacity: '1', setProperty: () => {} },
    classList: {
      add: (...cls: string[]) => cls.forEach((c) => classSet.add(c)),
      remove: (...cls: string[]) => cls.forEach((c) => classSet.delete(c)),
      contains: (c: string) => classSet.has(c),
    },
  };

  const gameState: Record<string, unknown> = {
    gameStarted: true,
    gameActive: true,
    isPaused: false,
    mergingEnemies: false,
    isSpecialEvent: false,
    blackTurboActive: false,
    blackTurboTotalMs: 0,
    blackTurboRemainingMs: 0,
    blackTurboTimer: null,
    detachedExoShip: null,
    homeBase: { x: 900, y: 900, radius: 9, recharging: false, soundActive: false, lastSparkAt: 0 },
    homeBases: [],
    bluePlayerActive: false,
    playerX: 900,
    playerY: 900,
    playerPrevX: 900,
    playerPrevY: 900,
    playerSpeed: 3.75,
    playerRotation: 0,
    playerLives: 99,
    playerSlowZonesCount: 0,
    turboMax: 12.0,
    turboCurrent: 12.0,
    turboDepletionRate: 0.5,
    turboRechargeRate: 0.25,
    turboActive: false,
    turboRunning: false,
    turboMode: false,
    turboRequested: false,
    turboAngle: 0,
    lastTurboUpdate: 1000,
    spawnInvulnerableUntil: 0,
    cameraX: 600,
    cameraY: 600,
    mouseX: 400,
    mouseY: 300,
    score: 0,
    hits: 24,
    wallsDestroyed: 0,
    greenHits: 0,
    specialHits: 0,
    blueHits: 0,
    violetHits: 0,
    greenEnemiesCount: 1,
    fuchsiaEnemiesCount: 0,
    blueEnemiesCount: 0,
    violetEnemiesCount: 0,
    currentEnemyCount: 1,
    orangeEnemiesToCreate: 30,
    keys: {},
    enemies: [],
    obstacles: [],
    stains: [],
    projectiles: [],
    ammoPickups: [],
    exploredRegions: new Set(['1,1']),
    currentLevel: 0,
    previousLevel: 0,
    maxLevelReached: 0,
    destroyedBricks: new Set(),
    restoredRubbleBricks: new Set(),
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Set,
    Map,
    Date,
    Array,
    Object,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    MAX_LIVES: 99,
    USE_CANVAS_RENDER: true,
    player: fakePlayerEl,
    worldContainer: { style: {}, appendChild: () => {}, contains: () => false },
    gameContainer: { style: {}, classList: { add: () => {}, remove: () => {} } },
    healthBar: null,
    scoreDisplay: null,
    turboBar: null,
    SOUND_SYSTEM: { play: () => null, stop: () => {}, getDurationMs: () => 86136, activeSounds: {}, buffers: {} },
    CANVAS_RENDER: { spawnParticle: () => {}, resetStainCache: () => {} },
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    RUBBLE_SYSTEM: { checkPlayerOnRubble: () => false },
    COLOR_SYSTEM: {
      MAX_LEVEL: 10,
      getColorForLevel: () => ({ r: 16, g: 32, b: 48 }),
      applyColorTransition: () => {},
      updateVisualProgress: () => {},
      rgbToString: (c: { r: number; g: number; b: number }) => `rgb(${c.r},${c.g},${c.b})`,
    },
    gameState,
    updateMinimapCached: () => {},
    updateCurrentRegion: () => {},
    updateEnemyActivity: () => {},
    updateDynamicLoading: () => {},
    getRegionFromWorldCoords: (x: number, y: number) => ({ x: Math.floor(x / 600), y: Math.floor(y / 600) }),
    getActiveEnemies: () => (gameState.enemies as Array<Record<string, unknown>>),
    createEnemy: () => {},
    shouldCreateGreenEnemy: () => false,
    createGreenEnemy: () => {},
    ensureBlueEnemiesPack: () => {},
    endGame: () => {
      gameState.gameActive = false;
    },
    document: {
      body: { dataset: {} },
      getElementById: (id: string) => (id === 'player' ? fakePlayerEl : { appendChild: () => {}, contains: () => false }),
      createElement: () => ({ className: '', style: { cssText: '', setProperty: () => {} }, remove: () => {}, classList: { add: () => {}, remove: () => {} } }),
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${logicCode};\n${homeBaseCode};\n${collisionCode};\n${obstacleGridCode};\n${tentacleCode};\n${corpseCode};\n${brickCode};\n${gameFunctionsCode};\nthis.__GRID = obstacleGrid;`,
    sandbox
  );

  // Add obstacles (adjacent brick wall + black block) and a Green Beast along launch path (0 rad -> +X)
  const addObs = (o: Record<string, unknown>) => {
    (gameState.obstacles as Array<Record<string, unknown>>).push(o);
    (sandbox.__GRID as { addObstacle: (obs: Record<string, unknown>) => void }).addObstacle(o);
  };
  addObs({ x: 925, y: 900, width: 6, height: 12, left: 922, right: 928, top: 894, bottom: 906, isBrick: true, isDestructible: true, health: 5 });
  addObs({ x: 932, y: 900, width: 6, height: 12, left: 929, right: 935, top: 894, bottom: 906, isBrick: true, isDestructible: true, health: 5 });
  addObs({ x: 944, y: 900, width: 14, height: 20, left: 937, right: 951, top: 890, bottom: 910, isBlack: true, isDestructible: false });

  const greenEnemy: Record<string, unknown> = {
    id: 'green_test_1',
    type: 'green',
    x: 965,
    y: 900,
    radius: 80,
    coreRadius: 80,
    outerRadius: 80,
    hitsTaken: 0,
    hitsRequired: 100,
    active: false,
    tentacleSlowApplied: true,
  };
  gameState.playerSpeed = 3.75 * 0.5;
  (gameState.enemies as Array<Record<string, unknown>>).push(greenEnemy);

  const fnStartBlackTurbo = sandbox.startBlackTurbo as (ang?: number) => void;
  const fnUpdateTurbo = sandbox.updateTurbo as (dt?: number) => void;
  const fnUpdatePlayerPosition = sandbox.updatePlayerPosition as (dt?: number) => void;

  fnStartBlackTurbo(0);
  assert.equal(gameState.blackTurboActive, true);
  assert.equal(gameState.blackTurboTotalMs, 86136);
  assert.equal(gameState.playerSpeed, 3.75, 'entering Black Turbo clears any lingering tentacle slow');

  fnUpdatePlayerPosition(0.016);

  // Every obstacle and the green beast along the step must be destroyed, without killing or stalling player
  assert.equal((gameState.obstacles as unknown[]).length, 0, 'all bricks and black blocks smashed along sub-steps');
  assert.equal(
    (gameState.enemies as Array<Record<string, unknown>>).some((e) => e.id === 'green_test_1'),
    false,
    'green beast destroyed on Black Turbo contact'
  );
  assert.equal(gameState.greenHits, 1);
  assert.equal(gameState.playerLives, 99, 'player takes zero damage from green beast, tentacles, or corpse');
  assert.equal(gameState.gameActive, true);
  assert.equal(gameState.mergingEnemies, false, 'special merge event suppressed during Black Turbo so ship never halts');
  assert.ok((gameState.playerX as number) > 950, 'ship flew forward cleanly through wall and green beast');

  // Survive past old 25s limit and up to 85.5s without stalling
  for (let i = 0; i < 1710; i++) {
    fnUpdateTurbo(0.05);
  }
  assert.equal(gameState.blackTurboActive, true, 'Black Turbo stays active across full sound duration up to 85.5s');
  assert.equal(gameState.turboActive, true, 'turbo flight never stalls prematurely inside exo-ship');
  assert.equal(gameState.turboCurrent, 12.0);

  // Add a black block right at release site; finishBlackTurbo at 86.136s must clear & release blue ship cleanly
  addObs({ x: (gameState.playerX as number) + 4, y: 900, width: 16, height: 16, left: (gameState.playerX as number) - 4, right: (gameState.playerX as number) + 12, top: 892, bottom: 908, isBlack: true, isDestructible: false });
  for (let i = 0; i < 16; i++) {
    fnUpdateTurbo(0.05);
  }

  assert.equal(gameState.blackTurboActive, false, 'exo-ship releases cleanly once full turbo sound duration elapses');
  assert.equal(gameState.bluePlayerActive, true, 'blue player mode activated upon release');
  assert.equal(gameState.turboActive, false, 'turbo boost shuts off upon release so WASD control resumes');
  assert.equal(gameState.turboRunning, false);
  assert.equal(gameState.turboCurrent, 12.0, 'turbo tank restored cleanly on release');
  assert.ok(gameState.detachedExoShip, 'detached exo-ship visual state created behind player');
  assert.equal((gameState.obstacles as unknown[]).length, 0, 'release spot cleared so blue ship cannot spawn trapped');
  assert.equal(classSet.has('black-turbo'), false);
  assert.equal(classSet.has('blue-player'), true);
});

test('Black Turbo syncs duration with turbo_on audio, ignores manual pause stops, resumes with offset, and transforms exo-ship into a recharging base', () => {
  const soundCode = fs.readFileSync(path.resolve(process.cwd(), 'public/soundSystem.js'), 'utf8');
  const homeBaseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/homeBaseLogic.js'), 'utf8');
  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const obstacleGridCode = fs.readFileSync(path.resolve(process.cwd(), 'public/obstacleGrid.js'), 'utf8');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const played: Array<{ name: string; loop: boolean; offsetSec: number }> = [];
  const particles: Array<{ color: string }> = [];
  const createdSources: Array<{
    loop: boolean;
    startArgs: number[];
    onended: null | (() => void);
    stop: () => void;
    triggerNaturalEnd: () => void;
  }> = [];

  class MockAudioContext {
    state = 'running';
    destination = {};
    resume() {
      return Promise.resolve();
    }
    createGain() {
      return { gain: { value: 1 }, connect: () => {}, disconnect: () => {} };
    }
    createBufferSource() {
      const src = {
        buffer: null as { duration: number } | null,
        playbackRate: { value: 1 },
        loop: false,
        startArgs: [] as number[],
        onended: null as null | (() => void),
        connect: () => {},
        disconnect: () => {},
        start: (...args: number[]) => {
          src.startArgs = args;
        },
        stop: () => {
          if (typeof src.onended === 'function') src.onended();
        },
        triggerNaturalEnd: () => {
          if (typeof src.onended === 'function') src.onended();
        },
      };
      createdSources.push(src);
      return src;
    }
  }

  const fakePlayerEl = {
    style: { cssText: '', borderBottomColor: '', opacity: '1', setProperty: () => {} },
    classList: { add: () => {}, remove: () => {}, contains: () => false },
  };
  const gameState: Record<string, unknown> = {
    gameStarted: true,
    gameActive: true,
    isPaused: false,
    mergingEnemies: false,
    blackTurboActive: false,
    blackTurboTotalMs: 0,
    blackTurboRemainingMs: 0,
    blackTurboTimer: null,
    detachedExoShip: null,
    homeBase: { x: 900, y: 900, radius: 9, recharging: false, soundActive: false, lastSparkAt: 0 },
    homeBases: [],
    bluePlayerActive: false,
    playerX: 1650,
    playerY: 1120,
    playerPrevX: 1650,
    playerPrevY: 1120,
    playerSpeed: 3.75,
    playerRotation: 0,
    playerLives: 99,
    turboMax: 12.0,
    turboCurrent: 12.0,
    turboDepletionRate: 0.5,
    turboRechargeRate: 0.25,
    turboActive: false,
    turboRunning: false,
    turboMode: false,
    turboRequested: false,
    turboAngle: 0,
    lastTurboUpdate: 1000,
    spawnInvulnerableUntil: 0,
    currentLevel: 2,
    score: 0,
    cameraX: 1200,
    cameraY: 800,
    mouseX: 500,
    mouseY: 320,
    keys: {},
    enemies: [],
    obstacles: [],
    stains: [],
    projectiles: [],
    ammoPickups: [],
    destroyedBricks: new Set(),
    restoredRubbleBricks: new Set(),
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Set,
    Map,
    Date,
    Array,
    Object,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    AudioContext: MockAudioContext,
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    MAX_LIVES: 99,
    USE_CANVAS_RENDER: true,
    player: fakePlayerEl,
    worldContainer: { style: {}, appendChild: () => {}, contains: () => false },
    gameContainer: { style: {}, classList: { add: () => {}, remove: () => {} } },
    healthBar: { style: { width: '100%', transform: '' } },
    scoreDisplay: null,
    turboBar: null,
    CANVAS_RENDER: { spawnParticle: (p: { color: string }) => particles.push(p), resetStainCache: () => {} },
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    RUBBLE_SYSTEM: { checkPlayerOnRubble: () => false },
    COLOR_SYSTEM: { getColorForLevel: () => '#102030', applyColorTransition: () => {} },
    gameState,
    updateMinimapCached: () => {},
    updateDynamicLoading: () => {},
    ensureBlueEnemiesPack: () => {},
    updateWorldColorBasedOnLevel: () => {},
    getActiveEnemies: () => [],
    endGame: () => {},
    document: {
      getElementById: (id: string) => (id === 'player' ? fakePlayerEl : { appendChild: () => {}, contains: () => false }),
      createElement: () => ({ className: '', style: { cssText: '', setProperty: () => {} }, remove: () => {}, classList: { add: () => {}, remove: () => {} } }),
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${logicCode};\n${soundCode};\n${homeBaseCode};\n${collisionCode};\n${obstacleGridCode};\n${gameFunctionsCode};\nthis.__GRID = obstacleGrid;`, sandbox);

  const SOUND_SYSTEM = (sandbox.window as { SOUND_SYSTEM: {
    init: () => void;
    buffers: Record<string, { duration: number }>;
    play: (name: string, v?: number, p?: number, l?: boolean, f?: boolean, o?: { offsetSec?: number; onEnded?: () => void }) => unknown;
    stop: (name: string) => void;
    getDurationMs: (name: string) => number | null;
    activeSounds: Record<string, unknown>;
  } }).SOUND_SYSTEM;
  SOUND_SYSTEM.init();
  SOUND_SYSTEM.buffers = {
    turbo_on: { duration: 4.2 },
    level_up: { duration: 1.5 },
    spawn_start: { duration: 1.8 },
    energy_recharge: { duration: 2.0 },
  };
  const origPlay = SOUND_SYSTEM.play.bind(SOUND_SYSTEM);
  SOUND_SYSTEM.play = (name, v, p, l, f, o) => {
    played.push({ name, loop: Boolean(l), offsetSec: o?.offsetSec ?? 0 });
    return origPlay(name, v, p, l, f, o);
  };

  assert.equal(SOUND_SYSTEM.getDurationMs('turbo_on'), 4200);

  const fnStartBlackTurbo = sandbox.startBlackTurbo as (a?: number) => void;
  const fnPlaySynced = sandbox.playBlackTurboSoundSynced as (off?: number) => void;
  const fnUpdateDetached = sandbox.updateDetachedExoShip as (dt: number) => void;
  const fnUpdateHomeBase = sandbox.updateHomeBase as (dt: number) => void;
  const fnGetAllBases = sandbox.getAllActiveHomeBases as () => Array<{ x: number; y: number; recharging: boolean; isExoBase?: boolean }>;

  fnStartBlackTurbo(0);
  assert.equal(gameState.blackTurboTotalMs, 4200, 'Black Turbo total duration matches decoded turbo_on audio length');
  assert.equal(gameState.blackTurboRemainingMs, 4200);
  assert.equal(played[0].name, 'turbo_on');
  assert.equal(played[0].loop, false, 'turbo_on plays once non-looped so natural completion ends Black Turbo');
  assert.equal(played[0].offsetSec, 0);

  // Manual stop on pause must NOT finish Black Turbo; resume restarts with computed elapsed offset
  const firstSrc = createdSources[0];
  gameState.isPaused = true;
  SOUND_SYSTEM.stop('turbo_on');
  assert.equal(gameState.blackTurboActive, true, 'manual stop during pause does not trigger finishBlackTurbo');
  assert.equal(firstSrc.loop, false);

  gameState.isPaused = false;
  gameState.blackTurboRemainingMs = 1700; // 2.5s elapsed of 4.2s
  fnPlaySynced(2.5);
  assert.equal(played[played.length - 1].offsetSec, 2.5);
  assert.equal(createdSources[createdSources.length - 1].startArgs[1], 2.5);

  // Natural audio ending immediately transitions Black Turbo -> Blue ship + detached morphing exo-ship
  createdSources[createdSources.length - 1].triggerNaturalEnd();
  assert.equal(gameState.blackTurboActive, false, 'natural turbo_on onended terminates Black Turbo');
  assert.equal(gameState.bluePlayerActive, true);
  assert.ok(gameState.detachedExoShip);
  assert.equal(played.some((p) => p.name === 'level_up'), true, 'level_up chime plays when exo-ship detaches');

  // Place a brick obstacle right at the detached exo-ship position to ensure morph completion clears terrain too
  const detachedRef = gameState.detachedExoShip as { x: number; y: number };
  const obs = {
    id: 'brick_under_exo',
    x: detachedRef.x,
    y: detachedRef.y,
    width: 10,
    height: 10,
    left: detachedRef.x - 5,
    right: detachedRef.x + 5,
    top: detachedRef.y - 5,
    bottom: detachedRef.y + 5,
    isBrick: true,
    isDestructible: true,
    health: 5,
  };
  (gameState.obstacles as unknown[]).push(obs);
  (sandbox.__GRID as { addObstacle: (o: unknown) => void }).addObstacle(obs);

  // Advance exo-ship transformation over 2.0s (20 steps of 0.1s > 1.8s duration)
  for (let i = 0; i < 20; i++) {
    fnUpdateDetached(0.1);
  }
  assert.equal(gameState.detachedExoShip, null, 'detached exo-ship clears once morph completes');
  const allBases = fnGetAllBases();
  assert.equal(allBases.length, 2, 'world now has original (1,1) base PLUS new transformed exo-ship base');
  const exoBase = allBases[1];
  assert.equal(exoBase.isExoBase, true);
  assert.ok(Math.hypot(exoBase.x - 900, exoBase.y - 900) > 100);
  assert.equal(played.some((p) => p.name === 'spawn_start'), true, 'spawn_start chime plays as new base locks in');
  assert.equal((gameState.obstacles as unknown[]).length, 0, 'bricks cleared beneath newly formed base');

  // Stand player on the NEW transformed base with 70 HP -> must recharge HP and ignite recharge audio/particles
  gameState.playerX = exoBase.x;
  gameState.playerY = exoBase.y;
  gameState.playerLives = 70;
  particles.length = 0;
  fnUpdateHomeBase(0.25);
  assert.ok((gameState.playerLives as number) > 70, 'player recharges health on the new exo-ship base');
  assert.equal(exoBase.recharging, true);
  assert.equal(allBases[0].recharging, false);
  assert.equal(played.some((p) => p.name === 'energy_recharge'), true);
  assert.ok(particles.length > 0);
});

test('findAccessibleExoSpawnPoint never lands on giant black blocks or crosses thin black walls and handles slow zones', () => {
  const logic = loadShipEffects();

  // Case 1: Target sits inside a giant 220x220 scaled black block; must pick reachable clear spot outside it
  const giantBlack = {
    x: 980,
    y: 900,
    width: 220,
    height: 220,
    left: 870,
    right: 1090,
    top: 790,
    bottom: 1010,
    isBlack: true,
    isDestructible: false,
  };
  const chosen1 = logic.findAccessibleExoSpawnPoint({
    playerX: 780,
    playerY: 900,
    targetPoint: { x: 980, y: 900 },
    obstacles: [giantBlack],
    bounds: { minX: 600, maxX: 1200, minY: 600, maxY: 1200 },
  });
  assert.ok(chosen1, 'expected reachable spawn point outside giant black block');
  assert.equal(
    logic.isPointClearForExoShip(chosen1!.x, chosen1!.y, [giantBlack], 14, { includeBlack: true }),
    true,
    'spawn must remain >= 14px clear of giant black block'
  );
  assert.ok(
    Math.hypot(chosen1!.x - 980, chosen1!.y - 900) > 100,
    'spawn sits cleanly outside the 220x220 black block rather than near its blocked center'
  );

  // Case 2: Thin 14px black wall sealing an enclosed chamber (a 40px jump would tunnel across it!)
  const sealedRoomWalls = [
    { x: 900, y: 780, width: 220, height: 14, left: 790, right: 1010, top: 773, bottom: 787, isBlack: true },
    { x: 900, y: 1020, width: 220, height: 14, left: 790, right: 1010, top: 1013, bottom: 1027, isBlack: true },
    { x: 790, y: 900, width: 14, height: 240, left: 783, right: 797, top: 780, bottom: 1020, isBlack: true },
    { x: 1010, y: 900, width: 14, height: 240, left: 1003, right: 1017, top: 780, bottom: 1020, isBlack: true },
  ];
  // Target is on the far side of the eastern 14px black wall (x=1080)
  const chosen2 = logic.findAccessibleExoSpawnPoint({
    playerX: 880,
    playerY: 900,
    targetPoint: { x: 1080, y: 900 },
    obstacles: sealedRoomWalls,
    bounds: { minX: 600, maxX: 1200, minY: 600, maxY: 1200 },
  });
  assert.ok(chosen2);
  assert.ok(
    chosen2!.x > 797 + 8 && chosen2!.x < 1003 - 8 && chosen2!.y > 787 + 8 && chosen2!.y < 1013 - 8,
    `exo-ship must stay inside player chamber instead of jumping 14px black wall (got ${chosen2!.x},${chosen2!.y})`
  );

  // Case 3: Huge slow zone bordering a black block — never fall back onto the black block!
  const blackAndSlow = [
    { x: 960, y: 900, width: 60, height: 120, left: 930, right: 990, top: 840, bottom: 960, isBlack: true },
    { x: 860, y: 900, width: 140, height: 200, left: 790, right: 930, top: 800, bottom: 1000, isSlow: true },
  ];
  const chosen3 = logic.findAccessibleExoSpawnPoint({
    playerX: 860,
    playerY: 900,
    targetPoint: { x: 950, y: 900 },
    obstacles: blackAndSlow,
    bounds: { minX: 600, maxX: 1200, minY: 600, maxY: 1200 },
  });
  assert.ok(chosen3);
  assert.equal(
    logic.isPointClearForExoShip(chosen3!.x, chosen3!.y, blackAndSlow, 14, { includeBlack: true, includeDestructible: false }),
    true,
    'slow zone adjacency never pushes exo-ship into neighboring black block'
  );

  // Case 4: Entire space inside player hull is covered by black block -> returns null rather than spawning inside black block
  const crushed = [{ x: 900, y: 900, width: 400, height: 400, left: 700, right: 1100, top: 700, bottom: 1100, isBlack: true }];
  assert.equal(
    logic.findAccessibleExoSpawnPoint({
      playerX: 900,
      playerY: 900,
      targetPoint: { x: 900, y: 900 },
      obstacles: crushed,
      bounds: { minX: 600, maxX: 1200, minY: 600, maxY: 1200 },
    }),
    null
  );
});

test('detectIsolation, triggerBubbleEvent, and ensureActiveExitTriangleAccessible keep exitTriangle clear of black blocks in VM', () => {
  const homeBaseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/homeBaseLogic.js'), 'utf8');
  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const obstacleGridCode = fs.readFileSync(path.resolve(process.cwd(), 'public/obstacleGrid.js'), 'utf8');
  const gameFunctionsCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const regionMap = new Map<string, { x: number; y: number }>([['1,1', { x: 1, y: 1 }]]);
  const gameState: Record<string, unknown> = {
    gameStarted: true,
    gameActive: true,
    blackTurboActive: false,
    exitTriangle: null,
    playerX: 840,
    playerY: 900,
    obstacles: [] as Array<Record<string, unknown>>,
    enemies: [],
    destroyedBricks: new Set(),
    restoredRubbleBricks: new Set(),
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Set,
    Map,
    Array,
    Object,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    MAX_LIVES: 99,
    USE_CANVAS_RENDER: true,
    regionState: { loadedRegions: regionMap },
    worldContainer: { appendChild: () => {}, contains: () => false },
    SOUND_SYSTEM: { play: () => null, stop: () => {}, stopSource: () => {} },
    CANVAS_RENDER: { canvas: {} },
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    COLOR_SYSTEM: { MAX_LEVEL: 10 },
    gameState,
    document: {
      createElement: () => ({ className: '', style: { cssText: '', left: '', top: '', display: '' }, remove: () => {} }),
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${logicCode};\n${homeBaseCode};\n${collisionCode};\n${obstacleGridCode};\n${gameFunctionsCode};\nthis.__GRID = obstacleGrid;`,
    sandbox
  );

  const addObs = (obs: Record<string, unknown>) => {
    (gameState.obstacles as Array<Record<string, unknown>>).push(obs);
    (sandbox.__GRID as { addObstacle: (o: Record<string, unknown>) => void }).addObstacle(obs);
  };

  // Enclose an accessible compartment inside region 1,1 (x in [760..1040], y in [780..1020])
  // with thin 16px black walls AND a central 120x120 black pillar inside the eastern side
  addObs({ x: 900, y: 780, width: 320, height: 16, left: 740, right: 1060, top: 772, bottom: 788, isBlack: true });
  addObs({ x: 900, y: 1020, width: 320, height: 16, left: 740, right: 1060, top: 1012, bottom: 1028, isBlack: true });
  addObs({ x: 750, y: 900, width: 16, height: 260, left: 742, right: 758, top: 770, bottom: 1030, isBlack: true });
  addObs({ x: 1050, y: 900, width: 16, height: 260, left: 1042, right: 1058, top: 770, bottom: 1030, isBlack: true });
  addObs({ x: 960, y: 900, width: 120, height: 120, left: 900, right: 1020, top: 840, bottom: 960, isBlack: true });

  const fnDetectIsolation = sandbox.detectIsolation as () => void;
  const fnEnsureActive = sandbox.ensureActiveExitTriangleAccessible as () => void;
  const fnTrigger = sandbox.triggerBubbleEvent as (p: { x: number; y: number }) => void;
  const exoLogic = sandbox.SHIP_EFFECTS_LOGIC as ReturnType<typeof loadShipEffects>;

  fnDetectIsolation();
  const et = gameState.exitTriangle as { x: number; y: number } | null;
  assert.ok(et, 'detectIsolation spawned accessible exitTriangle');
  assert.equal(
    exoLogic.isPointClearForExoShip(et!.x, et!.y, gameState.obstacles as Array<Record<string, unknown>>, 14, { includeBlack: true }),
    true,
    'spawned exitTriangle must have >= 14px clearance from every black block'
  );
  assert.ok(
    et!.x > 758 && et!.x < 1042 && et!.y > 788 && et!.y < 1012,
    'spawned exitTriangle stays inside enclosed reachable compartment'
  );

  // Now drop a new black block directly on top of the spawned exitTriangle -> safeguard must relocate it safely!
  addObs({ x: et!.x, y: et!.y, width: 44, height: 44, left: et!.x - 22, right: et!.x + 22, top: et!.y - 22, bottom: et!.y + 22, isBlack: true });
  fnEnsureActive();
  const relocated = gameState.exitTriangle as { x: number; y: number } | null;
  assert.ok(relocated, 'exitTriangle relocated instead of remaining trapped under black block');
  assert.equal(
    exoLogic.isPointClearForExoShip(relocated!.x, relocated!.y, gameState.obstacles as Array<Record<string, unknown>>, 8, { includeBlack: true }),
    true,
    'relocated exitTriangle is completely clear of the new black block'
  );

  // Verify direct triggerBubbleEvent refuses to spawn ON a huge black block even when targeted right at its center
  gameState.exitTriangles = [];
  gameState.exitTriangle = null;
  fnTrigger({ x: 960, y: 900 });
  const etDirect = gameState.exitTriangle as { x: number; y: number } | null;
  assert.ok(etDirect);
  assert.equal(
    exoLogic.isPointClearForExoShip(etDirect!.x, etDirect!.y, gameState.obstacles as Array<Record<string, unknown>>, 14, { includeBlack: true }),
    true,
    'direct triggerBubbleEvent targeting black block center moves spawn to nearest reachable open spot'
  );
});

test('14. reversible entropy scale helpers & COLOR_SYSTEM floor/bar invert cleanly back to initial blue', () => {
  const logic = loadShipEffects();
  const colorCode = fs.readFileSync(path.resolve(process.cwd(), 'public/colorSystem.js'), 'utf8');
  const colorSandbox: Record<string, unknown> = { Math, Object, Number, String, Boolean, Array, Set };
  colorSandbox.window = colorSandbox;
  colorSandbox.globalThis = colorSandbox;
  vm.createContext(colorSandbox);
  vm.runInContext(colorCode, colorSandbox);
  const colorSys = colorSandbox.COLOR_SYSTEM as {
    getCycleProgress: (s: unknown) => { stepsExplored: number; floorColor: { r: number; g: number; b: number } };
    advanceCycleOnBlackTurboFinish: (s: unknown) => Record<string, unknown>;
    getLevelBarVisualState: (s: unknown) => {
      direction: string;
      widthPercent: number;
      wrapperBackground: string;
      barBackground: string;
      floorColor: { r: number; g: number; b: number };
    };
  };

  // Phase 1 contractive (initial)
  assert.equal(logic.computeRegionScaleFactor(1, 1, { decompressionMode: false }), 2.0);
  assert.equal(logic.computeRegionScaleFactor(10, 1, { decompressionMode: false }), 6.5);

  // Decompression during Black Turbo starting from (10,1) [scale = 6.5]
  const decOrigin = { x: 10 * 600 + 300, y: 1 * 600 + 300 };
  const scaleAtLanding = logic.computeRegionScaleFactor(30, 1, {
    decompressionMode: true,
    decompressionOrigin: decOrigin,
  });
  assert.ok(scaleAtLanding > 3.2 && scaleAtLanding < 3.3, `Expected ~3.25 at +20 regions, got ${scaleAtLanding}`);

  // Revert back to contractive when Black Turbo finishes at (30, 1)
  const reverted = logic.createContractiveReversionState({
    playerX: 30 * 600 + 300,
    playerY: 1 * 600 + 300,
    decompressionMode: true,
    decompressionOrigin: decOrigin,
    regionSize: 600,
    loadRadius: 2,
  });
  assert.equal(reverted.decompressionMode, false);
  assert.equal(reverted.decompressionOrigin, null);
  assert.equal(reverted.contractionBaseScale, 3.25);

  // Regions just outside the 5x5 landing ring grow contractively (+0.5 per region from 3.25)
  assert.equal(logic.computeRegionScaleFactor(32, 1, reverted), 3.25);
  assert.equal(logic.computeRegionScaleFactor(33, 1, reverted), 3.75);
  assert.equal(logic.computeRegionScaleFactor(34, 1, reverted), 4.25);

  // Color & Exploration Bar Cycle: 32 steps to red -> invert -> 32 steps back to initial blue
  const gs: Record<string, unknown> = {
    exploredRegions: new Set(Array.from({ length: 33 }, (_, i) => `${i},1`)), // 33 regions -> level 32 (full red)
    colorCycleDirection: 'to-red',
    colorCycleAnchorCount: 1,
    colorCycleStartRgb: null,
  };
  const pickRgb = (c: { r: number; g: number; b: number }) => ({ r: c.r, g: c.g, b: c.b });

  const peak = colorSys.getCycleProgress(gs);
  assert.equal(peak.stepsExplored, 32);
  assert.deepEqual(pickRgb(peak.floorColor), { r: 233, g: 69, b: 96 });

  const inverted = colorSys.advanceCycleOnBlackTurboFinish(gs);
  assert.equal(inverted.colorCycleDirection, 'to-blue');
  assert.equal(inverted.colorCycleAnchorCount, 33);
  assert.deepEqual(pickRgb(inverted.colorCycleStartRgb as { r: number; g: number; b: number }), { r: 233, g: 69, b: 96 });

  Object.assign(gs, inverted);
  const barAtStartReturn = colorSys.getLevelBarVisualState(gs);
  assert.equal(barAtStartReturn.direction, 'to-blue');
  assert.equal(barAtStartReturn.widthPercent, 0);
  assert.equal(barAtStartReturn.wrapperBackground, 'rgb(233, 69, 96)');
  assert.deepEqual(pickRgb(barAtStartReturn.floorColor), { r: 233, g: 69, b: 96 });

  // Explore 16 new regions -> halfway from red back to initial blue
  for (let i = 33; i < 49; i++) {
    (gs.exploredRegions as Set<string>).add(`${i},1`);
  }
  const midBar = colorSys.getLevelBarVisualState(gs);
  assert.equal(midBar.widthPercent, 50);
  assert.deepEqual(pickRgb(midBar.floorColor), {
    r: Math.round(233 + (22 - 233) * 0.5),
    g: Math.round(69 + (33 - 69) * 0.5),
    b: Math.round(96 + (62 - 96) * 0.5),
  });

  // Explore 16 more (total 32 new) -> back to initial floor blue (#16213e)!
  for (let i = 49; i < 65; i++) {
    (gs.exploredRegions as Set<string>).add(`${i},1`);
  }
  const endBar = colorSys.getLevelBarVisualState(gs);
  assert.equal(endBar.widthPercent, 100);
  assert.deepEqual(pickRgb(endBar.floorColor), { r: 22, g: 33, b: 62 });
  assert.ok(endBar.barBackground.includes('rgb(22, 33, 62)'));
});

test('15. end-to-end finishBlackTurbo preserves visited regionScales, reverts new regions to contractive, and globally paints floor + bar back to initial blue', () => {
  const logicCode = fs.readFileSync(path.resolve(process.cwd(), 'public/shipEffectsLogic.js'), 'utf8');
  const colorCode = fs.readFileSync(path.resolve(process.cwd(), 'public/colorSystem.js'), 'utf8');
  const regionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/regionSystem.js'), 'utf8');
  const gfCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const obstacleGridCode = fs.readFileSync(path.resolve(process.cwd(), 'public/obstacleGrid.js'), 'utf8');
  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const brickCode = fs.readFileSync(path.resolve(process.cwd(), 'public/brickSystem.js'), 'utf8');
  const spatialHashCode = fs.readFileSync(path.resolve(process.cwd(), 'public/spatialHash.js'), 'utf8');

  const visitedScales = new Map<string, number>([
    ['1,1', 2.0],
    ['2,1', 2.5],
    ['21,1', 1.5],
  ]);

  const levelBarEl = { style: { width: '100%', background: '', animation: '' } };
  const wrapperEl = { style: { backgroundColor: '', borderColor: '', boxShadow: '' } };
  const transitionEl = { style: { background: '', opacity: '0' } };
  const bg1 = { element: { style: { backgroundColor: 'rgb(233, 69, 96)' } }, regionX: 1, regionY: 1 };
  const bg2 = { element: { style: { backgroundColor: 'rgb(233, 69, 96)' } }, regionX: 21, regionY: 1 };
  const worldContainerMock = {
    contains: () => true,
    appendChild: () => {},
  };
  const gameContainerMock = { style: { backgroundColor: 'rgb(233, 69, 96)', boxShadow: '' } };

  const explored = new Set<string>(Array.from({ length: 33 }, (_, i) => `${i + 1},1`));

  const gameState: Record<string, unknown> = {
    playerX: 21 * 600 + 300,
    playerY: 1 * 600 + 300,
    playerPrevX: 21 * 600 + 300,
    playerPrevY: 1 * 600 + 300,
    playerRotation: 0,
    playerSpeed: 3.75,
    turboMax: 12.0,
    turboCurrent: 12.0,
    turboAngle: 0,
    currentLevel: 32,
    previousLevel: 32,
    maxLevelReached: 32,
    colorCycleDirection: 'to-red',
    colorCycleAnchorCount: 1,
    colorCycleStartRgb: null,
    colorCycleLevel: 32,
    previousColorCycleLevel: 32,
    decompressionMode: true,
    decompressionOrigin: { x: 600 + 300, y: 600 + 300 },
    contractionOrigin: null,
    contractionBaseScale: 1.0,
    contractionRadiusOffset: 2,
    blackTurboActive: true,
    blackTurboTotalMs: 86136,
    blackTurboRemainingMs: 1000,
    bluePlayerActive: false,
    exploredRegions: explored,
    regionBackgrounds: [bg1, bg2],
    obstacles: [],
    enemies: [],
    stains: [],
    homeBase: { x: 900, y: 900 },
    homeBases: [{ x: 900, y: 900 }],
    centralRegionTemplate: { obstacles: [{ isBlack: true, isSlow: false, width: 30, height: 30, relX: 0.25, relY: 0.25 }] },
    levelUpdateCooldown: 0,
    gameActive: true,
    isPaused: false,
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    String,
    Boolean,
    Object,
    JSON,
    Infinity,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    LOAD_RADIUS: 2,
    REGION_UNLOAD_DISTANCE: 4,
    MAX_LIVES: 99,
    USE_CANVAS_RENDER: true,
    gameState,
    worldContainer: worldContainerMock,
    gameContainer: gameContainerMock,
    CANVAS_RENDER: { canvas: {}, spawnParticle: () => {}, resetStainCache: () => {} },
    RUBBLE_SYSTEM: { checkPlayerOnRubble: () => false },
    turboBar: { style: { width: '' } },
    BLUE_BEAST_LOGIC: { shouldSpawnBlueBeast: () => false },
    WEAPON_SYSTEM: { CONTACT: {}, RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    TENTACLE_SYSTEM: {
      releaseAllPlayerGrabs: () => {},
      clearAllTentacles: () => {},
      createTentaclesForGreenEnemy: () => {},
      updateTentacles: () => {},
      removeAllTentaclesForEnemy: () => {},
    },
    SOUND_SYSTEM: { play: () => {}, stop: () => {}, stopSource: () => {} },
    document: {
      body: { dataset: {} },
      getElementById: (id: string) => {
        if (id === 'level-bar') return levelBarEl;
        if (id === 'level-bar-wrapper') return wrapperEl;
        if (id === 'color-transition') return transitionEl;
        return null;
      },
      createElement: () => ({ className: '', style: { cssText: '' }, classList: { add: () => {} }, remove: () => {} }),
    },
    checkPlayerCollisionAtPosition: (nx: number, ny: number) => ({ collided: false, safeX: nx, safeY: ny }),
    emitWorldAnnouncement: () => {},
    ensureBlueEnemiesPack: () => {},
    updateTurboBar: () => {},
    updateDynamicLoading: () => {},
    updateEnemyActivity: () => {},
    ensureVioletEnemiesInFrontier: () => {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(
    `${logicCode};\n${colorCode};\n${collisionCode};\n${obstacleGridCode};\n${brickCode};\n${spatialHashCode};\n${regionCode};\nthis.__RS = regionState;`,
    sandbox
  );
  const regionStateObj = sandbox.__RS as { regionScales: Map<string, number> };
  for (const [k, v] of visitedScales) {
    regionStateObj.regionScales.set(k, v);
  }
  vm.runInContext(gfCode, sandbox);

  const fnFinish = sandbox.finishBlackTurbo as () => void;
  const fnGetScale = sandbox.getScaleFactorForRegion as (x: number, y: number) => number;
  const fnUpdateColor = sandbox.updateWorldColorBasedOnLevel as () => void;

  fnFinish();

  assert.equal(gameState.decompressionMode, false, 'finishBlackTurbo reverts decompression back to contractive');
  assert.equal(gameState.colorCycleDirection, 'to-blue', 'finishBlackTurbo reverses color cycle toward initial blue');
  assert.equal(gameState.colorCycleAnchorCount, 33);

  // Old visited regions stay sealed at their original scales
  assert.equal(fnGetScale(1, 1), 2.0);
  assert.equal(fnGetScale(2, 1), 2.5);
  assert.equal(fnGetScale(21, 1), 1.5);

  // Brand-new regions beyond the landing 5x5 grow contractively again!
  const s24 = fnGetScale(24, 1);
  const s25 = fnGetScale(25, 1);
  assert.equal(s25 - s24, 0.5, 'Unexplored new regions scale contractively +0.5 per Manhattan region');

  // Bar starts red at 0% on the return trip
  assert.equal(levelBarEl.style.width, '0%');
  assert.equal(wrapperEl.style.backgroundColor, 'rgb(233, 69, 96)');

  // Explore 32 new unique regions -> global floor & bar paint smoothly all the way back to initial blue (22, 33, 62)!
  for (let i = 100; i < 132; i++) {
    explored.add(`${i},1`);
  }
  fnUpdateColor();

  assert.equal(gameContainerMock.style.backgroundColor, 'rgb(22, 33, 62)');
  assert.equal(bg1.element.style.backgroundColor, 'rgb(22, 33, 62)');
  assert.equal(bg2.element.style.backgroundColor, 'rgb(22, 33, 62)');
  assert.equal(levelBarEl.style.width, '100%');
  assert.ok(levelBarEl.style.background.includes('rgb(22, 33, 62)'));
});

test('16. 2nd exo-ship refuses <14px black overlap, relocates on newly loaded neighbor giant black block, and checks reachability', () => {
  const logic = loadShipEffects();

  // Corridor only 24px wide (half-width 12px < 14px minBlackClearance) -> must NOT spawn inside the corridor
  const tightCorridorWalls = [
    { x: 960, y: 880, width: 120, height: 16, left: 900, right: 1020, top: 872, bottom: 888, isBlack: true },
    { x: 960, y: 920, width: 120, height: 16, left: 900, right: 1020, top: 912, bottom: 928, isBlack: true },
  ];
  // Corridor opens into a wider chamber at x >= 1040, while player starts at x=880
  const chosenOut = logic.findAccessibleExoSpawnPoint({
    playerX: 880,
    playerY: 900,
    targetPoint: { x: 960, y: 900 },
    obstacles: tightCorridorWalls,
    bounds: { minX: 600, maxX: 1200, minY: 600, maxY: 1200 },
  });
  assert.ok(chosenOut);
  assert.equal(
    logic.isPointClearForExoShip(chosenOut!.x, chosenOut!.y, tightCorridorWalls, 14, { includeBlack: true }),
    true,
    'never accepts bestTier5 inside 24px narrow corridor (<14px black clearance)'
  );

  // Reachability helper catches when a black wall separates player from an otherwise clear target
  const dividerWall = [
    { x: 960, y: 900, width: 16, height: 2400, left: 952, right: 968, top: -300, bottom: 2100, isBlack: true },
  ];
  assert.equal(
    logic.isExoPointReachableFromPlayer({
      playerX: 900,
      playerY: 900,
      targetX: 1050,
      targetY: 900,
      obstacles: dividerWall,
      bounds: { minX: 600, maxX: 1500, minY: 600, maxY: 1200 },
    }),
    false
  );
  assert.equal(
    logic.isExoPointReachableFromPlayer({
      playerX: 900,
      playerY: 900,
      targetX: 840,
      targetY: 900,
      obstacles: dividerWall,
      bounds: { minX: 600, maxX: 1500, minY: 600, maxY: 1200 },
    }),
    true
  );

  // VM end-to-end: 2nd exo-ship preloads neighbor region overhanging giant black block & ensureActiveExitTriangleAccessible keeps >= 14px clearance
  const homeBaseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/homeBaseLogic.js'), 'utf8');
  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const obstacleGridCode = fs.readFileSync(path.resolve(process.cwd(), 'public/obstacleGrid.js'), 'utf8');
  const gfCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const loadedRegions = new Map<string, { x: number; y: number }>([
    ['20,1', { x: 20, y: 1 }],
    ['21,1', { x: 21, y: 1 }],
    ['22,1', { x: 22, y: 1 }],
  ]);
  const obstacles: Array<Record<string, unknown>> = [];
  const gameState: Record<string, unknown> = {
    gameStarted: true,
    gameActive: true,
    blackTurboActive: false,
    bluePlayerActive: true,
    exitTriangle: null,
    playerX: 20 * 600 + 300,
    playerY: 1 * 600 + 300,
    obstacles,
    enemies: [],
    destroyedBricks: new Set(),
    restoredRubbleBricks: new Set(),
  };

  let gridRef: { addObstacle: (o: Record<string, unknown>) => void } | null = null;
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Set,
    Map,
    Array,
    Object,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    REGION_UNLOAD_DISTANCE: 4,
    MAX_LIVES: 99,
    USE_CANVAS_RENDER: true,
    regionState: { loadedRegions },
    worldContainer: { appendChild: () => {}, contains: () => false },
    SOUND_SYSTEM: { play: () => null, stop: () => {}, stopSource: () => {} },
    CANVAS_RENDER: { canvas: {} },
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    COLOR_SYSTEM: { MAX_LEVEL: 32 },
    gameState,
    getRegionFromWorldCoords: (wx: number, wy: number) => ({ x: Math.floor(wx / 600), y: Math.floor(wy / 600) }),
    loadRegion: (rx: number, ry: number) => {
      const k = `${rx},${ry}`;
      if (loadedRegions.has(k)) return;
      loadedRegions.set(k, { x: rx, y: ry });
      // Neighboring region (23, 1) spawns a giant scaled black block that overhangs 140px back into (22, 1)!
      if (rx === 23 && ry === 1) {
        const giantOverhang = {
          x: 23 * 600 + 60,
          y: 1 * 600 + 300,
          width: 400,
          height: 360,
          left: 23 * 600 - 140,
          right: 23 * 600 + 260,
          top: 1 * 600 + 120,
          bottom: 1 * 600 + 480,
          isBlack: true,
          isDestructible: false,
        };
        obstacles.push(giantOverhang);
        gridRef?.addObstacle(giantOverhang);
      }
    },
    document: {
      createElement: () => ({ className: '', style: { cssText: '', left: '', top: '', display: '' }, remove: () => {} }),
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${logicCode};\n${homeBaseCode};\n${collisionCode};\n${obstacleGridCode};\n${gfCode};\nthis.__GRID = obstacleGrid;`,
    sandbox
  );
  gridRef = sandbox.__GRID as { addObstacle: (o: Record<string, unknown>) => void };

  const fnTrigger = sandbox.triggerBubbleEvent as (p: { x: number; y: number }) => void;
  // Target sits at x = 23*600 - 40 inside (22, 1), which will be covered by (23, 1)'s giant overhanging black block!
  fnTrigger({ x: 23 * 600 - 40, y: 1 * 600 + 300 });
  const et2 = gameState.exitTriangle as { x: number; y: number } | null;
  assert.ok(et2, '2nd exo-ship spawned safely after preloading neighbor regions');
  assert.equal(loadedRegions.has('23,1'), true, 'neighbor region 23,1 preloaded before confirming 2nd exo-ship spot');
  assert.equal(
    logic.isPointClearForExoShip(et2!.x, et2!.y, obstacles, 14, { includeBlack: true }),
    true,
    '2nd exo-ship sits >= 14px clear even of giant overhanging black blocks from neighboring regions'
  );
});

test('17. minimap points directional edge arrow to nearest base and always marks distant exitTriangle', () => {
  const homeBaseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/homeBaseLogic.js'), 'utf8');
  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const obstacleGridCode = fs.readFileSync(path.resolve(process.cwd(), 'public/obstacleGrid.js'), 'utf8');
  const gfCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const homeBaseModule = (() => {
    const sb: Record<string, unknown> = { Math, Number, Array, Object, Date };
    sb.window = sb;
    sb.globalThis = sb;
    vm.createContext(sb);
    vm.runInContext(homeBaseCode, sb);
    return sb.HOME_BASE_LOGIC as {
      getNearestHomeBase: (px: number, py: number, bases: Array<{ x: number; y: number; id?: string }>) => { x: number; y: number; id?: string } | null;
    };
  })();

  const baseInitial = { x: 900, y: 900, id: 'init' };
  const baseExo = { x: 14000, y: 900, id: 'exo1', isExoBase: true };
  assert.equal(homeBaseModule.getNearestHomeBase(11000, 900, [baseInitial, baseExo])?.id, 'exo1');
  assert.equal(homeBaseModule.getNearestHomeBase(1200, 900, [baseInitial, baseExo])?.id, 'init');

  const transforms: Array<{ tx: number; ty: number; rot: number | null }> = [];
  const fills: string[] = [];
  const strokes: string[] = [];
  let curTx = 0;
  let curTy = 0;
  let curRot: number | null = null;
  const stack: Array<{ tx: number; ty: number; rot: number | null; strokeStyle: string; fillStyle: string }> = [];

  const mockCtx = {
    _fillStyle: '',
    _strokeStyle: '',
    set fillStyle(v: string) {
      this._fillStyle = v;
    },
    get fillStyle() {
      return this._fillStyle;
    },
    set strokeStyle(v: string) {
      this._strokeStyle = v;
    },
    get strokeStyle() {
      return this._strokeStyle;
    },
    lineWidth: 1,
    scale: () => {},
    clearRect: () => {},
    fillRect: () => {
      fills.push(mockCtx._fillStyle);
    },
    save: () => {
      stack.push({ tx: curTx, ty: curTy, rot: curRot, strokeStyle: mockCtx._strokeStyle, fillStyle: mockCtx._fillStyle });
    },
    restore: () => {
      const s = stack.pop();
      if (s) {
        curTx = s.tx;
        curTy = s.ty;
        curRot = s.rot;
      }
    },
    translate: (x: number, y: number) => {
      curTx = x;
      curTy = y;
      transforms.push({ tx: x, ty: y, rot: null });
    },
    rotate: (r: number) => {
      curRot = r;
      if (transforms.length > 0) transforms[transforms.length - 1].rot = r;
    },
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    closePath: () => {},
    fill: () => {
      fills.push(mockCtx._fillStyle);
    },
    stroke: () => {
      strokes.push(mockCtx._strokeStyle);
    },
  };

  const mockCanvas = {
    isConnected: true,
    width: 120,
    height: 120,
    style: { width: '', height: '' },
    getContext: () => mockCtx,
  };
  const mockMinimap = {
    _innerHTML: '',
    set innerHTML(v: string) {
      this._innerHTML = v;
    },
    appendChild: () => {},
  };

  // Player at (11000, 900):
  // - Initial base at (900, 900) is to the LEFT (-X, 10,100px away)
  // - 2nd exo-base at (13000, 900) is to the RIGHT (+X, 2,000px away, outside 900px minimap range!)
  // - 2nd exitTriangle at (11000, 2900) is DOWN (+Y, 2,000px away, outside 900px minimap range!)
  const gameState: Record<string, unknown> = {
    minimapVisible: true,
    playerX: 11000,
    playerY: 900,
    homeBase: baseInitial,
    homeBases: [baseInitial, { x: 13000, y: 900, isExoBase: true }],
    exitTriangle: { x: 11000, y: 2900 },
    exploredRegions: new Set(['18,1']),
    enemies: [],
    obstacles: [],
    destroyedBricks: new Set(),
    restoredRubbleBricks: new Set(),
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Set,
    Map,
    Array,
    Object,
    console,
    performance: { now: () => 5000 },
    setTimeout: () => 0,
    clearTimeout: () => {},
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    MAX_LIVES: 99,
    USE_CANVAS_RENDER: true,
    BRICK_SYSTEM: { BRICK_HEALTH: 5 },
    minimap: mockMinimap,
    worldContainer: { appendChild: () => {}, contains: () => false },
    COLOR_SYSTEM: { MAX_LEVEL: 32 },
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    gameState,
    document: {
      createElement: () => mockCanvas,
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.devicePixelRatio = 1;
  vm.createContext(sandbox);
  vm.runInContext(`${logicCode};\n${homeBaseCode};\n${collisionCode};\n${obstacleGridCode};\n${gfCode}`, sandbox);

  const fnMinimap = sandbox.updateMinimapCached as () => void;
  fnMinimap();

  // Expect two edge markers (114, 60) pointing RIGHT toward nearest base (13000, 900)
  // AND (60, 114) pointing DOWN toward distant exitTriangle (11000, 2900)!
  const rightBaseArrow = transforms.find((t) => Math.abs(t.tx - 114) < 0.01 && Math.abs(t.ty - 60) < 0.01);
  assert.ok(rightBaseArrow, `expected minimap base arrow on RIGHT edge (x=114, y=60) for nearest base; got ${JSON.stringify(transforms)}`);
  const leftBaseArrow = transforms.find((t) => Math.abs(t.tx - 6) < 0.01 && Math.abs(t.ty - 60) < 0.01);
  assert.equal(leftBaseArrow, undefined, 'must NOT point to distant initial base on LEFT edge when exo-base is closer');

  const downExoArrow = transforms.find((t) => Math.abs(t.tx - 60) < 0.01 && Math.abs(t.ty - 114) < 0.01);
  assert.ok(downExoArrow, `expected minimap exitTriangle edge marker at BOTTOM (x=60, y=114) even at 2000px away; got ${JSON.stringify(transforms)}`);
  assert.ok(strokes.includes('#7dd3fc'), 'distant exitTriangle minimap marker uses distinct cyan rim');
});

test('18. ship color alternates RED <-> BLUE on every Black Turbo finish (2nd Black Turbo restores initial red #e94560)', () => {
  const logic = loadShipEffects();
  const snap = (v: unknown) => JSON.parse(JSON.stringify(v));
  assert.deepEqual(
    snap(logic.resolvePostBlackTurboShipState({ nextColorCycleDirection: 'to-blue', preBlackTurboBlueActive: false })),
    { bluePlayerActive: true, shipColorHex: '#16213e' }
  );
  assert.deepEqual(
    snap(logic.resolvePostBlackTurboShipState({ nextColorCycleDirection: 'to-red', preBlackTurboBlueActive: true })),
    { bluePlayerActive: false, shipColorHex: '#e94560' }
  );
  assert.deepEqual(
    snap(logic.resolvePostBlackTurboShipState({ nextColorCycleDirection: null, preBlackTurboBlueActive: true })),
    { bluePlayerActive: false, shipColorHex: '#e94560' }
  );

  // Full end-to-end VM with COLOR_SYSTEM + BLUE_BEAST_LOGIC + gameFunctions
  const colorCode = fs.readFileSync(path.resolve(process.cwd(), 'public/colorSystem.js'), 'utf8');
  const collisionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/collisionSystem.js'), 'utf8');
  const obstacleGridCode = fs.readFileSync(path.resolve(process.cwd(), 'public/obstacleGrid.js'), 'utf8');
  const brickCode = fs.readFileSync(path.resolve(process.cwd(), 'public/brickSystem.js'), 'utf8');
  const spatialHashCode = fs.readFileSync(path.resolve(process.cwd(), 'public/spatialHash.js'), 'utf8');
  const blueBeastCode = fs.readFileSync(path.resolve(process.cwd(), 'public/blueBeastLogic.js'), 'utf8');
  const gfCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  const classSet = new Set<string>();
  const playerEl = {
    style: { borderBottomColor: '#e94560' },
    classList: {
      add: (...cls: string[]) => cls.forEach((c) => classSet.add(c)),
      remove: (...cls: string[]) => cls.forEach((c) => classSet.delete(c)),
      contains: (c: string) => classSet.has(c),
    },
  };
  const levelBarEl = { style: { width: '0%', background: '', animation: '' } };
  const wrapperEl = { style: { backgroundColor: '', borderColor: '', boxShadow: '' } };
  const transitionEl = { style: { background: '', opacity: '0' } };
  const explored = new Set<string>(['1,1']);
  let bluePackCalls = 0;

  const gameState: Record<string, unknown> = {
    playerX: 900,
    playerY: 900,
    playerPrevX: 900,
    playerPrevY: 900,
    playerRotation: 0,
    playerSpeed: 3.75,
    mouseX: 300,
    mouseY: 200,
    cameraX: 600,
    cameraY: 600,
    turboMax: 12.0,
    turboCurrent: 12.0,
    turboAngle: 0,
    currentLevel: 0,
    previousLevel: 0,
    maxLevelReached: 0,
    colorCycleDirection: 'to-red',
    colorCycleAnchorCount: 1,
    colorCycleStartRgb: null,
    colorCycleLevel: 0,
    previousColorCycleLevel: 0,
    blackTurboActive: false,
    blackTurboTotalMs: 0,
    blackTurboRemainingMs: 0,
    bluePlayerActive: false,
    preBlackTurboBlueActive: false,
    blueEnemiesCount: 0,
    decompressionMode: false,
    decompressionOrigin: null,
    contractionOrigin: null,
    contractionBaseScale: 1.0,
    contractionRadiusOffset: 2,
    exploredRegions: explored,
    regionBackgrounds: [],
    obstacles: [],
    enemies: [],
    stains: [],
    homeBase: { x: 900, y: 900 },
    homeBases: [{ x: 900, y: 900 }],
    gameActive: true,
    isPaused: false,
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Date,
    Set,
    Map,
    Array,
    Number,
    String,
    Boolean,
    Object,
    JSON,
    Infinity,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    LOAD_RADIUS: 2,
    REGION_UNLOAD_DISTANCE: 4,
    MAX_LIVES: 99,
    USE_CANVAS_RENDER: true,
    gameState,
    player: playerEl,
    worldContainer: { contains: () => false, appendChild: () => {} },
    gameContainer: { style: { backgroundColor: 'rgb(22, 33, 62)', boxShadow: '' } },
    CANVAS_RENDER: { canvas: {}, spawnParticle: () => {}, resetStainCache: () => {} },
    RUBBLE_SYSTEM: { checkPlayerOnRubble: () => false },
    turboBar: { style: { width: '' } },
    WEAPON_SYSTEM: { CONTACT: {}, RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    TENTACLE_SYSTEM: { releaseAllPlayerGrabs: () => {}, clearAllTentacles: () => {}, removeAllTentaclesForEnemy: () => {} },
    SOUND_SYSTEM: { play: () => null, stop: () => {}, stopSource: () => {}, getDurationMs: () => 86136 },
    document: {
      body: { dataset: {} },
      getElementById: (id: string) => {
        if (id === 'player') return playerEl;
        if (id === 'level-bar') return levelBarEl;
        if (id === 'level-bar-wrapper') return wrapperEl;
        if (id === 'color-transition') return transitionEl;
        return null;
      },
      createElement: () => ({ className: '', style: { cssText: '' }, classList: { add: () => {} }, remove: () => {} }),
    },
    checkPlayerCollisionAtPosition: (nx: number, ny: number) => ({ collided: false, safeX: nx, safeY: ny }),
    emitWorldAnnouncement: () => {},
    getRegionFromWorldCoords: (x: number, y: number) => ({ x: Math.floor(x / 600), y: Math.floor(y / 600) }),
    updateTurboBar: () => {},
    updateDynamicLoading: () => {},
    updateEnemyActivity: () => {},
    ensureVioletEnemiesInFrontier: () => {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${logicCode};\n${colorCode};\n${collisionCode};\n${obstacleGridCode};\n${brickCode};\n${spatialHashCode};\n${blueBeastCode};\n${gfCode}`,
    sandbox
  );

  const origEnsureBlue = sandbox.ensureBlueEnemiesPack as () => void;
  sandbox.ensureBlueEnemiesPack = () => {
    bluePackCalls++;
    if (typeof origEnsureBlue === 'function') {
      try { origEnsureBlue(); } catch (_) {}
    }
  };

  const fnStart = sandbox.startBlackTurbo as (angle?: number) => void;
  const fnFinish = sandbox.finishBlackTurbo as () => void;
  const fnShouldBlue = sandbox.shouldCreateBlueEnemy as () => boolean;
  const shipLogic = sandbox.SHIP_EFFECTS_LOGIC as {
    getPlayerShipPalette: (s: Record<string, unknown>) => { mid: string; spine: string };
  };

  // Start state: red ship + floor blue ('to-red')
  assert.equal(gameState.bluePlayerActive, false);
  assert.equal(shipLogic.getPlayerShipPalette({ bluePlayerActive: gameState.bluePlayerActive }).mid, '#e94560');

  // 1st Black Turbo -> turns BLUE + floor flips to 'to-blue'
  for (let i = 2; i <= 33; i++) explored.add(`${i},1`);
  fnStart(0);
  assert.equal(gameState.blackTurboActive, true);
  assert.equal(classSet.has('black-turbo'), true);
  fnFinish();
  assert.equal(gameState.blackTurboActive, false);
  assert.equal(gameState.bluePlayerActive, true, '1st Black Turbo ends with BLUE ship');
  assert.equal(gameState.colorCycleDirection, 'to-blue', '1st Black Turbo flips floor cycle to-blue');
  assert.equal(classSet.has('blue-player'), true);
  assert.equal(playerEl.style.borderBottomColor, '#16213e');
  assert.equal(shipLogic.getPlayerShipPalette({ bluePlayerActive: gameState.bluePlayerActive }).mid, '#1f4280');
  assert.equal(bluePackCalls, 1);
  assert.equal(fnShouldBlue(), true);

  // 2nd Black Turbo -> turns back to INITIAL RED (#e94560) + floor flips back to 'to-red'
  for (let i = 34; i <= 65; i++) explored.add(`${i},1`);
  fnStart(0);
  assert.equal(gameState.blackTurboActive, true);
  assert.equal(gameState.preBlackTurboBlueActive, true);
  fnFinish();
  assert.equal(gameState.blackTurboActive, false);
  assert.equal(gameState.bluePlayerActive, false, '2nd Black Turbo restores RED ship');
  assert.equal(gameState.colorCycleDirection, 'to-red', '2nd Black Turbo flips floor cycle to-red');
  assert.equal(classSet.has('blue-player'), false, 'blue-player class removed when returning to red');
  assert.equal(playerEl.style.borderBottomColor, '#e94560', 'DOM triangle color restored to initial red');
  assert.equal(shipLogic.getPlayerShipPalette({ bluePlayerActive: gameState.bluePlayerActive }).mid, '#e94560', 'Canvas hull palette restored to initial red');
  assert.equal(bluePackCalls, 2, 'ensureBlueEnemiesPack stays active after 2nd Black Turbo even when ship returns to red');
  assert.equal(fnShouldBlue(), true, 'blue beasts remain unlocked and keep spawning after returning to red ship');

  // 3rd Black Turbo -> turns BLUE again!
  fnStart(0);
  fnFinish();
  assert.equal(gameState.bluePlayerActive, true, '3rd Black Turbo alternates back to BLUE ship');
  assert.equal(gameState.colorCycleDirection, 'to-blue');
  assert.equal(classSet.has('blue-player'), true);
  assert.equal(bluePackCalls, 3);
});
