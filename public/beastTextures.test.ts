import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const beastCode = fs.readFileSync(path.resolve(process.cwd(), 'public/beastTextures.js'), 'utf8');
const canvasCode = fs.readFileSync(path.resolve(process.cwd(), 'public/canvasRender.js'), 'utf8');

function loadBeastTextures() {
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Float32Array,
    Uint8ClampedArray,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(beastCode, sandbox);
  return sandbox.BEAST_TEXTURES as {
    BEAST_SKIN_SPEC: {
      variantsPerType: number;
      orange: { radius: number };
      fuchsia: { radius: number };
      green: { radius: number };
      violet: { radius: number };
    };
    GREEN_TENTACLE_SKIN_SPEC: {
      slimeTileSize: number;
    };
    isSupportedTexturedBeast: (type: string) => boolean;
    getEnemyVariantIndex: (enemy: { id?: string; x?: number; y?: number; visualVariant?: number }) => number;
    generateBeastUlcers: (
      type: string,
      radius: number,
      variantIndex: number
    ) => Array<{ x: number; y: number; r: number; isSatellite: boolean }>;
    evaluateUlcerField: (
      lx: number,
      ly: number,
      ulcers: Array<{ x: number; y: number; r: number; angle: number; rxScale: number; ryScale: number; depth: number; rimBoost: number; ooze: number; warpPhase: number }>
    ) => { heightDelta: number; pitMask: number; rimMask: number; bruiseMask: number; oozeMask: number };
    renderBeastDiskPixels: (
      type: string,
      variantIndex: number
    ) => { sizePx: number; logicalSpan: number; dpr: number; ulcers: unknown[]; rgba: Uint8ClampedArray };
    evaluateVioletSlimePixel: (nx: number, ny: number) => { r: number; g: number; b: number; a: number };
  };
}

test('isSupportedTexturedBeast and getEnemyVariantIndex route orange, fuchsia, green, and violet beasts deterministically (leaving blue untouched)', () => {
  const bt = loadBeastTextures();
  assert.equal(bt.isSupportedTexturedBeast('orange'), true);
  assert.equal(bt.isSupportedTexturedBeast('fuchsia'), true);
  assert.equal(bt.isSupportedTexturedBeast('green'), true);
  assert.equal(bt.isSupportedTexturedBeast('violet'), true);
  assert.equal(bt.isSupportedTexturedBeast('blue'), false);

  const seen = new Set<number>();
  for (let i = 0; i < 40; i++) {
    const v = bt.getEnemyVariantIndex({ id: `enemy_test_${i}` });
    assert.ok(v >= 0 && v < bt.BEAST_SKIN_SPEC.variantsPerType);
    seen.add(v);
  }
  assert.equal(seen.size, bt.BEAST_SKIN_SPEC.variantsPerType);
  assert.equal(bt.getEnemyVariantIndex({ id: 'enemy_abc', x: 10, y: 20 }), bt.getEnemyVariantIndex({ id: 'enemy_abc', x: 500, y: 800 }));
  assert.equal(bt.getEnemyVariantIndex({ id: 'enemy_abc', visualVariant: 2 }), 2);
});

test('generateBeastUlcers and evaluateUlcerField carve depressed crater pits and raised swollen rims for all 4 textured species', () => {
  const bt = loadBeastTextures();

  for (const [type, r] of [
    ['orange', 10],
    ['fuchsia', 20],
    ['green', 80],
    ['violet', 40],
  ] as const) {
    const ulcers0 = bt.generateBeastUlcers(type, r, 0);
    const ulcers1 = bt.generateBeastUlcers(type, r, 1);
    assert.ok(ulcers0.length >= 3, `${type} has >= 3 ulcers`);
    assert.notEqual(JSON.stringify(ulcers0), JSON.stringify(ulcers1), `${type} variants differ`);

    for (const ul of ulcers0) {
      assert.ok(Math.hypot(ul.x, ul.y) + ul.r <= r * 0.94, `${type} ulcer fits inside silhouette`);
    }

    const primary = ulcers0[0];
    const centerField = bt.evaluateUlcerField(primary.x, primary.y, ulcers0 as never);
    assert.ok(centerField.heightDelta < -0.3, `${type} ulcer center is physically depressed`);
    assert.ok(centerField.pitMask > 0.7, `${type} ulcer center exposes crater pit`);

    const rimField = bt.evaluateUlcerField(primary.x + primary.r * 0.9, primary.y, ulcers0 as never);
    assert.ok(rimField.rimMask > 0.05 || rimField.bruiseMask > 0.05, `${type} ulcer has swollen/bruised outer rim`);
  }
});

test('renderBeastDiskPixels produces textured tonal relief inside disk and transparent alpha outside silhouette for orange, fuchsia, green, violet, and green tentacles', () => {
  const bt = loadBeastTextures();

  for (const type of ['orange', 'fuchsia', 'green', 'violet', 'green_tentacle', 'green_tentacle_grab'] as const) {
    const disk = bt.renderBeastDiskPixels(type, 0);
    const { sizePx, rgba } = disk;

    assert.equal(rgba[3], 0, `${type} corner pixel is transparent`);

    let minLuma = 255;
    let maxLuma = 0;
    let opaqueCount = 0;
    for (let i = 0; i < sizePx * sizePx; i++) {
      const a = rgba[i * 4 + 3];
      if (a > 240) {
        opaqueCount++;
        const luma = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
        if (luma < minLuma) minLuma = luma;
        if (luma > maxLuma) maxLuma = luma;
      }
    }

    assert.ok(opaqueCount > 80, `${type} fills beast body pixels`);
    assert.ok(maxLuma - minLuma > 55, `${type} has rich rugose/ulcer contrast (${maxLuma.toFixed(1)} vs ${minLuma.toFixed(1)})`);
  }
});

test('evaluateVioletSlimePixel creates seamless translucent viscous mucus strands without obscuring background', () => {
  const bt = loadBeastTextures();

  let maxAlpha = 0;
  let minAlpha = 255;
  let filamentHits = 0;

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const px = bt.evaluateVioletSlimePixel(x / 16, y / 16);
      if (px.a > maxAlpha) maxAlpha = px.a;
      if (px.a < minAlpha) minAlpha = px.a;
      if (px.r >= 180 && px.a >= 25) filamentHits++;
    }
  }

  assert.ok(maxAlpha <= 95, `slime aura pattern stays translucent (maxAlpha=${maxAlpha})`);
  assert.ok(maxAlpha - minAlpha >= 25, 'slime pattern differentiates mucus strands from clear pockets');
  assert.ok(filamentHits >= 1, 'slime pattern contains luminous violet mucus filaments');

  // Continuidad toroidal en bordes 0 y 1
  const borderA = bt.evaluateVioletSlimePixel(0, 0.375);
  const borderB = bt.evaluateVioletSlimePixel(1, 0.375);
  assert.equal(borderA.a, borderB.a);
  assert.equal(borderA.r, borderB.r);
});

test('CANVAS_RENDER caches textured variant sprites for all 4 species, draws viscous violet aura clipped, and renders harmonious green tentacles leaving blue untouched', () => {
  const createdCanvases: Array<{ width: number; height: number; drawOps: string[] }> = [];
  const fakePattern = { setTransform: () => {} };

  const makeMockCtx = (recordList: string[]) => ({
    globalAlpha: 1,
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    setTransform: () => {},
    clearRect: () => {},
    save: () => { recordList.push('save'); },
    restore: () => { recordList.push('restore'); },
    translate: () => {},
    rotate: () => { recordList.push('rotate'); },
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => { recordList.push('quad'); },
    arc: () => {},
    clip: () => { recordList.push('clip'); },
    fill: () => { recordList.push('fill'); },
    stroke: () => { recordList.push('stroke'); },
    fillRect: () => { recordList.push('fillRect'); },
    drawImage: () => { recordList.push('drawImage'); },
    createPattern: () => fakePattern,
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => { recordList.push('putImageData'); },
  });

  const mainOps: string[] = [];
  const mainCtx = makeMockCtx(mainOps);

  const greenTentacles = [
    {
      enemyType: 'green',
      index: 0,
      angle: 0,
      isGrabbing: false,
      segments: [
        { x: 350, y: 300, size: 10 },
        { x: 375, y: 305, size: 7 },
        { x: 400, y: 302, size: 4 },
      ],
    },
  ];
  const blueTentacles = [
    {
      enemyType: 'blue',
      index: 0,
      angle: 1,
      isGrabbing: false,
      segments: [
        { x: 140, y: 140, size: 11 },
        { x: 165, y: 145, size: 4 },
      ],
    },
  ];

  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    Float32Array,
    Uint8ClampedArray,
    TERRAIN_TEXTURES: {
      setPatternWorldOffset: () => true,
    },
    TENTACLE_SYSTEM: {
      activeTentacles: new Map([
        ['g1', greenTentacles],
        ['b1', blueTentacles],
      ]),
    },
    gameState: {
      gameStarted: true,
      cameraX: 0,
      cameraY: 0,
    },
    document: {
      createElement: (tag: string) => {
        if (tag === 'canvas') {
          const ops: string[] = [];
          const rec = {
            width: 0,
            height: 0,
            drawOps: ops,
            getContext: () => makeMockCtx(ops),
          };
          createdCanvases.push(rec);
          return rec;
        }
        return { style: {} };
      },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`${beastCode}; ${canvasCode}; this.__CANVAS_RENDER = CANVAS_RENDER;`, sandbox);

  const CANVAS_RENDER = sandbox.__CANVAS_RENDER as {
    ctx: unknown;
    logicalW: number;
    logicalH: number;
    _frameNow: number;
    _enemySprites: Record<string, unknown>;
    _greenTentacleSprites: Record<string, unknown>;
    drawEnemy: (e: { id: string; type: string; x: number; y: number; radius: number; coreRadius?: number; outerRadius?: number; auraRadii?: number[]; visualVariant?: number }) => void;
    drawTentacles: () => void;
  };
  CANVAS_RENDER.ctx = mainCtx;
  CANVAS_RENDER.logicalW = 600;
  CANVAS_RENDER.logicalH = 600;
  CANVAS_RENDER._frameNow = 1000;

  CANVAS_RENDER.drawEnemy({ id: 'o1', type: 'orange', x: 200, y: 200, radius: 10, visualVariant: 1 });
  CANVAS_RENDER.drawEnemy({ id: 'f1', type: 'fuchsia', x: 260, y: 200, radius: 20, visualVariant: 2 });
  CANVAS_RENDER.drawEnemy({ id: 'g1', type: 'green', x: 380, y: 300, radius: 80, visualVariant: 0 });
  CANVAS_RENDER.drawEnemy({
    id: 'v1',
    type: 'violet',
    x: 420,
    y: 420,
    radius: 160,
    coreRadius: 40,
    outerRadius: 160,
    auraRadii: new Array(48).fill(140),
    visualVariant: 3,
  });
  CANVAS_RENDER.drawEnemy({ id: 'b1', type: 'blue', x: 140, y: 140, radius: 45 });

  assert.ok(CANVAS_RENDER._enemySprites.orange_1, 'caches orange variant 1');
  assert.ok(CANVAS_RENDER._enemySprites.fuchsia_2, 'caches fuchsia variant 2');
  assert.ok(CANVAS_RENDER._enemySprites.green_0, 'caches green variant 0');
  assert.ok(CANVAS_RENDER._enemySprites.violet_3, 'caches violet core variant 3');
  assert.ok(CANVAS_RENDER._enemySprites.blue, 'keeps non-textured blue cache key');
  assert.ok(mainOps.includes('clip'), 'clips violet viscous slime layers to adaptive aura');
  assert.ok(mainOps.includes('fillRect'), 'renders toroidal slime texture inside clipped violet aura');

  const drawImagesBeforeTentacles = mainOps.filter((o) => o === 'drawImage').length;
  CANVAS_RENDER.drawTentacles();
  const drawImagesAfterTentacles = mainOps.filter((o) => o === 'drawImage').length;

  assert.equal(drawImagesBeforeTentacles, 5, '5 drawImage calls for the 5 beasts');
  assert.equal(
    drawImagesAfterTentacles - drawImagesBeforeTentacles,
    3,
    'uses 3 textured nodular sprites for the 3 green tentacle segments while keeping blue circle segments untextured'
  );
  assert.ok(CANVAS_RENDER._greenTentacleSprites && Object.keys(CANVAS_RENDER._greenTentacleSprites).length >= 3);
  assert.ok(createdCanvases.some((c) => c.drawOps.includes('putImageData')), 'synthesizes ImageData skins for textured beasts and tentacles');
});
