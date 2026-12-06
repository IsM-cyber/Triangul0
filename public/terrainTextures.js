// ========== TEXTURAS PROCEDURALES EN CANVAS PARA TRIANGUL0 ==========
// Genera mosaicos repetibles en offscreen canvas (sin archivos externos) para:
// - Zonas azules -> Agua con ondulaciones suaves por variación de tonos (sin líneas)
// - Bloques negros -> Granito oscuro cristalino biselado
// - Paredes / Ladrillos -> Mampostería con variación por pieza, mortero y grietas por daño

(function (root) {
  const TEXTURE_SPEC = Object.freeze({
    waterSize: 128,
    graniteSize: 128,
    stoneGrainSize: 64,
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
    const dmg = Math.max(0, Math.min(6, Math.floor(Number(damageLevel) || 0)));
    if (dmg <= 0 || w < 3 || h < 2) return [];

    const rng = createSeededRng((Math.round(seed * 9973) || 17) + dmg * 131);
    const crackCount = dmg >= 5 ? 4 : dmg >= 3 ? 3 : dmg >= 2 ? 2 : 1;
    const segments = [];

    for (let i = 0; i < crackCount; i++) {
      const alongX = w >= h;
      const startFrac = (i + 0.35 + rng() * 0.3) / crackCount;
      const x0 = alongX ? w * startFrac : w * (0.15 + rng() * 0.7);
      const y0 = alongX ? h * (rng() < 0.5 ? 0.08 : 0.92) : h * startFrac;
      const midX = Math.max(0.5, Math.min(w - 0.5, x0 + (rng() - 0.5) * w * 0.38));
      const midY = Math.max(
        0.5,
        Math.min(
          h - 0.5,
          y0 +
            (alongX
              ? (y0 < h * 0.5 ? 1 : -1) * h * (0.4 + rng() * 0.35)
              : (rng() - 0.5) * h * 0.38)
        )
      );
      const endX = Math.max(0.5, Math.min(w - 0.5, midX + (rng() - 0.5) * w * 0.32));
      const endY = Math.max(
        0.5,
        Math.min(
          h - 0.5,
          midY +
            (alongX
              ? (y0 < h * 0.5 ? 1 : -1) * h * 0.28
              : (rng() - 0.5) * h * 0.3)
        )
      );

      segments.push({ x0, y0, midX, midY, endX, endY });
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

  function createPatternSet(ctx) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;

    const waterBase = buildWaterBaseCanvas();
    const waterCaustics = buildWaterCausticsCanvas();
    const granite = buildGraniteCanvas();
    const stoneGrain = buildStoneGrainCanvas();

    if (!waterBase || !waterCaustics || !granite || !stoneGrain) {
      return null;
    }

    return {
      waterBase: ctx.createPattern(waterBase, 'repeat'),
      waterCaustics: ctx.createPattern(waterCaustics, 'repeat'),
      granite: ctx.createPattern(granite, 'repeat'),
      stoneGrain: ctx.createPattern(stoneGrain, 'repeat'),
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

  const exported = {
    TEXTURE_SPEC,
    hash2D,
    tileableValueNoise,
    computeWaterWaveOffset,
    computeBrickCracks,
    createPatternSet,
    setPatternWorldOffset,
  };

  root.TERRAIN_TEXTURES = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
