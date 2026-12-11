// ========== TEXTURAS PROCEDURALES DE BESTIAS EN CANVAS (TRIANGUL0) ==========
// Genera sprites y patrones procedurales en offscreen canvas (sin archivos externos):
// - Bestia Naranja (r=10): piel rugosa ámbar/carmín con úlceras oscuras
// - Bestia Fucsia (r=20): tejido nodular magenta con úlceras purulentas y pústulas
// - Bestia Verde (r=80) + Tentáculos Verdes: cuero verrugoso verde tóxico con úlceras y segmentos nodulares en sintonía
// - Bestia Violeta (núcleo r=40 + aureola 160): núcleo ulceroso violeta + patrón viscoso traslúcido toroidal para la aureola
// - bestiAzul (núcleo r=24 + aureola 45) + Tentáculos Azules (145 px): núcleo ulceroso azul cobalto, aureola viscosa celeste y tentáculos nodulares en sintonía

(function (root) {
  const BEAST_SKIN_SPEC = Object.freeze({
    variantsPerType: 4,
    supportedTypes: ['orange', 'fuchsia', 'green', 'violet', 'blue'],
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
    blue: Object.freeze({
      radius: 24,
      spread: 11,
      dpr: 2,
      rgb: '30,108,255',
      fallbackColor: '#0c43b8',
      ridgeFreqA: 3.3,
      ridgeFreqB: 7.0,
      poreFreq: 14.5,
      bumpStrength: 2.85,
      edgeRippleAmp: 0.50,
      ulcerCountMin: 5,
      ulcerCountMax: 7,
      ulcerMinR: 2.7,
      ulcerMaxR: 5.8,
      satelliteCount: 3,
      creviceRgb: [4, 24, 88],
      midRgb: [14, 72, 194],
      highlightRgb: [64, 168, 255],
      rimBounceRgb: [72, 198, 255],
      pitRgb: [3, 14, 52],
      oozeRgb: [86, 232, 255],
      weltRgb: [46, 144, 255],
      bruiseRgb: [8, 36, 118],
      specColorRgb: [204, 244, 255],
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

  const BLUE_TENTACLE_SKIN_SPEC = Object.freeze({
    variantsPerState: 4,
    slimeTileSize: 128,
    normal: Object.freeze({
      radius: 8,
      spread: 2,
      dpr: 3,
      rgb: '0,191,255',
      fallbackColor: '#0099ff',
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
      creviceRgb: [4, 48, 148],
      midRgb: [0, 148, 245],
      highlightRgb: [96, 224, 255],
      rimBounceRgb: [120, 232, 255],
      pitRgb: [2, 24, 82],
      oozeRgb: [138, 244, 255],
      weltRgb: [36, 178, 255],
      bruiseRgb: [6, 62, 168],
      specColorRgb: [215, 250, 255],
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
    return type === 'orange' || type === 'fuchsia' || type === 'green' || type === 'violet' || type === 'blue';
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
    if (type === 'blue') return 11200;
    if (type === 'blue_tentacle') return 13400;
    if (type === 'blue_tentacle_grab') return 14600;
    return 500;
  }

  function resolveSkinSpec(type) {
    if (type === 'green_tentacle') return GREEN_TENTACLE_SKIN_SPEC.normal;
    if (type === 'green_tentacle_grab') return GREEN_TENTACLE_SKIN_SPEC.grabbing;
    if (type === 'blue_tentacle') return BLUE_TENTACLE_SKIN_SPEC.normal;
    if (type === 'blue_tentacle_grab') return BLUE_TENTACLE_SKIN_SPEC.grabbing;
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

  function buildBlueTentacleSegmentSprite(variantIndex, isGrabbing, createCanvasFn) {
    const key = isGrabbing ? 'blue_tentacle_grab' : 'blue_tentacle';
    return buildBeastSpriteCanvas(key, variantIndex, createCanvasFn);
  }

  const SLIME_PALETTE_VIOLET = Object.freeze({
    seedShift: 0,
    strandBaseR: 188,
    strandDeltaR: 44,
    strandBaseG: 98,
    strandDeltaG: 76,
    strandBaseB: 245,
    strandDeltaB: 10,
    pocketRgb: [42, 6, 84],
    ambientRgb: [132, 46, 210],
  });

  const SLIME_PALETTE_BLUE = Object.freeze({
    seedShift: 4100,
    strandBaseR: 110,
    strandDeltaR: 84,
    strandBaseG: 212,
    strandDeltaG: 40,
    strandBaseB: 250,
    strandDeltaB: 5,
    pocketRgb: [8, 66, 152],
    ambientRgb: [48, 178, 245],
  });

  // Evalúa un píxel toroidal [0..1]×[0..1] para el patrón viscoso transparente de aureola
  function evaluateSlimePixel(nx, ny, palette) {
    const pal = palette || SLIME_PALETTE_VIOLET;
    const shift = pal.seedShift || 0;
    const twoPi = Math.PI * 2;
    const warpX =
      (tileableValueNoise(nx, ny, 3, 7103 + shift) - 0.5) * 0.28 +
      (tileableValueNoise((nx + 0.41) % 1, (ny + 0.17) % 1, 6, 7309 + shift) - 0.5) * 0.14;
    const warpY =
      (tileableValueNoise((nx + 0.23) % 1, (ny + 0.67) % 1, 3, 7523 + shift) - 0.5) * 0.28 +
      (tileableValueNoise((nx + 0.71) % 1, (ny + 0.37) % 1, 6, 7717 + shift) - 0.5) * 0.14;

    const wx = ((nx + warpX) % 1 + 1) % 1;
    const wy = ((ny + warpY) % 1 + 1) % 1;
    const u = wx * twoPi;
    const v = wy * twoPi;

    // Hebras mucosas elásticas toroidales sin líneas rígidas
    const strandA = 1 - Math.abs(Math.sin(u * 2 + v * 1 + (tileableValueNoise(wx, wy, 4, 7901 + shift) - 0.5) * 2.4));
    const strandB = 1 - Math.abs(Math.cos(u * 1 - v * 3 + (tileableValueNoise(wx, wy, 5, 8111 + shift) - 0.5) * 2.1));
    const ridge = Math.max(strandA * strandA, strandB * strandB * 0.88);
    const vacuole = tileableValueNoise(wx, wy, 8, 8353 + shift);
    const fine = tileableValueNoise(wx, wy, 14, 8597 + shift);

    // Transparencia obligatoria (alpha máx ~ 88/255 ≈ 34%) para ver suelo, bestias absorbidas y obstáculos
    if (ridge > 0.54) {
      const k = Math.min(1, (ridge - 0.54) / 0.46);
      const sk = k * k * (3 - 2 * k);
      const specGlint = vacuole > 0.72 && fine > 0.58 ? 0.28 : 0;
      return {
        r: Math.round(pal.strandBaseR + (sk + specGlint) * pal.strandDeltaR),
        g: Math.round(pal.strandBaseG + (sk + specGlint) * pal.strandDeltaG),
        b: Math.round(pal.strandBaseB + (sk + specGlint) * pal.strandDeltaB),
        a: Math.round(14 + sk * 46 + specGlint * 28),
      };
    }

    if (vacuole < 0.34) {
      const k = (0.34 - vacuole) / 0.34;
      return {
        r: pal.pocketRgb[0],
        g: pal.pocketRgb[1],
        b: pal.pocketRgb[2],
        a: Math.round(k * k * 34),
      };
    }

    return {
      r: pal.ambientRgb[0],
      g: pal.ambientRgb[1],
      b: pal.ambientRgb[2],
      a: Math.round(Math.max(0, (fine - 0.45) * 26)),
    };
  }

  function evaluateVioletSlimePixel(nx, ny) {
    return evaluateSlimePixel(nx, ny, SLIME_PALETTE_VIOLET);
  }

  function evaluateBlueSlimePixel(nx, ny) {
    return evaluateSlimePixel(nx, ny, SLIME_PALETTE_BLUE);
  }

  function buildSlimeCanvasWithEvaluator(evalFn, fallbackFill, createCanvasFn) {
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
          const px = evalFn(nx, ny);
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

    ctx.fillStyle = fallbackFill;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  function buildVioletSlimeCanvas(createCanvasFn) {
    return buildSlimeCanvasWithEvaluator(evaluateVioletSlimePixel, 'rgba(157, 78, 221, 0.16)', createCanvasFn);
  }

  function buildBlueSlimeCanvas(createCanvasFn) {
    return buildSlimeCanvasWithEvaluator(evaluateBlueSlimePixel, 'rgba(56, 189, 255, 0.16)', createCanvasFn);
  }

  function createVioletSlimePattern(ctx, createCanvasFn) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;
    const slimeCanvas = buildVioletSlimeCanvas(createCanvasFn);
    if (!slimeCanvas) return null;
    return ctx.createPattern(slimeCanvas, 'repeat');
  }

  function createBlueSlimePattern(ctx, createCanvasFn) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;
    const slimeCanvas = buildBlueSlimeCanvas(createCanvasFn);
    if (!slimeCanvas) return null;
    return ctx.createPattern(slimeCanvas, 'repeat');
  }

  // ========== CADÁVERES COLAPSADOS TEXTURIZADOS (TODAS LAS ESPECIES) ==========
  const CORPSE_SKIN_SPEC = Object.freeze({
    variantsPerType: 4,
    supportedTypes: ['orange', 'fuchsia', 'green', 'violet', 'blue'],
    orange: Object.freeze({
      bodyRadius: 11,
      outerMembraneRadius: 15,
      spread: 5,
      dpr: 3,
      rgb: '255,120,16',
      fallbackColor: '#c84a06',
      foldFreq: 5,
      tearLength: 0.62,
      tearWidth: 0.28,
      visceraRgb: [255, 114, 24],
      innerBileRgb: [255, 212, 82],
      cavityRgb: [46, 8, 2],
      membraneRgb: [212, 72, 10],
      membraneAlpha: 0.48,
    }),
    fuchsia: Object.freeze({
      bodyRadius: 21,
      outerMembraneRadius: 27,
      spread: 8,
      dpr: 2,
      rgb: '235,0,175',
      fallbackColor: '#a80080',
      foldFreq: 6,
      tearLength: 0.66,
      tearWidth: 0.27,
      visceraRgb: [255, 58, 138],
      innerBileRgb: [255, 168, 92],
      cavityRgb: [36, 0, 34],
      membraneRgb: [195, 22, 138],
      membraneAlpha: 0.46,
    }),
    green: Object.freeze({
      bodyRadius: 80,
      outerMembraneRadius: 92,
      spread: 14,
      dpr: 2,
      rgb: '0,215,35',
      fallbackColor: '#127a18',
      foldFreq: 9,
      tearLength: 0.72,
      tearWidth: 0.27,
      visceraRgb: [148, 245, 36],
      innerBileRgb: [216, 255, 98],
      cavityRgb: [10, 24, 4],
      membraneRgb: [42, 188, 32],
      membraneAlpha: 0.42,
    }),
    violet: Object.freeze({
      bodyRadius: 41,
      outerMembraneRadius: 56,
      spread: 12,
      dpr: 2,
      rgb: '157,78,221',
      fallbackColor: '#48107a',
      foldFreq: 8,
      tearLength: 0.70,
      tearWidth: 0.27,
      visceraRgb: [214, 96, 255],
      innerBileRgb: [244, 182, 255],
      cavityRgb: [14, 0, 28],
      membraneRgb: [152, 68, 224],
      membraneAlpha: 0.44,
    }),
    blue: Object.freeze({
      bodyRadius: 26,
      outerMembraneRadius: 43,
      spread: 10,
      dpr: 2,
      rgb: '30,152,255',
      fallbackColor: '#0b3896',
      foldFreq: 7,
      tearLength: 0.68,
      tearWidth: 0.28,
      visceraRgb: [86, 228, 204],
      innerBileRgb: [176, 255, 96],
      cavityRgb: [3, 14, 52],
      membraneRgb: [86, 214, 255],
      membraneAlpha: 0.46,
    }),
  });

  function isSupportedTexturedCorpse(type) {
    return type === 'orange' || type === 'fuchsia' || type === 'green' || type === 'violet' || type === 'blue';
  }

  function resolveCorpseType(rawType) {
    if (rawType === 'fuxia') return 'fuchsia';
    return isSupportedTexturedCorpse(rawType) ? rawType : 'fuchsia';
  }

  function getCorpseVariantIndex(corpse) {
    const count = CORPSE_SKIN_SPEC.variantsPerType;
    if (!corpse) return 0;
    if (Number.isFinite(corpse.visualVariant)) {
      return ((Math.floor(corpse.visualVariant) % count) + count) % count;
    }
    return getEnemyVariantIndex(corpse);
  }

  function pointSegDist2D(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const apx = px - ax;
    const apy = py - ay;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq <= 1e-8) return Math.hypot(apx, apy);
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));
    return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
  }

  function renderBeastCorpsePixels(rawType, variantIndex) {
    const type = resolveCorpseType(rawType);
    const liveSpec = resolveSkinSpec(type);
    const cSpec = CORPSE_SKIN_SPEC[type] || CORPSE_SKIN_SPEC.fuchsia;
    const variant = ((Math.floor(variantIndex) || 0) % CORPSE_SKIN_SPEC.variantsPerType + CORPSE_SKIN_SPEC.variantsPerType) % CORPSE_SKIN_SPEC.variantsPerType;

    const bodyR = cSpec.bodyRadius;
    const memR = cSpec.outerMembraneRadius;
    const dpr = cSpec.dpr || 2;
    const pad = cSpec.spread + 3;
    const logicalSpan = (memR + pad) * 2;
    const sizePx = Math.ceil(logicalSpan * dpr);
    const centerPx = sizePx * 0.5;
    const len = sizePx * sizePx;

    const heightBuf = new Float32Array(len);
    const tearCavBuf = new Float32Array(len);
    const tearLipBuf = new Float32Array(len);
    const pitBuf = new Float32Array(len);
    const rimBuf = new Float32Array(len);
    const oozeBuf = new Float32Array(len);
    const bodyRadiusBuf = new Float32Array(len);
    const memRadiusBuf = new Float32Array(len);
    const foldBuf = new Float32Array(len);

    const ulcers = generateBeastUlcers(type, bodyR * 0.94, variant);
    const salt = getSpecSeedOffset(type) + 41000 + variant * 271;
    const tearSkew = (variant - 1.5) * 0.28;
    const armUpAng = 0.52 + (variant % 2 === 0 ? 0.14 : -0.08);
    const armDnAng = -0.58 + (variant % 2 === 1 ? -0.14 : 0.08);
    const mainLenN = Math.max(0.38, Math.min(0.76, cSpec.tearLength));
    const tearHalfN = Math.max(0.14, Math.min(0.26, cSpec.tearWidth * 0.72));
    const rotCos = Math.cos(tearSkew);
    const rotSin = Math.sin(tearSkew);

    for (let py = 0; py < sizePx; py++) {
      const ly = (py + 0.5 - centerPx) / dpr;
      for (let px = 0; px < sizePx; px++) {
        const lx = (px + 0.5 - centerPx) / dpr;
        const idx = py * sizePx + px;
        const dist = Math.hypot(lx, ly);
        if (dist > memR + pad) continue;

        const ang = Math.atan2(ly, lx);
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);

        // Silueta colapsada irregular con sesgo direccional hacia +X (dirección de reventón)
        const lobeLow = valueNoise2D(ca * 2.2 + 4.1, sa * 2.2 + 7.3, salt + 13) - 0.5;
        const lobeFine = valueNoise2D(ca * 4.6 + 9.4, sa * 4.6 + 2.8, salt + 29) - 0.5;
        const blowoutStretch = 1 + 0.14 * ca - 0.05 * (1 - ca * ca);
        const effBodyR = bodyR * Math.max(0.75, blowoutStretch + lobeLow * 0.25 + lobeFine * 0.10);

        // Faldón de membrana rota / bilis exterior alrededor del cadáver colapsado
        const strandWave =
          Math.sin(ang * (cSpec.foldFreq + 1) + variant * 1.4 + lobeLow * 2.6) * 0.13 +
          (valueNoise2D(ca * 4.1 + 1.9, sa * 4.1 + 6.7, salt + 47) - 0.5) * 0.30;
        const effMemR = Math.max(effBodyR + 1.5, memR * (1 + 0.16 * Math.max(0, ca) + strandWave));

        bodyRadiusBuf[idx] = effBodyR;
        memRadiusBuf[idx] = effMemR;

        if (dist > effMemR + 1.2) continue;

        const invR = 1 / Math.max(2, bodyR);
        const nx = lx * invR;
        const ny = ly * invR;
        const dNorm = effBodyR > 0 ? dist / effBodyR : 1;

        const wrinkleNoise = valueNoise2D(nx * 3.0 + 5.2, ny * 3.0 + 1.4, salt + 71);
        const pinch = Math.sin(ang * cSpec.foldFreq + wrinkleNoise * 3.2 + (1 - Math.min(1, dNorm)) * 2.0);
        foldBuf[idx] = pinch;

        // Perfil desinflado y hundido hacia el centro en lugar de domo tenso vivo
        const collapsedDome =
          dNorm < 1
            ? Math.sin(dNorm * Math.PI) * 0.24 - (1 - dNorm) * (1 - dNorm) * 0.32 + pinch * 0.085 * (1 - dNorm * 0.45)
            : -0.14;

        const skinH = sampleRugoseSkinHeight(nx, ny, type, variant);
        const ulc = evaluateUlcerField(lx, ly, ulcers);

        // Herida central orgánica ramificada en Y (con warp suave 2D normalizado, sin dientes de sierra)
        const tx = nx * rotCos + ny * rotSin;
        const ty = -nx * rotSin + ny * rotCos;
        const warpU = (valueNoise2D(tx * 2.3 + 4.1, ty * 2.3 + 8.7, salt + 109) - 0.5) * 0.24;
        const warpV = (valueNoise2D(tx * 2.6 + 11.3, ty * 2.6 + 2.9, salt + 131) - 0.5) * 0.24;
        const wx = tx + warpU;
        const wy = ty + warpV;

        const dStem = pointSegDist2D(wx, wy, -mainLenN * 0.62, 0.02, mainLenN * 0.28, -0.02);
        const dArmA = pointSegDist2D(
          wx,
          wy,
          mainLenN * 0.16,
          0.0,
          mainLenN * 0.16 + Math.cos(armUpAng) * mainLenN * 0.66,
          Math.sin(armUpAng) * mainLenN * 0.66
        );
        const dArmB = pointSegDist2D(
          wx,
          wy,
          mainLenN * 0.14,
          0.0,
          mainLenN * 0.14 + Math.cos(armDnAng) * mainLenN * 0.62,
          Math.sin(armDnAng) * mainLenN * 0.62
        );
        const rawWoundDist = Math.min(dStem, Math.min(dArmA * 1.12, dArmB * 1.12));
        const blowoutWiden = 1 + 0.22 * Math.max(-0.35, Math.min(0.9, wx));
        const woundMod = 0.88 + 0.26 * valueNoise2D(wx * 3.8 + 6.4, wy * 3.8 + 1.8, salt + 163);
        const tearU = rawWoundDist / Math.max(0.08, tearHalfN * blowoutWiden * woundMod);

        let tearH = 0;
        if (tearU < 0.96) {
          const bowl = 1 - (tearU / 0.96) * (tearU / 0.96);
          const smoothBowl = bowl * bowl * (3 - 2 * bowl);
          tearCavBuf[idx] = Math.min(1, smoothBowl * 1.18);
          tearH -= 0.36 * smoothBowl;
        }
        if (tearU >= 0.72 && tearU <= 1.52) {
          const lipNorm = (tearU - 1.06) / 0.40;
          const lipBell = Math.max(0, 1 - lipNorm * lipNorm);
          tearLipBuf[idx] = lipBell * lipBell;
          tearH += 0.15 * lipBell * lipBell;
        }

        // Atenuar altura de úlceras dentro de la cavidad reventada para fundirlas naturalmente
        const ulcDamp = Math.max(0.25, 1 - tearCavBuf[idx] * 0.75);
        heightBuf[idx] = collapsedDome + skinH * 0.36 + ulc.heightDelta * 0.68 * ulcDamp + tearH;
        pitBuf[idx] = ulc.pitMask * ulcDamp;
        rimBuf[idx] = ulc.rimMask * ulcDamp;
        oozeBuf[idx] = Math.max(ulc.oozeMask, tearCavBuf[idx] * 0.42);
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
    const corpseBump = Math.min(2.15, liveSpec.bumpStrength * 0.48);

    for (let py = 0; py < sizePx; py++) {
      const ly = (py + 0.5 - centerPx) / dpr;
      for (let px = 0; px < sizePx; px++) {
        const lx = (px + 0.5 - centerPx) / dpr;
        const idx = py * sizePx + px;
        const effBodyR = bodyRadiusBuf[idx];
        const effMemR = memRadiusBuf[idx];
        if (!effMemR) continue;

        const dist = Math.hypot(lx, ly);
        if (dist > effMemR + aaBand) continue;

        const outIdx = idx * 4;
        const vein = valueNoise2D(lx * 0.22 + 3.7, ly * 0.22 + 8.9, salt + 151);
        const strandMask = 0.45 + 0.55 * (1 - Math.abs(vein * 2 - 1));

        // Zona exterior del cadáver: faldón traslúcido de membrana reventada e icor
        if (dist > effBodyR) {
          const memSpan = Math.max(0.5, effMemR - effBodyR);
          const memT = Math.max(0, Math.min(1, (dist - effBodyR) / memSpan));
          const edgeFade = dist <= effMemR - aaBand
            ? 1
            : Math.max(0, Math.min(1, (effMemR + aaBand - dist) / (aaBand * 2)));
          const mCol = mixRgb(cSpec.membraneRgb, cSpec.visceraRgb, Math.max(0, (1 - memT) * 0.55));
          const alpha = edgeFade * Math.pow(1 - memT, 0.9) * strandMask * cSpec.membraneAlpha;

          rgba[outIdx] = Math.max(0, Math.min(255, Math.round(mCol[0])));
          rgba[outIdx + 1] = Math.max(0, Math.min(255, Math.round(mCol[1])));
          rgba[outIdx + 2] = Math.max(0, Math.min(255, Math.round(mCol[2])));
          rgba[outIdx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
          continue;
        }

        const rimFeatherStart = Math.max(0, effBodyR - Math.max(1.4, effBodyR * 0.08));
        const rimBlend = dist <= rimFeatherStart
          ? 1
          : Math.max(0, Math.min(1, (effBodyR - dist) / Math.max(0.6, effBodyR - rimFeatherStart)));

        const hL = px > 0 ? heightBuf[idx - 1] : heightBuf[idx];
        const hR = px + 1 < sizePx ? heightBuf[idx + 1] : heightBuf[idx];
        const hU = py > 0 ? heightBuf[idx - sizePx] : heightBuf[idx];
        const hD = py + 1 < sizePx ? heightBuf[idx + sizePx] : heightBuf[idx];

        const dHdx = (hR - hL) * 0.5 * dpr;
        const dHdy = (hD - hU) * 0.5 * dpr;

        const dNorm = Math.min(0.99, dist / Math.max(1, effBodyR));
        const bnx = (lx / effBodyR) * 0.34 - dHdx * corpseBump;
        const bny = (ly / effBodyR) * 0.34 - dHdy * corpseBump;
        const bnz = 0.72 + (1 - dNorm) * 0.32;
        const nLen = Math.hypot(bnx, bny, bnz) || 1;
        const ux = bnx / nLen;
        const uy = bny / nLen;
        const uz = bnz / nLen;

        const diffuse = Math.max(0, ux * lxDir + uy * lyDir + uz * lzDir);
        const foldVal = Math.max(0, Math.min(1, 0.5 + foldBuf[idx] * 0.45));
        const skinRaw = Math.max(0, Math.min(1, (heightBuf[idx] + 0.16) * 0.92));

        // Base apagada/necrotizada del cuero desinflado de la especie
        let col = skinRaw < 0.5
          ? mixRgb(liveSpec.creviceRgb, liveSpec.midRgb, skinRaw * 1.65)
          : mixRgb(liveSpec.midRgb, liveSpec.highlightRgb, (skinRaw - 0.5) * 1.15);
        col = mixRgb(col, liveSpec.bruiseRgb, 0.34 + (1 - foldVal) * 0.24);

        // Labio rasgado de la herida abierta
        const lip = tearLipBuf[idx];
        if (lip > 0.02) {
          col = mixRgb(col, liveSpec.weltRgb, lip * 0.68);
        }

        // Úlceras colapsadas
        const rim = rimBuf[idx];
        if (rim > 0.02) {
          col = mixRgb(col, liveSpec.weltRgb, rim * 0.55);
        }
        const pit = pitBuf[idx];
        if (pit > 0.02) {
          col = mixRgb(col, cSpec.cavityRgb, Math.min(1, pit * 0.92));
          const uOoze = oozeBuf[idx];
          if (uOoze > 0.02) {
            col = mixRgb(col, liveSpec.oozeRgb, uOoze * 0.68);
          }
        }

        // Cavidad central reventada exponiendo vísceras oscuras y bilis húmeda orgánica
        const cav = tearCavBuf[idx];
        if (cav > 0.02) {
          const viscPattern = valueNoise2D(lx * 0.34 + 7.1, ly * 0.34 + 2.9, salt + 193);
          const bileBlend = mixRgb(cSpec.visceraRgb, cSpec.innerBileRgb, Math.max(0, (viscPattern - 0.42) * 1.65));
          const innerCol = mixRgb(cSpec.cavityRgb, bileBlend, 0.22 + 0.48 * (1 - cav * 0.55));
          col = mixRgb(col, innerCol, Math.min(1, cav * 0.95));
        }

        const ao = (0.56 + 0.44 * (1 - dNorm * 0.55)) * (1 - pit * 0.34 - cav * 0.38);
        const light = ao * (0.46 + diffuse * 0.72);
        col[0] *= light;
        col[1] *= light;
        col[2] *= light;

        // Brillo húmedo localizado en bilis/úlceras (sin efecto metalizado)
        const specDot = Math.max(0, ux * hx + uy * hy + uz * hz);
        const wetness = 0.08 + lip * 0.20 + cav * 0.34 + oozeBuf[idx] * 0.32;
        const specAmt = Math.pow(specDot, 14) * wetness;
        col[0] += liveSpec.specColorRgb[0] * specAmt;
        col[1] += liveSpec.specColorRgb[1] * specAmt;
        col[2] += liveSpec.specColorRgb[2] * specAmt;

        // Transición suave entre borde del cadáver y el faldón de membrana traslúcida
        const outerMemAlpha = strandMask * cSpec.membraneAlpha;
        const finalAlpha = outerMemAlpha + (0.95 - outerMemAlpha) * rimBlend;
        rgba[outIdx] = Math.max(0, Math.min(255, Math.round(col[0])));
        rgba[outIdx + 1] = Math.max(0, Math.min(255, Math.round(col[1])));
        rgba[outIdx + 2] = Math.max(0, Math.min(255, Math.round(col[2])));
        rgba[outIdx + 3] = Math.round(finalAlpha * 255);
      }
    }

    return {
      sizePx,
      logicalSpan,
      dpr,
      ulcerCount: ulcers.length,
      bodyRadius: bodyR,
      outerRadius: memR,
      rgba,
    };
  }

  function buildBeastCorpseSpriteCanvas(rawType, variantIndex, createCanvasFn) {
    const type = resolveCorpseType(rawType);
    const cSpec = CORPSE_SKIN_SPEC[type] || CORPSE_SKIN_SPEC.fuchsia;
    const makeCanvas = typeof createCanvasFn === 'function' ? createCanvasFn : defaultMakeCanvas;

    const memR = cSpec.outerMembraneRadius;
    const spread = cSpec.spread;
    const dpr = cSpec.dpr || 2;
    const pad = spread + 3;
    const logicalSize = (memR + pad) * 2;
    const cx = memR + pad;
    const cy = memR + pad;

    const off = makeCanvas(Math.ceil(logicalSize * dpr), Math.ceil(logicalSize * dpr));
    if (!off || typeof off.getContext !== 'function') return null;
    const octx = off.getContext('2d');
    if (!octx) return null;

    if (typeof octx.setTransform === 'function') {
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // 1) Halo tóxico húmedo filtrándose alrededor del cadáver colapsado
    if (typeof octx.createRadialGradient === 'function') {
      const grad = octx.createRadialGradient(cx, cy, Math.max(1, cSpec.bodyRadius * 0.45), cx, cy, memR + spread);
      grad.addColorStop(0, `rgba(${cSpec.rgb},0.22)`);
      grad.addColorStop(0.55, `rgba(${cSpec.rgb},0.08)`);
      grad.addColorStop(1, `rgba(${cSpec.rgb},0)`);
      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(cx, cy, memR + spread, 0, Math.PI * 2);
      octx.fill();
    }

    // 2) Cadáver colapsado procedural con pliegues desinflados, fisura reventada y úlceras rotas
    const corpsePix = renderBeastCorpsePixels(type, variantIndex);
    const skinCanvas = makeCanvas(corpsePix.sizePx, corpsePix.sizePx);
    const skinCtx = skinCanvas && typeof skinCanvas.getContext === 'function' ? skinCanvas.getContext('2d') : null;

    if (
      skinCtx &&
      typeof skinCtx.createImageData === 'function' &&
      typeof skinCtx.putImageData === 'function' &&
      typeof octx.drawImage === 'function'
    ) {
      const img = skinCtx.createImageData(corpsePix.sizePx, corpsePix.sizePx);
      img.data.set(corpsePix.rgba);
      skinCtx.putImageData(img, 0, 0);

      const halfSpan = corpsePix.logicalSpan * 0.5;
      octx.drawImage(skinCanvas, cx - halfSpan, cy - halfSpan, corpsePix.logicalSpan, corpsePix.logicalSpan);
    } else {
      octx.fillStyle = cSpec.fallbackColor;
      octx.beginPath();
      octx.arc(cx, cy, cSpec.bodyRadius, 0, Math.PI * 2);
      octx.fill();
    }

    return {
      canvas: off,
      half: memR + pad,
      radius: cSpec.bodyRadius,
      outerRadius: memR,
      variant: ((Math.floor(variantIndex) || 0) % CORPSE_SKIN_SPEC.variantsPerType + CORPSE_SKIN_SPEC.variantsPerType) % CORPSE_SKIN_SPEC.variantsPerType,
      ulcerCount: corpsePix.ulcerCount,
    };
  }

  const exported = {
    BEAST_SKIN_SPEC,
    CORPSE_SKIN_SPEC,
    GREEN_TENTACLE_SKIN_SPEC,
    BLUE_TENTACLE_SKIN_SPEC,
    isSupportedTexturedBeast,
    isSupportedTexturedCorpse,
    hash2D,
    tileableValueNoise,
    valueNoise2D,
    getEnemyVariantIndex,
    getCorpseVariantIndex,
    sampleRugoseSkinHeight,
    generateBeastUlcers,
    evaluateUlcerField,
    renderBeastDiskPixels,
    renderBeastCorpsePixels,
    buildBeastSpriteCanvas,
    buildBeastCorpseSpriteCanvas,
    buildGreenTentacleSegmentSprite,
    buildBlueTentacleSegmentSprite,
    evaluateVioletSlimePixel,
    evaluateBlueSlimePixel,
    buildVioletSlimeCanvas,
    buildBlueSlimeCanvas,
    createVioletSlimePattern,
    createBlueSlimePattern,
  };

  root.BEAST_TEXTURES = exported;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
