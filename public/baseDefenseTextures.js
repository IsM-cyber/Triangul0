// ========== TEXTURAS PROCEDURALES DE TORRETAS DE BASE (TRIANGUL0) ==========
// Genera sprites en offscreen canvas con relieve per-pixel fBM, metal cepillado,
// desgaste, remaches y bordes suavizados (cero colores planos ni líneas sólidas):
// - Pedestal de anclaje entre balizas (blanco-titanio / acero pavonado)
// - 7 cañones/módulos de arma (0=Contact, 1=Rifle, 2=Escopeta, 3=Ametralladora,
//   4=Sniper, 5=Bazooka, 6=Minigun) orientados hacia +X para rotación directa
// - Bobina Tesla auxiliar para torretas compuestas (turbo negro >= 8, ej. 6 + 0)
// - Halo suave orgánico para destellos de disparo y carga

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
            freq *= 2.05;
            amp *= 0.5;
        }
        return val;
    }

    function clampByte(v) {
        return v < 0 ? 0 : (v > 255 ? 255 : v | 0);
    }

    function smoothstep(edge0, edge1, x) {
        const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
        return t * t * (3 - 2 * t);
    }

    function makeCanvas(w, h) {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function shadeMetalPixel(baseRgb, specRgb, nx, ny, heightVal, grainVal, seedPx, alpha) {
        // Directional top-left studio key light + subtle cool bottom-right rim bounce
        const lx = -0.58;
        const ly = -0.64;
        const lz = 0.50;
        const nLen = Math.hypot(nx, ny, 1.0) || 1;
        const nnx = nx / nLen;
        const nny = ny / nLen;
        const nnz = 1.0 / nLen;
        const diff = Math.max(0, nnx * lx + nny * ly + nnz * lz);
        const rim = Math.max(0, -nnx * 0.45 - nny * 0.5 + nnz * 0.35);
        // Specular highlight
        const hx = -0.29;
        const hy = -0.32;
        const hz = 0.90;
        const hLen = Math.hypot(hx, hy, hz) || 1;
        const spec = Math.pow(Math.max(0, (nnx * hx + nny * hy + nnz * hz) / hLen), 11);

        const tone = 0.54 + diff * 0.62 + (heightVal - 0.5) * 0.24 + (grainVal - 0.5) * 0.16;
        const patina = 0.94 + seedPx * 0.10;
        const r = baseRgb[0] * tone * patina + specRgb[0] * spec * 0.55 + rim * 18;
        const g = baseRgb[1] * tone * patina + specRgb[1] * spec * 0.55 + rim * 24;
        const b = baseRgb[2] * tone * patina + specRgb[2] * spec * 0.55 + rim * 34;
        return [clampByte(r), clampByte(g), clampByte(b), clampByte(alpha * 255)];
    }

    function paintRoundedHeightSprite(size, sdfAndMatFn, seed) {
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.createImageData !== 'function') return null;
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;

        // Precompute height field for real bump normals
        const heightField = new Float32Array(size * size);
        const alphaField = new Float32Array(size * size);
        const matField = new Uint8Array(size * size);

        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const lx = (px - half) / half; // -1..1
                const ly = (py - half) / half;
                const info = sdfAndMatFn(lx, ly, px, py, seed);
                const idx = py * size + px;
                alphaField[idx] = info.alpha;
                heightField[idx] = info.height;
                matField[idx] = info.mat;
            }
        }

        for (let py = 1; py < size - 1; py++) {
            for (let px = 1; px < size - 1; px++) {
                const idx = py * size + px;
                const a = alphaField[idx];
                if (a <= 0.01) continue;

                const hL = heightField[idx - 1];
                const hR = heightField[idx + 1];
                const hU = heightField[idx - size];
                const hD = heightField[idx + size];
                const nx = (hL - hR) * 6.5;
                const ny = (hU - hD) * 6.5;

                const lx = (px - half) / half;
                const ly = (py - half) / half;
                const grain = fbm(px * 0.42, py * 0.16, seed + 2.7, 3);
                const micro = valueNoise(px * 0.9, py * 0.9, seed + 17.1);
                const mat = matField[idx];
                const info = sdfAndMatFn(lx, ly, px, py, seed);
                const pIdx = idx * 4;

                if (info.emissive && info.emissive > 0.01) {
                    const e = Math.min(1, info.emissive);
                    const shade = shadeMetalPixel(info.baseRgb, info.specRgb || [245, 250, 255], nx, ny, heightField[idx], grain, micro, a);
                    data[pIdx] = clampByte(shade[0] * (1 - e) + info.glowRgb[0] * e);
                    data[pIdx + 1] = clampByte(shade[1] * (1 - e) + info.glowRgb[1] * e);
                    data[pIdx + 2] = clampByte(shade[2] * (1 - e) + info.glowRgb[2] * e);
                    data[pIdx + 3] = shade[3];
                } else {
                    const wear = mat === 2 ? 0.85 + micro * 0.25 : 1;
                    const base = [info.baseRgb[0] * wear, info.baseRgb[1] * wear, info.baseRgb[2] * wear];
                    const shade = shadeMetalPixel(base, info.specRgb || [235, 245, 255], nx, ny, heightField[idx], grain, micro, a);
                    data[pIdx] = shade[0];
                    data[pIdx + 1] = shade[1];
                    data[pIdx + 2] = shade[2];
                    data[pIdx + 3] = shade[3];
                }
            }
        }

        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function sdBox(px, py, cx, cy, hw, hh) {
        const dx = Math.abs(px - cx) - hw;
        const dy = Math.abs(py - cy) - hh;
        return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
    }

    function sdSeg(px, py, ax, ay, bx, by) {
        const pax = px - ax;
        const pay = py - ay;
        const bax = bx - ax;
        const bay = by - ay;
        const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay || 1e-6)));
        return Math.hypot(pax - bax * h, pay - bay * h);
    }

    function buildPedestalSprite() {
        return paintRoundedHeightSprite(48, (lx, ly, px, py, seed) => {
            const r = Math.hypot(lx, ly);
            const ang = Math.atan2(ly, lx);
            const warp = (fbm(Math.cos(ang) * 2.4 + 3, Math.sin(ang) * 2.4 + 3, seed + 1.1, 3) - 0.5) * 0.08;
            const edge = 0.72 + warp;
            const alpha = smoothstep(edge + 0.08, edge - 0.04, r);
            if (alpha <= 0.01) return { alpha: 0, height: 0, mat: 0, baseRgb: [0, 0, 0] };

            const grain = fbm(px * 0.28, py * 0.28, seed + 8.3, 3);
            const collarRing = Math.exp(-Math.pow((r - 0.44) / 0.08, 2));
            const outerBevel = Math.max(0, 1 - Math.abs(r - 0.58) / 0.16);
            const centerSocket = smoothstep(0.32, 0.12, r);
            let height = 0.35 + outerBevel * 0.36 + (grain - 0.5) * 0.18 - collarRing * 0.24 - centerSocket * 0.18;

            // 6 subtle recessed bolts around collar
            for (let i = 0; i < 6; i++) {
                const ba = (i / 6) * Math.PI * 2 + 0.25;
                const bx = Math.cos(ba) * 0.54;
                const by = Math.sin(ba) * 0.54;
                const bd = Math.hypot(lx - bx, ly - by);
                if (bd < 0.08) {
                    height += (0.08 - bd) * 2.4;
                }
            }

            // Brushed dark titanium outer ring + ceramic-silver mid collar + soot core
            let baseRgb = [132, 146, 168];
            let mat = 1;
            if (r > 0.56) {
                baseRgb = [74, 86, 108];
                mat = 2;
            } else if (r < 0.27) {
                baseRgb = [46, 56, 74];
                mat = 2;
            } else if (collarRing > 0.55) {
                baseRgb = [194, 208, 226];
            }

            // Subtle warm oxidation speck near outer rim
            const rust = smoothstep(0.68, 0.85, fbm(px * 0.35, py * 0.35, seed + 22.1, 2));
            baseRgb = [
                baseRgb[0] * (1 - rust * 0.2) + 92 * rust * 0.2,
                baseRgb[1] * (1 - rust * 0.2) + 74 * rust * 0.2,
                baseRgb[2] * (1 - rust * 0.2) + 64 * rust * 0.2,
            ];

            return { alpha, height, mat, baseRgb };
        }, 41.2);
    }

    function buildWeaponBarrelSprite(weaponId) {
        const seed = 71.5 + weaponId * 23.7;
        return paintRoundedHeightSprite(64, (lx, ly, px, py, s) => {
            const grit = fbm(px * 0.32, py * 0.22, s + 4.2, 3);
            const warp = (grit - 0.5) * 0.032;

            // Rounded compact armored cupola housing (not boxy) so weapon barrels stand out crisply
            const dHousing = (Math.hypot((lx + 0.08) * 1.18, ly * 1.24) - 0.27) + warp * 0.8;
            let bestDist = dHousing;
            let baseRgb = [92, 106, 128];
            let specRgb = [228, 240, 255];
            let glowRgb = [200, 230, 255];
            let emissive = 0;
            let height = 0.60 + Math.max(0, 1 - Math.hypot(lx + 0.08, ly) / 0.28) * 0.26 + (grit - 0.5) * 0.14;
            let mat = 1;

            if (weaponId === 0) {
                // CONTACT: forked Tesla twin prongs with dielectric teal glow
                const dUpper = sdSeg(lx, ly, 0.08, -0.14, 0.72, -0.22) - 0.07 + warp * 0.6;
                const dLower = sdSeg(lx, ly, 0.08, 0.14, 0.72, 0.22) - 0.07 + warp * 0.6;
                const dCore = Math.hypot((lx - 0.24) * 1.1, ly * 1.7) - 0.15;
                if (dUpper < bestDist || dLower < bestDist) {
                    const dp = Math.min(dUpper, dLower);
                    if (dp < bestDist) {
                        bestDist = dp;
                        baseRgb = [132, 166, 184];
                        const coilRib = Math.sin(lx * 38) * 0.5 + 0.5;
                        height = 0.55 + coilRib * 0.18 + (grit - 0.5) * 0.12;
                        if (lx > 0.48) {
                            emissive = 0.58;
                            glowRgb = [120, 255, 232];
                        } else if (coilRib > 0.65) {
                            baseRgb = [68, 148, 162];
                        }
                    }
                }
                if (dCore < bestDist) {
                    bestDist = dCore;
                    baseRgb = [56, 128, 140];
                    glowRgb = [110, 255, 235];
                    emissive = 0.62;
                    height = 0.62 + (grit - 0.5) * 0.15;
                }
            } else if (weaponId === 1) {
                // RIFLE: long sleek slate-titanium barrel + muzzle brake
                const dBarrel = sdBox(lx, ly, 0.36, 0, 0.46, 0.085) + warp * 0.5;
                const dBrake = sdBox(lx, ly, 0.78, 0, 0.08, 0.125) + warp * 0.5;
                if (dBarrel < bestDist) {
                    bestDist = dBarrel;
                    baseRgb = [110, 126, 148];
                    height = 0.52 + (1 - Math.abs(ly) / 0.11) * 0.34 + (grit - 0.5) * 0.1;
                }
                if (dBrake < bestDist) {
                    bestDist = dBrake;
                    baseRgb = [62, 74, 92];
                    height = 0.48 + (grit - 0.5) * 0.14;
                }
            } else if (weaponId === 2) {
                // ESCOPETA: twin heavy bronze-amber wide-bore chokes
                const dTop = sdBox(lx, ly, 0.28, -0.11, 0.38, 0.095) + warp * 0.5;
                const dBot = sdBox(lx, ly, 0.28, 0.11, 0.38, 0.095) + warp * 0.5;
                const dBand = sdBox(lx, ly, 0.48, 0, 0.10, 0.22) + warp * 0.5;
                const dTwin = Math.min(dTop, dBot);
                if (dTwin < bestDist) {
                    bestDist = dTwin;
                    baseRgb = [96, 86, 78];
                    height = 0.52 + (1 - Math.min(Math.abs(ly + 0.11), Math.abs(ly - 0.11)) / 0.11) * 0.3 + (grit - 0.5) * 0.12;
                }
                if (dBand < bestDist) {
                    bestDist = dBand;
                    baseRgb = [196, 134, 48];
                    specRgb = [255, 224, 152];
                    height = 0.68 + (grit - 0.5) * 0.12;
                }
            } else if (weaponId === 3) {
                // AMETRALLADORA: perforated cooling jacket + crimson-oxide side drum
                const dShroud = sdBox(lx, ly, 0.32, 0, 0.42, 0.125) + warp * 0.5;
                const dFeed = sdBox(lx, ly, -0.02, -0.26, 0.19, 0.12) + warp * 0.5;
                if (dShroud < bestDist) {
                    bestDist = dShroud;
                    baseRgb = [84, 92, 108];
                    const vents = Math.sin(lx * 34) * Math.cos(ly * 26);
                    height = 0.56 + (1 - Math.abs(ly) / 0.14) * 0.28 - (vents > 0.35 ? 0.22 : 0);
                    if (vents > 0.35) baseRgb = [42, 46, 56];
                }
                if (dFeed < bestDist) {
                    bestDist = dFeed;
                    baseRgb = [176, 58, 52];
                    specRgb = [255, 196, 180];
                    height = 0.54 + (grit - 0.5) * 0.14;
                }
            } else if (weaponId === 4) {
                // SNIPER: extra-long fluted rail barrel + emerald optical fin
                const dLong = sdBox(lx, ly, 0.40, 0, 0.50, 0.068) + warp * 0.4;
                const dScope = sdBox(lx, ly, 0.06, -0.18, 0.24, 0.08) + warp * 0.4;
                const dLens = Math.hypot(lx - 0.28, ly + 0.18) - 0.065;
                if (dLong < bestDist) {
                    bestDist = dLong;
                    baseRgb = [92, 114, 106];
                    height = 0.54 + (1 - Math.abs(ly) / 0.08) * 0.34 + (grit - 0.5) * 0.08;
                }
                if (dScope < bestDist) {
                    bestDist = dScope;
                    baseRgb = [54, 78, 66];
                    height = 0.62 + (grit - 0.5) * 0.12;
                }
                if (dLens < bestDist) {
                    bestDist = dLens;
                    baseRgb = [46, 200, 96];
                    glowRgb = [88, 255, 148];
                    emissive = 0.78;
                }
            } else if (weaponId === 5) {
                // BAZOOKA: flared heavy launcher tube + magenta-steel blast ring
                const dTube = sdBox(lx, ly, 0.22, 0, 0.52, 0.17) + warp * 0.6;
                const dBell = sdBox(lx, ly, 0.68, 0, 0.10, 0.23) + warp * 0.5;
                const dRing = sdBox(lx, ly, 0.24, 0, 0.09, 0.22) + warp * 0.4;
                if (dTube < bestDist) {
                    bestDist = dTube;
                    baseRgb = [86, 76, 98];
                    height = 0.50 + (1 - Math.abs(ly) / 0.19) * 0.32 + (grit - 0.5) * 0.14;
                }
                if (dBell < bestDist) {
                    bestDist = dBell;
                    baseRgb = [132, 68, 138];
                    specRgb = [255, 198, 255];
                    height = 0.62 + (grit - 0.5) * 0.15;
                }
                if (dRing < bestDist) {
                    bestDist = dRing;
                    baseRgb = [196, 62, 186];
                    glowRgb = [255, 102, 238];
                    emissive = 0.34;
                    height = 0.72;
                }
            } else if (weaponId === 6) {
                // MINIGUN: triple rotary barrel cluster + cyan/magenta thermal collar
                const dTop = sdBox(lx, ly, 0.36, -0.145, 0.44, 0.055) + warp * 0.4;
                const dMid = sdBox(lx, ly, 0.38, 0, 0.46, 0.055) + warp * 0.4;
                const dBot = sdBox(lx, ly, 0.36, 0.145, 0.44, 0.055) + warp * 0.4;
                const dCollar = sdBox(lx, ly, 0.56, 0, 0.075, 0.225) + warp * 0.4;
                const dRearCollar = sdBox(lx, ly, 0.16, 0, 0.085, 0.24) + warp * 0.4;
                const dCluster = Math.min(dTop, dMid, dBot);
                if (dCluster < bestDist) {
                    bestDist = dCluster;
                    baseRgb = [92, 98, 122];
                    height = 0.55 + (grit - 0.5) * 0.12;
                    if (lx > 0.64) {
                        emissive = 0.30;
                        glowRgb = ly < 0 ? [92, 240, 255] : [255, 92, 245];
                    }
                }
                if (dCollar < bestDist) {
                    bestDist = dCollar;
                    baseRgb = [148, 76, 178];
                    glowRgb = [220, 120, 255];
                    emissive = 0.28;
                    height = 0.72;
                }
                if (dRearCollar < bestDist) {
                    bestDist = dRearCollar;
                    baseRgb = [68, 148, 178];
                    glowRgb = [90, 238, 255];
                    emissive = 0.28;
                    height = 0.72;
                }
            }

            // Slight panel seam / crimson status tick on rear breach
            if (dHousing <= bestDist && lx > -0.26 && lx < -0.10 && Math.abs(ly) < 0.06) {
                emissive = Math.max(emissive, 0.55);
                glowRgb = [255, 68, 92];
            }

            // Subtle weathered soot/scorch near tip
            if (lx > 0.55) {
                const soot = smoothstep(0.55, 0.88, lx) * 0.28;
                baseRgb = [baseRgb[0] * (1 - soot), baseRgb[1] * (1 - soot), baseRgb[2] * (1 - soot)];
            }

            const alpha = smoothstep(0.05, -0.025, bestDist);
            if (alpha <= 0.01) return { alpha: 0, height: 0, mat: 0, baseRgb: [0, 0, 0] };
            return { alpha, height, mat, baseRgb, specRgb, glowRgb, emissive };
        }, seed);
    }

    function buildSecondaryCoilSprite() {
        return paintRoundedHeightSprite(40, (lx, ly, px, py, seed) => {
            const grit = fbm(px * 0.35, py * 0.35, seed, 3);
            const dArc1 = sdSeg(lx, ly, -0.25, -0.34, 0.42, -0.56) - 0.095;
            const dArc2 = sdSeg(lx, ly, -0.25, 0.34, 0.42, 0.56) - 0.095;
            const d = Math.min(dArc1, dArc2) + (grit - 0.5) * 0.04;
            const alpha = smoothstep(0.06, -0.03, d);
            if (alpha <= 0.01) return { alpha: 0, height: 0, mat: 0, baseRgb: [0, 0, 0] };
            return {
                alpha,
                height: 0.60 + (grit - 0.5) * 0.16,
                mat: 1,
                baseRgb: [88, 168, 178],
                glowRgb: [110, 255, 232],
                emissive: lx > 0.08 ? 0.68 : 0.22,
            };
        }, 129.4);
    }

    function buildShadowSprite() {
        const size = 32;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.createImageData !== 'function') return null;
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const lx = (px - half) / half;
                const ly = (py - half) / half;
                const r = Math.hypot(lx, ly);
                if (r >= 1) continue;
                const n = fbm(px * 0.22, py * 0.22, 411.3, 2);
                const fall = Math.pow(1 - r, 1.9) * (0.78 + n * 0.35);
                const idx = (py * size + px) * 4;
                data[idx] = 8;
                data[idx + 1] = 12;
                data[idx + 2] = 20;
                data[idx + 3] = clampByte(Math.min(1, fall) * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildMuzzleHaloSprite() {
        const size = 32;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.createImageData !== 'function') return null;
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const lx = (px - half) / half;
                const ly = (py - half) / half;
                const r = Math.hypot(lx, ly);
                if (r >= 1) continue;
                const n = fbm(px * 0.24, py * 0.24, 303.7, 3);
                const fall = Math.pow(1 - r, 2.15) * (0.72 + n * 0.48);
                const idx = (py * size + px) * 4;
                data[idx] = 255;
                data[idx + 1] = 255;
                data[idx + 2] = 255;
                data[idx + 3] = clampByte(Math.min(1, fall) * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildShockwaveRingSprite() {
        const size = 256;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.createImageData !== 'function') return null;
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;

        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const lx = (px - half) / half;
                const ly = (py - half) / half;
                const r = Math.hypot(lx, ly);
                if (r > 1.0 || r < 0.42) continue;

                const ang = Math.atan2(ly, lx);
                // Organic turbulent radial warp so the wave never looks like a flat geometric circle
                const nMacro = fbm(Math.cos(ang) * 3.8 + 7.2, Math.sin(ang) * 3.8 + 7.2, 512.4, 4);
                const nStreaks = fbm(Math.cos(ang) * 11.0 + r * 4.5, Math.sin(ang) * 11.0 - r * 3.5, 623.9, 3);
                const nFine = fbm(px * 0.085, py * 0.085, 741.1, 3);

                const crestR = 0.80 + (nMacro - 0.5) * 0.08;
                const distToCrest = r - crestR;
                // Leading bright shock crest + trailing dusty cyan/titanium vapor tail
                const leadBand = distToCrest >= 0
                    ? Math.exp(-Math.pow(distToCrest / 0.055, 2))
                    : Math.exp(-Math.pow(distToCrest / 0.145, 2));
                const secondaryRipple = Math.exp(-Math.pow((r - (crestR - 0.14)) / 0.055, 2)) * 0.42;

                const density = (leadBand + secondaryRipple) * (0.68 + nStreaks * 0.52 + nFine * 0.25);
                if (density <= 0.02) continue;

                // Blend hot titanium-white crest -> cool ice-cyan pressure front -> faint crimson-slate outer wisp
                const heat = Math.max(0, Math.min(1, Math.exp(-Math.pow(distToCrest / 0.042, 2)) * (0.85 + nFine * 0.3)));
                const tailFade = Math.max(0, Math.min(1, (r - 0.48) / 0.24));
                const redMix = Math.max(0, Math.min(1, (distToCrest + 0.02) * 5.2)) * 0.24;

                const baseR = 112 + heat * 143 + redMix * 120;
                const baseG = 212 + heat * 43 - redMix * 86;
                const baseB = 248 + heat * 7 - redMix * 110;

                const idx = (py * size + px) * 4;
                data[idx] = clampByte(baseR);
                data[idx + 1] = clampByte(baseG);
                data[idx + 2] = clampByte(baseB);
                data[idx + 3] = clampByte(Math.min(1, density * tailFade) * 238);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildShockwaveDustSprite() {
        const size = 64;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.createImageData !== 'function') return null;
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const lx = (px - half) / half;
                const ly = (py - half) / half;
                const r = Math.hypot(lx, ly);
                if (r >= 1) continue;
                const n = fbm(px * 0.14, py * 0.14, 888.2, 4);
                const alpha = Math.pow(Math.max(0, 1 - r), 1.65) * (0.45 + n * 0.85);
                const idx = (py * size + px) * 4;
                const tone = 160 + n * 80;
                data[idx] = clampByte(tone * 0.85);
                data[idx + 1] = clampByte(tone * 0.96);
                data[idx + 2] = clampByte(Math.min(255, tone * 1.08));
                data[idx + 3] = clampByte(Math.min(1, alpha) * 200);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildEnergyShieldSprite() {
        const size = 256;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.createImageData !== 'function') return null;
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        // Exact rim sits at r = 0.90 so draw diameter = shield.radius * (2 / 0.90) = shield.radius * 2.222
        const rimR = 0.90;

        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const lx = (px - half) / half;
                const ly = (py - half) / half;
                const r = Math.hypot(lx, ly);
                if (r > 1.0) continue;

                const ang = Math.atan2(ly, lx);
                const nMacro = fbm(lx * 3.6 + 5.1, ly * 3.6 + 3.4, 913.7, 4);
                const nSwirl = fbm(Math.cos(ang) * 5.0 + r * 3.8, Math.sin(ang) * 5.0 - r * 3.2, 1024.3, 3);
                const nFine = fbm(px * 0.08, py * 0.08, 1142.8, 3);

                // Subtle organic hexagonal/cellular field lattice modulated by noise (never sharp geometric lines)
                const gx = lx * 9.5 + (nMacro - 0.5) * 0.45;
                const gy = ly * 9.5 + (nMacro - 0.5) * 0.45;
                const cellA = Math.abs(Math.sin(gx * Math.PI));
                const cellB = Math.abs(Math.sin((gx * 0.5 + gy * 0.866) * Math.PI));
                const cellC = Math.abs(Math.sin((-gx * 0.5 + gy * 0.866) * Math.PI));
                const latticeEdge = Math.min(cellA, Math.min(cellB, cellC));
                const hexWeb = Math.exp(-Math.pow(latticeEdge / 0.095, 2)) * (0.28 + nFine * 0.42);

                const localRim = rimR + (nSwirl - 0.5) * 0.032;
                const dRim = r - localRim;
                // Luminous turbulent perimeter membrane + soft inward atmospheric Fresnel glow
                const rimCrest = dRim >= 0
                    ? Math.exp(-Math.pow(dRim / 0.036, 2))
                    : Math.exp(-Math.pow(dRim / 0.11, 2));
                const fresnel = r < localRim ? Math.pow(r / localRim, 2.3) : 0;
                const bodyMist = r < localRim ? (0.045 + fresnel * 0.18 + hexWeb * (0.14 + fresnel * 0.42)) * (0.72 + nMacro * 0.52) : 0;
                const rimGlow = rimCrest * (0.62 + nSwirl * 0.48 + nFine * 0.22);

                const alpha = Math.min(1, rimGlow * 0.92 + bodyMist);
                if (alpha <= 0.012) continue;

                const heat = Math.max(0, Math.min(1, Math.exp(-Math.pow(dRim / 0.025, 2)) * (0.75 + nFine * 0.35)));
                const tint = nSwirl * 0.3;
                const cr = 56 + heat * 185 + tint * 55;
                const cg = 198 + heat * 56 + tint * 18;
                const cb = 248 + heat * 7;

                const idx = (py * size + px) * 4;
                data[idx] = clampByte(cr);
                data[idx + 1] = clampByte(cg);
                data[idx + 2] = clampByte(cb);
                data[idx + 3] = clampByte(alpha * 228);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    function buildShieldRippleSprite() {
        const size = 96;
        const canvas = makeCanvas(size, size);
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        if (!ctx || typeof ctx.createImageData !== 'function') return null;
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        for (let py = 0; py < size; py++) {
            for (let px = 0; px < size; px++) {
                const lx = (px - half) / half;
                const ly = (py - half) / half;
                const r = Math.hypot(lx, ly);
                if (r >= 1) continue;
                const n = fbm(px * 0.14, py * 0.14, 1277.6, 3);
                const core = Math.exp(-Math.pow(r / 0.36, 2)) * 0.85;
                const arc = Math.exp(-Math.pow((r - 0.62) / 0.14, 2)) * 0.65;
                const alpha = Math.min(1, (core + arc) * (0.62 + n * 0.65) * (1 - r));
                const idx = (py * size + px) * 4;
                data[idx] = clampByte(150 + core * 105);
                data[idx + 1] = clampByte(232 + core * 23);
                data[idx + 2] = 255;
                data[idx + 3] = clampByte(alpha * 230);
            }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
    }

    let _cache = null;

    function getBaseTurretSprites() {
        if (_cache) return _cache;
        const barrels = {};
        for (let id = 0; id <= 6; id++) {
            barrels[id] = buildWeaponBarrelSprite(id);
        }
        _cache = {
            pedestal: buildPedestalSprite(),
            barrels,
            secondaryCoil: buildSecondaryCoilSprite(),
            muzzleHalo: buildMuzzleHaloSprite(),
            shadowSprite: buildShadowSprite(),
            shockwaveRing: buildShockwaveRingSprite(),
            shockwaveDust: buildShockwaveDustSprite(),
            energyShield: buildEnergyShieldSprite(),
            shieldRipple: buildShieldRippleSprite(),
        };
        return _cache;
    }

    const api = {
        getBaseTurretSprites,
        buildPedestalSprite,
        buildWeaponBarrelSprite,
        buildSecondaryCoilSprite,
        buildMuzzleHaloSprite,
        buildShadowSprite,
        buildShockwaveRingSprite,
        buildShockwaveDustSprite,
        buildEnergyShieldSprite,
        buildShieldRippleSprite,
    };

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.BASE_DEFENSE_TEXTURES = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
