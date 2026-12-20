// ========== TEXTURAS PROCEDURALES DEL GUSANO DE ARENA Y FILAMENTOS (TRIANGUL0) ==========
// Genera sprites y patrones procedurales en offscreen canvas (sin archivos externos, cero colores planos ni líneas sólidas):
// - Placas quitinosas acorazadas con relieve per-pixel, estrías minerales, poros, cicatrices y polvo desértico
// - Tejido interno / encías ulceradas con vetas oscuras y humedad orgánica
// - Mandíbulas pétalo irregulares con quitina erosionada exterior y carne interior estriada
// - Colmillos de hueso/marfil poroso con grietas longitudinales y manchas ocre
// - Partículas/arena abrasiva para fosa, crestas y ondas de impacto
// - Textura moteada para filamentos diminutos (tamaño relámpago)

(function (root) {
    'use strict';

    function hash2(x, y, seed) {
        const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
        return n - Math.floor(n);
    }

    function valueNoise(x, y, seed) {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const fx = x - ix;
        const fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx);
        const uy = fy * fy * (3 - 2 * fy);
        const a = hash2(ix, iy, seed);
        const b = hash2(ix + 1, iy, seed);
        const c = hash2(ix, iy + 1, seed);
        const d = hash2(ix + 1, iy + 1, seed);
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    }

    function fbm(x, y, seed, octaves) {
        let val = 0;
        let amp = 0.5;
        let freq = 1;
        const count = octaves || 4;
        for (let i = 0; i < count; i++) {
            val += valueNoise(x * freq, y * freq, seed + i * 19.3) * amp;
            freq *= 2.04;
            amp *= 0.5;
        }
        return val;
    }

    function clampByte(v) {
        return v < 0 ? 0 : (v > 255 ? 255 : v | 0);
    }

    function makeCanvas(w, h) {
        if (typeof document === 'undefined') return null;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function buildChitinSegmentSprite(variant) {
        const size = 148;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        const rx = size * 0.34; // anterior-posterior ring thickness
        const ry = size * 0.455; // full armor ring width
        const seed = 11.4 + variant * 37.9;
        const darkTone = variant % 2 === 1;

        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const dx = px - half;
                const dy = py - half;
                const nx = dx / rx;
                const ny = dy / ry;

                // Irregular weathered rock/chitin contour instead of crisp geometric ellipse
                const ang = Math.atan2(ny, nx);
                const rimWarp =
                    (fbm(Math.cos(ang) * 2.8 + 4, Math.sin(ang) * 2.8 + 4, seed + 5.1, 3) - 0.5) * 0.14 +
                    Math.sin(ang * 9 + seed) * 0.024 +
                    Math.cos(ang * 15 - seed * 0.7) * 0.015;
                const dist = Math.hypot(nx, ny);
                const edgeR = 1 + rimWarp;
                if (dist > edgeR) continue;

                // Normalized height on curved cylindrical chitin armor plate
                const hCore = Math.max(0, 1 - (dist / edgeR) * (dist / edgeR));
                const nMacro = fbm(px * 0.065, py * 0.065, seed, 4);
                const nStriation = fbm(px * 0.16, py * 0.055, seed + 13.7, 3);
                const nFine = fbm(px * 0.38, py * 0.38, seed + 29.3, 2);
                const poreMask = valueNoise(px * 0.24, py * 0.24, seed + 51.2);
                const porePit = poreMask < 0.23 ? (0.23 - poreMask) / 0.23 : 0;

                // Transverse chitin scale ridges wrapping around the body circumference
                const ridgeWave = Math.sin(ny * 10.5 + nMacro * 3.8 + nx * 2.1);
                const scarLine = Math.abs(Math.sin(px * 0.09 + py * 0.045 + nMacro * 4.5 + variant * 2.1));
                const scar = scarLine < 0.045 ? (1 - scarLine / 0.045) * 0.65 : 0;

                // Directional lighting from upper-front dorsal angle
                const lightY = -ny * 0.62;
                const lightX = nx * 0.28;
                const bump =
                    nMacro * 0.42 +
                    nStriation * 0.26 +
                    nFine * 0.14 +
                    ridgeWave * 0.11 -
                    porePit * 0.46 -
                    scar * 0.38;
                const shade = Math.max(0.06, Math.min(1.22, 0.36 + hCore * 0.56 + lightY * 0.44 + lightX * 0.18 + (bump - 0.34) * 0.95));

                // Frosted pale teal/aqua mineral silt settling inside crevices & dorsal crest
                const sandDust = Math.max(0, Math.min(1, (porePit * 0.65 + (nFine > 0.68 ? 0.35 : 0)) * (ny < 0.2 ? 1 : 0.45)));

                // Base weathered blue-green carapace palette (abyssal teal crevices -> verdigris ridges -> pale aqua mineral crest)
                let r = darkTone ? 28 : 38;
                let g = darkTone ? 88 : 112;
                let b = darkTone ? 94 : 116;

                // Mottled sea-emerald / cyan-patina mineral variation so plates never look uniform
                const patina = Math.max(0, nMacro - 0.52) * 1.85;
                r = r * shade + patina * 18 + sandDust * 28;
                g = g * shade + patina * 46 + sandDust * 56;
                b = b * shade + patina * 42 + sandDust * 52;

                // Pale sea-mineral rim glint on exposed dorsal ridges
                if (ny < -0.3 && hCore > 0.18 && nStriation > 0.56) {
                    const glint = (nStriation - 0.56) * 1.65 * (-ny - 0.2);
                    r += glint * 48;
                    g += glint * 92;
                    b += glint * 88;
                }

                // Soft feathered darkening at the very edge (organic ambient occlusion)
                const rimAO = Math.min(1, (edgeR - dist) / 0.14);
                const alpha = Math.min(1, (edgeR - dist) / 0.055);
                r *= 0.24 + rimAO * 0.76;
                g *= 0.28 + rimAO * 0.72;
                b *= 0.3 + rimAO * 0.7;

                // Slight inter-plate crevice groove near rear edge
                if (nx < -0.58) {
                    const groove = Math.max(0, (nx + 0.58) / -0.42);
                    r *= 1 - groove * 0.68;
                    g *= 1 - groove * 0.62;
                    b *= 1 - groove * 0.58;
                }

                const idx = (py * size + px) * 4;
                data[idx] = clampByte(r);
                data[idx + 1] = clampByte(g);
                data[idx + 2] = clampByte(b);
                data[idx + 3] = clampByte(alpha * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildMandibleSprite(variant) {
        const w = 136;
        const h = 156;
        const canvas = makeCanvas(w, h);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(w, h);
        const data = img.data;
        const seed = 73.2 + variant * 29.7;

        for (let py = 0; py < h; py++) {
            for (let px = 0; px < w; px++) {
                // Normalized mandible coordinates: u in [0, 1] from hinge to tip, v in [-1, 1] across flap width
                const u = (px - 18) / (w - 30);
                const v = (py - h * 0.5) / (h * 0.42);
                if (u < -0.14 || u > 1.05 || Math.abs(v) > 1.08) continue;

                // Sculpted tri-lobe petal envelope with organic serrated edge and rounded base
                const taper = Math.sin(Math.max(0, Math.min(1, (u + 0.14) / 1.14)) * Math.PI * 0.92);
                const edgeNoise = (fbm(px * 0.085, py * 0.085, seed, 3) - 0.5) * 0.24;
                const halfWidth = Math.max(0, taper * 0.98 + edgeNoise * 0.52);
                const absV = Math.abs(v);
                const baseCurve = -0.1 + absV * absV * 0.24;
                if (absV > halfWidth || u < baseCurve) continue;

                const nMacro = fbm(px * 0.075, py * 0.075, seed + 3.4, 4);
                const nVein = fbm(px * 0.22, py * 0.09, seed + 17.8, 3);
                const nGrit = valueNoise(px * 0.42, py * 0.42, seed + 41.6);

                const edgeDist = Math.min(halfWidth - absV, u - baseCurve);
                const alpha = Math.min(1, edgeDist / 0.1);

                // Smooth organic transition between rough teal carapace and wet bruised pelagic inner membrane
                const edgeFrac = absV / Math.max(0.08, halfWidth);
                const armorSignal = Math.max(
                    (edgeFrac - 0.52 + (nMacro - 0.5) * 0.28) / 0.22,
                    (u - 0.62 + (nMacro - 0.5) * 0.24) / 0.24
                );
                const armorMix = Math.max(0, Math.min(1, armorSignal));

                const armorShade = 0.34 + (1 - edgeFrac) * 0.42 + (nMacro - 0.45) * 0.85 + (nGrit - 0.5) * 0.28;
                const patina = Math.max(0, nMacro - 0.52) * 1.45;
                const ar = 34 * armorShade + patina * 14;
                const ag = 104 * armorShade + patina * 40;
                const ab = 108 * armorShade + patina * 36;

                // Wet dark blue-green/teal inner flesh fold with deep abyssal veins
                const veinLine = Math.abs(Math.sin(px * 0.14 + nVein * 4.5));
                const veinDark = veinLine < 0.09 ? (1 - veinLine / 0.09) * 0.55 : 0;
                const wetness = nVein > 0.62 && nGrit > 0.56 ? (nVein - 0.62) * 1.95 : 0;
                const fleshShade = 0.42 + nMacro * 0.65 - veinDark;
                const fr = 16 * fleshShade + wetness * 36;
                const fg = 74 * fleshShade + wetness * 72;
                const fb = 84 * fleshShade + wetness * 78;

                let r = fr * (1 - armorMix) + ar * armorMix;
                let g = fg * (1 - armorMix) + ag * armorMix;
                let b = fb * (1 - armorMix) + ab * armorMix;

                // Soft organic crease darkening along the flesh-to-chitin seam
                const seamAO = Math.exp(-Math.pow((armorMix - 0.5) / 0.18, 2)) * 0.48;
                r *= 1 - seamAO * 1.05;
                g *= 1 - seamAO;
                b *= 1 - seamAO * 0.96;

                // Soft feathered darkening toward the base entering the gullet
                const baseAO = Math.min(1, (u - baseCurve + 0.04) / 0.34);
                r *= 0.2 + baseAO * 0.8;
                g *= 0.24 + baseAO * 0.76;
                b *= 0.28 + baseAO * 0.72;

                const idx = (py * w + px) * 4;
                data[idx] = clampByte(r);
                data[idx + 1] = clampByte(g);
                data[idx + 2] = clampByte(b);
                data[idx + 3] = clampByte(alpha * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildTilePattern(size, seed, paletteFn) {
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        const data = img.data;
        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const a = (px / size) * Math.PI * 2;
                const b = (py / size) * Math.PI * 2;
                const n1 = fbm(Math.cos(a) * 1.9 + 5, Math.sin(a) * 1.9 + Math.cos(b) * 1.9 + 5, seed, 3);
                const n2 = valueNoise(px * 0.33, py * 0.33, seed + 23.1);
                const col = paletteFn(n1, n2, px, py);
                const idx = (py * size + px) * 4;
                data[idx] = clampByte(col[0]);
                data[idx + 1] = clampByte(col[1]);
                data[idx + 2] = clampByte(col[2]);
                data[idx + 3] = clampByte(col[3]);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildSiltRingSprite() {
        const size = 180;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        const seed = 91.5;

        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const dx = px - half;
                const dy = py - half;
                const dist = Math.hypot(dx, dy) / half;
                if (dist > 1) continue;
                const ang = Math.atan2(dy, dx);
                // Turbulent churned blue-green abyssal silt ring radiating around sinkhole mouth
                const n1 = fbm(px * 0.09, py * 0.09, seed, 4);
                const n2 = fbm(Math.cos(ang) * 4 + 3, Math.sin(ang) * 4 + dist * 6, seed + 17.2, 3);
                const grit = valueNoise(px * 0.45, py * 0.45, seed + 43.8);
                const ringBand = Math.exp(-Math.pow((dist - 0.68) / 0.21, 2));
                const abyss = Math.max(0, 1 - dist / 0.62);

                const clodAlpha = ringBand * (0.35 + n1 * 0.72 + (grit > 0.66 ? 0.35 : 0)) * (0.65 + n2 * 0.5);
                const pitAlpha = Math.pow(abyss, 1.45) * 0.96;

                let r, g, b, a;
                if (pitAlpha > clodAlpha * 0.75) {
                    const dust = (n1 - 0.45) * 26;
                    r = Math.max(2, 4 + dust * 0.65);
                    g = Math.max(3, 12 + dust * 1.1);
                    b = Math.max(5, 16 + dust * 1.2);
                    a = Math.min(1, pitAlpha + clodAlpha * 0.25);
                } else {
                    const lit = 0.5 + n1 * 0.78 + (grit - 0.5) * 0.44;
                    r = 46 * lit;
                    g = 128 * lit;
                    b = 132 * lit;
                    a = Math.min(0.84, clodAlpha * 0.88);
                }

                // Soft feathered outer dissolve so zero hard edges exist
                const outerFade = dist > 0.82 ? Math.max(0, (1 - dist) / 0.18) : 1;
                a *= outerFade;
                if (a < 0.01) continue;

                const idx = (py * size + px) * 4;
                data[idx] = clampByte(r);
                data[idx + 1] = clampByte(g);
                data[idx + 2] = clampByte(b);
                data[idx + 3] = clampByte(a * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildDustWaveSprite() {
        const size = 192;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        const seed = 142.3;

        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const dx = px - half;
                const dy = py - half;
                const dist = Math.hypot(dx, dy) / half;
                if (dist > 1 || dist < 0.48) continue;
                const ang = Math.atan2(dy, dx);
                const n = fbm(px * 0.11, py * 0.11, seed, 3);
                const streak = fbm(Math.cos(ang) * 7 + 2, Math.sin(ang) * 7 + 2, seed + 12.1, 2);
                const grit = valueNoise(px * 0.5, py * 0.5, seed + 31.4);
                const ring = Math.exp(-Math.pow((dist - 0.78 + (n - 0.5) * 0.08) / 0.11, 2));
                const alpha = ring * (0.3 + streak * 0.65) * (0.55 + grit * 0.55);
                if (alpha < 0.02) continue;

                // Mottled sea-teal mist mixed with glacial cyan blue-zone spray
                const cyanMix = n > 0.54 ? (n - 0.54) * 1.6 : 0;
                const r = 56 * (1 - cyanMix * 0.3) + 110 * cyanMix * 0.45 + (grit - 0.5) * 24;
                const g = 166 * (1 - cyanMix * 0.15) + 224 * cyanMix * 0.3 + (grit - 0.5) * 28;
                const b = 158 * (1 - cyanMix * 0.1) + 242 * cyanMix * 0.32 + (grit - 0.5) * 26;

                const idx = (py * size + px) * 4;
                data[idx] = clampByte(r);
                data[idx + 1] = clampByte(g);
                data[idx + 2] = clampByte(b);
                data[idx + 3] = clampByte(Math.min(1, alpha) * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildFangSprite() {
        const w = 28;
        const h = 44;
        const canvas = makeCanvas(w, h);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(w, h);
        const data = img.data;
        const seed = 211.7;

        for (let py = 0; py < h; py++) {
            for (let px = 0; px < w; px++) {
                // Curved bleached sea-bone/aqua tooth pointing upward (py=0 tip, py=h base)
                const v = py / (h - 1);
                const curveCenter = w * 0.5 + (1 - v) * (1 - v) * 4.2 - 1.4;
                const halfW = Math.pow(v, 0.72) * (w * 0.34);
                const dist = Math.abs(px - curveCenter);
                if (dist > halfW || v < 0.04) continue;

                const nGrain = fbm(px * 0.32, py * 0.11, seed, 3);
                const grit = valueNoise(px * 0.65, py * 0.65, seed + 17);
                const ridge = 1 - Math.pow(dist / Math.max(0.5, halfW), 2);
                const edgeFade = Math.min(1, (halfW - dist) / 1.35);

                // Pale glacial-ivory tip darkening into stained petrol-teal root
                const tipBoost = 1 - v * 0.44;
                const r = (176 * tipBoost + (nGrain - 0.5) * 34) * (0.58 + ridge * 0.5) - (1 - grit) * 14;
                const g = (224 * tipBoost + (nGrain - 0.5) * 36) * (0.62 + ridge * 0.48) - (1 - grit) * 14;
                const b = (218 * tipBoost + (nGrain - 0.5) * 38) * (0.62 + ridge * 0.48) - (1 - grit) * 16;

                // Longitudinal fracture line
                const crack = Math.abs(Math.sin(px * 0.48 + nGrain * 2.2)) < 0.08 && v > 0.28 ? 0.55 : 0;

                const idx = (py * w + px) * 4;
                data[idx] = clampByte(r * (1 - crack));
                data[idx + 1] = clampByte(g * (1 - crack));
                data[idx + 2] = clampByte(b * (1 - crack));
                data[idx + 3] = clampByte(edgeFade * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    const cache = {
        initialized: false,
        segments: [],
        mandibles: [],
        siltRing: null,
        dustWave: null,
        fang: null,
        gulletPatternCanvas: null,
    };

    function ensureInit() {
        if (cache.initialized) return cache;
        cache.initialized = true;
        if (typeof document === 'undefined') return cache;

        for (let i = 0; i < 4; i++) {
            cache.segments.push(buildChitinSegmentSprite(i));
            cache.mandibles.push(buildMandibleSprite(i));
        }
        cache.siltRing = buildSiltRingSprite();
        cache.dustWave = buildDustWaveSprite();
        cache.fang = buildFangSprite();
        cache.gulletPatternCanvas = buildTilePattern(96, 303.4, (n1, n2) => {
            const shade = 0.25 + n1 * 0.92 + (n2 - 0.5) * 0.34;
            return [14 * shade, 54 * shade, 64 * shade, 255];
        });
        return cache;
    }

    const api = {
        ensureInit,
        getSegmentSprite(idx) {
            const c = ensureInit();
            return c.segments.length ? c.segments[Math.abs(idx | 0) % c.segments.length] : null;
        },
        getMandibleSprite(idx) {
            const c = ensureInit();
            return c.mandibles.length ? c.mandibles[Math.abs(idx | 0) % c.mandibles.length] : null;
        },
        getSiltRing() {
            return ensureInit().siltRing;
        },
        getDustWave() {
            return ensureInit().dustWave;
        },
        getFang() {
            return ensureInit().fang;
        },
        getGulletPatternCanvas() {
            return ensureInit().gulletPatternCanvas;
        },
    };

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.DUNE_WORM_TEXTURES = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
