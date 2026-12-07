// ========== TEXTURAS PROCEDURALES DE BESTIAS EN CANVAS (TRIANGUL0) ==========
// Genera sprites y patrones procedurales en offscreen canvas (sin archivos externos):
// - Bestia Naranja (r=10): piel rugosa ámbar/carmín con úlceras oscuras
// - Bestia Fucsia (r=20): tejido nodular magenta con úlceras purulentas y pústulas
// - Bestia Verde (r=80) + Tentáculos Verdes: cuero verrugoso verde tóxico con úlceras y segmentos nodulares en sintonía
// - Bestia Violeta (núcleo r=40 + aureola 160): núcleo ulceroso violeta + patrón viscoso traslúcido toroidal para la aureola

(function (root) {
  const BEAST_SKIN_SPEC = Object.freeze({
    variantsPerType: 4,
    supportedTypes: ['orange', 'fuchsia', 'green', 'violet'],
    orange: Object.freeze({
      radius: 10,
      spread: 5,
      dpr: 3,
      rgb: '255,154,0',
      fallbackColor: '#ff9a00',
      ridgeFreqA: 2.3,
      ridgeFreqB: 4.8,
      poreFreq: 9.5,
      bumpStrength: 1.55,
      edgeRippleAmp: 0.32,
      ulcerCountMin: 3,
      ulcerCountMax: 4,
      ulcerMinR: 1.85,
      ulcerMaxR: 3.1,
      satelliteCount: 0,
      creviceRgb: [96, 28, 2],
      midRgb: [232, 112, 6],
      highlightRgb: [255, 198, 52],
      rimBounceRgb: [195, 76, 8],
      pitRgb: [58, 9, 3],
      oozeRgb: [152, 34, 8],
      weltRgb: [255, 76, 18],
      bruiseRgb: [132, 26, 8],
      specColorRgb: [255, 224, 148],
    }),
    fuchsia: Object.freeze({
      radius: 20,
      spread: 11,
      dpr: 2,
      rgb: '255,0,255',
      fallbackColor: '#ff00ff',
      ridgeFreqA: 3.1,
      ridgeFreqB: 6.4,
      poreFreq: 13.0,
      bumpStrength: 2.6,
      edgeRippleAmp: 0.45,
      ulcerCountMin: 5,
      ulcerCountMax: 7,
      ulcerMinR: 2.6,
      ulcerMaxR: 5.2,
      satelliteCount: 2,
      creviceRgb: [82, 4, 82],
      midRgb: [224, 22, 200],
      highlightRgb: [255, 142, 255],
      rimBounceRgb: [175, 18, 152],
      pitRgb: [40, 0, 52],
      oozeRgb: [118, 12, 92],
      weltRgb: [255, 44, 134],
      bruiseRgb: [110, 6, 88],
      specColorRgb: [255, 212, 252],
    }),
    green: Object.freeze({
      radius: 80,
      spread: 20,
      dpr: 2,
      rgb: '0,255,0',
      fallbackColor: '#00ff00',
      ridgeFreqA: 4.2,
      ridgeFreqB: 9.6,
      poreFreq: 21.0,
      bumpStrength: 4.8,
      edgeRippleAmp: 0.85,
      ulcerCountMin: 10,
      ulcerCountMax: 12,
      ulcerMinR: 5.0,
      ulcerMaxR: 14.2,
      satelliteCount: 5,
      creviceRgb: [4, 46, 10],
      midRgb: [24, 184, 30],
      highlightRgb: [122, 255, 78],
      rimBounceRgb: [18, 132, 24],
      pitRgb: [16, 30, 4],
      oozeRgb: [164, 232, 24],
      weltRgb: [88, 198, 26],
      bruiseRgb: [12, 68, 14],
      specColorRgb: [204, 255, 136],
    }),
    violet: Object.freeze({
      radius: 40,
      spread: 14,
      dpr: 2,
      rgb: '157,78,221',
      fallbackColor: '#5a189a',
      ridgeFreqA: 3.6,
      ridgeFreqB: 7.8,
      poreFreq: 16.5,
      bumpStrength: 3.5,
      edgeRippleAmp: 0.62,
      ulcerCountMin: 7,
      ulcerCountMax: 9,
      ulcerMinR: 3.4,
      ulcerMaxR: 8.2,
      satelliteCount: 4,
      creviceRgb: [24, 3, 46],
      midRgb: [108, 26, 174],
      highlightRgb: [198, 114, 252],
      rimBounceRgb: [152, 72, 224],
      pitRgb: [14, 0, 26],
      oozeRgb: [204, 72, 242],
      weltRgb: [168, 38, 186],
      bruiseRgb: [58, 6, 86],
      specColorRgb: [245, 208, 255],
    }),
  });

  const GREEN_TENTACLE_SKIN_SPEC = Object.freeze({
    variantsPerState: 4,
    slimeTileSize: 128,
    normal: Object.freeze({
      radius: 8,
      spread: 2,
      dpr: 3,
      rgb: '28,220,38',
      fallbackColor: '#22cc28',
      ridgeFreqA: 2.5,
      ridgeFreqB: 5.2,
      poreFreq: 10.5,
      bumpStrength: 1.45,
      edgeRippleAmp: 0.28,
      ulcerCountMin: 2,
      ulcerCountMax: 3,
      ulcerMinR: 1.45,
      ulcerMaxR: 2.4,
      satelliteCount: 1,
      creviceRgb: [6, 52, 12],
      midRgb: [26, 188, 32],
      highlightRgb: [130, 255, 82],
      rimBounceRgb: [22, 138, 28],
      pitRgb: [16, 32, 4],
      oozeRgb: [172, 238, 28],
      weltRgb: [92, 208, 28],
      bruiseRgb: [12, 74, 16],
      specColorRgb: [212, 255, 146],
    }),
    grabbing: Object.freeze({
      radius: 8,
      spread: 3,
      dpr: 3,
      rgb: '255,140,20',
      fallbackColor: '#ff9900',
      ridgeFreqA: 2.5,
      ridgeFreqB: 5.2,
      poreFreq: 10.5,
      bumpStrength: 1.5,
      edgeRippleAmp: 0.30,
      ulcerCountMin: 2,
      ulcerCountMax: 3,
      ulcerMinR: 1.5,
      ulcerMaxR: 2.5,
      satelliteCount: 1,
      creviceRgb: [78, 18, 2],
      midRgb: [224, 96, 10],
      highlightRgb: [255, 196, 62],
      rimBounceRgb: [195, 72, 12],
      pitRgb: [52, 6, 4],
      oozeRgb: [255, 138, 36],
      weltRgb: [255, 62, 18],
      bruiseRgb: [118, 22, 6],
      specColorRgb: [255, 228, 162],
    }),
  });

  function isSupportedTexturedBeast(type) {
    return type === 'orange' || type === 'fuchsia' || type === 'green' || type === 'violet';
  }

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
    let state = (seed | 0) || 4099;
    return function next() {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function valueNoise2D(x, y, salt) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = hash2D(x0, y0, salt);
    const b = hash2D(x0 + 1, y0, salt);
    const c = hash2D(x0, y0 + 1, salt);
    const d = hash2D(x0 + 1, y0 + 1, salt);

    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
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

    const ix0 = ((x0 % period) + period) % period;
    const iy0 = ((y0 % period) + period) % period;
    const ix1 = (ix0 + 1) % period;
    const iy1 = (iy0 + 1) % period;

    const a = hash2D(ix0, iy0, salt);
    const b = hash2D(ix1, iy0, salt);
    const c = hash2D(ix0, iy1, salt);
    const d = hash2D(ix1, iy1, salt);

    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
  }

  function getEnemyVariantIndex(enemy) {
    const count = BEAST_SKIN_SPEC.variantsPerType;
    if (!enemy) return 0;
    if (Number.isFinite(enemy.visualVariant)) {
      return ((Math.floor(enemy.visualVariant) % count) + count) % count;
    }
    const id = typeof enemy.id === 'string' ? enemy.id : '';
    if (id.length > 0) {
      let h = 2166136261;
      for (let i = 0; i < id.length; i++) {
        h ^= id.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0) % count;
    }
    const seedVal = Math.round((enemy.x || 0) * 13 + (enemy.y || 0) * 31);
    return ((seedVal % count) + count) % count;
  }

  function getSpecSeedOffset(type) {
    if (type === 'fuchsia') return 1700;
    if (type === 'green') return 3900;
    if (type === 'violet') return 6100;
    if (type === 'green_tentacle') return 8300;
    if (type === 'green_tentacle_grab') return 9500;
    return 500;
  }

  function resolveSkinSpec(type) {
    if (type === 'green_tentacle') return GREEN_TENTACLE_SKIN_SPEC.normal;
    if (type === 'green_tentacle_grab') return GREEN_TENTACLE_SKIN_SPEC.grabbing;
    return BEAST_SKIN_SPEC[type] || BEAST_SKIN_SPEC.orange;
  }

  function sampleRugoseSkinHeight(nx, ny, type, variantIndex) {
    const spec = resolveSkinSpec(type);
    const salt = getSpecSeedOffset(type) + (variantIndex | 0) * 97;

    // Ligera distorsión orgánica para evitar cuadrículas rectas en la piel
    const wx = (valueNoise2D(nx * 2.2 + 3.1, ny * 2.2 + 1.7, salt + 11) - 0.5) * 0.48;
    const wy = (valueNoise2D(nx * 2.2 + 7.4, ny * 2.2 + 5.3, salt + 23) - 0.5) * 0.48;
    const u = nx + wx;
    const v = ny + wy;

    // Pliegues abultados principales (ridge noise invertido: cresta redondeada + surco marcado)
    const rawA = valueNoise2D(u * spec.ridgeFreqA + 10.5, v * spec.ridgeFreqA + 4.2, salt + 37);
    const bulgeA = 1 - Math.abs(rawA * 2 - 1);
    const ridgeA = bulgeA * bulgeA;

    // Nódulos medianos rugosos
    const rawB = valueNoise2D(u * spec.ridgeFreqB + 2.8, v * spec.ridgeFreqB + 9.1, salt + 59);
    const bulgeB = 1 - Math.abs(rawB * 2 - 1);

    // Granulado / poros finos de epidermis
    const rawC = valueNoise2D(u * spec.poreFreq + 14.3, v * spec.poreFreq + 19.6, salt + 83);

    return Math.max(0, Math.min(1, ridgeA * 0.50 + bulgeB * 0.34 + rawC * 0.16));
  }

  function generateBeastUlcers(type, radius, variantIndex) {
    const spec = resolveSkinSpec(type);
    const r = Number.isFinite(radius) && radius > 0 ? radius : spec.radius;
    const variant = ((Math.floor(variantIndex) || 0) % BEAST_SKIN_SPEC.variantsPerType + BEAST_SKIN_SPEC.variantsPerType) % BEAST_SKIN_SPEC.variantsPerType;
    const rng = createSeededRng(getSpecSeedOffset(type) * 13 + variant * 1013 + 7919);

    const countSpan = Math.max(0, spec.ulcerCountMax - spec.ulcerCountMin);
    const targetCount = spec.ulcerCountMin + (countSpan > 0 ? Math.floor(rng() * (countSpan + 1)) : 0);
    const ulcers = [];

    // Colocar úlceras principales evitando superposición excesiva y manteniéndolas dentro del disco visible
    for (let i = 0; i < targetCount; i++) {
      let placed = null;
      for (let attempt = 0; attempt < 42; attempt++) {
        const sizeBias = Math.pow(rng(), 0.72);
        const ur = spec.ulcerMinR + (spec.ulcerMaxR - spec.ulcerMinR) * sizeBias;
        const maxCenterDist = Math.max(0.5, r * 0.78 - ur * 0.85);
        const dist = Math.sqrt(0.06 + rng() * 0.94) * maxCenterDist;
        const ang = (i / Math.max(1, targetCount)) * Math.PI * 2 + (rng() - 0.5) * 1.15;
        const ux = Math.cos(ang) * dist;
        const uy = Math.sin(ang) * dist;

        let overlaps = false;
        for (let j = 0; j < ulcers.length; j++) {
          const other = ulcers[j];
          const minGap = (ur + other.r) * 1.06;
          const dx = ux - other.x;
          const dy = uy - other.y;
          if (dx * dx + dy * dy < minGap * minGap) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) {
          placed = {
            x: ux,
            y: uy,
            r: ur,
            angle: rng() * Math.PI * 2,
            rxScale: 0.82 + rng() * 0.34,
            ryScale: 0.80 + rng() * 0.34,
            depth: 0.78 + rng() * 0.35,
            rimBoost: 0.34 + rng() * 0.24,
            ooze: 0.45 + rng() * 0.55,
            warpPhase: rng() * Math.PI * 2,
            isSatellite: false,
          };
          break;
        }
      }
      if (placed) ulcers.push(placed);
    }

    // Satélites / pústulas secundarias alrededor de úlceras grandes
    const satTarget = spec.satelliteCount || 0;
    const baseLen = ulcers.length;
    for (let s = 0; s < satTarget && baseLen > 0; s++) {
      const parent = ulcers[s % baseLen];
      for (let attempt = 0; attempt < 24; attempt++) {
        const sr = Math.max(1.1, parent.r * (0.30 + rng() * 0.18));
        const offsetDist = parent.r * 1.25 + sr * 0.85;
        const ang = rng() * Math.PI * 2;
        const sx = parent.x + Math.cos(ang) * offsetDist;
        const sy = parent.y + Math.sin(ang) * offsetDist;
        if (Math.hypot(sx, sy) + sr > r * 0.88) continue;

        let overlaps = false;
        for (let j = 0; j < ulcers.length; j++) {
          const o = ulcers[j];
          const dx = sx - o.x;
          const dy = sy - o.y;
          const minGap = (sr + o.r) * 0.92;
          if (dx * dx + dy * dy < minGap * minGap) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) {
          ulcers.push({
            x: sx,
            y: sy,
            r: sr,
            angle: rng() * Math.PI * 2,
            rxScale: 0.86 + rng() * 0.28,
            ryScale: 0.84 + rng() * 0.28,
            depth: 0.62 + rng() * 0.26,
            rimBoost: 0.30 + rng() * 0.20,
            ooze: 0.60 + rng() * 0.40,
            warpPhase: rng() * Math.PI * 2,
            isSatellite: true,
          });
          break;
        }
      }
    }

    return ulcers;
  }

  function evaluateUlcerField(lx, ly, ulcers) {
    let heightDelta = 0;
    let pitMask = 0;
    let rimMask = 0;
    let bruiseMask = 0;
    let oozeMask = 0;

    if (!Array.isArray(ulcers) || ulcers.length === 0) {
      return { heightDelta, pitMask, rimMask, bruiseMask, oozeMask };
    }

    for (let i = 0; i < ulcers.length; i++) {
      const ul = ulcers[i];
      const dx = lx - ul.x;
      const dy = ly - ul.y;
      const bound = ul.r * 2.05;
      if (Math.abs(dx) > bound || Math.abs(dy) > bound) continue;

      const cosA = Math.cos(ul.angle);
      const sinA = Math.sin(ul.angle);
      const rx = (dx * cosA + dy * sinA) / ul.rxScale;
      const ry = (-dx * sinA + dy * cosA) / ul.ryScale;
      const dist = Math.hypot(rx, ry);
      if (dist > bound) continue;

      // Borde lobulado orgánico: evita que la úlcera parezca un círculo perfecto
      const theta = Math.atan2(ry, rx);
      const edgeWarp =
        1 +
        Math.sin(theta * 3 + ul.warpPhase) * 0.13 +
        Math.cos(theta * 5 - ul.warpPhase * 1.3) * 0.07;
      const u = dist / (ul.r * edgeWarp);

      if (u < 1.75) {
        if (u > 0.65) {
          const haloT = Math.max(0, 1 - (u - 0.65) / 1.1);
          const halo = haloT * haloT * 0.72;
          if (halo > bruiseMask) bruiseMask = halo;
        }

        if (u >= 0.60 && u <= 1.24) {
          const rimCenter = 0.90;
          const rimWidth = 0.28;
          const rimNorm = (u - rimCenter) / rimWidth;
          const rimBell = Math.max(0, 1 - rimNorm * rimNorm);
          const rimSmooth = rimBell * rimBell;
          heightDelta += ul.rimBoost * rimSmooth;
          if (rimSmooth > rimMask) rimMask = rimSmooth;
        }

        if (u < 0.80) {
          const pitNorm = u / 0.80;
          const bowl = 1 - pitNorm * pitNorm;
          heightDelta -= ul.depth * bowl;
          const pit = Math.min(1, bowl * 1.25);
          if (pit > pitMask) pitMask = pit;

          if (u < 0.48) {
            const oNorm = u / 0.48;
            const ooze = (1 - oNorm * oNorm) * ul.ooze;
            if (ooze > oozeMask) oozeMask = ooze;
          }
        }
      }
    }

    return {
      heightDelta,
      pitMask: Math.max(0, Math.min(1, pitMask)),
      rimMask: Math.max(0, Math.min(1, rimMask)),
      bruiseMask: Math.max(0, Math.min(1, bruiseMask)),
      oozeMask: Math.max(0, Math.min(1, oozeMask)),
    };
  }

  function mixRgb(a, b, t) {
    const k = t < 0 ? 0 : t > 1 ? 1 : t;
    return [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k,
    ];
  }

  function renderBeastDiskPixels(type, variantIndex) {
    const spec = resolveSkinSpec(type);
    const r = spec.radius;
    const dpr = spec.dpr || 2;
    const pad = 2;
    const logicalSpan = (r + pad) * 2;
    const sizePx = Math.ceil(logicalSpan * dpr);
    const centerPx = sizePx * 0.5;
    const ulcers = generateBeastUlcers(type, r, variantIndex);

    const len = sizePx * sizePx;
    const heightBuf = new Float32Array(len);
    const pitBuf = new Float32Array(len);
    const rimBuf = new Float32Array(len);
    const bruiseBuf = new Float32Array(len);
    const oozeBuf = new Float32Array(len);
    const rimRadiusBuf = new Float32Array(len);

    const variantSalt = getSpecSeedOffset(type) + (variantIndex | 0) * 193;
    for (let py = 0; py < sizePx; py++) {
      const ly = (py + 0.5 - centerPx) / dpr;
      const ny = ly / r;
      for (let px = 0; px < sizePx; px++) {
        const lx = (px + 0.5 - centerPx) / dpr;
        const nx = lx / r;
        const idx = py * sizePx + px;
        const dSq = nx * nx + ny * ny;
        if (dSq > 1.25) continue;

        const ang = Math.atan2(ny, nx);
        const rimWarp =
          (valueNoise2D(Math.cos(ang) * 3.0 + 5.2, Math.sin(ang) * 3.0 + 8.1, variantSalt + 7) - 0.5) *
          spec.edgeRippleAmp;
        const effectiveR = r + rimWarp;
        rimRadiusBuf[idx] = effectiveR;

        const skinH = sampleRugoseSkinHeight(nx, ny, type, variantIndex);
        const ulc = evaluateUlcerField(lx, ly, ulcers);

        heightBuf[idx] = skinH * 0.55 + ulc.heightDelta;
        pitBuf[idx] = ulc.pitMask;
        rimBuf[idx] = ulc.rimMask;
        bruiseBuf[idx] = ulc.bruiseMask;
        oozeBuf[idx] = ulc.oozeMask;
      }
    }

    const lxDir = -0.55;
    const lyDir = -0.62;
    const lzDir = 0.56;
    const hx = -0.31;
    const hy = -0.35;
    const hz = 0.88;

    const rgba = new Uint8ClampedArray(len * 4);
    const aaBand = 1.0 / dpr;

    for (let py = 0; py < sizePx; py++) {
      const ly = (py + 0.5 - centerPx) / dpr;
      const ny = ly / r;
      for (let px = 0; px < sizePx; px++) {
        const lx = (px + 0.5 - centerPx) / dpr;
        const nx = lx / r;
        const idx = py * sizePx + px;
        const effectiveR = rimRadiusBuf[idx];
        if (!effectiveR) continue;

        const dist = Math.hypot(lx, ly);
        if (dist > effectiveR + aaBand) continue;

        const edgeAlpha = dist <= effectiveR - aaBand
          ? 1
          : Math.max(0, Math.min(1, (effectiveR + aaBand - dist) / (aaBand * 2)));
        if (edgeAlpha <= 0) continue;

        const dNorm = Math.min(0.999, dist / effectiveR);
        const nzBase = Math.sqrt(Math.max(0.04, 1 - dNorm * dNorm));

        const hL = px > 0 ? heightBuf[idx - 1] : heightBuf[idx];
        const hR = px + 1 < sizePx ? heightBuf[idx + 1] : heightBuf[idx];
        const hU = py > 0 ? heightBuf[idx - sizePx] : heightBuf[idx];
        const hD = py + 1 < sizePx ? heightBuf[idx + sizePx] : heightBuf[idx];

        const dHdx = (hR - hL) * 0.5 * dpr;
        const dHdy = (hD - hU) * 0.5 * dpr;

        const bnx = nx * 0.82 - dHdx * spec.bumpStrength;
        const bny = ny * 0.82 - dHdy * spec.bumpStrength;
        const bnz = nzBase;
        const nLen = Math.hypot(bnx, bny, bnz) || 1;
        const ux = bnx / nLen;
        const uy = bny / nLen;
        const uz = bnz / nLen;

        const diffuse = Math.max(0, ux * lxDir + uy * lyDir + uz * lzDir);
        const rimGlow = Math.pow(1 - nzBase, 2.2) * 0.42;
        const domeAO = 0.48 + 0.52 * Math.sqrt(nzBase);

        const skinRaw = Math.max(0, Math.min(1, heightBuf[idx] / 0.55));
        let col = skinRaw < 0.5
          ? mixRgb(spec.creviceRgb, spec.midRgb, skinRaw * 2)
          : mixRgb(spec.midRgb, spec.highlightRgb, (skinRaw - 0.5) * 2);

        const bruise = bruiseBuf[idx];
        if (bruise > 0.01) {
          col = mixRgb(col, spec.bruiseRgb, bruise * 0.58);
        }

        const rim = rimBuf[idx];
        if (rim > 0.01) {
          col = mixRgb(col, spec.weltRgb, rim * 0.72);
        }

        const pit = pitBuf[idx];
        if (pit > 0.01) {
          col = mixRgb(col, spec.pitRgb, Math.min(1, pit * 0.92));
          const ooze = oozeBuf[idx];
          if (ooze > 0.02) {
            col = mixRgb(col, spec.oozeRgb, ooze * 0.76);
          }
        }

        const lightFactor = domeAO * (0.42 + diffuse * 0.88) * (1 - pit * 0.28);
        col[0] = col[0] * lightFactor + spec.rimBounceRgb[0] * rimGlow;
        col[1] = col[1] * lightFactor + spec.rimBounceRgb[1] * rimGlow;
        col[2] = col[2] * lightFactor + spec.rimBounceRgb[2] * rimGlow;

        const specDot = Math.max(0, ux * hx + uy * hy + uz * hz);
        const wetBias = 0.28 + rim * 0.62 + oozeBuf[idx] * 0.70;
        const specAmt = Math.pow(specDot, 18) * wetBias * (1 - pit * 0.42 + oozeBuf[idx] * 0.45);
        col[0] += spec.specColorRgb[0] * specAmt;
        col[1] += spec.specColorRgb[1] * specAmt;
        col[2] += spec.specColorRgb[2] * specAmt;

        const outIdx = idx * 4;
        rgba[outIdx] = Math.max(0, Math.min(255, Math.round(col[0])));
        rgba[outIdx + 1] = Math.max(0, Math.min(255, Math.round(col[1])));
        rgba[outIdx + 2] = Math.max(0, Math.min(255, Math.round(col[2])));
        rgba[outIdx + 3] = Math.round(edgeAlpha * 255);
      }
    }

    return {
      sizePx,
      logicalSpan,
      dpr,
      ulcers,
      rgba,
    };
  }

  function defaultMakeCanvas(w, h) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const c = document.createElement('canvas');
    if (!c) return null;
    c.width = w;
    c.height = h;
    return c;
  }

  function buildBeastSpriteCanvas(type, variantIndex, createCanvasFn) {
    const spec = resolveSkinSpec(type);
    if (!spec) return null;
    const makeCanvas = typeof createCanvasFn === 'function' ? createCanvasFn : defaultMakeCanvas;

    const r = spec.radius;
    const spread = spec.spread;
    const dpr = spec.dpr || 2;
    const pad = spread + 2;
    const logicalSize = (r + pad) * 2;
    const cx = r + pad;
    const cy = r + pad;

    const off = makeCanvas(Math.ceil(logicalSize * dpr), Math.ceil(logicalSize * dpr));
    if (!off || typeof off.getContext !== 'function') return null;
    const octx = off.getContext('2d');
    if (!octx) return null;

    if (typeof octx.setTransform === 'function') {
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // 1) Resplandor exterior de la especie
    if (typeof octx.createRadialGradient === 'function') {
      const grad = octx.createRadialGradient(cx, cy, Math.max(0, r - 1), cx, cy, r + spread);
      grad.addColorStop(0, `rgba(${spec.rgb},0.28)`);
      grad.addColorStop(0.45, `rgba(${spec.rgb},0.08)`);
      grad.addColorStop(1, `rgba(${spec.rgb},0)`);
      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(cx, cy, r + spread, 0, Math.PI * 2);
      octx.fill();
    }

    // 2) Disco texturizado con rugosidad y úlceras en canvas auxiliar (no pisa el resplandor)
    const disk = renderBeastDiskPixels(type, variantIndex);
    const skinCanvas = makeCanvas(disk.sizePx, disk.sizePx);
    const skinCtx = skinCanvas && typeof skinCanvas.getContext === 'function' ? skinCanvas.getContext('2d') : null;

    if (
      skinCtx &&
      typeof skinCtx.createImageData === 'function' &&
      typeof skinCtx.putImageData === 'function' &&
      typeof octx.drawImage === 'function'
    ) {
      const img = skinCtx.createImageData(disk.sizePx, disk.sizePx);
      img.data.set(disk.rgba);
      skinCtx.putImageData(img, 0, 0);

      const halfSpan = disk.logicalSpan * 0.5;
      octx.drawImage(skinCanvas, cx - halfSpan, cy - halfSpan, disk.logicalSpan, disk.logicalSpan);
    } else {
      octx.fillStyle = spec.fallbackColor;
      octx.beginPath();
      octx.arc(cx, cy, r, 0, Math.PI * 2);
      octx.fill();
    }

    return {
      canvas: off,
      half: r + pad,
      radius: r,
      variant: ((Math.floor(variantIndex) || 0) % BEAST_SKIN_SPEC.variantsPerType + BEAST_SKIN_SPEC.variantsPerType) % BEAST_SKIN_SPEC.variantsPerType,
      ulcerCount: disk.ulcers.length,
    };
  }

  function buildGreenTentacleSegmentSprite(variantIndex, isGrabbing, createCanvasFn) {
    const key = isGrabbing ? 'green_tentacle_grab' : 'green_tentacle';
    return buildBeastSpriteCanvas(key, variantIndex, createCanvasFn);
  }

  // Evalúa un píxel toroidal [0..1]×[0..1] para el patrón viscoso transparente de la Bestia Violeta
  function evaluateVioletSlimePixel(nx, ny) {
    const twoPi = Math.PI * 2;
    const warpX =
      (tileableValueNoise(nx, ny, 3, 7103) - 0.5) * 0.28 +
      (tileableValueNoise((nx + 0.41) % 1, (ny + 0.17) % 1, 6, 7309) - 0.5) * 0.14;
    const warpY =
      (tileableValueNoise((nx + 0.23) % 1, (ny + 0.67) % 1, 3, 7523) - 0.5) * 0.28 +
      (tileableValueNoise((nx + 0.71) % 1, (ny + 0.37) % 1, 6, 7717) - 0.5) * 0.14;

    const wx = ((nx + warpX) % 1 + 1) % 1;
    const wy = ((ny + warpY) % 1 + 1) % 1;
    const u = wx * twoPi;
    const v = wy * twoPi;

    // Hebras mucosas elásticas toroidales sin líneas rígidas
    const strandA = 1 - Math.abs(Math.sin(u * 2 + v * 1 + (tileableValueNoise(wx, wy, 4, 7901) - 0.5) * 2.4));
    const strandB = 1 - Math.abs(Math.cos(u * 1 - v * 3 + (tileableValueNoise(wx, wy, 5, 8111) - 0.5) * 2.1));
    const ridge = Math.max(strandA * strandA, strandB * strandB * 0.88);
    const vacuole = tileableValueNoise(wx, wy, 8, 8353);
    const fine = tileableValueNoise(wx, wy, 14, 8597);

    // Transparencia obligatoria (alpha máx ~ 78/255 ≈ 30%) para ver suelo, bestias absorbidas y obstáculos
    if (ridge > 0.54) {
      const k = Math.min(1, (ridge - 0.54) / 0.46);
      const sk = k * k * (3 - 2 * k);
      const specGlint = vacuole > 0.72 && fine > 0.58 ? 0.28 : 0;
      return {
        r: Math.round(188 + (sk + specGlint) * 44),
        g: Math.round(98 + (sk + specGlint) * 76),
        b: Math.round(245 + (sk + specGlint) * 10),
        a: Math.round(14 + sk * 46 + specGlint * 28),
      };
    }

    if (vacuole < 0.34) {
      const k = (0.34 - vacuole) / 0.34;
      return {
        r: 42,
        g: 6,
        b: 84,
        a: Math.round(k * k * 34),
      };
    }

    return {
      r: 132,
      g: 46,
      b: 210,
      a: Math.round(Math.max(0, (fine - 0.45) * 26)),
    };
  }

  function buildVioletSlimeCanvas(createCanvasFn) {
    const size = GREEN_TENTACLE_SKIN_SPEC.slimeTileSize;
    const makeCanvas = typeof createCanvasFn === 'function' ? createCanvasFn : defaultMakeCanvas;
    const c = makeCanvas(size, size);
    if (!c || typeof c.getContext !== 'function') return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    if (typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function') {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      for (let y = 0; y < size; y++) {
        const ny = y / size;
        for (let x = 0; x < size; x++) {
          const nx = x / size;
          const px = evaluateVioletSlimePixel(nx, ny);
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

    ctx.fillStyle = 'rgba(157, 78, 221, 0.16)';
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  function createVioletSlimePattern(ctx, createCanvasFn) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;
    const slimeCanvas = buildVioletSlimeCanvas(createCanvasFn);
    if (!slimeCanvas) return null;
    return ctx.createPattern(slimeCanvas, 'repeat');
  }

  const exported = {
    BEAST_SKIN_SPEC,
    GREEN_TENTACLE_SKIN_SPEC,
    isSupportedTexturedBeast,
    hash2D,
    tileableValueNoise,
    valueNoise2D,
    getEnemyVariantIndex,
    sampleRugoseSkinHeight,
    generateBeastUlcers,
    evaluateUlcerField,
    renderBeastDiskPixels,
    buildBeastSpriteCanvas,
    buildGreenTentacleSegmentSprite,
    evaluateVioletSlimePixel,
    buildVioletSlimeCanvas,
    createVioletSlimePattern,
  };

  root.BEAST_TEXTURES = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
