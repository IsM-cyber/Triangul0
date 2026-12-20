// ========== TEXTURAS PROCEDURALES EN CANVAS PARA TRIANGUL0 ==========
// Genera mosaicos repetibles en offscreen canvas (sin archivos externos) para:
// - Zonas azules -> Agua con ondulaciones suaves por variación de tonos (sin líneas)
// - Bloques negros -> Granito oscuro cristalino biselado
// - Paredes / Ladrillos -> Mampostería con variación por pieza, mortero y grietas por daño
// - Suelo del mundo -> Terreno pétreo mineral continuo sin líneas de borde (preserva el color progresivo del nivel)

(function (root) {
  const TEXTURE_SPEC = Object.freeze({
    waterSize: 128,
    graniteSize: 128,
    stoneGrainSize: 64,
    floorSlabsSize: 240,
    groundSize: 240,
    waterDriftSpeedX: 7.5,
    waterDriftSpeedY: 4.8,
  });

  function hash2D(x, y, salt) {
    const ix = Math.round(Number(x) || 0);
    const iy = Math.round(Number(y) || 0);
    const s = Math.round(Number(salt) || 0);
    let h = (ix * 374761393 + iy * 668265263 + s * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  function createSeededRng(seed) {
    let state = (seed | 0) || 1337;
    return function next() {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function tileableValueNoise(nx, ny, period, salt) {
    const px = nx * period;
    const py = ny * period;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const ix0 = ((x0 % period) + period) % period;
    const iy0 = ((y0 % period) + period) % period;

    const a = hash2D(ix0, iy0, salt);
    const b = hash2D(x1, iy0, salt);
    const c = hash2D(ix0, y1, salt);
    const d = hash2D(x1, y1, salt);

    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
  }

  function computeWaterWaveOffset(nowMs) {
    const t = Math.max(0, Number(nowMs) || 0) / 1000;
    const size = TEXTURE_SPEC.waterSize;
    const ox = ((t * TEXTURE_SPEC.waterDriftSpeedX) % size + size) % size;
    const oy = ((t * TEXTURE_SPEC.waterDriftSpeedY) % size + size) % size;
    return { x: ox, y: oy };
  }

  function computeBrickCracks(seed, damageLevel, w, h) {
    const rawDmg = Number(damageLevel) || 0;
    const dmg = rawDmg > 0 ? Math.max(1, Math.min(6, Math.ceil(rawDmg))) : 0;
    if (dmg <= 0 || Math.max(w, h) < 3 || Math.min(w, h) < 2) return [];

    const clampX = (v) => Math.max(0.25, Math.min(w - 0.25, v));
    const clampY = (v) => Math.max(0.25, Math.min(h - 0.25, v));
    const minDim = Math.min(w, h);
    const maxDim = Math.max(w, h);
    const rng = createSeededRng((Math.round(seed * 9973) || 17) + dmg * 131);
    const crackCount = dmg >= 5 ? 5 : dmg >= 4 ? 4 : dmg >= 3 ? 4 : dmg >= 2 ? 3 : 2;
    const alongX = w >= h;
    const segments = [];

    for (let i = 0; i < crackCount; i++) {
      const startFrac = (i + 0.22 + rng() * 0.56) / crackCount;
      const fromStartSide = rng() < 0.5;
      const edgePad = Math.min(0.45, minDim * 0.08);
      const x0 = alongX
        ? clampX(w * startFrac)
        : (fromStartSide ? edgePad : Math.max(edgePad, w - edgePad));
      const y0 = alongX
        ? (fromStartSide ? edgePad : Math.max(edgePad, h - edgePad))
        : clampY(h * startFrac);

      const midX = alongX
        ? clampX(x0 + (rng() - 0.5) * w * 0.30)
        : clampX(w * (0.44 + (rng() - 0.5) * 0.26));
      const midY = alongX
        ? clampY(h * (0.45 + (rng() - 0.5) * 0.26))
        : clampY(y0 + (rng() - 0.5) * h * 0.30);

      const spanRatio = dmg >= 4 ? (0.76 + rng() * 0.20) : dmg >= 2 ? (0.64 + rng() * 0.24) : (0.48 + rng() * 0.24);
      const endX = alongX
        ? clampX(midX + (rng() - 0.5) * w * 0.34)
        : clampX(fromStartSide ? w * spanRatio : w * (1 - spanRatio));
      const endY = alongX
        ? clampY(fromStartSide ? h * spanRatio : h * (1 - spanRatio))
        : clampY(midY + (rng() - 0.5) * h * 0.34);

      // Build organic multi-point jagged mineral fracture path passing through mid
      const subSteps = minDim >= 8 ? 3 : 2;
      const points = [];
      const jitterAmp = Math.max(0.35, Math.min(1.9, maxDim * 0.055));
      for (let s = 0; s < subSteps; s++) {
        const t = s / subSteps;
        const px = x0 + (midX - x0) * t;
        const py = y0 + (midY - y0) * t;
        if (s === 0) {
          points.push({ x: clampX(px), y: clampY(py) });
        } else {
          const jx = (rng() - 0.5) * jitterAmp * (alongX ? 1.0 : 0.75);
          const jy = (rng() - 0.5) * jitterAmp * (alongX ? 0.75 : 1.0);
          points.push({ x: clampX(px + jx), y: clampY(py + jy) });
        }
      }
      points.push({ x: midX, y: midY });
      for (let s = 1; s <= subSteps; s++) {
        const t = s / subSteps;
        const px = midX + (endX - midX) * t;
        const py = midY + (endY - midY) * t;
        if (s === subSteps) {
          points.push({ x: clampX(px), y: clampY(py) });
        } else {
          const jx = (rng() - 0.5) * jitterAmp * (alongX ? 1.0 : 0.75);
          const jy = (rng() - 0.5) * jitterAmp * (alongX ? 0.75 : 1.0);
          points.push({ x: clampX(px + jx), y: clampY(py + jy) });
        }
      }

      // Secondary branching micro-hairlines for realistic mineral cleavage
      const branches = [];
      const branchChance = dmg >= 4 ? 0.90 : dmg >= 2 ? 0.65 : 0.30;
      const maxBranches = (dmg >= 4 && minDim >= 6) ? 2 : (minDim >= 4 ? 1 : 0);
      for (let b = 0; b < maxBranches; b++) {
        if (rng() > branchChance) continue;
        const anchorIdx = Math.max(1, Math.min(points.length - 2, 1 + Math.floor(rng() * (points.length - 2))));
        const anchor = points[anchorIdx];
        const prev = points[Math.max(0, anchorIdx - 1)];
        const baseAng = Math.atan2(anchor.y - prev.y, anchor.x - prev.x);
        const side = (b === 0 ? (rng() < 0.5 ? -1 : 1) : (rng() < 0.5 ? -1 : 1));
        const forkAng = baseAng + side * (0.48 + rng() * 0.62);
        const branchLen = Math.max(1.5, Math.min(maxDim * 0.34, minDim * (0.42 + rng() * 0.45)));
        const bx1 = clampX(anchor.x + Math.cos(forkAng) * branchLen * 0.52 + (rng() - 0.5) * 0.65);
        const by1 = clampY(anchor.y + Math.sin(forkAng) * branchLen * 0.52 + (rng() - 0.5) * 0.65);
        const forkAng2 = forkAng + (rng() - 0.5) * 0.55;
        const bx2 = clampX(bx1 + Math.cos(forkAng2) * branchLen * 0.55);
        const by2 = clampY(by1 + Math.sin(forkAng2) * branchLen * 0.55);
        branches.push({
          points: [
            { x: anchor.x, y: anchor.y },
            { x: bx1, y: by1 },
            { x: bx2, y: by2 },
          ],
          weight: 0.42 + rng() * 0.24,
        });
      }

      // Tiny chipped masonry pits / dust specks clustered near origin and bends
      const chips = [];
      const chipCount = dmg >= 4 ? 3 : dmg >= 2 ? 2 : 1;
      for (let c = 0; c < chipCount; c++) {
        const useOrigin = c === 0 || rng() < 0.55;
        const src = useOrigin ? points[0] : points[Math.min(points.length - 1, 1 + Math.floor(rng() * (points.length - 2)))];
        const spread = Math.max(0.5, Math.min(2.2, minDim * 0.22));
        chips.push({
          x: clampX(src.x + (rng() - 0.5) * spread),
          y: clampY(src.y + (rng() - 0.5) * spread),
          r: Math.max(0.38, Math.min(1.05, minDim * (0.065 + rng() * 0.055))),
          shade: rng() < 0.62 ? 'dark' : 'light',
        });
      }

      // Deterministic per-crack depth and thickness so fractures read asymmetrically
      const depth = 0.68 + rng() * 0.32;
      const widthScale = 0.78 + rng() * 0.38;

      segments.push({
        x0,
        y0,
        midX,
        midY,
        endX,
        endY,
        points,
        branches,
        chips,
        depth,
        widthScale,
      });
    }
    return segments;
  }

  function createOffscreenCanvas(size) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    const c = document.createElement('canvas');
    if (!c || typeof c.getContext !== 'function') return null;
    c.width = size;
    c.height = size;
    return c;
  }

  function buildWaterBaseCanvas() {
    const size = TEXTURE_SPEC.waterSize;
    const c = createOffscreenCanvas(size);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    if (typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function') {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      const twoPi = Math.PI * 2;

      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;

          // Pequeña turbulencia toroidal para mantener el tono #0f3460 con variación sutil
          const wx = (tileableValueNoise(nx, ny, 3, 109) - 0.5) * 0.16;
          const wy = (tileableValueNoise(nx, ny, 3, 211) - 0.5) * 0.16;
          const wnx = ((nx + wx) % 1 + 1) % 1;
          const wny = ((ny + wy) % 1 + 1) % 1;
          const u = wnx * twoPi;
          const v = wny * twoPi;

          const nCoarse = tileableValueNoise(wnx, wny, 5, 101);
          const nFine = tileableValueNoise(wnx, wny, 11, 163);
          const swell = Math.sin(u * 2 - v + nCoarse * 2.2) * 0.18;
          const depth = Math.max(0, Math.min(1, 0.5 + swell + (nCoarse - 0.5) * 0.34 + (nFine - 0.5) * 0.20));

          const idx = (y * size + x) * 4;
          data[idx] = Math.round(11 + depth * 7);      // R (~11..18)
          data[idx + 1] = Math.round(42 + depth * 18); // G (~42..60)
          data[idx + 2] = Math.round(80 + depth * 28); // B (~80..108)
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    ctx.fillStyle = '#0f3460';
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  function buildWaterCausticsCanvas() {
    const size = TEXTURE_SPEC.waterSize;
    const c = createOffscreenCanvas(size);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    if (typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function') {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      const twoPi = Math.PI * 2;

      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;

          // Domain warping toroidal multi-escala para romper simetrías y meter caos orgánico
          const warpX =
            (tileableValueNoise(nx, ny, 4, 313) - 0.5) * 0.24 +
            (tileableValueNoise((nx + 0.37) % 1, (ny + 0.61) % 1, 8, 409) - 0.5) * 0.11;
          const warpY =
            (tileableValueNoise((nx + 0.19) % 1, (ny + 0.73) % 1, 4, 389) - 0.5) * 0.24 +
            (tileableValueNoise((nx + 0.53) % 1, (ny + 0.29) % 1, 8, 503) - 0.5) * 0.11;

          const wnx = ((nx + warpX) % 1 + 1) % 1;
          const wny = ((ny + warpY) % 1 + 1) % 1;
          const wu = wnx * twoPi;
          const wv = wny * twoPi;

          // Ondulaciones tenues asimétricas + turbulencia fractal suave (sin líneas sólidas)
          const nMed = tileableValueNoise(wnx, wny, 6, 577);
          const nDetail = tileableValueNoise(wnx, wny, 13, 647);
          const nMicro = tileableValueNoise(wnx, wny, 22, 823);

          const waveA = Math.sin(wu * 2 + wv * 3 + (nMed - 0.5) * 2.6);
          const waveB = Math.cos(wu * 5 - wv * 2 + (nDetail - 0.5) * 2.2);
          const tone = Math.max(
            0,
            Math.min(
              1,
              0.5 +
                waveA * 0.16 +
                waveB * 0.12 +
                (nMed - 0.5) * 0.30 +
                (nDetail - 0.5) * 0.22 +
                (nMicro - 0.5) * 0.12
            )
          );

          const idx = (y * size + x) * 4;
          if (tone >= 0.5) {
            // Cresta tenue en celeste profundo (baja opacidad para que no sature)
            const k = (tone - 0.5) * 2;
            const smoothK = k * k * (3 - 2 * k);
            data[idx] = Math.round(28 + smoothK * 22);
            data[idx + 1] = Math.round(126 + smoothK * 38);
            data[idx + 2] = Math.round(188 + smoothK * 34);
            data[idx + 3] = Math.round(smoothK * 38);
          } else {
            // Valle tenue en azul marino oscuro
            const k = (0.5 - tone) * 2;
            const smoothK = k * k * (3 - 2 * k);
            data[idx] = 3;
            data[idx + 1] = 14;
            data[idx + 2] = 36;
            data[idx + 3] = Math.round(smoothK * 46);
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    ctx.clearRect(0, 0, size, size);
    return c;
  }

  function buildGraniteCanvas() {
    const size = TEXTURE_SPEC.graniteSize;
    const c = createOffscreenCanvas(size);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    if (typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function') {
      const img = ctx.createImageData(size, size);
      const data = img.data;

      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;

          // Ruido fractal multi-escala (macro masa + grano medio + cristal fino)
          const macro = tileableValueNoise(nx, ny, 8, 701);
          const med = tileableValueNoise(nx, ny, 24, 919);
          const fine = tileableValueNoise(nx, ny, 64, 1213);
          const grain = hash2D(x, y, 443);

          // Veta mineral diagonal sutil y orgánica
          const veinWave = Math.abs(Math.sin((nx * 2 + ny * 2 + (macro - 0.5) * 0.9) * Math.PI * 2));
          const veinBoost = veinWave < 0.08 ? (1 - veinWave / 0.08) * 14 : 0;

          // Mezcla tipo granito basalto oscuro: motas oscuras de biotita + cuarzo gris frío
          const crystalVal = macro * 0.32 + med * 0.34 + fine * 0.22 + grain * 0.12;
          let shade = 11 + crystalVal * 26 + veinBoost;
          if (grain > 0.965 && fine > 0.55) {
            shade += 20; // destello sutil de feldespato/cuarzo
          } else if (med < 0.28 && fine < 0.42) {
            shade -= 6; // bolsillo oscuro de mica
          }
          shade = Math.max(5, Math.min(72, shade));

          const idx = (y * size + x) * 4;
          data[idx] = Math.round(shade * 0.94);
          data[idx + 1] = Math.round(shade * 0.99);
          data[idx + 2] = Math.round(shade * 1.12);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    ctx.fillStyle = '#12151b';
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  function buildStoneGrainCanvas() {
    const size = TEXTURE_SPEC.stoneGrainSize;
    const c = createOffscreenCanvas(size);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    if (typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function') {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;
          const nCoarse = tileableValueNoise(nx, ny, 6, 2011);
          const nMed = tileableValueNoise(nx, ny, 14, 2063);
          const nFine = tileableValueNoise(nx, ny, 28, 2111);
          const speck = hash2D(x, y, 2027);

          const height = nCoarse * 0.36 + nMed * 0.34 + nFine * 0.30;
          const delta = (height - 0.5) * 0.42 + (speck - 0.5) * 0.16;
          const idx = (y * size + x) * 4;

          if (speck > 0.945) {
            // Tiny mineral mica/quartz glint
            data[idx] = 248;
            data[idx + 1] = 245;
            data[idx + 2] = 236;
            data[idx + 3] = 68;
          } else if (speck < 0.065) {
            // Fine masonry pore / micro-pit
            data[idx] = 16;
            data[idx + 1] = 20;
            data[idx + 2] = 26;
            data[idx + 3] = 88;
          } else if (delta >= 0) {
            data[idx] = 240;
            data[idx + 1] = 238;
            data[idx + 2] = 230;
            data[idx + 3] = Math.min(72, Math.round(delta * 165));
          } else {
            data[idx] = 18;
            data[idx + 1] = 22;
            data[idx + 2] = 28;
            data[idx + 3] = Math.min(82, Math.round(-delta * 185));
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    ctx.clearRect(0, 0, size, size);
    const rng = createSeededRng(2027);
    for (let i = 0; i < 200; i++) {
      const x = Math.floor(rng() * size);
      const y = Math.floor(rng() * size);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(18, 22, 28, 0.22)';
      ctx.fillRect(x, y, 1, 1);
    }
    return c;
  }

  function sampleFloorMineralHeight(nx, ny) {
    const warpX =
      (tileableValueNoise(nx, ny, 10, 4111) - 0.5) * 0.065 +
      (tileableValueNoise((nx + 0.37) % 1, (ny + 0.61) % 1, 22, 4159) - 0.5) * 0.032;
    const warpY =
      (tileableValueNoise((nx + 0.31) % 1, (ny + 0.67) % 1, 10, 4219) - 0.5) * 0.065 +
      (tileableValueNoise((nx + 0.53) % 1, (ny + 0.19) % 1, 22, 4273) - 0.5) * 0.032;
    const wnx = ((nx + warpX) % 1 + 1) % 1;
    const wny = ((ny + warpY) % 1 + 1) % 1;

    const nPockets = tileableValueNoise(wnx, wny, 14, 4339);
    const nGrains = tileableValueNoise(wnx, wny, 32, 4447);
    const nCrisp = tileableValueNoise(wnx, wny, 68, 4591);
    const nMicroNoise = tileableValueNoise(wnx, wny, 120, 4649);
    return nPockets * 0.34 + nGrains * 0.32 + nCrisp * 0.22 + nMicroNoise * 0.12;
  }

  function evaluateFloorSlabPixel(px, py, size = TEXTURE_SPEC.floorSlabsSize) {
    const s = Math.max(60, Math.round(Number(size) || TEXTURE_SPEC.floorSlabsSize));
    const wx = ((Math.floor(Number(px) || 0) % s) + s) % s;
    const wy = ((Math.floor(Number(py) || 0) % s) + s) % s;
    const nx = wx / s;
    const ny = wy / s;
    const step = 1 / s;

    // Altura mineral fina y caótica con domain-warping toroidal (patrones pequeños, cero rayas de borde)
    const hCenter = sampleFloorMineralHeight(nx, ny);
    const hRight = sampleFloorMineralHeight((nx + step) % 1, ny);
    const hDown = sampleFloorMineralHeight(nx, (ny + step) % 1);
    const nChaoticBreak = tileableValueNoise((nx + 0.17) % 1, (ny + 0.41) % 1, 24, 4703);
    const nMicro = hash2D(wx, wy, 4813);

    // Iluminación rasante suave sobre el relieve menudo y caótico
    const slope = (hCenter - hRight) * 0.90 + (hCenter - hDown) * 0.90;
    let light = 0;
    let dark = 0;

    if (slope >= 0) light += Math.min(0.055, slope);
    else dark += Math.min(0.072, -slope);

    // Variación tonal menuda, suave y heterogénea por pequeños agregados minerales
    const baseDelta = (hCenter - 0.5) * 0.10 + (nChaoticBreak - 0.5) * 0.042 + (nMicro - 0.5) * 0.022;
    if (baseDelta >= 0) light += baseDelta;
    else dark += -baseDelta;

    // Micro-fisuras minerales cortas y muy tenues
    const crackField = tileableValueNoise(nx + (hCenter - 0.5) * 0.05, ny + (nChaoticBreak - 0.5) * 0.05, 16, 4909);
    const crackMask = tileableValueNoise((nx + 0.43) % 1, (ny + 0.19) % 1, 10, 5021);
    if (crackMask > 0.56) {
      const distVein = Math.abs(crackField - 0.5);
      if (distVein < 0.022) {
        const maskStrength = Math.min(1, (crackMask - 0.56) / 0.22);
        const edgeFade = 1 - distVein / 0.022;
        dark += 0.052 * edgeFade * edgeFade * maskStrength;
      }
    }

    const net = light - dark;
    if (net >= 0) {
      const a = Math.max(0, Math.min(0.09, net));
      return {
        r: 220,
        g: 232,
        b: 250,
        a: Math.round(a * 255),
        isMortar: false,
      };
    }
    const a = Math.max(0, Math.min(0.15, -net));
    return {
      r: 4,
      g: 7,
      b: 15,
      a: Math.round(a * 255),
      isMortar: false,
    };
  }

  function buildFloorSlabsCanvas() {
    const size = TEXTURE_SPEC.floorSlabsSize;
    const c = createOffscreenCanvas(size);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    if (typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function') {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const px = evaluateFloorSlabPixel(x, y, size);
          const idx = (y * size + x) * 4;
          data[idx] = px.r;
          data[idx + 1] = px.g;
          data[idx + 2] = px.b;
          data[idx + 3] = px.a;
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    // Fallback mínimo para mocks sin ImageData
    ctx.clearRect(0, 0, size, size);
    const rng = createSeededRng(4339);
    for (let i = 0; i < 180; i++) {
      const x = Math.floor(rng() * size);
      const y = Math.floor(rng() * size);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(218, 230, 250, 0.08)' : 'rgba(4, 7, 15, 0.12)';
      ctx.fillRect(x, y, 2, 2);
    }
    return c;
  }

  function createPatternSet(ctx) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;

    const waterBase = buildWaterBaseCanvas();
    const waterCaustics = buildWaterCausticsCanvas();
    const granite = buildGraniteCanvas();
    const stoneGrain = buildStoneGrainCanvas();
    const floorSlabs = buildFloorSlabsCanvas();

    if (!waterBase || !waterCaustics || !granite || !stoneGrain || !floorSlabs) {
      return null;
    }

    return {
      waterBase: ctx.createPattern(waterBase, 'repeat'),
      waterCaustics: ctx.createPattern(waterCaustics, 'repeat'),
      granite: ctx.createPattern(granite, 'repeat'),
      stoneGrain: ctx.createPattern(stoneGrain, 'repeat'),
      floorSlabs: ctx.createPattern(floorSlabs, 'repeat'),
    };
  }

  function setPatternWorldOffset(pattern, offsetX, offsetY) {
    if (!pattern || typeof pattern.setTransform !== 'function') return false;
    if (typeof DOMMatrix === 'function') {
      pattern.setTransform(new DOMMatrix().translate(offsetX, offsetY));
      return true;
    }
    if (typeof SVGMatrix === 'function') {
      const m = document.createElementNS('http://www.w3.org/2000/svg', 'svg').createSVGMatrix();
      pattern.setTransform(m.translate(offsetX, offsetY));
      return true;
    }
    return false;
  }

  function generateRubblePolygon(x, y, baseSize, shapeSeed = 0.5, isFragment = false) {
    const wx = Number(x) || 0;
    const wy = Number(y) || 0;
    const sz = Math.max(1.6, Number(baseSize) || 4);
    const sh = Number.isFinite(shapeSeed) ? shapeSeed : 0.5;
    const salt = Math.round(wx * 19 + wy * 37 + sh * 997);
    const vertexCount = isFragment ? (4 + (Math.floor(hash2D(wx, wy, salt + 3) * 2))) : (5 + (Math.floor(hash2D(wx, wy, salt + 5) * 2)));
    const baseAngle = hash2D(wx, wy, salt + 11) * Math.PI * 2;
    const stretch = isFragment ? (1.28 + hash2D(wx, wy, salt + 17) * 0.45) : (1.12 + hash2D(wx, wy, salt + 19) * 0.34);

    const vertices = [];
    for (let i = 0; i < vertexCount; i++) {
      const angJitter = (hash2D(i * 13, salt, 29) - 0.5) * (Math.PI * 0.55 / vertexCount);
      const theta = (i / vertexCount) * Math.PI * 2 + angJitter;
      const radMod = 0.56 + hash2D(i * 23, salt, 43) * 0.48;
      const lx = Math.cos(theta) * sz * 0.55 * stretch * radMod;
      const ly = Math.sin(theta) * sz * 0.55 * (1 / Math.max(0.85, stretch * 0.85)) * radMod;
      const ca = Math.cos(baseAngle);
      const sa = Math.sin(baseAngle);
      vertices.push({
        x: lx * ca - ly * sa,
        y: lx * sa + ly * ca,
      });
    }
    return { vertices, baseAngle, salt };
  }

  function drawTexturedRubbleFragment(ctx, stain, originX, originY) {
    if (!ctx || !stain) return;
    const sx = (Number(stain.x) || 0) - (Number(originX) || 0);
    const sy = (Number(stain.y) || 0) - (Number(originY) || 0);
    const isFrag = stain.type === 'brick-fragment';
    let sz = typeof stain.size === 'number' && Number.isFinite(stain.size) ? stain.size : 0.5;
    sz = isFrag ? (1.8 + sz * 4.2) : (2.6 + sz * 5.8);

    const sh = typeof stain.shape === 'number' && Number.isFinite(stain.shape) ? stain.shape : 0.5;
    if (stain.grayValue === undefined) {
      stain.grayValue = Math.round(104 + hash2D(stain.x, stain.y, 73) * 76);
    }
    const baseGray = Math.max(58, Math.min(220, Math.round(stain.grayValue)));
    const warmShift = Math.round((hash2D(stain.x, stain.y, 89) - 0.5) * 14);
    const poly = generateRubblePolygon(stain.x, stain.y, sz, sh, isFrag);
    const verts = poly.vertices;

    ctx.save();
    ctx.globalAlpha = isFrag ? 0.72 : 0.82;

    // 1) Sombra de apoyo sobre el suelo
    ctx.fillStyle = 'rgba(8, 10, 16, 0.38)';
    ctx.beginPath();
    ctx.moveTo(sx + verts[0].x + 0.9, sy + verts[0].y + 1.1);
    for (let i = 1; i < verts.length; i++) {
      ctx.lineTo(sx + verts[i].x + 0.9, sy + verts[i].y + 1.1);
    }
    ctx.closePath();
    ctx.fill();

    // 2) Cuerpo principal astillado de mampostería
    const rMain = Math.max(40, Math.min(242, baseGray + warmShift));
    const gMain = Math.max(40, Math.min(240, baseGray + Math.round(warmShift * 0.4)));
    const bMain = Math.max(40, Math.min(238, baseGray - warmShift - 4));
    ctx.fillStyle = `rgb(${rMain},${gMain},${bMain})`;
    ctx.beginPath();
    ctx.moveTo(sx + verts[0].x, sy + verts[0].y);
    for (let i = 1; i < verts.length; i++) {
      ctx.lineTo(sx + verts[i].x, sy + verts[i].y);
    }
    ctx.closePath();
    ctx.fill();

    // 3) Faceta iluminada superior-izquierda + borde de sombra inferior
    ctx.strokeStyle = 'rgba(236, 240, 246, 0.28)';
    ctx.lineWidth = Math.max(0.7, sz * 0.14);
    ctx.beginPath();
    ctx.moveTo(sx + verts[0].x, sy + verts[0].y);
    ctx.lineTo(sx + verts[1].x, sy + verts[1].y);
    if (verts.length > 2) {
      ctx.lineTo(sx + verts[2].x * 0.75, sy + verts[2].y * 0.75);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(18, 22, 28, 0.62)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(sx + verts[0].x, sy + verts[0].y);
    for (let i = 1; i < verts.length; i++) {
      ctx.lineTo(sx + verts[i].x, sy + verts[i].y);
    }
    ctx.closePath();
    ctx.stroke();

    // 4) Micro-fisura en piezas grandes y motas de polvo/mortero alrededor
    if (sz >= 4.4 && verts.length >= 4) {
      ctx.strokeStyle = 'rgba(18, 22, 28, 0.55)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(sx + verts[0].x * 0.55, sy + verts[0].y * 0.55);
      ctx.lineTo(sx + verts[2].x * 0.35, sy + verts[2].y * 0.35);
      ctx.stroke();
    }

    const grainOffsetA = (hash2D(stain.x, stain.y, 131) - 0.5) * sz * 1.1;
    const grainOffsetB = (hash2D(stain.x, stain.y, 137) - 0.5) * sz * 1.1;
    ctx.fillStyle = `rgba(${Math.min(240, rMain + 22)},${Math.min(240, gMain + 20)},${Math.min(240, bMain + 16)},0.42)`;
    ctx.fillRect(sx + grainOffsetA, sy + grainOffsetB, 1.3, 1.3);
    ctx.restore();
  }

  function generateViscousBlobProfile(x, y, radius, shapeSeed = 0.5, typeTag = 'violet') {
    const wx = Number(x) || 0;
    const wy = Number(y) || 0;
    const r = Math.max(1.2, Number(radius) || 4);
    const sh = Number.isFinite(shapeSeed) ? shapeSeed : 0.5;
    const tagSalt = typeTag === 'acid' ? 307 : (typeTag === 'orange' ? 509 : (typeTag.startsWith('corpse') ? 701 : 109));
    const salt = Math.round(wx * 13 + wy * 29 + sh * 1009) + tagSalt;
    const lobeCount = r >= 4.5 ? 9 : 7;
    const baseRot = hash2D(wx, wy, salt + 7) * Math.PI * 2;
    const stretch = 1.0 + hash2D(wx, wy, salt + 13) * 0.24;
    const p2 = hash2D(wx, wy, salt + 17) * Math.PI * 2;
    const p3 = hash2D(wx, wy, salt + 23) * Math.PI * 2;
    const p5 = hash2D(wx, wy, salt + 29) * Math.PI * 2;
    const pts = [];

    for (let i = 0; i < lobeCount; i++) {
      const theta = (i / lobeCount) * Math.PI * 2;
      const harmonic =
        Math.sin(theta * 2 + p2) * 0.16 +
        Math.cos(theta * 3 + p3) * 0.21 +
        Math.sin(theta * 5 + p5) * 0.11;
      const jitter = (hash2D(i * 19, salt, 31) - 0.5) * 0.34;
      const lobeWobble = Math.max(0.45, Math.min(1.42, 0.92 + harmonic + jitter));
      const lx = Math.cos(theta) * r * stretch * lobeWobble;
      const ly = Math.sin(theta) * r * (1 / Math.max(0.95, stretch)) * lobeWobble;
      const ca = Math.cos(baseRot);
      const sa = Math.sin(baseRot);
      pts.push({
        x: lx * ca - ly * sa,
        y: lx * sa + ly * ca,
      });
    }

    const satAng = baseRot + (hash2D(wx, wy, salt + 41) - 0.5) * 2.1;
    const poolAng = baseRot + hash2D(wx, wy, salt + 47) * Math.PI * 2;
    return {
      pts,
      angle: baseRot,
      poolAngle: poolAng,
      satelliteAngle: satAng,
      satelliteDist: r * (1.02 + hash2D(wx, wy, salt + 53) * 0.58),
      satelliteRadius: Math.max(0.7, r * (0.20 + hash2D(wx, wy, salt + 61) * 0.16)),
      hasSecondDrop: hash2D(wx, wy, salt + 67) > 0.42,
      secondDist: r * (1.15 + hash2D(wx, wy, salt + 71) * 0.65),
      secondRadius: Math.max(0.55, r * (0.14 + hash2D(wx, wy, salt + 79) * 0.12)),
    };
  }

  function _traceSmoothBlob(ctx, cx, cy, pts, scale = 1) {
    const n = pts.length;
    if (n < 3) return;
    const firstMidX = cx + ((pts[n - 1].x + pts[0].x) * 0.5) * scale;
    const firstMidY = cy + ((pts[n - 1].y + pts[0].y) * 0.5) * scale;
    ctx.beginPath();
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const mx = cx + ((pts[i].x + pts[next].x) * 0.5) * scale;
      const my = cy + ((pts[i].y + pts[next].y) * 0.5) * scale;
      ctx.quadraticCurveTo(cx + pts[i].x * scale, cy + pts[i].y * scale, mx, my);
    }
    ctx.closePath();
  }

  function resolveStainRadiusAndPalette(stain) {
    const t = stain.type || 'acid';
    let r;
    if (typeof stain.size === 'number' && Number.isFinite(stain.size)) {
      r = t === 'acid' ? stain.size * 0.85 : stain.size;
    } else if (stain.size === 'small') {
      r = 2.6;
    } else if (stain.size === 'large') {
      r = 5.4;
    } else if (stain.size === 'medium') {
      r = 3.8;
    } else {
      r = 3.6;
    }

    if (t === 'violet') {
      return {
        r: Math.max(1.8, r),
        fill: stain.color || '#2b0938',
        core: '#0e0118',
        sheen: 'rgba(218, 152, 255, 0.24)',
        defaultOp: 0.62,
      };
    }
    if (t === 'acid') {
      return {
        r: Math.max(1.3, r),
        fill: stain.color || '#8cff00',
        core: '#52b800',
        sheen: 'rgba(235, 255, 165, 0.34)',
        defaultOp: 0.28,
      };
    }
    if (t === 'orange') {
      return {
        r: Math.max(1.8, r),
        fill: stain.color || '#ff7700',
        core: '#942400',
        sheen: 'rgba(255, 214, 120, 0.28)',
        defaultOp: 0.52,
      };
    }
    if (t === 'corpse-green') {
      return {
        r: Math.max(1.8, r),
        fill: stain.color || '#22cc22',
        core: '#0b4d0b',
        sheen: 'rgba(182, 255, 118, 0.26)',
        defaultOp: 0.38,
      };
    }
    if (t === 'corpse-blue') {
      return {
        r: Math.max(1.8, r),
        fill: stain.color || '#1e90ff',
        core: '#072a70',
        sheen: 'rgba(176, 240, 255, 0.28)',
        defaultOp: 0.40,
      };
    }
    return {
      r: Math.max(1.6, r),
      fill: stain.color || '#ff0077',
      core: '#610032',
      sheen: 'rgba(255, 165, 220, 0.26)',
      defaultOp: 0.40,
    };
  }

  function drawViscousStainBlob(ctx, stain, originX, originY) {
    if (!ctx || !stain) return;
    const sx = (Number(stain.x) || 0) - (Number(originX) || 0);
    const sy = (Number(stain.y) || 0) - (Number(originY) || 0);
    const { r, fill, core, sheen, defaultOp } = resolveStainRadiusAndPalette(stain);
    const op = typeof stain.opacity === 'number' && Number.isFinite(stain.opacity) ? stain.opacity : defaultOp;
    const sh = typeof stain.shape === 'number' && Number.isFinite(stain.shape)
      ? stain.shape
      : hash2D(stain.x, stain.y, 199);

    const profile = generateViscousBlobProfile(stain.x, stain.y, r, sh, stain.type || 'acid');

    ctx.save();
    // 1) Cerco húmedo exterior translúcido que se funde con el suelo
    ctx.globalAlpha = Math.max(0.05, op * 0.34);
    ctx.fillStyle = fill;
    _traceSmoothBlob(ctx, sx, sy, profile.pts, 1.22);
    ctx.fill();

    // 2) Cuerpo viscoso irregular multi-lobulado
    ctx.globalAlpha = op;
    ctx.fillStyle = fill;
    _traceSmoothBlob(ctx, sx, sy, profile.pts, 1.0);
    ctx.fill();

    // 3) Bolsa excéntrica más espesa (desplazada para evitar apariencia de "ojo" simétrico)
    if (r >= 2.4) {
      ctx.globalAlpha = Math.min(0.55, op * 0.36);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(
        sx + Math.cos(profile.poolAngle) * r * 0.26,
        sy + Math.sin(profile.poolAngle) * r * 0.26,
        r * 0.44,
        r * 0.30,
        profile.poolAngle * 0.7,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // 4) Micro-gotas satélite desprendidas por salpicadura
    ctx.globalAlpha = op * 0.72;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(
      sx + Math.cos(profile.satelliteAngle) * profile.satelliteDist,
      sy + Math.sin(profile.satelliteAngle) * profile.satelliteDist,
      profile.satelliteRadius,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (profile.hasSecondDrop) {
      ctx.globalAlpha = op * 0.56;
      ctx.beginPath();
      ctx.arc(
        sx - Math.cos(profile.satelliteAngle + 0.65) * profile.secondDist,
        sy - Math.sin(profile.satelliteAngle + 0.65) * profile.secondDist,
        profile.secondRadius,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // 5) Brillo húmedo sutil de tensión superficial
    if (r >= 3.4) {
      ctx.globalAlpha = Math.min(0.32, op * 0.48);
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.ellipse(
        sx - r * 0.24,
        sy - r * 0.20,
        Math.max(0.65, r * 0.22),
        Math.max(0.4, r * 0.11),
        profile.angle * 0.35 - 0.5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  function resolveProjectileProfile(p) {
    const type = (p && p.weaponType) || 'rifle';
    const maxDist = (p && p.maxDistance > 0) ? p.maxDistance : 300;
    const dist = (p && p.distanceTraveled > 0) ? p.distanceTraveled : 0;

    let alpha = 1;
    if (type === 'machinegun' || type === 'minigun' || type === 'shotgun') {
      const fadeStart = maxDist * 0.7;
      if (dist > fadeStart) {
        const t = Math.min(1, (dist - fadeStart) / Math.max(1, maxDist - fadeStart));
        alpha = 1 - t * 0.75;
      }
    } else if (type === 'sniper') {
      const fadeStart = maxDist * 0.9;
      if (dist > fadeStart) {
        const t = Math.min(1, (dist - fadeStart) / Math.max(1, maxDist - fadeStart));
        alpha = 1 - t * 0.45;
      }
    }

    if (type === 'shotgun') {
      const rawVar = (p && typeof p.sizeVariation === 'number' && Number.isFinite(p.sizeVariation))
        ? p.sizeVariation
        : 0.5;
      const scale = 0.8 + 0.4 * Math.max(0, Math.min(1, rawVar));
      return {
        type: 'shotgun',
        alpha,
        scale,
        length: 6.2 * scale,
        width: 3.8 * scale,
        wakeLength: 9.5 * scale,
        wakeColor: 'rgba(255, 132, 20, 0.42)',
        auraColor: 'rgba(255, 204, 0, 0.28)',
        rimColor: '#7a3300',
        bodyColor: '#ffa812',
        bodyMid: '#ffd644',
        coreColor: '#fff9d6',
      };
    }

    if (type === 'machinegun') {
      return {
        type: 'machinegun',
        alpha,
        scale: 1,
        length: 9.6,
        width: 3.2,
        wakeLength: 15,
        wakeColor: 'rgba(255, 52, 52, 0.38)',
        auraColor: 'rgba(255, 64, 64, 0.22)',
        rimColor: '#5c0b0b',
        bodyColor: '#e62222',
        bodyMid: '#ff5252',
        coreColor: '#ffe0e0',
      };
    }

    if (type === 'sniper') {
      return {
        type: 'sniper',
        alpha,
        scale: 1,
        length: 21,
        width: 3.4,
        wakeLength: 32,
        wakeColor: 'rgba(0, 255, 115, 0.32)',
        auraColor: 'rgba(0, 255, 102, 0.22)',
        rimColor: '#005724',
        bodyColor: '#00e65c',
        bodyMid: '#5cff9d',
        coreColor: '#ebfff3',
      };
    }

    if (type === 'bazooka') {
      return {
        type: 'bazooka',
        alpha,
        scale: 1,
        length: 16,
        width: 6.2,
        wakeLength: 18,
        wakeColor: 'rgba(215, 0, 255, 0.46)',
        auraColor: 'rgba(255, 60, 255, 0.28)',
        rimColor: '#2e0d3d',
        bodyColor: '#692585',
        bodyMid: '#ff22ff',
        coreColor: '#ffd4ff',
      };
    }

    if (type === 'minigun') {
      const alt = Boolean(p && p.tintVariant === 1);
      return {
        type: 'minigun',
        alpha,
        scale: 1,
        alt,
        length: 9.2,
        width: 3.8,
        wakeLength: 13.5,
        wakeColor: alt ? 'rgba(40, 255, 255, 0.36)' : 'rgba(255, 45, 255, 0.36)',
        auraColor: alt ? 'rgba(51, 255, 255, 0.24)' : 'rgba(255, 51, 255, 0.24)',
        rimColor: alt ? '#00566b' : '#5e0066',
        bodyColor: alt ? '#00e5ff' : '#f024ff',
        bodyMid: alt ? '#7affff' : '#ff85ff',
        coreColor: alt ? '#e3ffff' : '#ffe3ff',
      };
    }

    // Rifle: bala metálica acero-latón con estela fría legible sobre cualquier tono del mapa
    return {
      type: 'rifle',
      alpha,
      scale: 1,
      length: 8.6,
      width: 3.1,
      wakeLength: 11.5,
      wakeColor: 'rgba(170, 205, 245, 0.34)',
      auraColor: 'rgba(150, 190, 235, 0.16)',
      rimColor: '#121822',
      bodyColor: '#48566b',
      bodyMid: '#b8c8dc',
      coreColor: '#f2c166',
    };
  }

  function drawTexturedProjectile(ctx, p, sx, sy, ang, nowMs) {
    if (!ctx || !p) return;
    const prof = resolveProjectileProfile(p);
    const t = Math.max(0, Number(nowMs) || 0);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    ctx.globalAlpha = prof.alpha;

    if (prof.type === 'bazooka') {
      const flicker = 0.85 + 0.3 * Math.sin(t * 0.055 + (Number(p.x) || 0) * 0.08 + (Number(p.y) || 0) * 0.08);
      const flameLen = 11.5 * flicker;

      // Halo energético del propulsor
      ctx.fillStyle = prof.auraColor;
      ctx.beginPath();
      ctx.ellipse(-6.5, 0, 8.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Llama exterior de plasma
      ctx.fillStyle = prof.wakeColor;
      ctx.beginPath();
      ctx.moveTo(-6.2, -2.5);
      ctx.lineTo(-6.2 - flameLen, 0);
      ctx.lineTo(-6.2, 2.5);
      ctx.closePath();
      ctx.fill();

      // Núcleo ardiente en tobera
      ctx.fillStyle = prof.coreColor;
      ctx.beginPath();
      ctx.moveTo(-6.0, -1.25);
      ctx.lineTo(-6.0 - flameLen * 0.56, 0);
      ctx.lineTo(-6.0, 1.25);
      ctx.closePath();
      ctx.fill();

      // Aletas estabilizadoras traseras
      ctx.fillStyle = prof.rimColor;
      ctx.beginPath();
      ctx.moveTo(-7.2, -2.2);
      ctx.lineTo(-8.8, -4.8);
      ctx.lineTo(-4.0, -2.2);
      ctx.lineTo(-4.0, 2.2);
      ctx.lineTo(-8.8, 4.8);
      ctx.lineTo(-7.2, 2.2);
      ctx.closePath();
      ctx.fill();

      // Fuselaje blindado del cohete
      ctx.fillStyle = prof.bodyColor;
      ctx.strokeStyle = prof.rimColor;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-7.0, -2.4);
      ctx.lineTo(2.4, -2.6);
      ctx.lineTo(8.2, 0);
      ctx.lineTo(2.4, 2.6);
      ctx.lineTo(-7.0, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Banda de presión e iluminado metálico superior
      ctx.fillStyle = 'rgba(255, 220, 255, 0.42)';
      ctx.fillRect(-5.8, -1.8, 7.6, 0.95);

      // Ojiva de plasma magenta
      ctx.fillStyle = prof.bodyMid;
      ctx.beginPath();
      ctx.moveTo(2.0, -2.4);
      ctx.lineTo(8.4, 0);
      ctx.lineTo(2.0, 2.4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = prof.coreColor;
      ctx.beginPath();
      ctx.moveTo(3.6, -1.0);
      ctx.lineTo(7.8, 0);
      ctx.lineTo(3.6, 1.0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      return;
    }

    if (prof.type === 'sniper') {
      // Estela ionizada larga
      ctx.fillStyle = prof.wakeColor;
      ctx.beginPath();
      ctx.moveTo(-prof.wakeLength, 0);
      ctx.lineTo(-4.5, -2.2);
      ctx.lineTo(4.0, -1.3);
      ctx.lineTo(4.0, 1.3);
      ctx.lineTo(-4.5, 2.2);
      ctx.closePath();
      ctx.fill();

      // Anillos de choque supersónicos (sabots)
      ctx.strokeStyle = 'rgba(185, 255, 215, 0.7)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-5.5, -2.6);
      ctx.lineTo(-4.0, 0);
      ctx.lineTo(-5.5, 2.6);
      ctx.moveTo(1.0, -2.2);
      ctx.lineTo(2.4, 0);
      ctx.lineTo(1.0, 2.2);
      ctx.stroke();

      // Aguja electromagnética esmeralda
      ctx.fillStyle = prof.bodyColor;
      ctx.strokeStyle = prof.rimColor;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-10.5, 0);
      ctx.lineTo(-4.0, -1.55);
      ctx.lineTo(10.5, 0);
      ctx.lineTo(-4.0, 1.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Filamento incandescente central
      ctx.fillStyle = prof.coreColor;
      ctx.beginPath();
      ctx.moveTo(-6.5, 0);
      ctx.lineTo(-1.0, -0.65);
      ctx.lineTo(9.8, 0);
      ctx.lineTo(-1.0, 0.65);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      return;
    }

    if (prof.type === 'shotgun') {
      const sc = prof.scale;
      // Halo cálido + estela corta
      ctx.fillStyle = prof.wakeColor;
      ctx.beginPath();
      ctx.moveTo(-prof.wakeLength, 0);
      ctx.lineTo(-1.2 * sc, -1.55 * sc);
      ctx.lineTo(1.5 * sc, 0);
      ctx.lineTo(-1.2 * sc, 1.55 * sc);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = prof.auraColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.6 * sc, 2.5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      // Perdigón hexagonal caliente
      ctx.fillStyle = prof.bodyColor;
      ctx.strokeStyle = prof.rimColor;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(-2.7 * sc, -1.0 * sc);
      ctx.lineTo(0.2 * sc, -1.85 * sc);
      ctx.lineTo(2.9 * sc, 0);
      ctx.lineTo(0.2 * sc, 1.85 * sc);
      ctx.lineTo(-2.7 * sc, 1.0 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Reflejo metálico candente
      ctx.fillStyle = prof.coreColor;
      ctx.beginPath();
      ctx.ellipse(0.6 * sc, -0.45 * sc, 1.2 * sc, 0.6 * sc, -0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return;
    }

    if (prof.type === 'minigun') {
      // Estela corta plasma alternada magenta/cian
      ctx.fillStyle = prof.wakeColor;
      ctx.beginPath();
      ctx.moveTo(-prof.wakeLength, 0);
      ctx.lineTo(-2.5, -1.65);
      ctx.lineTo(1.0, 0);
      ctx.lineTo(-2.5, 1.65);
      ctx.closePath();
      ctx.fill();

      // Proyectil energético biselado con muesca trasera
      ctx.fillStyle = prof.bodyColor;
      ctx.strokeStyle = prof.rimColor;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(-4.8, -1.55);
      ctx.lineTo(1.5, -1.75);
      ctx.lineTo(4.9, 0);
      ctx.lineTo(1.5, 1.75);
      ctx.lineTo(-4.8, 1.55);
      ctx.lineTo(-3.4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Núcleo brillante interior
      ctx.fillStyle = prof.coreColor;
      ctx.beginPath();
      ctx.moveTo(-2.0, -0.75);
      ctx.lineTo(3.8, 0);
      ctx.lineTo(-2.0, 0.75);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      return;
    }

    if (prof.type === 'machinegun') {
      // Estela trazadora carmesí
      ctx.fillStyle = prof.wakeColor;
      ctx.beginPath();
      ctx.moveTo(-prof.wakeLength, 0);
      ctx.lineTo(-2.8, -1.4);
      ctx.lineTo(1.2, 0);
      ctx.lineTo(-2.8, 1.4);
      ctx.closePath();
      ctx.fill();

      // Casquillo/cuerpo metálico ojival rojo
      ctx.fillStyle = prof.bodyColor;
      ctx.strokeStyle = prof.rimColor;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-4.8, -1.35);
      ctx.lineTo(1.4, -1.5);
      ctx.lineTo(5.0, 0);
      ctx.lineTo(1.4, 1.5);
      ctx.lineTo(-4.8, 1.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Punta trazadora incandescente
      ctx.fillStyle = prof.coreColor;
      ctx.beginPath();
      ctx.moveTo(0.2, -0.75);
      ctx.lineTo(4.2, 0);
      ctx.lineTo(0.2, 0.75);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      return;
    }

    // RIFLE (estela fría sutil + bala acero oscuro con filo metálico y punta de latón)
    ctx.fillStyle = prof.wakeColor;
    ctx.beginPath();
    ctx.moveTo(-prof.wakeLength, 0);
    ctx.lineTo(-2.5, -1.15);
    ctx.lineTo(-2.5, 1.15);
    ctx.closePath();
    ctx.fill();

    // Cuerpo de acero oscuro biselado
    ctx.fillStyle = prof.bodyColor;
    ctx.strokeStyle = prof.rimColor;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(-4.2, -1.35);
    ctx.lineTo(1.2, -1.45);
    ctx.lineTo(4.6, 0);
    ctx.lineTo(1.2, 1.45);
    ctx.lineTo(-4.2, 1.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brillo de acero en arista superior
    ctx.fillStyle = prof.bodyMid;
    ctx.fillRect(-3.4, -1.05, 4.2, 0.7);

    // Punta cónica de latón/cobre
    ctx.fillStyle = prof.coreColor;
    ctx.beginPath();
    ctx.moveTo(1.1, -1.1);
    ctx.lineTo(4.4, 0);
    ctx.lineTo(1.1, 1.1);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  const exported = {
    TEXTURE_SPEC,
    hash2D,
    tileableValueNoise,
    computeWaterWaveOffset,
    computeBrickCracks,
    evaluateFloorSlabPixel,
    buildFloorSlabsCanvas,
    generateRubblePolygon,
    drawTexturedRubbleFragment,
    generateViscousBlobProfile,
    drawViscousStainBlob,
    resolveProjectileProfile,
    drawTexturedProjectile,
    createPatternSet,
    setPatternWorldOffset,
  };

  root.TERRAIN_TEXTURES = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
