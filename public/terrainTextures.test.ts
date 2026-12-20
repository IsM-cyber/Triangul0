import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const terrainCode = fs.readFileSync(path.resolve(process.cwd(), 'public/terrainTextures.js'), 'utf8');
const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

function loadTerrainTextures() {
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(terrainCode, sandbox);
  return sandbox.TERRAIN_TEXTURES as {
    TEXTURE_SPEC: {
      waterSize: number;
      graniteSize: number;
      stoneGrainSize: number;
      floorSlabsSize: number;
      groundSize: number;
    };
    hash2D: (x: number, y: number, salt?: number) => number;
    tileableValueNoise: (nx: number, ny: number, period: number, salt?: number) => number;
    computeWaterWaveOffset: (nowMs: number) => { x: number; y: number };
    computeBrickCracks: (
      seed: number,
      damageLevel: number,
      w: number,
      h: number
    ) => Array<{
      x0: number;
      y0: number;
      midX: number;
      midY: number;
      endX: number;
      endY: number;
      points?: Array<{ x: number; y: number }>;
      branches?: Array<{ points: Array<{ x: number; y: number }>; weight: number }>;
      chips?: Array<{ x: number; y: number; r: number; shade: string }>;
      depth?: number;
      widthScale?: number;
    }>;
    evaluateFloorSlabPixel: (
      px: number,
      py: number,
      size?: number
    ) => { r: number; g: number; b: number; a: number; isMortar: boolean };
    createPatternSet: (ctx: unknown) => Record<string, unknown> | null;
  };
}

test('tileableValueNoise wraps seamlessly across tile borders', () => {
  const tex = loadTerrainTextures();
  for (let i = 0; i < 8; i++) {
    const t = i / 8;
    assert.ok(Math.abs(tex.tileableValueNoise(0, t, 8, 701) - tex.tileableValueNoise(1, t, 8, 701)) < 1e-9);
    assert.ok(Math.abs(tex.tileableValueNoise(t, 0, 8, 701) - tex.tileableValueNoise(t, 1, 8, 701)) < 1e-9);
  }
});

test('computeWaterWaveOffset wraps smoothly inside tile dimensions and progresses monotonically per cycle', () => {
  const tex = loadTerrainTextures();
  const a = tex.computeWaterWaveOffset(0);
  const b = tex.computeWaterWaveOffset(1500);
  const c = tex.computeWaterWaveOffset(3000);

  assert.equal(a.x, 0);
  assert.equal(a.y, 0);
  assert.ok(b.x > 0 && b.x < tex.TEXTURE_SPEC.waterSize);
  assert.ok(b.y > 0 && b.y < tex.TEXTURE_SPEC.waterSize);
  assert.ok(c.x > b.x && c.y > b.y);
});

test('computeBrickCracks produces deterministic progressive fracture geometry across damage levels', () => {
  const tex = loadTerrainTextures();
  assert.equal(tex.computeBrickCracks(0.42, 0, 24, 12).length, 0);

  const dmgFrac = tex.computeBrickCracks(0.42, 0.35, 24, 12);
  const dmg1 = tex.computeBrickCracks(0.42, 1, 24, 12);
  const dmg4 = tex.computeBrickCracks(0.42, 4, 24, 12);
  const dmg4Repeat = tex.computeBrickCracks(0.42, 4, 24, 12);
  const menorBrick = tex.computeBrickCracks(0.42, 1, 16, 4);

  assert.equal(dmgFrac.length, 2);
  assert.equal(dmg1.length, 2);
  assert.equal(dmg4.length, 4);
  assert.equal(JSON.stringify(dmg4), JSON.stringify(dmg4Repeat));
  assert.ok(menorBrick.length >= 2, 'thin menor bricks (16x4) must also produce visible cracks');

  for (const seg of dmg4) {
    assert.ok(seg.midX >= 0 && seg.midX <= 24);
    assert.ok(seg.midY >= 0 && seg.midY <= 12);
    assert.ok(seg.endX >= 0 && seg.endX <= 24);
    assert.ok(seg.endY >= 0 && seg.endY <= 12);
    assert.ok(Array.isArray(seg.points) && seg.points.length >= 5, 'cracks should use multi-point organic fracture paths');
    for (const pt of seg.points!) {
      assert.ok(pt.x >= 0 && pt.x <= 24 && pt.y >= 0 && pt.y <= 12, 'fracture vertex must stay clamped inside brick');
    }
    assert.ok(Array.isArray(seg.chips) && seg.chips.length >= 1, 'cracks should emit subtle chipped masonry specks');
    for (const br of seg.branches || []) {
      for (const bpt of br.points) {
        assert.ok(bpt.x >= 0 && bpt.x <= 24 && bpt.y >= 0 && bpt.y <= 12, 'branch vertex must stay clamped inside brick');
      }
    }
  }
  assert.ok(dmg4.some((s) => (s.branches || []).length > 0), 'heavily damaged bricks should develop branching micro-hairlines');
});

test('CANVAS_RENDER draws textured water, granite, and masonry bricks in strict layer order with minimal or pattern-capable ctx', () => {
  const drawCalls: string[] = [];
  const fakePattern = { setTransform: () => {} };

  const fakeCtx = {
    clearRect: () => {},
    save: () => { drawCalls.push('save'); },
    restore: () => { drawCalls.push('restore'); },
    translate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    arc: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    fill: () => { drawCalls.push('fill:' + String(fakeCtx.fillStyle === fakePattern ? 'pattern' : fakeCtx.fillStyle)); },
    stroke: () => { drawCalls.push('stroke:' + String(fakeCtx.strokeStyle)); },
    fillRect: () => { drawCalls.push('fillRect:' + String(fakeCtx.fillStyle === fakePattern ? 'pattern' : fakeCtx.fillStyle)); },
    strokeRect: () => { drawCalls.push('strokeRect:' + String(fakeCtx.strokeStyle)); },
    createPattern: () => fakePattern,
    setTransform: () => {},
    globalAlpha: 1,
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
  };

  const makeOffscreenCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: () => {},
    strokeRect: () => {},
    clearRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    bezierCurveTo: () => {},
    arc: () => {},
    fill: () => {},
    stroke: () => {},
  });

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    DOMMatrix: class {
      translate() { return this; }
    },
    BRICK_SYSTEM: { BRICK_HEALTH: 5 },
    gameState: {
      gameStarted: true,
      cameraX: 600,
      cameraY: 600,
      bluePlayerActive: false,
      obstacles: [
        { x: 900, y: 900, width: 60, height: 60, isBlack: true },
        { x: 880, y: 880, width: 24, height: 12, isBrick: true, damageLevel: 3, health: 2 },
        { x: 890, y: 890, width: 80, height: 80, isSlow: true },
      ],
    },
    document: {
      createElement: (tag: string) =>
        tag === 'canvas' ? { width: 0, height: 0, getContext: makeOffscreenCtx } : { style: {} },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__CANVAS_RENDER = CANVAS_RENDER;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    drawObstacles: () => void;
  };
  CANVAS_RENDER.ctx = fakeCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  drawCalls.length = 0;
  CANVAS_RENDER.drawObstacles();

  const slowIdx = drawCalls.findIndex((c) => c.includes('#0cc0df'));
  const brickIdx = drawCalls.findIndex((c) => c.includes('rgba(24, 28, 34, 0.72)'));
  const blackIdx = drawCalls.findIndex((c) => c.includes('#3c4452'));

  assert.ok(slowIdx >= 0, 'water shoreline stroke rendered');
  assert.ok(brickIdx > slowIdx, 'masonry brick rendered after water slow zone');
  assert.ok(blackIdx > brickIdx, 'granite black block rendered on top of brick and water');
});

test('CANVAS_RENDER.drawSlowZones composites overlapping water zones with source-atop darkening and dual-phase ripples', () => {
  const ops: string[] = [];
  const fakePattern = { setTransform: () => {} };

  const createMockCtx = (tag: string) => {
    const ctx = {
      clearRect: () => {},
      save: () => { ops.push(`${tag}:save`); },
      restore: () => { ops.push(`${tag}:restore`); },
      translate: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arcTo: () => {},
      arc: () => {},
      rect: () => {},
      roundRect: () => {},
      clip: () => {},
      fill: () => {},
      stroke: () => { ops.push(`${tag}:stroke:${ctx.strokeStyle}`); },
      fillRect: () => {
        const styleTag = ctx.fillStyle === fakePattern ? 'pattern' : String(ctx.fillStyle);
        ops.push(`${tag}:${ctx.globalCompositeOperation}:${styleTag}`);
      },
      strokeRect: () => {},
      drawImage: () => { ops.push(`${tag}:drawImage`); },
      createPattern: () => fakePattern,
      setTransform: () => {},
      globalCompositeOperation: 'source-over',
      globalAlpha: 1,
      fillStyle: '' as unknown,
      strokeStyle: '' as unknown,
      lineWidth: 1,
    };
    return ctx;
  };

  const mainCtx = createMockCtx('main');
  const waterCtx = createMockCtx('water');

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    DOMMatrix: class {
      translate() { return this; }
    },
    gameState: {
      gameStarted: true,
      cameraX: 600,
      cameraY: 600,
      bluePlayerActive: false,
      obstacles: [
        { x: 860, y: 860, width: 120, height: 120, isSlow: true },
        { x: 910, y: 910, width: 120, height: 120, isSlow: true },
      ],
    },
    document: {
      createElement: (tag: string) => {
        if (tag === 'canvas') {
          return { width: 600, height: 600, getContext: () => waterCtx };
        }
        return { style: {} };
      },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__CANVAS_RENDER = CANVAS_RENDER;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    canvas: { width: number; height: number };
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    drawObstacles: () => void;
  };
  CANVAS_RENDER.canvas = { width: 600, height: 600 };
  CANVAS_RENDER.ctx = mainCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  // Descartamos las llamadas del setup de patrones
  ops.length = 0;
  CANVAS_RENDER.drawObstacles();

  const overlapDarkCalls = ops.filter((c) => c.startsWith('water:source-atop:rgba(2, 8, 24'));
  const baseFillCalls = ops.filter((c) => c.startsWith('water:destination-over:pattern'));
  const rippleCalls = ops.filter((c) => c === 'water:source-atop:pattern');
  const blitIdx = ops.indexOf('main:drawImage');
  const borderIdx = ops.findIndex((c) => c === 'main:stroke:#0cc0df');

  assert.equal(overlapDarkCalls.length, 2, 'each slow zone darkens any prior overlapping water via source-atop');
  assert.equal(baseFillCalls.length, 2, 'each slow zone fills uncovered regions behind via destination-over');
  assert.equal(rippleCalls.length, 2, 'dual-phase tenuous chaotic ripples applied across water layer');
  assert.ok(blitIdx >= 0 && borderIdx > blitIdx, 'water buffer composited onto main canvas before zone outlines');
});

test('evaluateFloorSlabPixel tiles toroidally, stays translucent to preserve level colors, and renders organic mineral relief with zero grid borders', () => {
  const tex = loadTerrainTextures();
  const s = tex.TEXTURE_SPEC.floorSlabsSize;
  assert.equal(s, 240);

  let maxAlpha = 0;
  let mortarCount = 0;
  let lightSamples = 0;
  let darkSamples = 0;

  for (let y = 0; y < s; y++) {
    assert.deepEqual(tex.evaluateFloorSlabPixel(0, y, s), tex.evaluateFloorSlabPixel(s, y, s));
    for (let x = 0; x < s; x++) {
      if (y === 0) {
        assert.deepEqual(tex.evaluateFloorSlabPixel(x, 0, s), tex.evaluateFloorSlabPixel(x, s, s));
      }
      const px = tex.evaluateFloorSlabPixel(x, y, s);
      if (px.a > maxAlpha) maxAlpha = px.a;
      if (px.isMortar) mortarCount++;
      if (px.r > 180 && px.a > 5) lightSamples++;
      if (px.r < 30 && px.a > 7) darkSamples++;
    }
  }

  assert.equal(mortarCount, 0, 'floor must have zero brick/tile mortar borders');
  assert.ok(maxAlpha > 10 && maxAlpha <= 45, `expected soft subtle translucent alpha (<= 45), got ${maxAlpha}`);
  assert.ok(lightSamples > 1000 && darkSamples > 1000, 'expected sculpted light and dark mineral relief');

  // Verify createRegionVisuals creates zero dashed .region-border DOM elements
  const regionCode = fs.readFileSync(path.resolve(process.cwd(), 'public/regionSystem.js'), 'utf8');
  const cssCode = fs.readFileSync(path.resolve(process.cwd(), 'public/styles.css'), 'utf8');
  const appended: unknown[] = [];
  const regSandbox: Record<string, unknown> = {
    Math,
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    gameState: { playerX: 900, playerY: 900 },
    worldContainer: { appendChild: (el: unknown) => appended.push(el) },
    document: { createElement: () => ({ style: {} }) },
    getRegionFromWorldCoords: () => ({ x: 1, y: 1 }),
  };
  vm.createContext(regSandbox);
  vm.runInContext(regionCode, regSandbox);
  (regSandbox.createRegionVisuals as (rx: number, ry: number) => void)(1, 1);
  assert.equal(appended.length, 0, 'createRegionVisuals must not append dashed .region-border elements');
  assert.ok(!/\.region-border\s*\{[^}]*dashed/i.test(cssCode), '.region-border CSS must not render dashed lines');
});

test('CANVAS_RENDER.render draws world-locked floorSlabs before stains, obstacles, and entities', () => {
  const events: string[] = [];
  const transforms: Array<{ x: number; y: number }> = [];
  const floorPattern = {
    setTransform: (m: { x?: number; y?: number }) => {
      transforms.push({ x: m.x ?? 0, y: m.y ?? 0 });
      events.push(`transform:${m.x ?? 0},${m.y ?? 0}`);
    },
  };
  const genericPattern = { setTransform: () => {} };

  let patternCreateCount = 0;
  const fakeCtx = {
    clearRect: () => { events.push('clearRect'); },
    save: () => {},
    restore: () => {},
    translate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    arc: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    fill: () => {},
    stroke: () => {},
    fillRect: (x: number, y: number, w: number, h: number) => {
      if (fakeCtx.fillStyle === floorPattern) {
        events.push(`floorSlabs:${w}x${h}`);
      } else {
        events.push(`fillRect:${String(fakeCtx.fillStyle)}`);
      }
    },
    strokeRect: () => {},
    createPattern: () => {
      patternCreateCount++;
      // createPatternSet order: waterBase, waterCaustics, granite, stoneGrain, floorSlabs
      return patternCreateCount === 5 ? floorPattern : genericPattern;
    },
    setTransform: () => {},
    globalAlpha: 1,
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
  };

  const makeOffscreenCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: () => {},
    strokeRect: () => {},
    clearRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    bezierCurveTo: () => {},
    arc: () => {},
    fill: () => {},
    stroke: () => {},
  });

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    DOMMatrix: class {
      x = 0;
      y = 0;
      translate(dx: number, dy: number) {
        const out = Object.create(this);
        out.x = dx;
        out.y = dy;
        return out;
      }
    },
    gameState: {
      gameStarted: true,
      cameraX: 245,
      cameraY: 310,
      bluePlayerActive: false,
      obstacles: [{ x: 400, y: 400, width: 60, height: 60, isBlack: true }],
      enemies: [],
      projectiles: [],
      acidPools: [],
      acidSpits: [],
      tentacles: [],
      stains: [],
    },
    document: {
      createElement: (tag: string) =>
        tag === 'canvas' ? { width: 0, height: 0, getContext: makeOffscreenCtx } : { style: {} },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__CANVAS_RENDER = CANVAS_RENDER;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    render: (dt: number) => void;
  };
  CANVAS_RENDER.ctx = fakeCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;

  events.length = 0;
  CANVAS_RENDER.render(0.016);

  const clearIdx = events.indexOf('clearRect');
  const transformIdx = events.indexOf('transform:-245,-310');
  const floorIdx = events.indexOf('floorSlabs:600x600');
  const obsIdx = events.findIndex((e) => e.startsWith('fillRect:'));

  assert.equal(clearIdx, 0);
  assert.ok(transformIdx > clearIdx, 'floor slab pattern aligned to -cameraX, -cameraY');
  assert.ok(floorIdx > transformIdx, 'floor slab full-viewport pass executed');
  assert.ok(obsIdx > floorIdx, 'floor slabs drawn behind obstacles');
});

test('TERRAIN_TEXTURES generates angular rubble fragments and multi-lobed viscous blobs across all stain types', () => {
  const ctxOps = {
    quads: 0,
    lines: 0,
    arcs: 0,
    ellipses: 0,
    rects: 0,
    fills: 0,
    strokes: 0,
  };
  const offCtx = () => ({
    clearRect: () => {},
    setTransform: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => { ctxOps.lines++; },
    quadraticCurveTo: () => { ctxOps.quads++; },
    arc: () => { ctxOps.arcs++; },
    ellipse: () => { ctxOps.ellipses++; },
    fillRect: () => { ctxOps.rects++; },
    fill: () => { ctxOps.fills++; },
    stroke: () => { ctxOps.strokes++; },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  });

  const terrainCode = fs.readFileSync(path.resolve(process.cwd(), 'public/terrainTextures.js'), 'utf8');
  const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    gameState: {
      gameStarted: true,
      cameraX: 0,
      cameraY: 0,
      obstacles: [],
      enemies: [],
      projectiles: [],
      acidPools: [],
      acidSpits: [],
      stains: [
        { type: 'brick', x: 120, y: 120, size: 0.75, shape: 0.35, grayValue: 142 },
        { type: 'brick-fragment', x: 145, y: 128, size: 0.45, shape: 0.72 },
        { type: 'violet', x: 200, y: 120, size: 7.5, color: '#3c096c', opacity: 0.65, shape: 0.25 },
        { type: 'acid', x: 250, y: 120, size: 4.5, color: '#8cff00', opacity: 0.32, shape: 0.6 },
        { type: 'orange', x: 300, y: 120, size: 'large', color: '#ff6600', opacity: 0.55, shape: 0.4 },
        { type: 'corpse-fuchsia', x: 350, y: 120, size: 4.4, color: '#ff0066', opacity: 0.42, shape: 0.8 },
        { type: 'corpse-green', x: 400, y: 120, size: 6.2, color: '#00cc00', opacity: 0.38, shape: 0.15 },
        { type: 'corpse-blue', x: 450, y: 120, size: 5.1, color: '#0099ff', opacity: 0.44, shape: 0.55 },
      ],
    },
    document: {
      createElement: (tag: string) =>
        tag === 'canvas' ? { width: 0, height: 0, getContext: offCtx } : { style: {} },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__TERRAIN = TERRAIN_TEXTURES; this.__CANVAS = CANVAS_RENDER;`, sandbox);

  const TERRAIN = sandbox.__TERRAIN as {
    generateRubblePolygon: (x: number, y: number, sz: number, sh: number, isFrag: boolean) => { vertices: Array<{ x: number; y: number }> };
    generateViscousBlobProfile: (x: number, y: number, r: number, sh: number, t: string) => { pts: Array<{ x: number; y: number }>; satelliteRadius: number };
  };
  const CANVAS = sandbox.__CANVAS as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    drawStains: () => void;
    _stainTiles: Map<string, { items: unknown[] }>;
  };

  const poly = TERRAIN.generateRubblePolygon(120, 120, 6.2, 0.35, false);
  assert.ok(poly.vertices.length >= 4 && poly.vertices.length <= 6);
  const radii = poly.vertices.map((v) => Math.hypot(v.x, v.y));
  const minR = Math.min(...radii);
  const maxR = Math.max(...radii);
  assert.ok(maxR > minR * 1.15, 'rubble polygon must be irregularly faceted rather than uniform circle/square');

  const blob = TERRAIN.generateViscousBlobProfile(200, 120, 7.5, 0.25, 'violet');
  assert.ok(blob.pts.length >= 6 && blob.satelliteRadius > 0);

  let mainDraws = 0;
  CANVAS.ctx = {
    drawImage: () => { mainDraws++; },
    globalAlpha: 1,
  };
  CANVAS.logicalW = 600;
  CANVAS.logicalH = 600;
  CANVAS.drawStains();

  assert.equal(mainDraws, 1);
  assert.equal(CANVAS._stainTiles.get('0,0')?.items.length, 8);
  assert.ok(ctxOps.lines >= 8, 'angular rubble fragments should draw polygon edges and facets');
  assert.ok(ctxOps.quads >= 60, 'all 6 viscous stain types should draw smooth quadratic multi-lobed contours');
  assert.ok(ctxOps.arcs >= 6, 'viscous stains should emit detached micro-droplets');
  assert.ok(ctxOps.rects >= 2, 'rubble fragments should scatter mineral mortar specks');
});

test('TERRAIN_TEXTURES and CANVAS_RENDER draw textured ballistic projectiles across all 6 firearms and minigun tint variants', () => {
  const ops = { fills: 0, strokes: 0, lines: 0, ellipses: 0, rects: 0, alphas: [] as number[] };
  const fakeCtx = {
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => { ops.lines++; },
    ellipse: () => { ops.ellipses++; },
    fillRect: () => { ops.rects++; },
    fill: () => {
      ops.fills++;
      ops.alphas.push(fakeCtx.globalAlpha);
    },
    stroke: () => { ops.strokes++; },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const terrainSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/terrainTextures.js'), 'utf8');
  const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');
  const weaponSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/weaponSystem.js'), 'utf8');

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    gameState: {
      gameStarted: true,
      cameraX: 600,
      cameraY: 600,
      enemies: [],
      obstacles: [],
      projectiles: [],
      acidPools: [],
      acidSpits: [],
      stains: [],
    },
    document: {
      createElement: () => ({ width: 0, height: 0, getContext: () => null, style: {} }),
      getElementById: () => null,
    },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${terrainSrc}; ${canvasSrc}; ${weaponSrc}; this.__T = TERRAIN_TEXTURES; this.__C = CANVAS_RENDER; this.__W = WEAPON_SYSTEM;`,
    sandbox
  );

  const TERRAIN = sandbox.__T as {
    resolveProjectileProfile: (p: Record<string, unknown>) => {
      type: string;
      alpha: number;
      length: number;
      wakeLength: number;
      bodyColor: string;
      alt?: boolean;
    };
  };
  const CANVAS = sandbox.__C as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    _frameNow: number;
    drawProjectile: (p: Record<string, unknown>) => void;
  };
  const WEAPON = sandbox.__W as {
    init: () => void;
    RIFLE: unknown;
    SHOTGUN: unknown;
    MACHINEGUN: unknown;
    SNIPER: unknown;
    BAZOOKA: unknown;
    MINIGUN: unknown;
    createProjectile: (x: number, y: number, ang: number, w: unknown, i: number) => Record<string, unknown>;
  };

  CANVAS.ctx = fakeCtx;
  CANVAS.logicalW = 600;
  CANVAS.logicalH = 600;
  CANVAS._frameNow = 12345;
  WEAPON.init();

  const mg1 = WEAPON.createProjectile(900, 900, 0, WEAPON.MINIGUN, 0);
  const mg2 = WEAPON.createProjectile(900, 900, 0, WEAPON.MINIGUN, 0);
  assert.notEqual(mg1.tintVariant, mg2.tintVariant, 'minigun projectiles must alternate tintVariant');
  assert.notEqual(
    TERRAIN.resolveProjectileProfile(mg1).bodyColor,
    TERRAIN.resolveProjectileProfile(mg2).bodyColor,
    'alternating minigun shots should alternate plasma vs cyan hue'
  );

  const sniperProf = TERRAIN.resolveProjectileProfile({ weaponType: 'sniper', maxDistance: 2400, distanceTraveled: 0 });
  const bazookaProf = TERRAIN.resolveProjectileProfile({ weaponType: 'bazooka', maxDistance: 260, distanceTraveled: 0 });
  const fadedMgProf = TERRAIN.resolveProjectileProfile({ weaponType: 'machinegun', maxDistance: 300, distanceTraveled: 280 });
  assert.ok(sniperProf.wakeLength >= 30, 'sniper must cast long ionized wake');
  assert.ok(bazookaProf.length >= 14, 'bazooka rocket silhouette must be clearly larger than machinegun');
  assert.ok(fadedMgProf.alpha < 0.5, 'machinegun rounds should fade smoothly past 70% range');

  const shots = [
    WEAPON.createProjectile(900, 900, 0.2, WEAPON.RIFLE, 0),
    WEAPON.createProjectile(900, 900, -0.3, WEAPON.SHOTGUN, 0),
    WEAPON.createProjectile(900, 900, 0.1, WEAPON.MACHINEGUN, 0),
    WEAPON.createProjectile(900, 900, -0.1, WEAPON.SNIPER, 0),
    WEAPON.createProjectile(900, 900, 0.4, WEAPON.BAZOOKA, 0),
    mg1,
    mg2,
  ];
  for (const s of shots) {
    CANVAS.drawProjectile(s);
  }

  assert.ok(ops.fills >= 20, 'textured projectiles should render wakes, bodies, and hot cores');
  assert.ok(ops.strokes >= 6, 'armored and ballistic projectiles should render crisp edges/sabot rings');
  assert.ok(ops.lines >= 30, 'tapered projectile hulls and wakes should draw geometric contours');
  assert.ok(ops.ellipses >= 2, 'shotgun and bazooka projectiles should include halos/highlights');
});

test('#cursor renders refined green (#00ff00) tactical reticle SVG with centered alignment in HTML and CSS', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const css = fs.readFileSync(path.resolve(process.cwd(), 'public/styles.css'), 'utf8');
  const cssV3 = fs.readFileSync(path.resolve(process.cwd(), 'public/styles-v3.css'), 'utf8');

  const cursorMarkup = html.match(/<div id="cursor">[\s\S]*?<\/div>/)?.[0] || '';
  assert.ok(cursorMarkup.includes('<svg class="crosshair-svg"'), '#cursor must contain vector reticle SVG');
  assert.ok(cursorMarkup.includes('#00ff00'), 'crosshair SVG must preserve #00ff00 green color');
  assert.ok(cursorMarkup.includes('cx="14" cy="14"'), 'crosshair pinpoint must sit dead-center in 28x28 viewBox');

  for (const sheet of [css, cssV3]) {
    const block = sheet.match(/#cursor\s*\{[^}]*\}/)?.[0] || '';
    assert.ok(block.includes('width: 14px'), '#cursor must use 14px logical width');
    assert.ok(block.includes('height: 14px'), '#cursor must use 14px logical height');
    assert.ok(block.includes('pointer-events: none'), '#cursor must never intercept pointer events');
    assert.ok(block.includes('translate(-50%, -50%)'), '#cursor must stay centered on mouse coords');
  }
});

test('CANVAS_RENDER particle system pools expired instances, enforces MAX_PARTICLES preserving critical FX, and draws debris/droplet/ember/smoke/flare shapes', () => {
  const ops = { fills: 0, strokes: 0, arcs: 0, quads: 0, lines: 0 };
  const fakeCtx = {
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => { ops.lines++; },
    quadraticCurveTo: () => { ops.quads++; },
    arc: () => { ops.arcs++; },
    fill: () => { ops.fills++; },
    stroke: () => { ops.strokes++; },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    gameState: {
      gameStarted: true,
      cameraX: 600,
      cameraY: 600,
      enemies: [],
      obstacles: [],
      projectiles: [],
      acidPools: [],
      acidSpits: [],
      stains: [],
    },
    document: {
      createElement: () => ({ width: 0, height: 0, getContext: () => null, style: {} }),
      getElementById: () => null,
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__C = CANVAS_RENDER;`, sandbox);

  const CANVAS = sandbox.__C as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    MAX_PARTICLES: number;
    particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      angle: number;
      shape: string;
      gradientStops: unknown;
      followPlayer: boolean;
    }>;
    _particlePool: unknown[];
    spawnParticle: (opts: Record<string, unknown>) => void;
    updateParticles: (dt: number) => void;
    drawParticles: (dt: number) => void;
  };
  CANVAS.ctx = fakeCtx;
  CANVAS.logicalW = 600;
  CANVAS.logicalH = 600;

  // 1) Critical FX preserved under heavy saturation (>= MAX_PARTICLES)
  CANVAS.spawnParticle({ x: 900, y: 900, life: 0.4, size: 14, shape: 'collision-flash', color: '#ffffff' });
  CANVAS.spawnParticle({ x: 910, y: 900, life: 0.4, size: 18, shape: 'shockwave', color: '#ff00ff' });
  for (let i = 0; i < 2000; i++) {
    CANVAS.spawnParticle({ x: 900 + i, y: 900, vx: 60, vy: 20, life: 0.25, size: 2.5, shape: 'droplet', drag: 2.0 });
  }
  assert.ok(CANVAS.MAX_PARTICLES >= 1600, 'MAX_PARTICLES headroom must handle ultra-dense droplet bursts');
  assert.equal(CANVAS.particles.length, CANVAS.MAX_PARTICLES, 'particles array must stay capped at MAX_PARTICLES');
  assert.ok(CANVAS.particles.some((p) => p.shape === 'collision-flash'), 'critical collision-flash must not be evicted by ambient droplets');
  assert.ok(CANVAS.particles.some((p) => p.shape === 'shockwave'), 'critical shockwave must not be evicted by ambient droplets');

  // 2) Expiring particles recycles them into _particlePool cleanly without leaking stale properties
  CANVAS.updateParticles(0.5);
  assert.equal(CANVAS.particles.length, 0);
  assert.equal(CANVAS._particlePool.length, CANVAS.MAX_PARTICLES);

  const pooledRef = CANVAS._particlePool[CANVAS._particlePool.length - 1];
  CANVAS.spawnParticle({ x: 900, y: 900, vx: 100, vy: 0, life: 0.8, size: 3.5, shape: 'debris', drag: 2.5, spin: 8, angle: 0.5 });
  assert.equal(CANVAS.particles[0], pooledRef, 'spawnParticle should reuse object from _particlePool');

  // 3) Drag & spin physics test
  const debris = CANVAS.particles[0];
  CANVAS.drawParticles(0.1);
  assert.ok(debris.vx < 100 && debris.vx > 0, 'drag should decelerate particle velocity smoothly');
  assert.ok(debris.angle > 0.5, 'spin should rotate particle angle smoothly');

  // 4) Draw all rich particle shapes cleanly
  CANVAS.spawnParticle({ x: 920, y: 900, vx: 80, vy: -30, life: 0.6, size: 3, shape: 'droplet', color: '#00ff66' });
  CANVAS.spawnParticle({ x: 940, y: 900, vx: 90, vy: 20, life: 0.6, size: 3, shape: 'ember', color: '#ff8800', coreColor: '#fff6cc' });
  CANVAS.spawnParticle({ x: 880, y: 900, vx: -15, vy: -10, life: 0.6, size: 5, shape: 'smoke', color: 'rgba(180,190,200,0.6)' });
  CANVAS.spawnParticle({ x: 900, y: 920, life: 0.3, size: 12, shape: 'collision-flash', color: '#ffffff' });
  CANVAS.spawnParticle({ x: 905, y: 925, vx: 60, vy: 0, life: 0.3, size: 2.2, shape: 'shard', angle: 0.2, color: '#ff33ff' });
  CANVAS.spawnParticle({ x: 890, y: 925, life: 0.4, size: 3, shape: 'circle', color: '#ff2233' });

  ops.fills = ops.strokes = ops.arcs = ops.quads = ops.lines = 0;
  CANVAS.drawParticles(0.016);
  assert.ok(ops.fills >= 8, 'particles draw filled layers and specular highlights');
  assert.ok(ops.strokes >= 4, 'debris bevels, ember tails, collision rim, and shards emit strokes');
  assert.ok(ops.quads >= 2, 'droplet particles render curved quadratic teardrops');
  assert.ok(ops.arcs >= 6, 'smoke, embers, droplets, and flares emit crisp circles/arcs');
});

test('DIRECTED_CORPSE_SYSTEM emits chaotic, non-pinpoint organic droplet splashes while keeping directional momentum', () => {
  const corpseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/directedCorpseSystem.js'), 'utf8');
  const spawned: Array<{ x: number; y: number; vx: number; vy: number; shape: string }> = [];
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: {
      spawnParticle: (opts: { x: number; y: number; vx: number; vy: number; shape: string }) => {
        spawned.push(opts);
      },
    },
    document: { getElementById: () => null },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${corpseCode}; this.__CORPSE = DIRECTED_CORPSE_SYSTEM;`, sandbox);

  const CORPSE = sandbox.__CORPSE as {
    createInitialParticles: (corpse: Record<string, unknown>, isGreen: boolean, count: number) => void;
  };

  // Impact coming from left (impactAngle = PI => main spray heads toward +X / 0 rad)
  CORPSE.createInitialParticles({
    x: 500,
    y: 500,
    radius: 26,
    impactAngle: Math.PI,
    isGreen: false,
    isBlue: true,
    isViolet: false,
    isOrange: false,
    isActive: true,
  }, false, 48);

  assert.equal(spawned.length, 48);

  // Origin points must scatter across the corpse body rather than a single cone vertex
  const distinctOrigins = new Set(spawned.map((p) => `${Math.round(p.x)}:${Math.round(p.y)}`));
  assert.ok(distinctOrigins.size >= 18, 'splatter origins should jitter across corpse body');

  // Velocity angles must span wider than a strict +/-0.5 rad cone while remaining overall forward-biased (+X)
  let sumVx = 0;
  let wideAngleCount = 0;
  for (const p of spawned) {
    sumVx += p.vx;
    const ang = Math.atan2(p.vy, p.vx);
    if (Math.abs(ang) > 0.65) wideAngleCount++;
  }
  assert.ok(sumVx / spawned.length > 12, 'average splash velocity should preserve impact momentum direction');
  assert.ok(wideAngleCount >= 8, 'chaotic side/outer droplets should break hard cone boundaries');

  // Dense initial bursts and extended high-speed outer jets + large heavy globs for green boss corpse
  spawned.length = 0;
  CORPSE.createInitialParticles({
    x: 600,
    y: 600,
    radius: 80,
    impactAngle: 0,
    isGreen: true,
    isBlue: false,
    isViolet: false,
    isOrange: false,
    isActive: true,
  }, true, 260);
  assert.ok(spawned.length >= 240, 'green boss corpse splatter should emit ultra-dense droplet cloud');
  const maxSpd = Math.max(...spawned.map((p) => Math.hypot(p.vx, p.vy)));
  assert.ok(maxSpd >= 90 && maxSpd <= 215, 'viscous splatter jets should launch heavy & slower without zipping like sparks');
  const avgZGrav = spawned.reduce((a, p) => a + Number((p as unknown as { zGravity?: number }).zGravity || 0), 0) / spawned.length;
  assert.ok(avgZGrav <= 265, 'viscous droplets should use slower vertical hang gravity');
  const maxDropSize = Math.max(...spawned.map((p) => Number((p as unknown as { size?: number }).size || 0)));
  assert.ok(maxDropSize >= 5.5, 'splatter bursts should include large heavy globs proportional to floor stains');
});

test('DIRECTED_CORPSE_SYSTEM enforces species tiering (orange < fuchsia < green=violet=blue) and CANVAS_RENDER simulates 2.5D ballistic arcs with ground shadows', () => {
  const corpseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/directedCorpseSystem.js'), 'utf8');
  const spawned: Array<{ x: number; y: number; z?: number; vz?: number; zGravity?: number; vx: number; vy: number; size: number; curveAx?: number; curveAy?: number }> = [];
  const stains: Array<{ x: number; y: number; size: number; type: string }> = [];
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: {
      spawnParticle: (opts: typeof spawned[number]) => {
        spawned.push(opts);
      },
    },
    gameState: { stains },
    document: { getElementById: () => null },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${corpseCode}; this.__CORPSE = DIRECTED_CORPSE_SYSTEM;`, sandbox);

  const CORPSE = sandbox.__CORPSE as {
    ORANGE_PARTICLE_COUNT: number;
    PARTICLE_COUNT: number;
    GREEN_PARTICLE_COUNT: number;
    BLUE_PARTICLE_COUNT: number;
    VIOLET_PARTICLE_COUNT: number;
    BLUE_STAIN_COUNT: number;
    VIOLET_STAIN_COUNT: number;
    GREEN_STAIN_COUNT: number;
    createInitialParticles: (corpse: Record<string, unknown>, isGreen: boolean, count: number) => void;
    createStaticStains: (corpse: Record<string, unknown>, isGreen: boolean, variant: string) => void;
    _getTierConfig: (corpse: Record<string, unknown>, isGreen: boolean) => { tier: string; burstCount: number; stainCount: number; stainReachBase: number; stainDirMult: number };
  };

  assert.ok(CORPSE.ORANGE_PARTICLE_COUNT < CORPSE.PARTICLE_COUNT, 'orange must emit fewer droplets than fuchsia');
  assert.ok(CORPSE.PARTICLE_COUNT < CORPSE.GREEN_PARTICLE_COUNT, 'fuchsia must emit fewer droplets than top tier');
  assert.equal(CORPSE.GREEN_PARTICLE_COUNT, CORPSE.BLUE_PARTICLE_COUNT);
  assert.equal(CORPSE.GREEN_PARTICLE_COUNT, CORPSE.VIOLET_PARTICLE_COUNT);
  assert.equal(CORPSE.GREEN_STAIN_COUNT, CORPSE.BLUE_STAIN_COUNT);
  assert.equal(CORPSE.GREEN_STAIN_COUNT, CORPSE.VIOLET_STAIN_COUNT);

  const runBurst = (flags: Record<string, unknown>, count: number) => {
    spawned.length = 0;
    CORPSE.createInitialParticles({ x: 500, y: 500, radius: flags.radius || 20, impactAngle: Math.PI, isActive: true, ...flags }, Boolean(flags.isGreen), count);
    return [...spawned];
  };
  const orangeDrops = runBurst({ isOrange: true, radius: 12 }, CORPSE.ORANGE_PARTICLE_COUNT);
  const fuchsiaDrops = runBurst({ radius: 20 }, CORPSE.PARTICLE_COUNT);
  const blueDrops = runBurst({ isBlue: true, radius: 45 }, CORPSE.BLUE_PARTICLE_COUNT);
  const violetDrops = runBurst({ isViolet: true, radius: 44 }, CORPSE.VIOLET_PARTICLE_COUNT);
  const greenDrops = runBurst({ isGreen: true, radius: 80 }, CORPSE.GREEN_PARTICLE_COUNT);

  const avgSpd = (arr: typeof spawned) => arr.reduce((a, p) => a + Math.hypot(p.vx, p.vy), 0) / arr.length;
  assert.ok(orangeDrops.length < fuchsiaDrops.length && fuchsiaDrops.length < blueDrops.length);
  assert.equal(blueDrops.length, greenDrops.length);
  assert.equal(violetDrops.length, greenDrops.length);
  assert.ok(avgSpd(orangeDrops) < avgSpd(fuchsiaDrops) && avgSpd(fuchsiaDrops) < avgSpd(blueDrops));
  assert.ok(orangeDrops.every((p) => (p.vz || 0) > 0 && (p.zGravity || 0) > 0), 'droplets must launch with 2.5D ballistic Z physics');

  // Verify Canvas 2.5D elevation, apex, bounce, and ground shadow rendering
  const terrainSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/terrainTextures.js'), 'utf8');
  const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');
  const shadowCalls: Array<{ x: number; y: number }> = [];
  const translates: Array<{ x: number; y: number }> = [];
  const cSandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    gameState: { cameraX: 0, cameraY: 0, gameStarted: true },
    document: { createElement: () => ({ style: {} }) },
  };
  cSandbox.window = cSandbox;
  cSandbox.globalThis = cSandbox;
  vm.createContext(cSandbox);
  vm.runInContext(`${terrainSrc}; ${canvasSrc}; this.__CANVAS = CANVAS_RENDER;`, cSandbox);

  const CANVAS = cSandbox.__CANVAS as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    particles: Array<{ z: number; vz: number; bounced: boolean; y: number; vx: number; vy: number }>;
    spawnParticle: (o: Record<string, unknown>) => void;
    updateParticles: (dt: number) => void;
    drawParticles: (dt: number) => void;
  };
  CANVAS.logicalW = 800;
  CANVAS.logicalH = 600;
  CANVAS.ctx = {
    save: () => {},
    restore: () => {},
    translate: (x: number, y: number) => { translates.push({ x, y }); },
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    ellipse: (x: number, y: number) => { shadowCalls.push({ x, y }); },
    arc: () => {},
    fill: () => {},
    stroke: () => {},
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  CANVAS.spawnParticle({
    x: 200,
    y: 200,
    z: 4,
    vx: 150,
    vy: 20,
    vz: 180,
    zGravity: 400,
    curveAx: 0,
    curveAy: 60,
    life: 1.5,
    size: 4,
    shape: 'droplet',
    color: '#00ff00',
  });

  CANVAS.drawParticles(0.15); // rises above floor (z > 0), curved lateral vy increased
  const elevated = CANVAS.particles[0];
  assert.ok(elevated.z > 20, 'droplet should rise to mid-air ballistic apex');
  assert.ok(elevated.vy > 20, 'lateral air curve should bend trajectory instead of pure straight line');
  assert.equal(shadowCalls.length, 1, 'elevated droplet should render projected floor shadow');
  assert.ok(translates[0].y < shadowCalls[0].y, 'elevated droplet must render visually above its floor shadow');

  for (let i = 0; i < 10; i++) CANVAS.updateParticles(0.1);
  assert.ok(CANVAS.particles[0].z === 0 || CANVAS.particles[0].bounced === true, 'droplet must drop back to floor plane and bounce/settle');
});

test('DIRECTED_CORPSE_SYSTEM creates denser wide-reach floor stains and archives dormant permanent corpses cleanly', () => {
  const corpseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/directedCorpseSystem.js'), 'utf8');
  const stains: Array<{ x: number; y: number; size: number; type: string }> = [];
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: { spawnParticle: () => {} },
    gameState: { stains },
    document: { getElementById: () => null },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${corpseCode}; this.__CORPSE = DIRECTED_CORPSE_SYSTEM;`, sandbox);

  const CORPSE = sandbox.__CORPSE as {
    MAX_PERMANENT_CORPSES: number;
    activeCorpses: Array<Record<string, unknown>>;
    permanentCorpses: Array<Record<string, unknown>>;
    createStaticStains: (corpse: Record<string, unknown>, isGreen: boolean, variant: string) => void;
    removeOrganicCorpse: (corpse: Record<string, unknown>, skipPermanent?: boolean) => void;
    clearAllCorpses: () => void;
  };

  CORPSE.createStaticStains({ x: 500, y: 500, radius: 45, impactAngle: Math.PI, stains: [] }, false, 'blue');
  assert.ok(stains.length >= 340, 'blue corpse should create abundant permanent stains proportional to dense globs');
  const maxStainDist = Math.max(...stains.map((s) => Math.hypot(s.x - 500, s.y - 500)));
  const maxStainSize = Math.max(...stains.map((s) => s.size));
  assert.ok(maxStainDist >= 160, 'static stains should extend wide across the floor matching droplet reach');
  assert.ok(maxStainSize >= 5.0, 'static stains should include thick organic pools proportional to large globs');

  // Lifecycle transition to permanent corpse (capped, lightweight, no active timers/damage)
  for (let i = 0; i < 6; i++) {
    const c = {
      id: `perm_${i}`,
      x: 400 + i * 20,
      y: 400,
      radius: 20,
      impactAngle: 0.4,
      variant: 'fuchsia',
      visualVariant: i % 3,
      isGreen: false,
      isBlue: false,
      isViolet: false,
      isOrange: false,
      isActive: true,
      particles: [],
      particleInterval: null,
      damageInterval: null,
    };
    CORPSE.activeCorpses.push(c);
    CORPSE.removeOrganicCorpse(c);
  }
  assert.equal(CORPSE.activeCorpses.length, 0);
  assert.equal(CORPSE.permanentCorpses.length, 6);
  assert.equal(CORPSE.permanentCorpses[0].isPermanent, true);
  assert.ok(CORPSE.MAX_PERMANENT_CORPSES >= 300);

  CORPSE.clearAllCorpses();
  assert.equal(CORPSE.permanentCorpses.length, 0);
});

test('droplets stamp permanent floor stains once upon touchdown and tile cache draws incrementally', () => {
  const terrainSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/terrainTextures.js'), 'utf8');
  const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');
  const corpseSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/directedCorpseSystem.js'), 'utf8');

  let tileClearCount = 0;
  let tileDrawCalls = 0;
  const makeMockCtx = () => ({
    save: () => {},
    restore: () => {},
    setTransform: () => {},
    clearRect: () => { tileClearCount++; },
    drawImage: () => {},
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    ellipse: () => {},
    arc: () => { tileDrawCalls++; },
    fill: () => {},
    stroke: () => {},
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  });

  const stains: Array<Record<string, unknown>> = [];
  const cSandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    setTimeout: () => 0,
    setInterval: () => 0,
    clearInterval: () => {},
    USE_CANVAS_RENDER: true,
    gameState: { cameraX: 0, cameraY: 0, gameStarted: true, stains },
    document: {
      getElementById: () => null,
      createElement: () => ({
        width: 0,
        height: 0,
        style: {},
        getContext: () => makeMockCtx(),
      }),
    },
  };
  cSandbox.window = cSandbox;
  cSandbox.globalThis = cSandbox;
  vm.createContext(cSandbox);
  vm.runInContext(`${terrainSrc}; ${canvasSrc}; ${corpseSrc}; this.__CANVAS = CANVAS_RENDER; this.__CORPSE = DIRECTED_CORPSE_SYSTEM;`, cSandbox);

  const CANVAS = cSandbox.__CANVAS as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    MAX_RAM_STAINS: number;
    _stainTiles: Map<string, { drawnCount: number; dirty: boolean; items: unknown[] }>;
    particles: Array<{ x: number; y: number; z: number; stamped: boolean }>;
    spawnParticle: (o: Record<string, unknown>) => void;
    updateParticles: (dt: number) => void;
    drawStains: () => void;
  };
  const CORPSE = cSandbox.__CORPSE as {
    transformEnemyToCorpse: (enemy: Record<string, unknown>, angle: number, opts?: Record<string, unknown>) => Record<string, unknown>;
    clearAllCorpses: () => void;
  };

  CANVAS.logicalW = 800;
  CANVAS.logicalH = 600;
  CANVAS.ctx = makeMockCtx();

  // 1) Mid-air droplet stamps once at landing spot and ignores secondary bounce
  CANVAS.spawnParticle({
    x: 240,
    y: 260,
    z: 6,
    vx: 65,
    vy: -12,
    vz: 85,
    zGravity: 210,
    life: 2.0,
    size: 5.5,
    shape: 'droplet',
    color: '#00ff00',
    stampStainType: 'corpse-green',
    stampColor: '#33ff33',
    stampSize: 6.2,
    stampOpacity: 0.42,
  });

  CANVAS.updateParticles(0.15); // Still airborne
  assert.equal(stains.length, 0, 'airborne droplet must not stamp floor before touchdown');
  assert.ok(CANVAS.particles[0].z > 0);

  for (let s = 0; s < 14 && stains.length === 0; s++) {
    CANVAS.updateParticles(0.1);
  }
  assert.equal(stains.length, 1, 'droplet must stamp exactly once on floor impact');
  assert.equal(CANVAS.particles[0].stamped, true);
  assert.equal(Math.round(Number(stains[0].x)), Math.round(CANVAS.particles[0].x));
  assert.equal(Math.round(Number(stains[0].y)), Math.round(CANVAS.particles[0].y));

  // Finish remaining hops & settling -> no duplicate stain
  for (let s = 0; s < 10; s++) CANVAS.updateParticles(0.08);
  assert.equal(stains.length, 1, 'floor bounce must not double-stamp');

  // 2) Incremental offscreen tile caching avoids full tile clearRect on appended stains
  CANVAS.drawStains();
  assert.equal(tileClearCount, 1, 'initial tile build clears once');
  const tile = CANVAS._stainTiles.get('0,0');
  assert.ok(tile && tile.drawnCount === 1);
  const prevDraws = tileDrawCalls;

  stains.push({ type: 'corpse-green', x: 310, y: 280, size: 5, color: '#00ff00', opacity: 0.4, shape: 0.3 });
  CANVAS.drawStains();
  assert.equal(tileClearCount, 1, 'appending stain must draw incrementally without clearRect');
  assert.equal(tile.drawnCount, 2);
  assert.ok(tileDrawCalls > prevDraws);

  // 3) Full corpse transform in Canvas mode stamps core puddles only at t=0, then progressive droplets finish splatters
  stains.length = 0;
  CANVAS.particles.length = 0;
  const corpse = CORPSE.transformEnemyToCorpse(
    { id: 'g1', type: 'green', x: 180, y: 180, radius: 80, element: null },
    0,
    { skipDamage: true, silentSound: true }
  );
  const initialCoreCount = stains.length;
  assert.ok(initialCoreCount <= 24, `expected compact core stains at t=0, got ${initialCoreCount}`);
  assert.equal(CANVAS.particles.length, 250, 'should emit 250 heavy splash droplets');

  for (let s = 0; s < 26; s++) CANVAS.updateParticles(0.1);
  assert.ok(stains.length >= initialCoreCount + 220, `expected droplets to progressively paint floor, got ${stains.length}`);
  assert.ok(Number(corpse.waveStampCap) === 130);
  CORPSE.clearAllCorpses();

  // 4) RAM ceiling keeps memory bounded under MAX_RAM_STAINS
  for (let i = 0; i < CANVAS.MAX_RAM_STAINS; i++) {
    stains.push({ type: 'corpse-fuchsia', x: 100, y: 100, size: 3, color: '#ff0066', opacity: 0.3, shape: 0.5 });
  }
  CANVAS.spawnParticle({
    x: 150, y: 150, z: 1, vz: -40, zGravity: 200, life: 1, size: 4, shape: 'droplet',
    color: '#ff0066', stampStainType: 'corpse-fuchsia', stampSize: 4,
  });
  CANVAS.updateParticles(0.05);
  assert.ok(stains.length < CANVAS.MAX_RAM_STAINS, 'stains array must be pruned when reaching MAX_RAM_STAINS');
});

test('green corpses launch droplets farther via lower drag/arc while tightening splash damage radius', () => {
  const corpseCode = fs.readFileSync(path.resolve(process.cwd(), 'public/directedCorpseSystem.js'), 'utf8');
  const greenSpawns: Array<{ vz: number; zGravity: number; drag: number; vx: number; vy: number }> = [];
  const blueSpawns: Array<{ vz: number; zGravity: number; drag: number; vx: number; vy: number }> = [];
  let activeArr = greenSpawns;

  const gs = {
    gameActive: true,
    playerLives: 50,
    playerX: 760,
    playerY: 500,
    pestilenceDamageReceived: 0,
    stains: [] as unknown[],
  };
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    CANVAS_RENDER: {
      spawnParticle: (o: typeof greenSpawns[number]) => { activeArr.push(o); },
    },
    gameState: gs,
    updateHealthBar: () => {},
    endGame: () => {},
    document: { getElementById: () => null },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${corpseCode}; this.__CORPSE = DIRECTED_CORPSE_SYSTEM;`, sandbox);

  const CORPSE = sandbox.__CORPSE as {
    GREEN_CORPSE_RADIUS: number;
    BLUE_CORPSE_RADIUS: number;
    createInitialParticles: (corpse: Record<string, unknown>, isGreen: boolean, count: number) => void;
    checkDirectedSplashDamage: (corpse: Record<string, unknown>, isGreen: boolean) => void;
    applyDirectedSplashDamage: (corpse: Record<string, unknown>, px: number, py: number, dmg: number, isGreen: boolean) => void;
  };
  // Stub splash DOM indicator side effects
  CORPSE.applyDirectedSplashDamage = (_c, _x, _y, dmg) => { gs.playerLives -= dmg; };
  (CORPSE as unknown as { createDirectedSplashEffect: () => void }).createDirectedSplashEffect = () => {};

  activeArr = greenSpawns;
  CORPSE.createInitialParticles({ x: 500, y: 500, radius: 80, impactAngle: Math.PI, isGreen: true, isActive: true }, true, 250);
  activeArr = blueSpawns;
  CORPSE.createInitialParticles({ x: 500, y: 500, radius: 45, impactAngle: Math.PI, isBlue: true, isActive: true }, false, 250);

  const mean = (arr: typeof greenSpawns, fn: (p: typeof greenSpawns[number]) => number) =>
    arr.reduce((acc, p) => acc + fn(p), 0) / arr.length;

  assert.ok(mean(greenSpawns, (p) => p.drag) < mean(blueSpawns, (p) => p.drag), 'green droplets should have lower air drag to carry farther');
  assert.ok(mean(greenSpawns, (p) => p.vz) > mean(blueSpawns, (p) => p.vz), 'green droplets should arc slightly higher to travel farther');
  assert.ok(mean(greenSpawns, (p) => p.zGravity) < mean(blueSpawns, (p) => p.zGravity), 'green droplets should hang slightly longer in Z');

  // Splash damage area for green corpse (radius 80): previously 320px (4x), now reduced (~220px / 2.75x)
  const greenCorpse = { x: 500, y: 500, radius: 80, impactAngle: Math.PI, isGreen: true, skipDamage: false };
  gs.playerLives = 50;
  gs.playerX = 760; // 260px away — previously inside 320px, now safely outside reduced damage radius!
  gs.playerY = 500;
  CORPSE.checkDirectedSplashDamage(greenCorpse, true);
  assert.equal(gs.playerLives, 50, 'player at 260px should be outside reduced green splash damage radius');

  gs.playerX = 650; // 150px away — inside reduced splash damage radius
  CORPSE.checkDirectedSplashDamage(greenCorpse, true);
  assert.ok(gs.playerLives < 50, 'player close to green corpse (150px) still takes splash damage');
});

test('CANVAS_RENDER layers ship-wreck permanence strictly above beast corpses and preserves it during stain cleanup', () => {
  const order: string[] = [];
  const fakeCtx = {
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    bezierCurveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    ellipse: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    fill: () => {},
    stroke: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    drawImage: () => {},
    createPattern: () => ({ setTransform: () => {} }),
    setTransform: () => {},
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    USE_CANVAS_RENDER: true,
    DIRECTED_CORPSE_SYSTEM: {
      permanentCorpses: [{ id: 'c1', x: 900, y: 900, radius: 50, impactAngle: 0, variant: 'green', isGreen: true, isPermanent: true }],
      activeCorpses: [],
      fadingCorpses: [],
    },
    gameState: {
      gameStarted: true,
      cameraX: 600,
      cameraY: 600,
      obstacles: [],
      enemies: [],
      projectiles: [],
      acidPools: [],
      acidSpits: [],
      tentacles: [],
      stains: [
        { type: 'corpse-green', x: 900, y: 900, size: 8, color: '#00aa00', opacity: 0.5, shape: 0.2 },
        { type: 'ship-wreck', x: 900, y: 900, rot: 35, size: 1, opacity: 0.96, bluePlayerActive: false, blackTurboActive: false, turboActive: false },
      ],
    },
    document: {
      createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx, style: {} }),
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__C = CANVAS_RENDER;`, sandbox);

  const CANVAS = sandbox.__C as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    _stainTiles: Map<string, { items: Array<{ type: string }> }>;
    drawStains: () => void;
    drawCorpses: () => void;
    drawShipWrecks: () => void;
    drawObstacles: () => void;
    render: (dt: number) => void;
  };
  CANVAS.ctx = fakeCtx;
  CANVAS.logicalW = 600;
  CANVAS.logicalH = 600;

  const origStains = CANVAS.drawStains.bind(CANVAS);
  const origCorpses = CANVAS.drawCorpses.bind(CANVAS);
  const origWrecks = CANVAS.drawShipWrecks.bind(CANVAS);
  const origObs = CANVAS.drawObstacles.bind(CANVAS);
  CANVAS.drawStains = () => { order.push('stains'); return origStains(); };
  CANVAS.drawCorpses = () => { order.push('corpses'); return origCorpses(); };
  CANVAS.drawShipWrecks = () => { order.push('shipWrecks'); return origWrecks(); };
  CANVAS.drawObstacles = () => { order.push('obstacles'); return origObs(); };

  CANVAS.render(0.016);

  const stainsIdx = order.indexOf('stains');
  const corpsesIdx = order.indexOf('corpses');
  const wrecksIdx = order.indexOf('shipWrecks');
  const obsIdx = order.indexOf('obstacles');
  assert.ok(stainsIdx >= 0 && corpsesIdx > stainsIdx, 'corpses render above floor stains');
  assert.ok(wrecksIdx > corpsesIdx, 'shipWrecks must render strictly AFTER beast corpses so corpses never cover ship debris');
  assert.ok(obsIdx > wrecksIdx, 'shipWrecks must still render below vertical walls/obstacles');

  const tile = CANVAS._stainTiles.get('1,1');
  assert.ok(tile && !tile.items.some((i) => i.type === 'ship-wreck'), 'floor stain tile cache must exclude ship-wreck');
});

test('createShipDestructionEffect spawns massive multi-wave ~8s fire and electric explosion while leaving a ship-wreck stain', () => {
  const gfCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');
  const rayoCode = fs.readFileSync(path.resolve(process.cwd(), 'public/rayoElectrico.js'), 'utf8');

  const spawned: Array<Record<string, unknown>> = [];
  const stains: Array<Record<string, unknown>> = [];
  const scheduled: Array<{ id: number; delay: number; fn: () => void; cleared?: boolean }> = [];
  let nextTimerId = 1;
  const gameOverScreen = { style: { display: 'none' } };
  let onGameOverCalls = 0;

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    Object,
    console,
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    USE_CANVAS_RENDER: true,
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    COLOR_SYSTEM: { MAX_LEVEL: 32 },
    DIRECTED_CORPSE_SYSTEM: { splashDamageTotal: 0 },
    TENTACLE_SYSTEM: { tentacleDamageTotal: 0, tentaclesDestroyed: 0 },
    CANVAS_RENDER: {
      spawnParticle: (p: Record<string, unknown>) => { spawned.push(p); },
    },
    gameState: {
      gameActive: true,
      playerX: 900,
      playerY: 900,
      playerRotation: 42,
      playerLives: 1,
      score: 1200,
      hits: 5,
      wallsDestroyed: 2,
      specialHits: 0,
      greenHits: 0,
      maxLevelReached: 1,
      stains,
      damagedBricks: new Map(),
      destroyedBricks: new Set(),
      obstacles: [],
      keys: {},
    },
    gameOverScreen,
    finalScoreElement: null,
    gameOverMessage: null,
    player: null,
    formatScore: (n: number) => String(n),
    getAllActiveHomeBases: () => [],
    gameContainer: { offsetWidth: 0, classList: { add: () => {}, remove: () => {} } },
    document: { body: { dataset: { state: 'playing' } }, getElementById: () => null },
    TRIANGUL0_PERSISTENCE: { onGameOver: () => { onGameOverCalls++; } },
    setTimeout: (fn: () => void, delay?: number) => {
      const id = nextTimerId++;
      scheduled.push({ id, delay: Number(delay) || 0, fn });
      return id;
    },
    clearTimeout: (id: number) => {
      const hit = scheduled.find((t) => t.id === id);
      if (hit) hit.cleared = true;
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(
    `${rayoCode}; ${gfCode}; this.__explode = createShipDestructionEffect; this.__endGame = endGame; this.__clear = clearPendingShipDestruction; this.__cleanup = cleanupOldStains; this.__dur = SHIP_DESTRUCTION_DURATION_MS;`,
    sandbox
  );

  assert.equal(sandbox.__dur, 8000, 'ship destruction duration should be 8 seconds');
  const explode = sandbox.__explode as (x: number, y: number, rot: number, opts: Record<string, unknown>) => Record<string, unknown>;
  const cleanup = sandbox.__cleanup as () => void;
  const wreck = explode(900, 900, 42, { isLocal: true, bluePlayerActive: true });

  assert.equal(wreck.type, 'ship-wreck');
  const forbiddenSolid = new Set(['shockwave', 'collision-flash', 'debris', 'rect', 'droplet', 'ember', 'glow', 'circle']);
  assert.equal(
    spawned.filter((p) => forbiddenSolid.has(String(p.shape))).length,
    0,
    'explosion must not contain solid/geometric circles, rings, or polygons'
  );
  const flames = spawned.filter((p) => p.shape === 'flame');
  assert.ok(flames.length >= 18, 'explosion should emit billowing organic flame tongues');
  const maxFlameLen = Math.max(...flames.map((f) => Number(f.length) || 0));
  assert.ok(maxFlameLen >= 50 && maxFlameLen <= 125, `explosion should be visibly more compact (got max length ${maxFlameLen.toFixed(1)}px)`);
  const uniqueVariants = new Set(flames.map((f) => f.flameVariant));
  const uniqueTones = new Set(flames.map((f) => f.flameTone));
  const flipValues = new Set(flames.map((f) => Boolean(f.flameFlipY)));
  assert.ok(uniqueVariants.size >= 8, `flames should use many distinct silhouettes (got ${uniqueVariants.size})`);
  assert.ok(uniqueTones.size >= 3, `flames should mix multiple color tones (got ${uniqueTones.size})`);
  assert.equal(flipValues.size, 2, 'flames should randomly flip vertically for asymmetry');
  assert.ok(spawned.filter((p) => p.shape === 'fire-wisp').length >= 20, 'explosion should emit soft trailing fire wisps');
  assert.ok(spawned.filter((p) => p.shape === 'smoke').length >= 6, 'explosion should emit soft smoke clouds');
  const initialBolts = spawned.filter((p) => p.shape === 'bolt');
  assert.ok(initialBolts.length >= 3, 'explosion should emit short-circuit micro-arcs');
  for (const b of initialBolts) {
    const pts = (b.points as Array<{ x: number; y: number }>) || [];
    const span = pts.length >= 2
      ? Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y)
      : 0;
    assert.ok(span <= 24, `short-circuit bolt should stay tiny (got ${span.toFixed(1)}px)`);
    assert.ok(Number(b.strokeWidth) <= 0.75, 'short-circuit bolt should be thin');
    assert.ok(((b.branches as unknown[]) || []).length <= 3, 'short-circuit bolt should have at most 1 tiny branch');
  }
  const waveDelays = scheduled.map((t) => t.delay).filter((d) => d >= 200 && d < 8000);
  assert.ok(waveDelays.length >= 10 && Math.max(...waveDelays) >= 7000, 'flame and short-circuit sequence must span ~8 seconds');

  // Execute delayed cascade waves including peak flame wave and short-circuit pops
  const prevCount = spawned.length;
  for (const t of scheduled) {
    if (!t.cleared && t.delay >= 200) t.fn();
  }
  assert.ok(spawned.length > prevCount + 250, 'cascading explosion waves must spawn abundant follow-up flames & short circuits');
  assert.equal(
    spawned.filter((p) => forbiddenSolid.has(String(p.shape))).length,
    0,
    'follow-up waves must also contain zero solid/geometric shapes'
  );
  for (const b of spawned.filter((p) => p.shape === 'bolt')) {
    const pts = (b.points as Array<{ x: number; y: number }>) || [];
    const span = pts.length >= 2
      ? Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y)
      : 0;
    assert.ok(span <= 24, `every short-circuit bolt must stay tiny (got ${span.toFixed(1)}px)`);
  }

  // Even when thousands of old stains accumulate, ship-wreck persists permanently
  for (let i = 0; i < 600; i++) {
    stains.unshift({ type: 'brick', x: i, y: i, size: 1 });
  }
  cleanup();
  assert.ok(stains.some((s) => s.type === 'ship-wreck'), 'cleanupOldStains must permanently retain ship-wreck');

  // Verify endGame keeps "JUGAR DE NUEVO" hidden until 8000ms timer fires
  scheduled.length = 0;
  (sandbox.__endGame as () => void)();
  assert.equal(gameOverScreen.style.display, 'none', 'game over panel must stay hidden during explosion');
  assert.equal(((sandbox.document as { body: { dataset: { state: string } } }).body.dataset.state), 'dying');
  assert.equal(onGameOverCalls, 0);

  // Duplicate endGame calls during explosion must be ignored
  const countAfterFirst = scheduled.length;
  (sandbox.__endGame as () => void)();
  assert.equal(scheduled.length, countAfterFirst, 'duplicate endGame during animation must no-op');

  const reveal = scheduled.find((t) => t.delay === 8000);
  assert.ok(reveal, 'endGame must schedule game over reveal at 8000ms');
  reveal.fn();
  assert.equal(gameOverScreen.style.display, 'block', 'game over panel appears once explosion finishes');
  assert.equal(((sandbox.document as { body: { dataset: { state: string } } }).body.dataset.state), 'gameover');
  assert.equal(onGameOverCalls, 1);

  // Cancel helper clears pending timers cleanly
  scheduled.length = 0;
  (sandbox.gameState as { gameActive: boolean }).gameActive = true;
  (sandbox.__endGame as () => void)();
  (sandbox.__clear as () => void)();
  assert.ok(scheduled.every((t) => t.cleared), 'clearPendingShipDestruction must clear all timers');
});

test('brick damage sync and canvas rendering show cracks on teammates screens even for single-hit and fractional damage', () => {
  const brickCode = fs.readFileSync(path.resolve(process.cwd(), 'public/brickSystem.js'), 'utf8');
  const gfCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');

  // 1) Local shooter syncs brick damage to multiplayer client
  const sentPayloads: Array<{ brickKey: string; health: number; hitX: number; hitY: number }> = [];
  const shooterSandbox: Record<string, unknown> = {
    Math,
    Number,
    Map,
    Set,
    Array,
    USE_CANVAS_RENDER: true,
    gameState: {
      damagedBricks: new Map(),
      destroyedBricks: new Set(),
      obstacles: [{ brickKey: '1,1:0:2', x: 820, y: 760, health: 4, isBrick: true }],
    },
    MULTIPLAYER_CLIENT: {
      sendBrickDamaged: (brickKey: string, health: number, hitX: number, hitY: number) => {
        sentPayloads.push({ brickKey, health, hitX, hitY });
      },
    },
  };
  shooterSandbox.window = shooterSandbox;
  shooterSandbox.globalThis = shooterSandbox;
  vm.createContext(shooterSandbox);
  vm.runInContext(`${brickCode}; this.__BS = BRICK_SYSTEM;`, shooterSandbox);
  const shooterBS = shooterSandbox.__BS as { syncBrickDamage: (b: Record<string, unknown>, hx: number, hy: number) => void };
  shooterBS.syncBrickDamage({ brickKey: '1,1:0:2', x: 820, y: 760, health: 4 }, 820, 760);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].brickKey, '1,1:0:2');
  assert.equal(sentPayloads[0].health, 4);

  // 2) Remote teammate receives brick:damaged -> updates obstacle health, clears stale damageLevel, and triggers impact FX
  const remoteImpactCalls: Array<{ x: number; y: number; dmg: number; opts: Record<string, unknown> }> = [];
  const remoteBrick = {
    brickKey: '1,1:0:2',
    x: 820,
    y: 760,
    width: 24,
    height: 12,
    isBrick: true,
    health: 5,
    damageLevel: 0,
    element: null,
  };
  const remoteSandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Map,
    Set,
    Array,
    Object,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    USE_CANVAS_RENDER: true,
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    COLOR_SYSTEM: { MAX_LEVEL: 32 },
    BRICK_SYSTEM: {
      BRICK_HEALTH: 5,
      applyDamageVisual: () => {},
      createBrickImpactEffect: (x: number, y: number, dmg: number, opts: Record<string, unknown>) => {
        remoteImpactCalls.push({ x, y, dmg, opts });
      },
    },
    gameState: {
      cameraX: 600,
      cameraY: 600,
      damagedBricks: new Map(),
      destroyedBricks: new Set(),
      obstacles: [remoteBrick],
    },
    document: { getElementById: () => null },
  };
  remoteSandbox.window = remoteSandbox;
  remoteSandbox.globalThis = remoteSandbox;
  vm.createContext(remoteSandbox);
  vm.runInContext(`${gfCode}; this.__applyRemoteBrickDamaged = applyRemoteBrickDamaged;`, remoteSandbox);

  const applyRemoteBrickDamaged = remoteSandbox.__applyRemoteBrickDamaged as (m: Record<string, unknown>) => void;
  applyRemoteBrickDamaged({ brickKey: '1,1:0:2', health: 4, hitX: 822, hitY: 758 });

  assert.equal(remoteBrick.health, 4);
  assert.equal((remoteBrick as { damageLevel?: number }).damageLevel, undefined, 'stale cached damageLevel must be cleared');
  assert.equal(remoteImpactCalls.length, 1);
  assert.equal(remoteImpactCalls[0].dmg, 1);
  assert.equal(remoteImpactCalls[0].opts.fromRemote, true);

  // 3) Remote CANVAS_RENDER draws dual-stroke cracks for dmg=1 and critical orange border when dmgTier=4 (health=1)
  const strokes: string[] = [];
  const offCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: () => {},
    strokeRect: () => {},
    clearRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    bezierCurveTo: () => {},
    arc: () => {},
    fill: () => {},
    stroke: () => {},
  });
  const renderCtx = {
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    arc: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    fill: () => {},
    stroke: () => { strokes.push(String(renderCtx.strokeStyle)); },
    fillRect: () => {},
    strokeRect: () => { strokes.push(String(renderCtx.strokeStyle)); },
    createPattern: () => ({ setTransform: () => {} }),
    setTransform: () => {},
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };
  const renderSandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    DOMMatrix: class { translate() { return this; } },
    BRICK_SYSTEM: { BRICK_HEALTH: 5 },
    gameState: {
      gameStarted: true,
      cameraX: 600,
      cameraY: 600,
      obstacles: [
        { x: 820, y: 760, width: 24, height: 12, isBrick: true, health: 4 },
        { x: 860, y: 760, width: 24, height: 12, isBrick: true, health: 1 },
      ],
    },
    document: { createElement: () => ({ width: 0, height: 0, getContext: offCtx, style: {} }) },
  };
  renderSandbox.window = renderSandbox;
  renderSandbox.globalThis = renderSandbox;
  vm.createContext(renderSandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__C = CANVAS_RENDER;`, renderSandbox);
  const CR = renderSandbox.__C as { ctx: unknown; logicalW: number; logicalH: number; drawObstacles: () => void };
  CR.ctx = renderCtx;
  CR.logicalW = 600;
  CR.logicalH = 600;
  const strokeWidths: number[] = [];
  const origStroke = renderCtx.stroke;
  renderCtx.stroke = () => {
    strokeWidths.push(renderCtx.lineWidth);
    origStroke();
  };
  strokes.length = 0;
  CR.drawObstacles();

  assert.ok(!strokes.includes('rgba(10, 12, 16, 0.96)'), 'cracks must no longer use flat solid pitch-black ink');
  assert.ok(!strokes.includes('rgba(255, 248, 232, 0.42)'), 'cracks must no longer use thick flat highlight ink');
  assert.ok(!strokes.some((s) => s.startsWith('rgba(255,153,0,')), 'damaged bricks must NOT render yellow/orange pulsing border');

  const rgbaStrokes = strokes
    .map((s) => {
      const m = s.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
      return m ? { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: Number(m[4]) } : null;
    })
    .filter((v): v is { r: number; g: number; b: number; a: number } => Boolean(v));
  const softAoStrokes = rgbaStrokes.filter((c) => c.r < 65 && c.a >= 0.08 && c.a <= 0.25);
  const taperedCoreStrokes = rgbaStrokes.filter((c) => c.r < 65 && c.a >= 0.30 && c.a <= 0.85);
  const litEdgeStrokes = rgbaStrokes.filter((c) => c.r >= 180 && c.a >= 0.20 && c.a <= 0.36);

  assert.ok(softAoStrokes.length >= 2, 'damaged bricks must render soft recessed AO grooves');
  assert.ok(taperedCoreStrokes.length >= 8, 'damaged bricks must render segmented tapered mineral fissures');
  assert.ok(litEdgeStrokes.length >= 2, 'damaged bricks must render delicate lit fractured stone edges');
  assert.ok(Math.min(...strokeWidths) <= 0.5, 'tapered crack tips and micro-hairlines must narrow to fine hairlines');
  assert.ok(Math.max(...strokeWidths.filter((w) => w > 0)) <= 2.4, 'crack strokes must remain scaled to masonry proportions');
});

test('ship-wreck renderer uses original dark sleek hull style without added bright triangle rim', () => {
  const strokes: string[] = [];
  const fakeCtx = {
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    ellipse: () => {},
    arc: () => {},
    fill: () => {},
    fillRect: () => {},
    stroke: () => { strokes.push(String(fakeCtx.strokeStyle)); },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
  };
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    gameState: { cameraX: 600, cameraY: 600, stains: [] },
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx, style: {} }) },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${terrainCode}; ${canvasCode}; this.__C = CANVAS_RENDER;`, sandbox);
  const CR = sandbox.__C as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    _drawShipWreckStain: (ctx: unknown, s: Record<string, unknown>, ox: number, oy: number) => void;
  };
  CR.ctx = fakeCtx;
  CR.logicalW = 600;
  CR.logicalH = 600;
  CR._drawShipWreckStain(fakeCtx, { type: 'ship-wreck', x: 900, y: 900, color: '#e94560', size: 1, shape: 0.25, opacity: 0.92 }, 600, 600);
  assert.ok(strokes.includes('#0a0c10'), 'original dark wing outline must be restored');
  assert.ok(!strokes.includes('rgba(241, 245, 249, 0.72)'), 'extra bright white triangle outline must be removed');
  assert.ok(!strokes.includes('rgba(226, 232, 240, 0.55)'), 'extra bright wing outlines must be removed');
});

test('remote enemy sample buffer interpolates smoothly and extrapolates monotonically under network jitter', () => {
  const gfCode = fs.readFileSync(path.resolve(process.cwd(), 'public/gameFunctions.js'), 'utf8');
  let fakeNow = 0;
  const enemy: Record<string, unknown> = { id: 'e1', type: 'green', x: 100, y: 200 };
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    Object,
    console,
    performance: { now: () => fakeNow },
    setTimeout: () => 0,
    clearTimeout: () => {},
    REGION_WIDTH: 600,
    REGION_HEIGHT: 600,
    WEAPON_SYSTEM: { RIFLE: {}, SHOTGUN: {}, MACHINEGUN: {}, SNIPER: {}, BAZOOKA: {}, MINIGUN: {} },
    COLOR_SYSTEM: { MAX_LEVEL: 32 },
    gameState: { enemies: [enemy] },
    document: { getElementById: () => null },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${gfCode}; this.__push = pushEnemySyncSample; this.__step = stepSyncedRemoteEnemies;`, sandbox);

  const push = sandbox.__push as (e: Record<string, unknown>, x: number, y: number, vx: number, vy: number, t: number) => void;
  const step = sandbox.__step as () => void;

  // Simulate jittery packet arrivals moving at 200 px/s along +X
  const packets = [
    { t: 0, x: 100 },
    { t: 33, x: 106.6 },
    { t: 88, x: 117.6 },
    { t: 121, x: 124.2 },
    { t: 170, x: 134.0 },
  ];
  let pi = 0;
  const xs: number[] = [];
  for (let ms = 0; ms <= 210; ms += 16) {
    fakeNow = ms;
    while (pi < packets.length && packets[pi].t <= ms) {
      push(enemy, packets[pi].x, 200, 200, 0, packets[pi].t);
      pi++;
    }
    step();
    xs.push(Number(enemy.x));
  }

  // Must progress monotonically without backward jumps or huge snap spikes
  for (let i = 1; i < xs.length; i++) {
    const dx = xs[i] - xs[i - 1];
    assert.ok(dx >= -0.01, `enemy must not snap backward under jitter (dx=${dx.toFixed(2)})`);
    assert.ok(dx <= 9.0, `enemy must not jump abruptly under jitter (dx=${dx.toFixed(2)})`);
  }
  assert.ok(xs[xs.length - 1] > 120, `enemy should advance smoothly toward latest sample (end=${xs[xs.length - 1].toFixed(1)})`);

  // Teleport (>180px) must snap immediately
  push(enemy, 600, 200, 0, 0, 220);
  fakeNow = 220;
  step();
  assert.equal(enemy.x, 600, 'teleport distance must snap immediately');
});
