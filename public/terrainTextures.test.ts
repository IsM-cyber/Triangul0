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
    ) => Array<{ x0: number; y0: number; midX: number; midY: number; endX: number; endY: number }>;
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

  const dmg1 = tex.computeBrickCracks(0.42, 1, 24, 12);
  const dmg4 = tex.computeBrickCracks(0.42, 4, 24, 12);
  const dmg4Repeat = tex.computeBrickCracks(0.42, 4, 24, 12);

  assert.equal(dmg1.length, 1);
  assert.equal(dmg4.length, 3);
  assert.equal(JSON.stringify(dmg4), JSON.stringify(dmg4Repeat));

  for (const seg of dmg4) {
    assert.ok(seg.midX >= 0 && seg.midX <= 24);
    assert.ok(seg.midY >= 0 && seg.midY <= 12);
    assert.ok(seg.endX >= 0 && seg.endX <= 24);
    assert.ok(seg.endY >= 0 && seg.endY <= 12);
  }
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
