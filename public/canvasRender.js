// ========== CANVAS RENDER LAYER ==========
    // Reemplaza el render DOM de enemigos y proyectiles por un solo <canvas>
    // Mejora el rendimiento en CPUs débiles: un solo dibujado por frame en vez de cientos de divs
    //
    // Estrategia:
    // - Un único <canvas> superpuesto #game-canvas
    // - Cada frame (requestAnimationFrame) se repinta con los datos de gameState
    // - Enemigos y proyectiles ya NO tocan el DOM (no createElement, no style.cssText)
    // - La lógica (colisiones, IA, armas, regiones) sigue intacta — solo cambia el dibujo
    //
    // El minimap y los efectos especiales quedan en DOM (como pediste).
    
    const CANVAS_RENDER = {
        canvas: null,
        ctx: null,
        running: false,
        lastTime: 0,
    
        // Crea el canvas y lo inserta dentro de game-container (antes del world-container)
        init() {
            this.resetStainCache();
            this.particles.length = 0;
            this._particlePool.length = 0;
            if (this.canvas) return;
            const container = document.getElementById('game-container');
            if (!container) return;
    
            this.canvas = document.createElement('canvas');
            this.canvas.id = 'game-canvas';
            this.canvas.style.cssText = `
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                z-index: 5;
                pointer-events: none;
            `;
            container.insertBefore(this.canvas, container.firstChild);
            this.ctx = this.canvas.getContext('2d');
    
            this.resize();
            window.addEventListener('resize', () => this.resize());
        },
    
        resize() {
            if (!this.canvas || !this.ctx) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const logicalW = 600;
            const logicalH = 600;
            const targetW = Math.round(logicalW * dpr);
            const targetH = Math.round(logicalH * dpr);
            if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
                this.canvas.width = targetW;
                this.canvas.height = targetH;
                this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
            this.logicalW = logicalW;
            this.logicalH = logicalH;
            if (typeof gameState !== 'undefined' && gameState && gameState.gameStarted) {
                this.render(0);
            }
        },
    
        worldToScreen(wx, wy) {
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            return {
                sx: wx - camX,
                sy: wy - camY
            };
        },
    
        _seenObstacles: new Set(),
        _nearbyObsScratch: [],
        _slowBucket: [],
        _brickBucket: [],
        _blackBucket: [],
        _frameNow: 0,
        _enemySprites: null,
        _corpseSprites: null,
        _violetPtsX: [],
        _violetPtsY: [],
        _violetGradCache: null,
        _bluePtsX: [],
        _bluePtsY: [],
        _blueGradCache: null,
        _stainTiles: new Map(),
        _stainCacheRef: null,
        _stainCacheLen: -1,
        _stainCacheFirst: null,
        _stainCacheLast: null,
        _stainCacheKey: '',
        _patterns: null,
        _patternsCtx: null,
        _violetSlimePattern: null,
        _violetSlimeCtx: null,
        _blueSlimePattern: null,
        _blueSlimeCtx: null,
        _greenTentacleSprites: null,
        _blueTentacleSprites: null,
        _waterCanvas: null,
        _waterCtx: null,
        _homeBasePlatformSprite: null,
        _exoShipOpenSprite: null,
        _exoShipDockedSprite: null,
        _smokeSprites: null,

        _getSmokeSprite(color) {
            if (typeof document === 'undefined') return null;
            const key = color || 'rgba(185, 192, 202, 0.55)';
            if (!this._smokeSprites) this._smokeSprites = new Map();
            let sprite = this._smokeSprites.get(key);
            if (sprite) return sprite;
            const size = 48;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const sctx = canvas.getContext && canvas.getContext('2d');
            if (!sctx) return null;
            const half = size * 0.5;
            if (typeof sctx.createRadialGradient === 'function') {
                const g = sctx.createRadialGradient(half, half, 0, half, half, half);
                g.addColorStop(0, key);
                g.addColorStop(0.45, key);
                g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                sctx.fillStyle = g;
                sctx.beginPath();
                sctx.arc(half, half, half, 0, Math.PI * 2);
                sctx.fill();

                // Segundo lóbulo descentrado para una silueta nubosa orgánica sin borde circular duro
                sctx.globalAlpha = 0.55;
                const g2 = sctx.createRadialGradient(half - 5, half - 4, 0, half - 5, half - 4, half * 0.72);
                g2.addColorStop(0, key);
                g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
                sctx.fillStyle = g2;
                sctx.beginPath();
                sctx.arc(half - 5, half - 4, half * 0.72, 0, Math.PI * 2);
                sctx.fill();
            } else {
                sctx.fillStyle = key;
                sctx.beginPath();
                sctx.arc(half, half, half * 0.85, 0, Math.PI * 2);
                sctx.fill();
            }
            if (this._smokeSprites.size >= 16) {
                const firstKey = this._smokeSprites.keys().next().value;
                this._smokeSprites.delete(firstKey);
            }
            this._smokeSprites.set(key, canvas);
            return canvas;
        },

        _flameSprites: null,

        // Pre-hornea 12 siluetas únicas x 4 tonos de llamarada turbulenta para que ninguna llama se repita
        _getFlameSprite(tone, variant) {
            if (typeof document === 'undefined') return null;
            const v = ((variant | 0) % 12 + 12) % 12;
            const safeTone = (tone === 'deep' || tone === 'amber' || tone === 'ember') ? tone : 'hot';
            const key = `${safeTone}:${v}`;
            if (!this._flameSprites) this._flameSprites = new Map();
            const cached = this._flameSprites.get(key);
            if (cached) return cached;

            const w = 112;
            const h = 76;
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const sctx = canvas.getContext && canvas.getContext('2d');
            if (!sctx || typeof sctx.createRadialGradient !== 'function') return null;

            const toneSeed = safeTone === 'deep' ? 131 : (safeTone === 'amber' ? 257 : (safeTone === 'ember' ? 389 : 73));
            let rng = (v + 1) * 9187 + toneSeed * 37;
            const rand = () => {
                rng = (rng * 16807) % 2147483647;
                return (rng - 1) / 2147483646;
            };

            const cy = h * 0.5;
            const curlDir = (v % 2 === 0 ? 1 : -1) * (0.45 + rand() * 1.15);
            const curveFreq = 0.95 + rand() * 1.45;
            const spreadY = 10 + rand() * 15;
            const baseFatness = 18 + rand() * 12;
            const tipTaper = 10 + rand() * 9;
            const reachFactor = 0.72 + rand() * 0.28;

            const lobes = 14 + Math.floor(rand() * 12);
            const pts = [];
            for (let i = 0; i < lobes; i++) {
                const t = i / (lobes - 1);
                const jitterX = (rand() - 0.5) * 14;
                const sway = Math.sin(t * Math.PI * curveFreq + v * 1.37) * (8 + rand() * 7) * curlDir * (0.25 + t * 1.05);
                const jitterY = (rand() - 0.5) * (spreadY * (1.05 - t * 0.42));
                pts.push({
                    t,
                    x: 18 + t * (w - 36) * reachFactor + jitterX,
                    y: cy + sway + jitterY,
                    r: Math.max(7, (baseFatness - t * tipTaper) * (0.68 + rand() * 0.58)),
                });
            }

            // Paletas según tono de llama
            const outerRgb = safeTone === 'deep'
                ? ['172, 28, 14', '104, 18, 14']
                : (safeTone === 'ember'
                    ? ['142, 22, 16', '72, 18, 18']
                    : (safeTone === 'amber'
                        ? ['218, 72, 12', '142, 32, 12']
                        : ['234, 68, 16', '132, 24, 14']));
            const midRgb = safeTone === 'deep'
                ? ['246, 108, 20', '204, 58, 12']
                : (safeTone === 'ember'
                    ? ['212, 62, 18', '156, 30, 14']
                    : (safeTone === 'amber'
                        ? ['255, 168, 26', '242, 92, 12']
                        : ['255, 186, 44', '250, 92, 16']));
            const coreRgb = safeTone === 'deep'
                ? ['255, 212, 96', '255, 164, 48']
                : (safeTone === 'ember'
                    ? ['255, 146, 42', '224, 72, 18']
                    : (safeTone === 'amber'
                        ? ['255, 244, 162', '255, 198, 56']
                        : ['255, 252, 214', '255, 212, 78']));

            // Pasada 1: manto exterior difuso
            for (let i = 0; i < pts.length; i++) {
                const pt = pts[i];
                const r = pt.r * (1.16 + rand() * 0.22);
                const g = sctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
                const alphaBase = (safeTone === 'ember' ? 0.32 : 0.38) * (1 - pt.t * 0.5);
                g.addColorStop(0, `rgba(${outerRgb[0]}, ${alphaBase})`);
                g.addColorStop(0.55, `rgba(${outerRgb[1]}, ${alphaBase * 0.45})`);
                g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                sctx.fillStyle = g;
                sctx.beginPath();
                sctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
                sctx.fill();
            }

            // Pasada 2: cuerpo medio luminoso
            for (let i = 0; i < Math.max(3, pts.length - 2); i++) {
                const pt = pts[i];
                const r = pt.r * (0.85 + rand() * 0.2);
                const g = sctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
                const alphaMid = (safeTone === 'deep' ? 0.35 : (safeTone === 'ember' ? 0.30 : 0.44)) * (1 - pt.t * 0.58);
                g.addColorStop(0, `rgba(${midRgb[0]}, ${alphaMid})`);
                g.addColorStop(0.6, `rgba(${midRgb[1]}, ${alphaMid * 0.38})`);
                g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                sctx.fillStyle = g;
                sctx.beginPath();
                sctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
                sctx.fill();
            }

            // Pasada 3: corazón incandescente irregular (varía posición/longitud por variante)
            const coreCount = Math.max(2, Math.floor(pts.length * (0.28 + rand() * 0.26)));
            for (let i = 0; i < coreCount; i++) {
                const pt = pts[i];
                const r = pt.r * (0.58 + rand() * 0.18);
                const g = sctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
                const alphaCore = (safeTone === 'ember' ? 0.22 : (safeTone === 'deep' ? 0.28 : 0.45)) * (1 - pt.t * 0.85);
                g.addColorStop(0, `rgba(${coreRgb[0]}, ${alphaCore})`);
                g.addColorStop(0.55, `rgba(${coreRgb[1]}, ${alphaCore * 0.4})`);
                g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                sctx.fillStyle = g;
                sctx.beginPath();
                sctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
                sctx.fill();
            }

            // Bocanadas laterales asimétricas (2 a 7 según la variante) para romper toda regularidad
            const puffs = 2 + Math.floor(rand() * 6);
            for (let k = 0; k < puffs; k++) {
                const t = 0.14 + rand() * 0.72;
                const side = rand() < 0.5 ? -1 : 1;
                const lx = 18 + t * (w - 36) * reachFactor + (rand() - 0.5) * 12;
                const ly = cy + side * (9 + rand() * 16);
                const radius = 8 + rand() * 13;
                const g = sctx.createRadialGradient(lx, ly, 0, lx, ly, radius);
                g.addColorStop(0, `rgba(${midRgb[0]}, 0.30)`);
                g.addColorStop(0.6, `rgba(${outerRgb[0]}, 0.12)`);
                g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                sctx.fillStyle = g;
                sctx.beginPath();
                sctx.arc(lx, ly, radius, 0, Math.PI * 2);
                sctx.fill();
            }

            this._flameSprites.set(key, canvas);
            return canvas;
        },

        _getHomeBasePlatformSprite() {
            if (this._homeBasePlatformSprite) return this._homeBasePlatformSprite;
            if (typeof HOME_BASE_LOGIC !== 'undefined' && HOME_BASE_LOGIC && typeof HOME_BASE_LOGIC.buildHomeBasePlatformCanvas === 'function') {
                const sprite = HOME_BASE_LOGIC.buildHomeBasePlatformCanvas();
                if (sprite) {
                    this._homeBasePlatformSprite = sprite;
                    return sprite;
                }
            }
            return null;
        },

        _getExoShipSprite(docked = false) {
            if (docked && this._exoShipDockedSprite) return this._exoShipDockedSprite;
            if (!docked && this._exoShipOpenSprite) return this._exoShipOpenSprite;
            if (
                typeof SHIP_EFFECTS_LOGIC !== 'undefined' &&
                SHIP_EFFECTS_LOGIC &&
                typeof SHIP_EFFECTS_LOGIC.buildExitTriangleExoShipCanvas === 'function'
            ) {
                const sprite = SHIP_EFFECTS_LOGIC.buildExitTriangleExoShipCanvas(Boolean(docked));
                if (sprite) {
                    if (docked) {
                        this._exoShipDockedSprite = sprite;
                    } else {
                        this._exoShipOpenSprite = sprite;
                    }
                    return sprite;
                }
            }
            return null;
        },

        _ensurePatterns() {
            const ctx = this.ctx;
            if (!ctx) return null;
            if (this._patterns && this._patternsCtx === ctx) {
                return this._patterns;
            }
            if (typeof TERRAIN_TEXTURES !== 'undefined' && TERRAIN_TEXTURES && typeof TERRAIN_TEXTURES.createPatternSet === 'function') {
                this._patterns = TERRAIN_TEXTURES.createPatternSet(ctx);
                this._patternsCtx = ctx;
                return this._patterns;
            }
            return null;
        },

        _ensureVioletSlimePattern() {
            const ctx = this.ctx;
            if (!ctx) return null;
            if (this._violetSlimePattern && this._violetSlimeCtx === ctx) {
                return this._violetSlimePattern;
            }
            if (typeof BEAST_TEXTURES !== 'undefined' && BEAST_TEXTURES && typeof BEAST_TEXTURES.createVioletSlimePattern === 'function') {
                this._violetSlimePattern = BEAST_TEXTURES.createVioletSlimePattern(ctx);
                this._violetSlimeCtx = ctx;
                return this._violetSlimePattern;
            }
            return null;
        },

        _ensureBlueSlimePattern() {
            const ctx = this.ctx;
            if (!ctx) return null;
            if (this._blueSlimePattern && this._blueSlimeCtx === ctx) {
                return this._blueSlimePattern;
            }
            if (typeof BEAST_TEXTURES !== 'undefined' && BEAST_TEXTURES && typeof BEAST_TEXTURES.createBlueSlimePattern === 'function') {
                this._blueSlimePattern = BEAST_TEXTURES.createBlueSlimePattern(ctx);
                this._blueSlimeCtx = ctx;
                return this._blueSlimePattern;
            }
            return null;
        },

        _getGreenTentacleSprite(variant = 0, isGrabbing = false) {
            if (!this._greenTentacleSprites) this._greenTentacleSprites = {};
            const normVar = ((Math.floor(variant) || 0) % 4 + 4) % 4;
            const cacheKey = `${isGrabbing ? 'g' : 'n'}_${normVar}`;
            if (this._greenTentacleSprites[cacheKey]) return this._greenTentacleSprites[cacheKey];
            if (typeof BEAST_TEXTURES !== 'undefined' && BEAST_TEXTURES && typeof BEAST_TEXTURES.buildGreenTentacleSegmentSprite === 'function') {
                const sprite = BEAST_TEXTURES.buildGreenTentacleSegmentSprite(normVar, Boolean(isGrabbing));
                if (sprite) {
                    this._greenTentacleSprites[cacheKey] = sprite;
                    return sprite;
                }
            }
            return null;
        },

        _getBlueTentacleSprite(variant = 0, isGrabbing = false) {
            if (!this._blueTentacleSprites) this._blueTentacleSprites = {};
            const normVar = ((Math.floor(variant) || 0) % 4 + 4) % 4;
            const cacheKey = `${isGrabbing ? 'g' : 'n'}_${normVar}`;
            if (this._blueTentacleSprites[cacheKey]) return this._blueTentacleSprites[cacheKey];
            if (typeof BEAST_TEXTURES !== 'undefined' && BEAST_TEXTURES && typeof BEAST_TEXTURES.buildBlueTentacleSegmentSprite === 'function') {
                const sprite = BEAST_TEXTURES.buildBlueTentacleSegmentSprite(normVar, Boolean(isGrabbing));
                if (sprite) {
                    this._blueTentacleSprites[cacheKey] = sprite;
                    return sprite;
                }
            }
            return null;
        },

        _ensureWaterLayer() {
            const mainCanvas = this.canvas;
            const mainCtx = this.ctx;
            if (!mainCtx || typeof mainCtx.drawImage !== 'function') return null;
            if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;

            if (!this._waterCanvas) {
                const wc = document.createElement('canvas');
                if (!wc || typeof wc.getContext !== 'function') return null;
                const wctx = wc.getContext('2d');
                if (!wctx || typeof wctx.save !== 'function' || typeof wctx.clip !== 'function') return null;
                this._waterCanvas = wc;
                this._waterCtx = wctx;
            }

            const wc = this._waterCanvas;
            const wctx = this._waterCtx;
            const logicalW = this.logicalW || 600;
            const logicalH = this.logicalH || 600;
            const targetW = (mainCanvas && mainCanvas.width) ? mainCanvas.width : logicalW;
            const targetH = (mainCanvas && mainCanvas.height) ? mainCanvas.height : logicalH;
            if (wc.width !== targetW || wc.height !== targetH) {
                wc.width = targetW;
                wc.height = targetH;
            }
            const dpr = logicalW > 0 ? (targetW / logicalW) : 1;
            if (typeof wctx.setTransform === 'function') {
                wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
            return wctx;
        },

        resetStainCache() {
            if (this._stainTiles) this._stainTiles.clear();
            if (this._waterCtx && typeof this._waterCtx.clearRect === 'function') {
                this._waterCtx.clearRect(0, 0, this.logicalW || 600, this.logicalH || 600);
            }
            this._stainCacheRef = null;
            this._stainCacheLen = -1;
            this._stainCacheFirst = null;
            this._stainCacheLast = null;
        },

        getObstacleLayerRank(o) {
            if (!o) return 0;
            if (o.isBlack || (o.element && o.element.classList && o.element.classList.contains('black'))) return 3;
            if (o.isBrick || o.isDestructible || (o.element && o.element.classList && o.element.classList.contains('brick'))) return 2;
            return 1; // isSlow (zonas azules) sobre terreno
        },

        _getEnemySprite(type, variant = 0) {
            if (!this._enemySprites) this._enemySprites = {};
            const useTextured =
                typeof BEAST_TEXTURES !== 'undefined' &&
                BEAST_TEXTURES &&
                typeof BEAST_TEXTURES.isSupportedTexturedBeast === 'function' &&
                BEAST_TEXTURES.isSupportedTexturedBeast(type) &&
                typeof BEAST_TEXTURES.buildBeastSpriteCanvas === 'function';
            const normVariant = useTextured ? ((Math.floor(variant) || 0) & 3) : 0;
            const cacheKey = useTextured ? `${type}_${normVariant}` : type;
            if (this._enemySprites[cacheKey]) return this._enemySprites[cacheKey];

            if (useTextured) {
                const textured = BEAST_TEXTURES.buildBeastSpriteCanvas(type, normVariant);
                if (textured) {
                    this._enemySprites[cacheKey] = textured;
                    return textured;
                }
            }

            let r, color, rgb, spread;
            switch (type) {
                case 'fuchsia':
                    r = 20; color = '#ff00ff'; rgb = '255,0,255'; spread = 11; break;
                case 'blue':
                    r = 45; color = '#1e6cff'; rgb = '30,108,255'; spread = 15; break;
                case 'green':
                    r = 80; color = '#00ff00'; rgb = '0,255,0'; spread = 20; break;
                default:
                    r = 10; color = '#ff9a00'; rgb = '255,154,0'; spread = 5; break;
            }

            const pad = spread + 2;
            const size = (r + pad) * 2;
            const dpr = 2;
            const off = document.createElement('canvas');
            off.width = size * dpr;
            off.height = size * dpr;
            const octx = off.getContext('2d');
            octx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const cx = r + pad;
            const cy = r + pad;
            const grad = octx.createRadialGradient(cx, cy, Math.max(0, r - 1), cx, cy, r + spread);
            grad.addColorStop(0, `rgba(${rgb},0.24)`);
            grad.addColorStop(0.45, `rgba(${rgb},0.06)`);
            grad.addColorStop(1, `rgba(${rgb},0)`);

            octx.fillStyle = grad;
            octx.beginPath();
            octx.arc(cx, cy, r + spread, 0, Math.PI * 2);
            octx.fill();

            if (type === 'blue') {
                // Círculo exterior más claro tirando a celeste (aura ralentizadora, no sólida)
                const auraGrad = octx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r);
                auraGrad.addColorStop(0, 'rgba(64, 196, 255, 0.34)');
                auraGrad.addColorStop(0.65, 'rgba(110, 224, 255, 0.24)');
                auraGrad.addColorStop(1, 'rgba(155, 240, 255, 0.14)');
                octx.fillStyle = auraGrad;
                octx.beginPath();
                octx.arc(cx, cy, r, 0, Math.PI * 2);
                octx.fill();

                octx.strokeStyle = 'rgba(145, 236, 255, 0.78)';
                octx.lineWidth = 2;
                octx.beginPath();
                octx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
                octx.stroke();

                // Círculo interno sólido (núcleo colisionable)
                const coreR = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                    ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.coreRadius
                    : 24;
                octx.fillStyle = '#0c43b8';
                octx.beginPath();
                octx.arc(cx, cy, coreR, 0, Math.PI * 2);
                octx.fill();

                octx.strokeStyle = '#3898ff';
                octx.lineWidth = 2;
                octx.beginPath();
                octx.arc(cx, cy, coreR - 1, 0, Math.PI * 2);
                octx.stroke();

                octx.fillStyle = '#06266e';
                octx.beginPath();
                octx.arc(cx, cy, coreR * 0.52, 0, Math.PI * 2);
                octx.fill();
            } else {
                octx.fillStyle = color;
                octx.beginPath();
                octx.arc(cx, cy, r, 0, Math.PI * 2);
                octx.fill();
            }

            const entry = { canvas: off, half: r + pad };
            this._enemySprites[cacheKey] = entry;
            return entry;
        },

        _traceVioletAuraPath(ctx, ptsX, ptsY, count) {
            ctx.beginPath();
            const firstMidX = (ptsX[count - 1] + ptsX[0]) * 0.5;
            const firstMidY = (ptsY[count - 1] + ptsY[0]) * 0.5;
            ctx.moveTo(firstMidX, firstMidY);
            for (let i = 0; i < count; i++) {
                const next = (i + 1) % count;
                const midX = (ptsX[i] + ptsX[next]) * 0.5;
                const midY = (ptsY[i] + ptsY[next]) * 0.5;
                ctx.quadraticCurveTo(ptsX[i], ptsY[i], midX, midY);
            }
            ctx.closePath();
        },

        drawVioletBeast(e, pos) {
            const ctx = this.ctx;
            const now = this._frameNow;
            const coreR = Number.isFinite(e.coreRadius) ? e.coreRadius : 40;
            const outerR = Number.isFinite(e.outerRadius) ? e.outerRadius : (e.radius || 160);
            const radii = e.auraRadii;
            const count = Array.isArray(radii) && radii.length >= 12 ? radii.length : 48;
            const angleStep = (Math.PI * 2) / count;

            ctx.save();
            ctx.translate(pos.sx, pos.sy);

            const ptsX = this._violetPtsX;
            const ptsY = this._violetPtsY;
            ptsX.length = count;
            ptsY.length = count;
            const span = Math.max(1, outerR - coreR);
            for (let i = 0; i < count; i++) {
                const ang = i * angleStep;
                const baseR = Array.isArray(radii) && radii.length === count ? radii[i] : outerR;
                const openRatio = Math.max(0, Math.min(1, (baseR - coreR) / span));
                const wobble =
                    Math.sin(now * 0.0032 + i * 0.42 + e.x * 0.01) * 2.5 * openRatio +
                    Math.cos(now * 0.0019 - i * 0.25 + e.y * 0.01) * 1.1 * openRatio;
                const rr = Math.max(coreR * 0.85, Math.min(baseR, baseR + wobble));
                ptsX[i] = Math.cos(ang) * rr;
                ptsY[i] = Math.sin(ang) * rr;
            }

            if (!this._violetGradCache || this._violetGradCache.coreR !== coreR || this._violetGradCache.outerR !== outerR) {
                const auraGrad = ctx.createRadialGradient(0, 0, coreR * 0.72, 0, 0, outerR);
                auraGrad.addColorStop(0, 'rgba(96, 20, 168, 0.34)');
                auraGrad.addColorStop(0.55, 'rgba(136, 48, 212, 0.20)');
                auraGrad.addColorStop(0.88, 'rgba(164, 72, 232, 0.24)');
                auraGrad.addColorStop(1, 'rgba(198, 122, 255, 0.30)');
                const coreGlow = ctx.createRadialGradient(0, 0, coreR * 0.6, 0, 0, coreR + 14);
                coreGlow.addColorStop(0, 'rgba(157, 78, 221, 0.42)');
                coreGlow.addColorStop(1, 'rgba(157, 78, 221, 0)');
                this._violetGradCache = { coreR, outerR, auraGrad, coreGlow };
            }

            // 1) Base traslúcida adaptativa + textura interior de viscosidad recortada al contorno
            this._traceVioletAuraPath(ctx, ptsX, ptsY, count);
            ctx.fillStyle = this._violetGradCache.auraGrad;
            ctx.fill();

            if (typeof ctx.clip === 'function') {
                ctx.save();
                this._traceVioletAuraPath(ctx, ptsX, ptsY, count);
                ctx.clip();

                // Patrón mucoso toroidal en doble deriva lenta (mantiene transparencia para ver suelo y absorciones)
                const slimePat = this._ensureVioletSlimePattern();
                if (slimePat && typeof ctx.fillRect === 'function') {
                    const setOffset =
                        typeof TERRAIN_TEXTURES !== 'undefined' &&
                        TERRAIN_TEXTURES &&
                        typeof TERRAIN_TEXTURES.setPatternWorldOffset === 'function'
                            ? TERRAIN_TEXTURES.setPatternWorldOffset
                            : null;
                    const ox1 = (now * 0.0085 + e.x * 0.15) % 128;
                    const oy1 = (now * 0.0055 + e.y * 0.15) % 128;
                    if (setOffset) setOffset(slimePat, ox1, oy1);
                    ctx.globalAlpha = 0.85;
                    ctx.fillStyle = slimePat;
                    ctx.fillRect(-outerR - 6, -outerR - 6, (outerR + 6) * 2, (outerR + 6) * 2);

                    const ox2 = (-now * 0.0055 + e.y * 0.12 + 43) % 128;
                    const oy2 = (now * 0.0075 - e.x * 0.12 + 71) % 128;
                    if (setOffset) setOffset(slimePat, ox2, oy2);
                    ctx.globalAlpha = 0.52;
                    ctx.fillRect(-outerR - 6, -outerR - 6, (outerR + 6) * 2, (outerR + 6) * 2);
                    ctx.globalAlpha = 1;
                }

                // Filamentos viscosos radiales elásticos conectando el núcleo con los lóbulos exteriores
                if (typeof ctx.quadraticCurveTo === 'function') {
                    const strandCount = 8;
                    for (let s = 0; s < strandCount; s++) {
                        const baseAng = (s / strandCount) * Math.PI * 2 + now * 0.00028 * (s % 2 === 0 ? 1 : -1);
                        const tipAng = baseAng + Math.sin(now * 0.0018 + s * 1.4) * 0.18;
                        const maxLocalR = typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.getAdaptedAuraRadiusAtAngle
                            ? VIOLET_BEAST_LOGIC.getAdaptedAuraRadiusAtAngle(radii, tipAng, outerR)
                            : outerR;
                        const endR = Math.max(coreR + 12, Math.min(maxLocalR - 5, coreR + (maxLocalR - coreR) * (0.72 + 0.18 * Math.sin(now * 0.002 + s))));
                        const midR = (coreR * 0.9 + endR) * 0.52;
                        const bendAng = (baseAng + tipAng) * 0.5 + Math.cos(now * 0.0025 + s * 2.1) * 0.24;

                        ctx.strokeStyle = s % 2 === 0 ? 'rgba(196, 114, 255, 0.20)' : 'rgba(150, 62, 224, 0.22)';
                        ctx.lineWidth = 4.2 + (s % 2) * 1.6;
                        ctx.lineCap = 'round';
                        ctx.beginPath();
                        ctx.moveTo(Math.cos(baseAng) * (coreR * 0.88), Math.sin(baseAng) * (coreR * 0.88));
                        ctx.quadraticCurveTo(
                            Math.cos(bendAng) * midR,
                            Math.sin(bendAng) * midR,
                            Math.cos(tipAng) * endR,
                            Math.sin(tipAng) * endR
                        );
                        ctx.stroke();
                    }
                }

                // Burbujas / vacuolas gelatinosas traslúcidas con reflejo húmedo de tensión superficial
                for (let m = 0; m < 7; m++) {
                    const mAng = now * 0.00085 * (m % 2 === 0 ? 1 : -1) + m * 0.91;
                    const maxLocalR = typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.getAdaptedAuraRadiusAtAngle
                        ? VIOLET_BEAST_LOGIC.getAdaptedAuraRadiusAtAngle(radii, mAng, outerR)
                        : outerR;
                    const orbitDist = Math.min(maxLocalR - 12, coreR + 26 + (m % 3) * 28 + Math.sin(now * 0.0016 + m) * 6);
                    if (orbitDist > coreR + 8) {
                        const mx = Math.cos(mAng) * orbitDist;
                        const my = Math.sin(mAng) * orbitDist;
                        const vr = 4.2 + (m % 3) * 1.9;

                        ctx.fillStyle = 'rgba(164, 74, 236, 0.24)';
                        ctx.beginPath();
                        ctx.arc(mx, my, vr, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.strokeStyle = 'rgba(244, 218, 255, 0.56)';
                        ctx.lineWidth = 1.1;
                        ctx.beginPath();
                        ctx.arc(mx, my, vr * 0.72, -Math.PI * 0.92, -Math.PI * 0.18);
                        ctx.stroke();
                    }
                }

                ctx.restore();
            }

            // 2) Menisco gelatinoso doble sobre el borde exterior (sin opacar el interior)
            this._traceVioletAuraPath(ctx, ptsX, ptsY, count);
            ctx.strokeStyle = 'rgba(138, 44, 226, 0.20)';
            ctx.lineWidth = 5.5;
            ctx.stroke();

            ctx.strokeStyle = 'rgba(226, 182, 255, 0.66)';
            ctx.lineWidth = 1.75;
            ctx.stroke();

            // 3) Núcleo central texturizado rugoso con úlceras (40 px)
            const pulse = 1 + 0.025 * Math.sin(now * 0.0038 + e.y * 0.01);
            const drawCoreR = coreR * pulse;

            ctx.fillStyle = this._violetGradCache.coreGlow;
            ctx.beginPath();
            ctx.arc(0, 0, drawCoreR + 14, 0, Math.PI * 2);
            ctx.fill();

            const hasTexturedViolet =
                typeof BEAST_TEXTURES !== 'undefined' &&
                BEAST_TEXTURES &&
                typeof BEAST_TEXTURES.isSupportedTexturedBeast === 'function' &&
                BEAST_TEXTURES.isSupportedTexturedBeast('violet');
            const variant = hasTexturedViolet && typeof BEAST_TEXTURES.getEnemyVariantIndex === 'function'
                ? BEAST_TEXTURES.getEnemyVariantIndex(e)
                : 0;
            const sprite = hasTexturedViolet ? this._getEnemySprite('violet', variant) : null;

            if (sprite && sprite.canvas && typeof ctx.drawImage === 'function') {
                const scaleFactor = drawCoreR / Math.max(1, sprite.radius || coreR);
                const drawHalf = sprite.half * scaleFactor;
                const sway = Math.sin(now * 0.0019 + variant * 1.6 + (e.x || 0) * 0.01) * 0.055;
                ctx.save();
                if (typeof ctx.rotate === 'function') ctx.rotate(sway);
                ctx.drawImage(sprite.canvas, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
                ctx.restore();
            } else {
                ctx.fillStyle = '#5a189a';
                ctx.beginPath();
                ctx.arc(0, 0, drawCoreR, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = '#c77dff';
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                ctx.arc(0, 0, drawCoreR - 1.2, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#240046';
                ctx.beginPath();
                ctx.arc(0, 0, drawCoreR * 0.52, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        },

        drawBlueBeast(e, pos) {
            const ctx = this.ctx;
            const now = this._frameNow;
            const defaultCore = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.coreRadius
                : 24;
            const coreR = Number.isFinite(e.coreRadius) ? e.coreRadius : defaultCore;
            const outerR = Number.isFinite(e.outerRadius) ? e.outerRadius : (e.radius || 45);
            const isGrazed = Boolean(e.auraSlowed || e.slowZonesCount > 0);
            const count = 32;
            const angleStep = (Math.PI * 2) / count;

            ctx.save();
            ctx.translate(pos.sx, pos.sy);

            // Contorno celeste gelatinoso con ondulación viscosa viva
            const ptsX = this._bluePtsX;
            const ptsY = this._bluePtsY;
            ptsX.length = count;
            ptsY.length = count;
            const wobbleAmp = isGrazed ? 2.1 : 1.55;
            for (let i = 0; i < count; i++) {
                const ang = i * angleStep;
                const wobble =
                    Math.sin(now * 0.0042 + i * 0.58 + (e.x || 0) * 0.015) * wobbleAmp +
                    Math.cos(now * 0.0026 - i * 0.37 + (e.y || 0) * 0.015) * (wobbleAmp * 0.45);
                const rr = Math.max(coreR + 6, outerR + wobble);
                ptsX[i] = Math.cos(ang) * rr;
                ptsY[i] = Math.sin(ang) * rr;
            }

            if (!this._blueGradCache || this._blueGradCache.coreR !== coreR || this._blueGradCache.outerR !== outerR) {
                const auraGrad = ctx.createRadialGradient(0, 0, coreR * 0.65, 0, 0, outerR + 3);
                auraGrad.addColorStop(0, 'rgba(34, 168, 255, 0.34)');
                auraGrad.addColorStop(0.55, 'rgba(84, 214, 255, 0.22)');
                auraGrad.addColorStop(0.86, 'rgba(132, 236, 255, 0.26)');
                auraGrad.addColorStop(1, 'rgba(172, 246, 255, 0.32)');
                const coreGlow = ctx.createRadialGradient(0, 0, coreR * 0.55, 0, 0, coreR + 11);
                coreGlow.addColorStop(0, 'rgba(30, 128, 255, 0.44)');
                coreGlow.addColorStop(1, 'rgba(30, 128, 255, 0)');
                this._blueGradCache = { coreR, outerR, auraGrad, coreGlow };
            }

            // 1) Base celeste traslúcida + textura viscosa recortada al contorno de la aureola
            this._traceVioletAuraPath(ctx, ptsX, ptsY, count);
            ctx.fillStyle = this._blueGradCache.auraGrad;
            ctx.fill();

            if (typeof ctx.clip === 'function') {
                ctx.save();
                this._traceVioletAuraPath(ctx, ptsX, ptsY, count);
                ctx.clip();

                const slimePat = this._ensureBlueSlimePattern();
                if (slimePat && typeof ctx.fillRect === 'function') {
                    const setOffset =
                        typeof TERRAIN_TEXTURES !== 'undefined' &&
                        TERRAIN_TEXTURES &&
                        typeof TERRAIN_TEXTURES.setPatternWorldOffset === 'function'
                            ? TERRAIN_TEXTURES.setPatternWorldOffset
                            : null;
                    const ox1 = (now * 0.011 + (e.x || 0) * 0.16) % 128;
                    const oy1 = (now * 0.007 + (e.y || 0) * 0.16) % 128;
                    if (setOffset) setOffset(slimePat, ox1, oy1);
                    ctx.globalAlpha = 0.88;
                    ctx.fillStyle = slimePat;
                    ctx.fillRect(-outerR - 6, -outerR - 6, (outerR + 6) * 2, (outerR + 6) * 2);

                    const ox2 = (-now * 0.0075 + (e.y || 0) * 0.14 + 37) % 128;
                    const oy2 = (now * 0.0095 - (e.x || 0) * 0.14 + 83) % 128;
                    if (setOffset) setOffset(slimePat, ox2, oy2);
                    ctx.globalAlpha = 0.54;
                    ctx.fillRect(-outerR - 6, -outerR - 6, (outerR + 6) * 2, (outerR + 6) * 2);
                    ctx.globalAlpha = 1;
                }

                // Filamentos mucosos celestes conectando el núcleo con la membrana exterior
                if (typeof ctx.quadraticCurveTo === 'function') {
                    const strandCount = 6;
                    for (let s = 0; s < strandCount; s++) {
                        const baseAng = (s / strandCount) * Math.PI * 2 + now * 0.00042 * (s % 2 === 0 ? 1 : -1);
                        const tipAng = baseAng + Math.sin(now * 0.0024 + s * 1.3) * 0.22;
                        const endR = coreR + (outerR - coreR) * (0.74 + 0.16 * Math.sin(now * 0.0026 + s));
                        const midR = (coreR * 0.9 + endR) * 0.52;
                        const bendAng = (baseAng + tipAng) * 0.5 + Math.cos(now * 0.0031 + s * 1.9) * 0.28;

                        ctx.strokeStyle = s % 2 === 0 ? 'rgba(130, 234, 255, 0.28)' : 'rgba(56, 186, 255, 0.26)';
                        ctx.lineWidth = 2.6 + (s % 2) * 0.9;
                        ctx.lineCap = 'round';
                        ctx.beginPath();
                        ctx.moveTo(Math.cos(baseAng) * (coreR * 0.86), Math.sin(baseAng) * (coreR * 0.86));
                        ctx.quadraticCurveTo(
                            Math.cos(bendAng) * midR,
                            Math.sin(bendAng) * midR,
                            Math.cos(tipAng) * endR,
                            Math.sin(tipAng) * endR
                        );
                        ctx.stroke();
                    }
                }

                // Vacuolas gelatinosas celestes con brillo húmedo de tensión superficial
                for (let m = 0; m < 5; m++) {
                    const mAng = now * 0.0012 * (m % 2 === 0 ? 1 : -1) + m * 1.25;
                    const orbitDist = coreR + 7 + (m % 2) * 7 + Math.sin(now * 0.0022 + m) * 2.5;
                    if (orbitDist < outerR - 4) {
                        const mx = Math.cos(mAng) * orbitDist;
                        const my = Math.sin(mAng) * orbitDist;
                        const vr = 2.4 + (m % 3) * 0.9;

                        ctx.fillStyle = 'rgba(110, 224, 255, 0.28)';
                        ctx.beginPath();
                        ctx.arc(mx, my, vr, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.strokeStyle = 'rgba(224, 252, 255, 0.68)';
                        ctx.lineWidth = 0.95;
                        ctx.beginPath();
                        ctx.arc(mx, my, vr * 0.72, -Math.PI * 0.92, -Math.PI * 0.18);
                        ctx.stroke();
                    }
                }

                ctx.restore();
            }

            // 2) Menisco gelatinoso celeste doble sobre el borde exterior
            this._traceVioletAuraPath(ctx, ptsX, ptsY, count);
            ctx.strokeStyle = isGrazed ? 'rgba(92, 222, 255, 0.34)' : 'rgba(56, 189, 255, 0.24)';
            ctx.lineWidth = isGrazed ? 5.2 : 4.2;
            ctx.stroke();

            ctx.strokeStyle = isGrazed ? 'rgba(216, 252, 255, 0.92)' : 'rgba(170, 244, 255, 0.78)';
            ctx.lineWidth = isGrazed ? 2.1 : 1.65;
            ctx.stroke();

            // 3) Núcleo central texturizado rugoso con úlceras (24 px) en azul cobalto/eléctrico
            const pulse = 1 + 0.028 * Math.sin(now * 0.0038 + (e.x || 0) * 0.01);
            const drawCoreR = coreR * pulse;

            ctx.fillStyle = this._blueGradCache.coreGlow;
            ctx.beginPath();
            ctx.arc(0, 0, drawCoreR + 11, 0, Math.PI * 2);
            ctx.fill();

            const hasTexturedBlue =
                typeof BEAST_TEXTURES !== 'undefined' &&
                BEAST_TEXTURES &&
                typeof BEAST_TEXTURES.isSupportedTexturedBeast === 'function' &&
                BEAST_TEXTURES.isSupportedTexturedBeast('blue');
            const variant = hasTexturedBlue && typeof BEAST_TEXTURES.getEnemyVariantIndex === 'function'
                ? BEAST_TEXTURES.getEnemyVariantIndex(e)
                : 0;
            const sprite = hasTexturedBlue ? this._getEnemySprite('blue', variant) : null;

            if (sprite && sprite.canvas && typeof ctx.drawImage === 'function') {
                const scaleFactor = drawCoreR / Math.max(1, sprite.radius || coreR);
                const drawHalf = sprite.half * scaleFactor;
                const sway = Math.sin(now * 0.0023 + variant * 1.7 + (e.tentacleWavePhase || 0)) * 0.07;
                ctx.save();
                if (typeof ctx.rotate === 'function') ctx.rotate(sway);
                ctx.drawImage(sprite.canvas, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
                ctx.restore();
            } else {
                ctx.fillStyle = '#0c43b8';
                ctx.beginPath();
                ctx.arc(0, 0, drawCoreR, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = '#3898ff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, drawCoreR - 1, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#06266e';
                ctx.beginPath();
                ctx.arc(0, 0, drawCoreR * 0.52, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        },

        drawEnemy(e) {
            if (!e || e.deadClass) return;
            const ctx = this.ctx;
            const pos = this.worldToScreen(e.x, e.y);
            const r = e.radius;
    
            if (pos.sx + r < -32 || pos.sx - r > this.logicalW + 32 ||
                pos.sy + r < -32 || pos.sy - r > this.logicalH + 32) return;

            if (e.type === 'violet') {
                this.drawVioletBeast(e, pos);
                return;
            }
            if (e.type === 'blue') {
                this.drawBlueBeast(e, pos);
                return;
            }
            if (e.type === 'mini-worm') {
                this.drawMiniWorm(e, pos);
                return;
            }
    
            const isTexturedBeast =
                typeof BEAST_TEXTURES !== 'undefined' &&
                BEAST_TEXTURES &&
                typeof BEAST_TEXTURES.isSupportedTexturedBeast === 'function' &&
                BEAST_TEXTURES.isSupportedTexturedBeast(e.type);
            const variant = isTexturedBeast && typeof BEAST_TEXTURES.getEnemyVariantIndex === 'function'
                ? BEAST_TEXTURES.getEnemyVariantIndex(e)
                : 0;
            const sprite = this._getEnemySprite(e.type, variant);
            const pulse = 1 + 0.03 * Math.sin(this._frameNow * 0.00333 + e.x * 0.01);
            const drawHalf = sprite.half * pulse;

            if (isTexturedBeast && typeof ctx.save === 'function' && typeof ctx.rotate === 'function') {
                const sway = Math.sin(this._frameNow * 0.0022 + variant * 1.7 + (e.tentacleWavePhase || 0)) * 0.075;
                ctx.save();
                ctx.translate(pos.sx, pos.sy);
                ctx.rotate(sway);
                ctx.drawImage(
                    sprite.canvas,
                    -drawHalf,
                    -drawHalf,
                    drawHalf * 2,
                    drawHalf * 2
                );
                ctx.restore();
            } else {
                ctx.drawImage(
                    sprite.canvas,
                    pos.sx - drawHalf,
                    pos.sy - drawHalf,
                    drawHalf * 2,
                    drawHalf * 2
                );
            }
        },

        drawTentacles() {
            if (typeof TENTACLE_SYSTEM === 'undefined' || !TENTACLE_SYSTEM.activeTentacles || TENTACLE_SYSTEM.activeTentacles.size === 0) {
                return;
            }
            const ctx = this.ctx;
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const now = this._frameNow;

            TENTACLE_SYSTEM.activeTentacles.forEach((tentacles) => {
                for (let t = 0; t < tentacles.length; t++) {
                    const tentacle = tentacles[t];
                    const segs = tentacle.segments;
                    if (!segs || segs.length === 0) continue;

                    const sx0 = segs[0].x - camX;
                    const sy0 = segs[0].y - camY;
                    const cullPad = tentacle.enemyType === 'blue' ? 240 : 140;
                    if (sx0 < -cullPad || sx0 > this.logicalW + cullPad || sy0 < -cullPad || sy0 > this.logicalH + cullPad) continue;

                    const grabbing = tentacle.isGrabbing;
                    const isBlue = tentacle.enemyType === 'blue';

                    // Tentáculos orgánicos en sintonía (Verde y bestiAzul manteniendo sus colores y largos exactos):
                    // tallo muscular cónico + vena dorsal + nódulos rugosos con úlceras/pústulas
                    const stalkFill = grabbing ? '#8f2708' : (isBlue ? '#0456b8' : '#0f5e14');
                    const stalkOutline = grabbing
                        ? 'rgba(64, 10, 2, 0.78)'
                        : (isBlue ? 'rgba(2, 28, 92, 0.84)' : 'rgba(5, 38, 8, 0.82)');
                    const veinStroke = grabbing
                        ? 'rgba(255, 142, 42, 0.55)'
                        : (isBlue ? 'rgba(110, 232, 255, 0.52)' : 'rgba(112, 238, 66, 0.45)');
                    const tipGlintFill = grabbing
                        ? 'rgba(255, 224, 128, 0.72)'
                        : (isBlue ? 'rgba(165, 245, 255, 0.72)' : 'rgba(182, 255, 76, 0.65)');

                    if (segs.length > 1) {
                        ctx.save();
                        for (let i = 0; i < segs.length - 1; i++) {
                            const a = segs[i];
                            const b = segs[i + 1];
                            const ax = a.x - camX;
                            const ay = a.y - camY;
                            const bx = b.x - camX;
                            const by = b.y - camY;
                            const dx = bx - ax;
                            const dy = by - ay;
                            const len = Math.hypot(dx, dy) || 1;
                            const px = -dy / len;
                            const py = dx / len;
                            const ra = a.size * 0.45;
                            const rb = b.size * 0.45;

                            ctx.beginPath();
                            ctx.moveTo(ax + px * ra, ay + py * ra);
                            ctx.lineTo(bx + px * rb, by + py * rb);
                            ctx.lineTo(bx - px * rb, by - py * rb);
                            ctx.lineTo(ax - px * ra, ay - py * ra);
                            ctx.closePath();

                            ctx.fillStyle = stalkFill;
                            ctx.fill();

                            ctx.strokeStyle = stalkOutline;
                            ctx.lineWidth = 1.05;
                            ctx.stroke();

                            // Vena dorsal iluminada superior-izquierda a lo largo del tentáculo
                            ctx.strokeStyle = veinStroke;
                            ctx.lineWidth = Math.max(0.9, (ra + rb) * 0.24);
                            ctx.lineCap = 'round';
                            ctx.beginPath();
                            ctx.moveTo(ax - 0.8, ay - 0.8);
                            ctx.lineTo(bx - 0.8, by - 0.8);
                            ctx.stroke();
                        }
                        ctx.restore();
                    }

                    for (let i = 0; i < segs.length; i++) {
                        const seg = segs[i];
                        const sx = seg.x - camX;
                        const sy = seg.y - camY;
                        let rad = seg.size * 0.58;
                        if (grabbing && i === segs.length - 1) {
                            rad *= 1 + 0.1 * Math.sin(now * 0.01);
                        }

                        let segAngle = tentacle.angle || 0;
                        if (i < segs.length - 1) {
                            segAngle = Math.atan2(segs[i + 1].y - seg.y, segs[i + 1].x - seg.x);
                        } else if (i > 0) {
                            segAngle = Math.atan2(seg.y - segs[i - 1].y, seg.x - segs[i - 1].x);
                        }

                        const sprite = isBlue
                            ? this._getBlueTentacleSprite((tentacle.index || 0) + i, grabbing)
                            : this._getGreenTentacleSprite((tentacle.index || 0) + i, grabbing);
                        if (sprite && sprite.canvas && typeof ctx.drawImage === 'function') {
                            const scaleFactor = rad / Math.max(1, sprite.radius || 8);
                            const drawHalf = sprite.half * scaleFactor;
                            ctx.save();
                            ctx.translate(sx, sy);
                            if (typeof ctx.rotate === 'function') {
                                ctx.rotate(segAngle * 0.25 + (i % 2 === 0 ? 0.14 : -0.14));
                            }
                            ctx.drawImage(sprite.canvas, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
                            ctx.restore();
                        } else {
                            ctx.fillStyle = grabbing
                                ? (i === 0 ? '#ff9900' : '#ffaa22')
                                : (isBlue ? (i === 0 ? '#0077ff' : (i < segs.length - 1 ? '#00bfff' : '#7be8ff')) : (i === 0 ? '#118819' : '#26ba2e'));
                            ctx.beginPath();
                            ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        if (i === segs.length - 1) {
                            // Destello purulento húmedo en la punta del tentáculo
                            ctx.fillStyle = tipGlintFill;
                            ctx.beginPath();
                            ctx.arc(sx + Math.cos(segAngle) * rad * 0.32, sy + Math.sin(segAngle) * rad * 0.32, Math.max(1.1, rad * 0.34), 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                }
            });
        },

        drawAcidPools() {
            const pools = gameState.acidPools;
            if (!pools || pools.length === 0) return;
            const ctx = this.ctx;
            const now = this._frameNow;

            for (let i = 0; i < pools.length; i++) {
                const pool = pools[i];
                const pos = this.worldToScreen(pool.x, pool.y);
                const r = pool.radius || 22;
                if (pos.sx + r * 2 < -15 || pos.sx - r * 2 > this.logicalW + 15 ||
                    pos.sy + r * 2 < -15 || pos.sy - r * 2 > this.logicalH + 15) continue;

                if (!pool.shape && typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.createAcidPoolShape) {
                    pool.shape = BLUE_BEAST_LOGIC.createAcidPoolShape(r);
                }

                const remainingRatio = Math.max(0, Math.min(1, (pool.expiresAt - now) / (pool.duration || 3200)));
                const alpha = 0.72 * Math.min(1, remainingRatio * 2);
                const shape = pool.shape;

                ctx.save();
                // Suave halo difuso sin líneas sólidas
                ctx.globalAlpha = alpha * 0.2;
                ctx.fillStyle = '#8cff00';
                ctx.beginPath();
                ctx.arc(pos.sx, pos.sy, r * 1.05, 0, Math.PI * 2);
                ctx.fill();

                if (shape && shape.clusters) {
                    for (let c = 0; c < shape.clusters.length; c++) {
                        const cl = shape.clusters[c];
                        const drift = 0.88 + 0.14 * Math.sin(now * 0.011 + cl.phase);
                        const cx = pos.sx + Math.cos(cl.angle + Math.sin(now * 0.004 + cl.phase) * 0.12) * cl.dist * drift;
                        const cy = pos.sy + Math.sin(cl.angle + Math.cos(now * 0.004 + cl.phase) * 0.12) * cl.dist * drift;
                        ctx.globalAlpha = alpha * (cl.alpha || 0.35);
                        ctx.fillStyle = cl.color || '#9eff00';
                        ctx.beginPath();
                        ctx.arc(cx, cy, cl.radius * (0.9 + 0.15 * Math.sin(now * 0.014 + cl.phase)), 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                if (shape && shape.satellites) {
                    for (let s = 0; s < shape.satellites.length; s++) {
                        const sat = shape.satellites[s];
                        const pulseDist = sat.dist * (0.94 + 0.08 * Math.sin(now * 0.013 + sat.phase));
                        const sx = pos.sx + Math.cos(sat.angle) * pulseDist;
                        const sy = pos.sy + Math.sin(sat.angle) * pulseDist;
                        ctx.globalAlpha = alpha * 0.55;
                        ctx.fillStyle = sat.color || '#a8ff00';
                        ctx.beginPath();
                        ctx.arc(sx, sy, sat.radius, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
                ctx.restore();
            }
        },

        drawAcidSpits() {
            const spits = gameState.acidSpits;
            if (!spits || spits.length === 0) return;
            const ctx = this.ctx;
            const now = this._frameNow;

            for (let i = 0; i < spits.length; i++) {
                const s = spits[i];
                const pos = this.worldToScreen(s.x, s.y);
                if (pos.sx < -32 || pos.sx > this.logicalW + 32 ||
                    pos.sy < -32 || pos.sy > this.logicalH + 32) continue;

                const ang = s.angle !== undefined ? s.angle : Math.atan2(s.vy, s.vx);
                const r = s.radius || 5;
                const tailScale = s.tailScale || 2.6;
                const widthScale = s.widthScale || 0.95;
                const asym = s.asymmetry || 0.18;
                const bulge = s.bulgeOffset || 0;
                const wPhase = s.wobblePhase || i * 1.3;
                const wSpeed = s.wobbleSpeed || 0.022;
                const wag = Math.sin(now * wSpeed + wPhase) * r * 0.36;
                const wTop = r * widthScale * (1 + asym * 0.65);
                const wBot = r * widthScale * (1 - asym * 0.65);
                const tailX = -r * tailScale;
                const noseX = r * 1.15;

                ctx.save();
                ctx.translate(pos.sx, pos.sy);
                ctx.rotate(ang);

                // Outer translucent irregular toxic drop aura
                ctx.fillStyle = 'rgba(135, 255, 0, 0.34)';
                ctx.beginPath();
                ctx.moveTo(tailX * 1.15, wag * 1.15);
                ctx.bezierCurveTo(
                    -r * 0.6, wTop * 1.48,
                    r * 0.95, wTop * 1.38,
                    noseX * 1.16, bulge * r * 0.35
                );
                ctx.bezierCurveTo(
                    r * 0.95, -wBot * 1.38,
                    -r * 0.6, -wBot * 1.48,
                    tailX * 1.15, wag * 1.15
                );
                ctx.closePath();
                ctx.fill();

                // Main irregular teardrop body
                ctx.fillStyle = '#a4ff00';
                ctx.beginPath();
                ctx.moveTo(tailX, wag);
                ctx.bezierCurveTo(
                    -r * 0.45, wTop * 1.15,
                    r * 0.85, wTop * 1.05,
                    noseX, bulge * r * 0.25
                );
                ctx.bezierCurveTo(
                    r * 0.85, -wBot * 1.05,
                    -r * 0.45, -wBot * 1.15,
                    tailX, wag
                );
                ctx.closePath();
                ctx.fill();

                // Trailing irregular micro-droplets behind the tail
                const dots = s.trailDots;
                if (dots && dots.length > 0) {
                    ctx.fillStyle = 'rgba(178, 255, 36, 0.82)';
                    for (let d = 0; d < dots.length; d++) {
                        const dot = dots[d];
                        const dx = -r * dot.dist;
                        const dy = (dot.offset * r) + wag * 0.55;
                        ctx.beginPath();
                        ctx.arc(dx, dy, r * dot.size, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                // Bright wet specular core highlight near the front of the drop
                ctx.fillStyle = '#f2ffb3';
                ctx.beginPath();
                ctx.ellipse(r * 0.36, -asym * r * 0.22, r * 0.42, r * 0.25, asym * 0.6, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        },
    
        drawProjectile(p) {
            if (!p) return;
            const ctx = this.ctx;
            // Si es un rayo (bolt), delegar en el módulo RAYO
            if (p.shape === 'bolt' && typeof RAYO !== 'undefined' && RAYO.dibujarBolt) {
                RAYO.dibujarBolt(ctx, p, (wx, wy) => this.worldToScreen(wx, wy), this.logicalW, this.logicalH);
                return;
            }
            const pos = this.worldToScreen(p.x, p.y);
            if (pos.sx < -42 || pos.sx > this.logicalW + 42 || pos.sy < -42 || pos.sy > this.logicalH + 42) return;
            const ang = p.originalAngle !== undefined ? p.originalAngle : Math.atan2(p.speedY, p.speedX);

            const texMod = typeof TERRAIN_TEXTURES !== 'undefined' ? TERRAIN_TEXTURES : null;
            if (texMod && typeof texMod.drawTexturedProjectile === 'function') {
                texMod.drawTexturedProjectile(ctx, p, pos.sx, pos.sy, ang, this._frameNow);
                return;
            }

            ctx.save();
            ctx.translate(pos.sx, pos.sy);
            ctx.rotate(ang);

            const type = p.weaponType;
            let color, len, thick;

            switch (type) {
                case 'machinegun':
                    color = '#ff3333'; len = 6; thick = 2.4; break;
                case 'sniper':
                    color = '#00ff55'; len = 14; thick = 2; break;
                case 'bazooka':
                    color = '#ff00ff'; len = 10; thick = 4.4; break;
                case 'minigun':
                    color = p.tintVariant === 1 ? '#33ffff' : '#ff00ff'; len = 7; thick = 3; break;
                case 'shotgun':
                    color = '#ffcc00';
                    len = thick = 3.2 * (0.8 + 0.4 * ((p.sizeVariation) || 0.5));
                    break;
                default: // rifle
                    color = '#7c8ca3'; len = 5; thick = 2.2; break;
            }

            ctx.fillStyle = color;
            ctx.fillRect(-len / 2, -thick / 2, len, thick);
            ctx.restore();
        },
    
        _pathRoundRect(ctx, left, top, w, h, radius) {
            ctx.beginPath();
            if (radius > 0) {
                if (typeof ctx.roundRect === 'function') {
                    ctx.roundRect(left, top, w, h, radius);
                } else {
                    const r = Math.min(radius, w / 2, h / 2);
                    ctx.moveTo(left + r, top);
                    ctx.arcTo(left + w, top, left + w, top + h, r);
                    ctx.arcTo(left + w, top + h, left, top + h, r);
                    ctx.arcTo(left, top + h, left, top, r);
                    ctx.arcTo(left, top, left + w, top, r);
                    ctx.closePath();
                }
            } else {
                ctx.rect(left, top, w, h);
            }
        },

        _drawMasonryCracks(ctx, left, top, w, h, cracks, dmgTier, rTone, gTone, bTone) {
            if (!cracks || cracks.length === 0) return;

            // Harmonize crevice and lit lip tones with each brick's own mineral shade
            const crevR = Math.max(22, Math.round(rTone * 0.20));
            const crevG = Math.max(24, Math.round(gTone * 0.21));
            const crevB = Math.max(28, Math.round(bTone * 0.24));
            const hiR = Math.min(252, rTone + 30);
            const hiG = Math.min(250, gTone + 28);
            const hiB = Math.min(242, bTone + 20);
            const minDim = Math.min(w, h);
            const lightOff = minDim >= 8 ? 0.45 : 0.3;

            ctx.save();
            if (typeof ctx.clip === 'function') {
                ctx.beginPath();
                ctx.rect(left, top, w, h);
                ctx.clip();
            }
            ctx.lineCap = 'butt';
            ctx.lineJoin = 'bevel';

            for (let c = 0; c < cracks.length; c++) {
                const seg = cracks[c];
                const pts = (Array.isArray(seg.points) && seg.points.length >= 2)
                    ? seg.points
                    : [
                        { x: seg.x0, y: seg.y0 },
                        { x: seg.midX, y: seg.midY },
                        { x: seg.endX, y: seg.endY },
                    ];
                const depth = Number.isFinite(seg.depth) ? seg.depth : 0.85;
                const widthScale = Number.isFinite(seg.widthScale) ? seg.widthScale : 1.0;
                const baseW = Math.min(0.96, Math.max(0.40, Math.min(0.90, minDim * 0.088)) * (0.86 + dmgTier * 0.035) * widthScale);

                // 1) Very subtle tight recessed trough so fissure embeds naturally into stone grain
                ctx.strokeStyle = `rgba(${crevR}, ${crevG}, ${crevB}, ${(0.14 * depth).toFixed(3)})`;
                ctx.lineWidth = baseW * 1.48;
                ctx.beginPath();
                ctx.moveTo(left + pts[0].x, top + pts[0].y);
                for (let p = 1; p < pts.length; p++) {
                    ctx.lineTo(left + pts[p].x, top + pts[p].y);
                }
                ctx.stroke();

                // 2) Fine fractured stone bevel catching light on the opposite lip
                ctx.strokeStyle = `rgba(${hiR}, ${hiG}, ${hiB}, ${(0.24 + depth * 0.08).toFixed(3)})`;
                ctx.lineWidth = Math.max(0.32, baseW * 0.72);
                ctx.beginPath();
                ctx.moveTo(left + pts[0].x + lightOff, top + pts[0].y + lightOff);
                for (let p = 1; p < pts.length; p++) {
                    ctx.lineTo(left + pts[p].x + lightOff, top + pts[p].y + lightOff);
                }
                ctx.stroke();

                // 3) Asymmetric angular chip notch right where the fracture enters the brick edge
                if (pts.length >= 2 && minDim >= 6) {
                    const p0 = pts[0];
                    const p1 = pts[1];
                    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
                    const perpX = -Math.sin(ang);
                    const perpY = Math.cos(ang);
                    const notchW = Math.max(0.65, Math.min(1.65, baseW * 1.65));
                    const notchL = Math.max(0.95, Math.min(2.4, minDim * 0.16));
                    ctx.fillStyle = `rgba(${crevR}, ${crevG}, ${crevB}, ${(0.34 * depth).toFixed(3)})`;
                    ctx.beginPath();
                    ctx.moveTo(left + p0.x + perpX * notchW, top + p0.y + perpY * notchW);
                    ctx.lineTo(left + p0.x - perpX * notchW * 0.7, top + p0.y - perpY * notchW * 0.7);
                    ctx.lineTo(left + p0.x + Math.cos(ang) * notchL, top + p0.y + Math.sin(ang) * notchL);
                    ctx.closePath();
                    ctx.fill();
                }

                // 4) Tapered, crisp stone cleavage core (wider at edge, fine hairline fading at tip)
                const segCount = Math.max(1, pts.length - 1);
                for (let p = 0; p < segCount; p++) {
                    const t = segCount > 1 ? p / (segCount - 1) : 0;
                    const rough = 0.80 + ((p * 37 + c * 19) % 5) * 0.065;
                    const segW = Math.max(0.28, baseW * (1.0 - t * 0.62));
                    const segA = Math.min(0.76, (0.48 + depth * 0.22) * (1.0 - t * 0.44) * rough);
                    ctx.strokeStyle = `rgba(${crevR}, ${crevG}, ${crevB}, ${segA.toFixed(3)})`;
                    ctx.lineWidth = segW;
                    ctx.beginPath();
                    ctx.moveTo(left + pts[p].x, top + pts[p].y);
                    ctx.lineTo(left + pts[p + 1].x, top + pts[p + 1].y);
                    ctx.stroke();
                }

                // 5) Secondary branching micro-hairlines
                if (Array.isArray(seg.branches) && seg.branches.length > 0) {
                    for (let b = 0; b < seg.branches.length; b++) {
                        const br = seg.branches[b];
                        const bPts = br && br.points;
                        if (!Array.isArray(bPts) || bPts.length < 2) continue;
                        const weight = Number.isFinite(br.weight) ? br.weight : 0.5;
                        for (let p = 0; p < bPts.length - 1; p++) {
                            const bt = bPts.length > 2 ? p / (bPts.length - 2) : 0;
                            const bw = Math.max(0.24, baseW * weight * 0.62 * (1.0 - bt * 0.48));
                            const ba = (0.30 + depth * 0.14) * (1.0 - bt * 0.44);
                            ctx.strokeStyle = `rgba(${crevR}, ${crevG}, ${crevB}, ${ba.toFixed(3)})`;
                            ctx.lineWidth = bw;
                            ctx.beginPath();
                            ctx.moveTo(left + bPts[p].x, top + bPts[p].y);
                            ctx.lineTo(left + bPts[p + 1].x, top + bPts[p + 1].y);
                            ctx.stroke();
                        }
                    }
                }

                // 6) Tiny chipped masonry pits and dust specks at fracture origin/bends
                if (Array.isArray(seg.chips) && seg.chips.length > 0) {
                    for (let k = 0; k < seg.chips.length; k++) {
                        const chip = seg.chips[k];
                        const sz = Math.max(0.45, Math.min(1.05, (chip.r || 0.45) * 1.05));
                        if (chip.shade === 'light') {
                            ctx.fillStyle = `rgba(${hiR}, ${hiG}, ${hiB}, 0.26)`;
                        } else {
                            ctx.fillStyle = `rgba(${crevR}, ${crevG}, ${crevB}, ${(0.34 * depth).toFixed(3)})`;
                        }
                        ctx.fillRect(left + chip.x - sz * 0.5, top + chip.y - sz * 0.5, sz, sz);
                    }
                }
            }

            ctx.restore();
        },

        drawObstacle(o) {
            if (!o) return;
            const ctx = this.ctx;
            const pos = this.worldToScreen(o.x, o.y);
            const w = o.width, h = o.height;
            const left = pos.sx - w / 2;
            const top = pos.sy - h / 2;

            if (left + w < 0 || left > this.logicalW || top + h < 0 || top > this.logicalH) return;

            const element = o.element;
            const patterns = this._ensurePatterns();
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const texMod = typeof TERRAIN_TEXTURES !== 'undefined' ? TERRAIN_TEXTURES : null;

            if (o.isBrick || (element && element.classList && element.classList.contains('brick'))) {
                const brickHealth = (typeof BRICK_SYSTEM !== 'undefined' && BRICK_SYSTEM) ? BRICK_SYSTEM.BRICK_HEALTH : 5;
                const dmg = o.damageLevel != null
                    ? Number(o.damageLevel)
                    : brickHealth - (o.health != null ? Number(o.health) : brickHealth);
                const clampedDmg = Math.max(0, Math.min(6, Number.isFinite(dmg) ? dmg : 0));
                const dmgTier = clampedDmg > 0 ? Math.max(1, Math.min(6, Math.ceil(clampedDmg))) : 0;
                const brickTones = [132, 160, 182, 202, 224, 240, 248];
                const baseTone = brickTones[dmgTier] || 132;
                const variation = texMod ? Math.round((texMod.hash2D(o.x, o.y, 13) - 0.5) * 18) : 0;
                const rTone = Math.max(40, Math.min(250, baseTone + variation + (dmgTier >= 3 ? 10 : 0)));
                const gTone = Math.max(40, Math.min(246, baseTone + variation));
                const bTone = Math.max(40, Math.min(242, baseTone + variation - (dmgTier >= 3 ? 10 : 6)));

                ctx.save();
                ctx.fillStyle = `rgb(${rTone},${gTone},${bTone})`;
                ctx.fillRect(left, top, w, h);

                if (patterns && patterns.stoneGrain && texMod) {
                    if (texMod.setPatternWorldOffset(patterns.stoneGrain, -camX, -camY)) {
                        ctx.globalAlpha = dmgTier >= 4 ? 0.50 : dmgTier >= 1 ? 0.44 : 0.38;
                        ctx.fillStyle = patterns.stoneGrain;
                        ctx.fillRect(left, top, w, h);
                        ctx.globalAlpha = 1;
                    }
                }

                // Bisel y juntas de mortero de ladrillo
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(left + 0.5, top + h - 0.5);
                ctx.lineTo(left + 0.5, top + 0.5);
                ctx.lineTo(left + w - 0.5, top + 0.5);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(24, 28, 34, 0.72)';
                ctx.lineWidth = 1;
                ctx.strokeRect(left + 0.5, top + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));

                // Sub-juntas trabadas si el ladrillo escalado tiene tamaño suficiente
                if (w >= 14 && h >= 7) {
                    ctx.beginPath();
                    ctx.moveTo(left + 1, top + h * 0.5);
                    ctx.lineTo(left + w - 1, top + h * 0.5);
                    ctx.moveTo(left + w * 0.5, top + 1);
                    ctx.lineTo(left + w * 0.5, top + h * 0.5);
                    ctx.stroke();
                } else if (h >= 14 && w >= 7) {
                    ctx.beginPath();
                    ctx.moveTo(left + w * 0.5, top + 1);
                    ctx.lineTo(left + w * 0.5, top + h - 1);
                    ctx.moveTo(left + 1, top + h * 0.5);
                    ctx.lineTo(left + w * 0.5, top + h * 0.5);
                    ctx.stroke();
                }

                // Grietas progresivas integradas en la textura de piedra (con bisel, desvanecido y micro-ramas)
                if (dmgTier >= 1 && texMod) {
                    const seed = texMod.hash2D(o.x, o.y, 97);
                    const cracks = texMod.computeBrickCracks(seed, dmgTier, w, h);
                    if (cracks.length > 0) {
                        this._drawMasonryCracks(ctx, left, top, w, h, cracks, dmgTier, rTone, gTone, bTone);
                    }
                }

                ctx.restore();
                return;
            }

            if (o.isBlack || (element && element.classList && element.classList.contains('black'))) {
                const radius = 6;
                this._pathRoundRect(ctx, left, top, w, h, radius);
                ctx.strokeStyle = 'rgba(0,0,0,0.48)';
                ctx.lineWidth = 6;
                ctx.stroke();

                ctx.save();
                this._pathRoundRect(ctx, left, top, w, h, radius);
                if (typeof ctx.clip === 'function') {
                    ctx.clip();
                }

                if (patterns && patterns.granite && texMod && texMod.setPatternWorldOffset(patterns.granite, -camX, -camY)) {
                    ctx.fillStyle = patterns.granite;
                    ctx.fillRect(left, top, w, h);
                } else {
                    ctx.fillStyle = '#12151b';
                    ctx.fill();
                }

                // Biselado de piedra tallada sobre el granito
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(left + 1.5, top + h - 2);
                ctx.lineTo(left + 1.5, top + 1.5);
                ctx.lineTo(left + w - 2, top + 1.5);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(left + w - 1.5, top + 2);
                ctx.lineTo(left + w - 1.5, top + h - 1.5);
                ctx.lineTo(left + 2, top + h - 1.5);
                ctx.stroke();

                ctx.restore();

                this._pathRoundRect(ctx, left, top, w, h, radius);
                ctx.strokeStyle = '#3c4452';
                ctx.lineWidth = 2;
                ctx.stroke();
                return;
            }

            // Zonas azules -> Agua con ondulaciones suaves por variación de tonos
            const radius = 6;
            const isBlueEvolved = Boolean(gameState && gameState.bluePlayerActive);
            this._pathRoundRect(ctx, left, top, w, h, radius);
            ctx.strokeStyle = isBlueEvolved ? 'rgba(80, 225, 255, 0.28)' : 'rgba(12,192,223,0.22)';
            ctx.lineWidth = 6;
            ctx.stroke();

            ctx.save();
            this._pathRoundRect(ctx, left, top, w, h, radius);
            if (typeof ctx.clip === 'function') {
                ctx.clip();
            }

            if (patterns && patterns.waterBase && texMod && texMod.setPatternWorldOffset(patterns.waterBase, -camX, -camY)) {
                ctx.fillStyle = patterns.waterBase;
                ctx.fillRect(left, top, w, h);
            } else {
                ctx.fillStyle = '#0f3460';
                ctx.fill();
            }

            if (patterns && patterns.waterCaustics && texMod) {
                const wave = texMod.computeWaterWaveOffset(this._frameNow);
                if (texMod.setPatternWorldOffset(patterns.waterCaustics, -camX + wave.x, -camY + wave.y)) {
                    ctx.globalAlpha = isBlueEvolved ? 0.92 : 0.85;
                    ctx.fillStyle = patterns.waterCaustics;
                    ctx.fillRect(left, top, w, h);
                    ctx.globalAlpha = 1;
                }
            }
            ctx.restore();

            this._pathRoundRect(ctx, left, top, w, h, radius);
            ctx.strokeStyle = isBlueEvolved ? '#5be8ff' : '#0cc0df';
            ctx.lineWidth = 2;
            ctx.stroke();
        },
    
        drawSlowZones(slowBucket) {
            if (!slowBucket || slowBucket.length === 0) return;
            const wCtx = this._ensureWaterLayer();
            if (!wCtx) {
                for (let i = 0; i < slowBucket.length; i++) this.drawObstacle(slowBucket[i]);
                return;
            }

            const ctx = this.ctx;
            const patterns = this._ensurePatterns();
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const texMod = typeof TERRAIN_TEXTURES !== 'undefined' ? TERRAIN_TEXTURES : null;
            const isBlueEvolved = Boolean(gameState && gameState.bluePlayerActive);
            const radius = 6;
            const logicalW = this.logicalW || 600;
            const logicalH = this.logicalH || 600;

            // 1) Halo exterior suave por zona sobre el fondo
            ctx.strokeStyle = isBlueEvolved ? 'rgba(80, 225, 255, 0.28)' : 'rgba(12,192,223,0.22)';
            ctx.lineWidth = 6;
            for (let i = 0; i < slowBucket.length; i++) {
                const o = slowBucket[i];
                const pos = this.worldToScreen(o.x, o.y);
                const w = o.width, h = o.height;
                const left = pos.sx - w / 2;
                const top = pos.sy - h / 2;
                if (left + w < 0 || left > logicalW || top + h < 0 || top > logicalH) continue;
                this._pathRoundRect(ctx, left, top, w, h, radius);
                ctx.stroke();
            }

            // 2) Composición en capa de agua para oscurecer intersecciones superpuestas
            wCtx.globalCompositeOperation = 'source-over';
            wCtx.globalAlpha = 1;
            wCtx.clearRect(0, 0, logicalW, logicalH);

            for (let i = 0; i < slowBucket.length; i++) {
                const o = slowBucket[i];
                const pos = this.worldToScreen(o.x, o.y);
                const w = o.width, h = o.height;
                const left = pos.sx - w / 2;
                const top = pos.sy - h / 2;
                if (left + w < 0 || left > logicalW || top + h < 0 || top > logicalH) continue;

                wCtx.save();
                this._pathRoundRect(wCtx, left, top, w, h, radius);
                wCtx.clip();

                // Oscurecer solo donde ya había agua debajo (efecto profundidad por superposición)
                wCtx.globalCompositeOperation = 'source-atop';
                wCtx.fillStyle = 'rgba(2, 8, 24, 0.48)';
                wCtx.fillRect(left, top, w, h);

                // Rellenar por detrás donde aún no había agua
                wCtx.globalCompositeOperation = 'destination-over';
                if (patterns && patterns.waterBase && texMod && texMod.setPatternWorldOffset(patterns.waterBase, -camX, -camY)) {
                    wCtx.fillStyle = patterns.waterBase;
                    wCtx.fillRect(left, top, w, h);
                } else {
                    wCtx.fillStyle = '#0f3460';
                    wCtx.fillRect(left, top, w, h);
                }
                wCtx.restore();
            }

            // 3) Ondulaciones tonales tenues y caóticas en doble fase continua sobre toda el agua
            if (patterns && patterns.waterCaustics && texMod) {
                const wave = texMod.computeWaterWaveOffset(this._frameNow);
                wCtx.save();
                wCtx.globalCompositeOperation = 'source-atop';

                if (texMod.setPatternWorldOffset(patterns.waterCaustics, -camX + wave.x, -camY + wave.y)) {
                    wCtx.globalAlpha = isBlueEvolved ? 0.85 : 0.75;
                    wCtx.fillStyle = patterns.waterCaustics;
                    wCtx.fillRect(0, 0, logicalW, logicalH);
                }
                if (texMod.setPatternWorldOffset(patterns.waterCaustics, -camX - wave.x * 0.65 + 47, -camY + wave.y * 0.8 + 83)) {
                    wCtx.globalAlpha = isBlueEvolved ? 0.45 : 0.38;
                    wCtx.fillStyle = patterns.waterCaustics;
                    wCtx.fillRect(0, 0, logicalW, logicalH);
                }

                wCtx.restore();
            }

            wCtx.globalCompositeOperation = 'source-over';
            wCtx.globalAlpha = 1;
            ctx.drawImage(this._waterCanvas, 0, 0, logicalW, logicalH);

            // 4) Borde celeste nítido por cada zona para distinguir sus límites incluso al superponerse
            ctx.strokeStyle = isBlueEvolved ? '#5be8ff' : '#0cc0df';
            ctx.lineWidth = 2;
            for (let i = 0; i < slowBucket.length; i++) {
                const o = slowBucket[i];
                const pos = this.worldToScreen(o.x, o.y);
                const w = o.width, h = o.height;
                const left = pos.sx - w / 2;
                const top = pos.sy - h / 2;
                if (left + w < 0 || left > logicalW || top + h < 0 || top > logicalH) continue;
                this._pathRoundRect(ctx, left, top, w, h, radius);
                ctx.stroke();
            }
        },

        drawObstacles() {
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const useGrid = typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.getNearbyObstacles === 'function';
            const obstacles = useGrid
                ? obstacleGrid.getNearbyObstacles(camX + this.logicalW * 0.5, camY + this.logicalH * 0.5, this.logicalW * 0.5 + 160, this._nearbyObsScratch)
                : (gameState.obstacles || []);
            const seen = this._seenObstacles;
            if (useGrid) seen.clear();

            const slowBucket = this._slowBucket;
            const brickBucket = this._brickBucket;
            const blackBucket = this._blackBucket;
            slowBucket.length = 0;
            brickBucket.length = 0;
            blackBucket.length = 0;

            for (let i = 0; i < obstacles.length; i++) {
                const o = obstacles[i];
                if (!o) continue;
                if (useGrid) {
                    if (seen.has(o)) continue;
                    seen.add(o);
                }
                if (o.element && o.element.style.display !== 'none') {
                    o.element.style.display = 'none';
                }
                if (o.x + o.width < camX || o.x - o.width > camX + this.logicalW) continue;
                if (o.y + o.height < camY || o.y - o.height > camY + this.logicalH) continue;

                const rank = this.getObstacleLayerRank(o);
                if (rank === 3) blackBucket.push(o);
                else if (rank === 2) brickBucket.push(o);
                else slowBucket.push(o);
            }

            // Orden estricto sobre terreno: 1) zonas azules, 2) paredes, 3) bloques negros
            this.drawSlowZones(slowBucket);
            for (let i = 0; i < brickBucket.length; i++) this.drawObstacle(brickBucket[i]);
            for (let i = 0; i < blackBucket.length; i++) this.drawObstacle(blackBucket[i]);
        },
    
        _drawShipWreckStain(ctx, s, originX, originY) {
            const sx = s.x - originX;
            const sy = s.y - originY;
            const rotRad = ((typeof s.shape === 'number' ? s.shape : 0.5) * 360) * (Math.PI / 180);
            const seed = Number.isFinite(s.grayValue)
                ? s.grayValue
                : (Math.abs(Math.round(s.x * 13 + s.y * 7)) % 256);
            const isBlackWreck = s.color === '#181a24' || (typeof s.size === 'number' && s.size > 1.1);
            const isBlueWreck = s.color === '#1f4280' || s.color === '#1e90ff';
            const isTurboWreck = s.color === '#d99600';

            const hullFill = isBlackWreck
                ? '#131620'
                : (isBlueWreck ? '#173263' : (isTurboWreck ? '#7a5205' : '#6e1d2b'));
            const hullEdge = isBlackWreck
                ? '#485270'
                : (isBlueWreck ? '#3767bd' : (isTurboWreck ? '#c98810' : '#b33247'));
            const scale = isBlackWreck ? 1.12 : 1.0;

            ctx.save();
            ctx.translate(sx, sy);

            // 1) Halo de hollín / quemadura radial en el piso
            ctx.globalAlpha = 0.44;
            ctx.fillStyle = '#090b10';
            ctx.beginPath();
            ctx.ellipse(0, 0, 14.5 * scale, 11.5 * scale, rotRad + 0.35, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = 0.58;
            ctx.fillStyle = '#040508';
            ctx.beginPath();
            ctx.ellipse(0, 0, 8.2 * scale, 6.8 * scale, rotRad - 0.25, 0, Math.PI * 2);
            ctx.fill();

            // Salpicaduras discretas de ceniza y esquirlas quemadas
            for (let k = 0; k < 5; k++) {
                const a = rotRad + (k * 1.2566) + ((seed % 11) * 0.14);
                const d = (8.5 + ((seed + k * 29) % 7)) * scale;
                const r = 1.1 + ((seed + k * 13) % 3) * 0.6;
                ctx.globalAlpha = 0.48;
                ctx.fillStyle = k % 2 === 0 ? '#181c24' : '#3a2218';
                ctx.beginPath();
                ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.rotate(rotRad);
            ctx.globalAlpha = typeof s.opacity === 'number' ? s.opacity : 0.92;

            // 2) Ala izquierda desprendida y torcida
            ctx.save();
            ctx.translate(-2.4 * scale, 1.4 * scale);
            ctx.rotate(-0.28);
            ctx.fillStyle = hullFill;
            ctx.beginPath();
            ctx.moveTo(-1.2 * scale, -1.6 * scale);
            ctx.lineTo(-1.2 * scale, 5.8 * scale);
            ctx.lineTo(-6.2 * scale, 5.8 * scale);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#0a0c10';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.restore();

            // 3) Ala derecha desprendida hacia el lado opuesto
            ctx.save();
            ctx.translate(2.5 * scale, 1.6 * scale);
            ctx.rotate(0.32);
            ctx.fillStyle = hullFill;
            ctx.beginPath();
            ctx.moveTo(1.2 * scale, -1.4 * scale);
            ctx.lineTo(1.2 * scale, 5.8 * scale);
            ctx.lineTo(6.3 * scale, 5.8 * scale);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#0a0c10';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.restore();

            // 4) Nariz / fuselaje central partido
            const noseTilt = (((seed % 7) - 3) * 0.08);
            ctx.save();
            ctx.translate(0.4 * scale, -1.5 * scale);
            ctx.rotate(noseTilt);
            ctx.fillStyle = hullEdge;
            ctx.beginPath();
            ctx.moveTo(0, -6.8 * scale);
            ctx.lineTo(3.4 * scale, 0.8 * scale);
            ctx.lineTo(2.6 * scale, 4.6 * scale);
            ctx.lineTo(-2.8 * scale, 4.2 * scale);
            ctx.lineTo(-3.4 * scale, 0.6 * scale);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = '#090b0f';
            ctx.lineWidth = 1.0;
            ctx.stroke();

            // Cabina astillada / oscura con reflejo tenue roto
            ctx.fillStyle = '#0a3342';
            ctx.beginPath();
            ctx.ellipse(0, 0.8 * scale, 1.45 * scale, 2.5 * scale, 0.08, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = 'rgba(125, 226, 248, 0.65)';
            ctx.lineWidth = 0.65;
            ctx.beginPath();
            ctx.moveTo(-0.8 * scale, -0.5 * scale);
            ctx.lineTo(0.4 * scale, 1.1 * scale);
            ctx.lineTo(-0.3 * scale, 2.4 * scale);
            ctx.stroke();
            ctx.restore();

            // 5) Micro-esquirlas metálicas y restos de brasa en el quiebre central
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(-1.8 * scale, 2.8 * scale, 2.1, 1.4);
            ctx.fillStyle = '#f97316';
            ctx.fillRect(0.6 * scale, 3.6 * scale, 1.7, 1.2);

            ctx.restore();
            ctx.globalAlpha = 1;
        },

        _drawSingleStain(ctx, s, originX, originY) {
            if (!s) return;
            const t = s.type;
            if (t === 'ship-wreck') {
                return;
            }
            const isRubble = t === 'brick' || t === 'brick-fragment';
            const isViscous =
                t === 'violet' ||
                t === 'acid' ||
                t === 'orange' ||
                t === 'corpse-fuchsia' ||
                t === 'corpse-green' ||
                t === 'corpse-blue';
            if (!isRubble && !isViscous) return;

            const texMod = typeof TERRAIN_TEXTURES !== 'undefined' ? TERRAIN_TEXTURES : null;
            if (isRubble) {
                if (texMod && typeof texMod.drawTexturedRubbleFragment === 'function') {
                    texMod.drawTexturedRubbleFragment(ctx, s, originX, originY);
                    return;
                }
                const sx = s.x - originX;
                const sy = s.y - originY;
                ctx.globalAlpha = 1;
                let sz = s.size || 0.5;
                sz = 2 + sz * 6;
                if (s.grayValue === undefined) {
                    s.grayValue = 100 + Math.floor(Math.random() * 80);
                }
                const gray = s.grayValue;
                ctx.fillStyle = 'rgba(' + gray + ',' + gray + ',' + gray + ',0.55)';
                if ((s.shape || 0.5) > 0.5) {
                    ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
                } else {
                    ctx.beginPath();
                    ctx.arc(sx, sy, sz * 0.5, 0, Math.PI * 2);
                    ctx.fill();
                }
                return;
            }

            if (texMod && typeof texMod.drawViscousStainBlob === 'function') {
                texMod.drawViscousStainBlob(ctx, s, originX, originY);
                return;
            }

            if (t === 'violet') {
                const r = typeof s.size === 'number' ? s.size : 6;
                const sx = s.x - originX;
                const sy = s.y - originY;
                const op = typeof s.opacity === 'number' ? s.opacity : 0.62;
                const shape = typeof s.shape === 'number' ? s.shape : 0.5;
                const ang = shape * Math.PI * 2;
                ctx.globalAlpha = op;
                ctx.fillStyle = s.color || '#2b0938';
                ctx.beginPath();
                ctx.arc(sx, sy, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.globalAlpha = op * 0.78;
                ctx.beginPath();
                ctx.arc(
                    sx + Math.cos(ang) * r * 0.58,
                    sy + Math.sin(ang) * r * 0.58,
                    Math.max(1.2, r * 0.62),
                    0,
                    Math.PI * 2
                );
                ctx.fill();
                if (r >= 4) {
                    ctx.globalAlpha = op * 0.52;
                    ctx.fillStyle = '#0e0118';
                    ctx.beginPath();
                    ctx.arc(
                        sx - Math.cos(ang) * r * 0.18,
                        sy - Math.sin(ang) * r * 0.18,
                        Math.max(1.0, r * 0.44),
                        0,
                        Math.PI * 2
                    );
                    ctx.fill();
                }
                return;
            }
            const sx = s.x - originX;
            const sy = s.y - originY;
            const r = typeof s.size === 'number'
                ? s.size * 0.75
                : (s.size === 'large' ? 5.2 : (s.size === 'small' ? 2.4 : 3.6));
            ctx.globalAlpha = typeof s.opacity === 'number' ? s.opacity : 0.3;
            ctx.fillStyle = s.color || (t === 'orange' ? '#ff7700' : '#8cff00');
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();
        },

        _isRenderableStainType(t) {
            return (
                t === 'violet' ||
                t === 'acid' ||
                t === 'orange' ||
                t === 'corpse-fuchsia' ||
                t === 'corpse-green' ||
                t === 'corpse-blue' ||
                t === 'brick' ||
                t === 'brick-fragment'
            );
        },

        _syncStainTileBuckets(stains) {
            const tileSize = 600;
            const len = stains.length;
            const first = len > 0 ? stains[0] : null;
            const last = len > 0 ? stains[len - 1] : null;

            if (
                this._stainCacheRef === stains &&
                this._stainCacheLen === len &&
                this._stainCacheFirst === first &&
                this._stainCacheLast === last
            ) {
                return;
            }

            const isAppendOnly =
                this._stainCacheRef === stains &&
                this._stainCacheLen >= 0 &&
                len >= this._stainCacheLen &&
                (this._stainCacheLen === 0 || this._stainCacheFirst === first);

            let startIdx = 0;
            if (isAppendOnly) {
                startIdx = this._stainCacheLen;
            } else {
                this._stainTiles.clear();
            }

            for (let i = startIdx; i < len; i++) {
                const s = stains[i];
                if (!s || !this._isRenderableStainType(s.type)) {
                    continue;
                }
                const tx = Math.floor(s.x / tileSize);
                const ty = Math.floor(s.y / tileSize);
                const key = `${tx},${ty}`;
                let tile = this._stainTiles.get(key);
                if (!tile) {
                    tile = { tx, ty, items: [], canvas: null, ctx: null, dirty: true, drawnCount: 0 };
                    this._stainTiles.set(key, tile);
                }
                tile.items.push(s);
                if (!isAppendOnly || !tile.canvas) {
                    tile.dirty = true;
                }
            }

            this._stainCacheRef = stains;
            this._stainCacheLen = len;
            this._stainCacheFirst = first;
            this._stainCacheLast = last;
        },

        drawStains() {
            const stains = gameState.stains || [];
            if (stains.length === 0) {
                if (this._stainCacheLen > 0) this.resetStainCache();
                return;
            }

            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const logW = this.logicalW || 600;
            const logH = this.logicalH || 600;
            const ctx = this.ctx;

            this._syncStainTileBuckets(stains);

            const tileSize = 600;
            const pad = 28;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const tileLogSize = tileSize + pad * 2;
            const tilePxSize = Math.round(tileLogSize * dpr);

            const minTx = Math.floor((camX - pad) / tileSize);
            const maxTx = Math.floor((camX + logW + pad) / tileSize);
            const minTy = Math.floor((camY - pad) / tileSize);
            const maxTy = Math.floor((camY + logH + pad) / tileSize);

            for (let tx = minTx; tx <= maxTx; tx++) {
                for (let ty = minTy; ty <= maxTy; ty++) {
                    const tile = this._stainTiles.get(`${tx},${ty}`);
                    if (!tile || tile.items.length === 0) continue;

                    if (!tile.canvas && typeof document !== 'undefined' && typeof document.createElement === 'function') {
                        const off = document.createElement('canvas');
                        if (off && typeof off.getContext === 'function') {
                            off.width = tilePxSize;
                            off.height = tilePxSize;
                            const octx = off.getContext('2d');
                            if (octx) {
                                octx.setTransform(dpr, 0, 0, dpr, 0, 0);
                                tile.canvas = off;
                                tile.ctx = octx;
                                tile.dirty = true;
                                tile.drawnCount = 0;
                            }
                        }
                    }

                    if (!tile.canvas || !tile.ctx) {
                        // Fallback directo cuando no existe canvas offscreen (p. ej. mocks mínimos)
                        const maxX = logW + 15;
                        const maxY = logH + 15;
                        for (let i = 0; i < tile.items.length; i++) {
                            const s = tile.items[i];
                            const sx = s.x - camX;
                            const sy = s.y - camY;
                            if (sx < -28 || sx > maxX + 15 || sy < -28 || sy > maxY + 15) continue;
                            this._drawSingleStain(ctx, s, camX, camY);
                        }
                        ctx.globalAlpha = 1;
                        continue;
                    }

                    if (tile.dirty) {
                        const octx = tile.ctx;
                        octx.clearRect(0, 0, tileLogSize, tileLogSize);
                        const originX = tx * tileSize - pad;
                        const originY = ty * tileSize - pad;
                        for (let i = 0; i < tile.items.length; i++) {
                            this._drawSingleStain(octx, tile.items[i], originX, originY);
                        }
                        octx.globalAlpha = 1;
                        tile.drawnCount = tile.items.length;
                        tile.dirty = false;
                    } else if ((tile.drawnCount || 0) < tile.items.length) {
                        const octx = tile.ctx;
                        const originX = tx * tileSize - pad;
                        const originY = ty * tileSize - pad;
                        for (let i = tile.drawnCount || 0; i < tile.items.length; i++) {
                            this._drawSingleStain(octx, tile.items[i], originX, originY);
                        }
                        octx.globalAlpha = 1;
                        tile.drawnCount = tile.items.length;
                    }

                    ctx.drawImage(
                        tile.canvas,
                        tx * tileSize - pad - camX,
                        ty * tileSize - pad - camY,
                        tileLogSize,
                        tileLogSize
                    );
                }
            }
            ctx.globalAlpha = 1;
        },
    
        // ========== SISTEMA DE PARTÍCULAS (POOL + CAP + FÍSICA LIGERA) ==========
        particles: [],
        _particlePool: [],
        MAX_PARTICLES: 1800,
        MAX_RAM_STAINS: 5500,

        _acquireParticle() {
            return this._particlePool.length > 0 ? this._particlePool.pop() : {};
        },

        _releaseParticle(p) {
            if (!p || this._particlePool.length >= this.MAX_PARTICLES) return;
            p.points = null;
            p.branches = null;
            p.gradientStops = null;
            p.followPlayer = false;
            p.coreColor = null;
            p.z = 0;
            p.vz = 0;
            p.zGravity = 0;
            p.curveAx = 0;
            p.curveAy = 0;
            p.hasZPhysics = false;
            p.bounced = false;
            p.stampStainType = null;
            p.stampColor = null;
            p.stampSize = 0;
            p.stampOpacity = 0.36;
            p.stamped = false;
            this._particlePool.push(p);
        },

        _stampDropletFloorStain(p) {
            if (!p || !p.stampStainType) return;
            const activeGs = (typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.stains))
                ? gameState
                : (typeof window !== 'undefined' && window.gameState && Array.isArray(window.gameState.stains) ? window.gameState : null);
            if (!activeGs) return;
            const stains = activeGs.stains;
            const maxRam = this.MAX_RAM_STAINS || 5500;
            if (stains.length >= maxRam) {
                let removed = 0;
                for (let i = 0; i < stains.length && removed < 400; i++) {
                    const t = stains[i] && stains[i].type;
                    if (t !== 'brick' && t !== 'brick-fragment' && t !== 'ship-wreck') {
                        stains.splice(i, 1);
                        i--;
                        removed++;
                    }
                }
                if (removed === 0) {
                    stains.splice(0, 400);
                }
                if (typeof this.resetStainCache === 'function') {
                    this.resetStainCache();
                }
            }
            if (p.stampStainType === 'violet') {
                activeGs.hasVioletStains = true;
            }
            stains.push({
                element: null,
                type: p.stampStainType,
                x: p.x,
                y: p.y,
                size: p.stampSize || p.size || 3,
                color: p.stampColor || p.color || '#ffffff',
                opacity: p.stampOpacity !== undefined ? p.stampOpacity : 0.36,
                shape: Number((p.seed || 0.5).toFixed ? p.seed.toFixed(2) : 0.5),
                createdAt: this._frameNow || Date.now()
            });
        },

        _isCriticalParticleShape(shape) {
            return (
                shape === 'bolt' ||
                shape === 'flame' ||
                shape === 'fire-wisp' ||
                shape === 'short-spark' ||
                shape === 'muzzle-flash' ||
                shape === 'shockwave' ||
                shape === 'glow' ||
                shape === 'collision-flash'
            );
        },

        // Crea una partícula reutilizando del pool. Coords en ESPACIO MUNDO.
        spawnParticle(opts) {
            if (!(window.USE_CANVAS_RENDER || USE_CANVAS_RENDER)) return;
            const arr = this.particles;
            const shape = opts.shape || 'circle';

            if (arr.length >= this.MAX_PARTICLES) {
                let evictIdx = -1;
                for (let i = 0; i < arr.length; i++) {
                    if (!this._isCriticalParticleShape(arr[i].shape)) {
                        evictIdx = i;
                        break;
                    }
                }
                if (evictIdx === -1) {
                    if (!this._isCriticalParticleShape(shape)) return;
                    evictIdx = 0;
                }
                const evicted = arr[evictIdx];
                if (evictIdx < arr.length - 1) {
                    arr[evictIdx] = arr[arr.length - 1];
                }
                arr.pop();
                this._releaseParticle(evicted);
            }

            const p = this._acquireParticle();
            p.x = opts.x;
            p.y = opts.y;
            p.vx = opts.vx || 0;
            p.vy = opts.vy || 0;
            p.life = opts.life || 0.5;
            p.maxLife = opts.life || 0.5;
            p.size = opts.size || 2;
            p.color = opts.color || '#ffffff';
            p.alphaDecay = opts.alphaDecay !== undefined ? opts.alphaDecay : 1;
            p.gravity = opts.gravity || 0;
            p.drag = opts.drag || 0;
            p.spin = opts.spin || 0;
            p.seed = opts.seed !== undefined
                ? opts.seed
                : (Math.abs(Math.sin((opts.x || 0) * 12.9898 + (opts.y || 0) * 78.233)) % 1);
            p.shape = shape;
            p.angle = opts.angle !== undefined ? opts.angle : 0;
            p.coreColor = opts.coreColor || '#ffffff';
            p.points = null;
            p.branches = null;
            p.strokeWidth = 0;
            p.flicker = false;
            p.baseAngle = 0;
            p.length = 0;
            p.width = 0;
            p.spikes = 0;
            p.spread = 0;
            p.ringRadius = 0;
            p.followPlayer = false;
            p.muzzleOffset = 0;
            p.spawnPlayerX = 0;
            p.spawnPlayerY = 0;
            p.spawnPlayerRot = 0;
            p.gradientStops = null;
            p.expandFrom = 0;
            p.expandTo = 0;
            p.holdUntil = 0;
            p.startLineWidth = 2;
            p.endLineWidth = 2;
            p.z = opts.z || 0;
            p.vz = opts.vz || 0;
            p.zGravity = opts.zGravity || 0;
            p.curveAx = opts.curveAx || 0;
            p.curveAy = opts.curveAy || 0;
            p.bounced = false;
            p.hasZPhysics = Boolean(opts.zGravity || opts.vz || opts.z);
            p.stampStainType = opts.stampStainType || null;
            p.stampColor = opts.stampColor || opts.color || '#ffffff';
            p.stampSize = opts.stampSize !== undefined ? opts.stampSize : p.size;
            p.stampOpacity = opts.stampOpacity !== undefined ? opts.stampOpacity : 0.36;
            p.stamped = false;

            // Preservar geometría del bolt (rayo)
            if (shape === 'bolt') {
                p.points = opts.points;
                p.branches = opts.branches;
                p.strokeWidth = opts.strokeWidth;
                p.flicker = opts.flicker;
            }
            // Preservar geometría del fogonazo direccional (muzzle-flash) y seguimiento al jugador
            if (shape === 'muzzle-flash') {
                p.baseAngle = opts.angle || 0;
                p.length = opts.length || 16;
                p.width = opts.width || 8;
                p.spikes = opts.spikes || 3;
                p.spread = opts.spread || 0.45;
                p.ringRadius = opts.ringRadius || 0;
                p.followPlayer = Boolean(opts.followPlayer);
                p.muzzleOffset = opts.muzzleOffset !== undefined ? opts.muzzleOffset : 8;
                p.spawnPlayerX = opts.spawnPlayerX;
                p.spawnPlayerY = opts.spawnPlayerY;
                p.spawnPlayerRot = opts.spawnPlayerRot;
            }
            if (shape === 'glow' && opts.gradientStops) {
                p.gradientStops = opts.gradientStops;
                p.expandFrom = opts.expandFrom !== undefined ? opts.expandFrom : p.size;
                p.expandTo = opts.expandTo !== undefined ? opts.expandTo : p.size * 1.4;
                p.holdUntil = opts.holdUntil !== undefined ? opts.holdUntil : 0;
            }
            if (shape === 'flame') {
                p.length = opts.length !== undefined ? opts.length : (p.size * 3.2);
                p.width = opts.width !== undefined ? opts.width : (p.size * 1.45);
                p.baseAngle = opts.angle !== undefined ? opts.angle : 0;
                p.spread = opts.curl !== undefined ? opts.curl : ((p.seed - 0.5) * 1.2);
                p.expandFrom = opts.expandFrom !== undefined ? opts.expandFrom : 0.42;
                p.expandTo = opts.expandTo !== undefined ? opts.expandTo : 1.15;
                const rawVar = opts.flameVariant !== undefined ? opts.flameVariant : opts.variant;
                p.flameVariant = rawVar !== undefined ? (rawVar | 0) : Math.floor(Math.random() * 12);
                p.flameTone = opts.flameTone || opts.tone || null;
                const rawFlip = opts.flameFlipY !== undefined ? opts.flameFlipY : opts.flipY;
                p.flameFlipY = Boolean(rawFlip !== undefined ? rawFlip : (Math.random() < 0.5));
                p.wobbleSpeed = opts.wobbleSpeed !== undefined ? opts.wobbleSpeed : (5.0 + Math.random() * 7.5);
            }
            if (shape === 'fire-wisp') {
                p.length = opts.length !== undefined ? opts.length : (p.size * 3.6);
                p.width = opts.width !== undefined ? opts.width : Math.max(1.4, p.size * 0.9);
                const rawVar = opts.flameVariant !== undefined ? opts.flameVariant : opts.variant;
                p.flameVariant = rawVar !== undefined ? (rawVar | 0) : Math.floor(Math.random() * 12);
                p.flameTone = opts.flameTone || opts.tone || null;
                const rawFlip = opts.flameFlipY !== undefined ? opts.flameFlipY : opts.flipY;
                p.flameFlipY = Boolean(rawFlip !== undefined ? rawFlip : (Math.random() < 0.5));
            }
            if (shape === 'shockwave' && (opts.expandFrom !== undefined || opts.expandTo !== undefined || opts.endLineWidth !== undefined)) {
                p.expandFrom = opts.expandFrom !== undefined ? opts.expandFrom : p.size * 0.3;
                p.expandTo = opts.expandTo !== undefined ? opts.expandTo : p.size * 3.3;
                p.startLineWidth = opts.startLineWidth !== undefined ? opts.startLineWidth : 2;
                p.endLineWidth = opts.endLineWidth !== undefined ? opts.endLineWidth : 2;
            }
            arr.push(p);
        },

        updateParticles(deltaTime) {
            const arr = this.particles;
            const dt = deltaTime > 0 ? deltaTime : 0;
            for (let i = arr.length - 1; i >= 0; i--) {
                const p = arr[i];
                if (p.curveAx) p.vx += p.curveAx * dt;
                if (p.curveAy) p.vy += p.curveAy * dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vy += p.gravity * dt;
                if (p.hasZPhysics) {
                    p.z += p.vz * dt;
                    p.vz -= p.zGravity * dt;
                    if (p.z <= 0) {
                        p.z = 0;
                        if (!p.stamped && p.stampStainType) {
                            p.stamped = true;
                            this._stampDropletFloorStain(p);
                        }
                        if (p.vz < -28 && !p.bounced) {
                            p.bounced = true;
                            p.vz = -p.vz * 0.16;
                            p.vx *= 0.44;
                            p.vy *= 0.44;
                            p.curveAx = 0;
                            p.curveAy = 0;
                        } else {
                            p.vz = 0;
                            p.vx *= 0.38;
                            p.vy *= 0.38;
                            p.curveAx = 0;
                            p.curveAy = 0;
                            if (p.drag < 4.6) p.drag = 4.6;
                        }
                    }
                }
                if (p.drag > 0) {
                    const damp = Math.max(0, 1 - p.drag * dt);
                    p.vx *= damp;
                    p.vy *= damp;
                }
                if (p.spin !== 0) {
                    p.angle += p.spin * dt;
                }
                p.life -= dt;
                if (p.life <= 0) {
                    const lastIdx = arr.length - 1;
                    if (i < lastIdx) {
                        arr[i] = arr[lastIdx];
                    }
                    arr.pop();
                    this._releaseParticle(p);
                }
            }
        },
    
        _drawSingleHomeBase(base) {
            if (!base || !Number.isFinite(base.x) || !Number.isFinite(base.y)) return;
            const pos = this.worldToScreen(base.x, base.y);
            if (pos.sx < -40 || pos.sx > this.logicalW + 40 || pos.sy < -40 || pos.sy > this.logicalH + 40) return;

            const ctx = this.ctx;
            const sx = pos.sx;
            const sy = pos.sy;
            const recharging = Boolean(base.recharging);
            const now = this._frameNow || Date.now();
            const spec = (typeof HOME_BASE_LOGIC !== 'undefined' && HOME_BASE_LOGIC.HOME_BASE_SPEC)
                ? HOME_BASE_LOGIC.HOME_BASE_SPEC
                : null;
            const idleRadPerMs = spec && Number.isFinite(spec.beaconIdleRadPerMs) ? spec.beaconIdleRadPerMs : 0.0065;
            const rechargeRadPerMs = spec && Number.isFinite(spec.beaconRechargeRadPerMs) ? spec.beaconRechargeRadPerMs : 0.015;
            const beaconSpeed = recharging ? rechargeRadPerMs : idleRadPerMs;

            // Exact twin of #player (16x16 centered, pointing up)
            const hw = spec ? spec.halfWidth : 8;
            const hh = spec ? spec.height * 0.5 : 8;
            const extraPx = spec ? spec.extraPeripheryPx : 1;

            ctx.save();

            // Sombra de apoyo bajo la plataforma
            ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.beginPath();
            ctx.moveTo(sx, sy - hh + 1.5);
            ctx.lineTo(sx + hw + 1.2, sy + hh + 2.0);
            ctx.lineTo(sx - hw - 1.2, sy + hh + 2.0);
            ctx.closePath();
            ctx.fill();

            // White twin triangle + 1px extra outer white periphery (lineWidth = extraPx * 2)
            ctx.beginPath();
            ctx.moveTo(sx, sy - hh);
            ctx.lineTo(sx + hw, sy + hh);
            ctx.lineTo(sx - hw, sy + hh);
            ctx.closePath();

            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.lineJoin = 'miter';
            ctx.miterLimit = 6;
            ctx.lineWidth = extraPx * 2;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();

            // Textura metálica blanco-titanio de la plataforma (sin modificar las balizas)
            const platformSprite = this._getHomeBasePlatformSprite();
            if (platformSprite && typeof ctx.drawImage === 'function') {
                ctx.drawImage(platformSprite, sx - 12, sy - 12, 24, 24);
                if (recharging) {
                    const corePulse = 0.5 + 0.5 * Math.sin(now * beaconSpeed);
                    ctx.fillStyle = `rgba(255, 48, 76, ${(0.35 + 0.45 * corePulse).toFixed(2)})`;
                    ctx.beginPath();
                    ctx.arc(sx, sy + hh * 0.34, 1.35 + corePulse * 0.45, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // Red beacon at each vertex (placed on the +1px periphery vertices, untouched)
            const verts = (typeof HOME_BASE_LOGIC !== 'undefined' && HOME_BASE_LOGIC.getHomeBaseVertices)
                ? HOME_BASE_LOGIC.getHomeBaseVertices(sx, sy, extraPx)
                : {
                    top: { x: sx, y: sy - hh - extraPx * 1.2 },
                    right: { x: sx + hw + extraPx, y: sy + hh + extraPx },
                    left: { x: sx - hw - extraPx, y: sy + hh + extraPx },
                };
            const pts = [verts.top, verts.right, verts.left];
            const beaconR = spec ? spec.beaconRadius : 1.9;

            for (let i = 0; i < pts.length; i++) {
                const vp = pts[i];
                const vPulse = 0.5 + 0.5 * Math.sin(now * beaconSpeed + i * 0.45);
                const haloR = (recharging ? 4.4 : 3.4) + vPulse * 1.6;

                ctx.fillStyle = `rgba(255, 30, 56, ${(0.28 + 0.34 * vPulse).toFixed(2)})`;
                ctx.beginPath();
                ctx.arc(vp.x, vp.y, haloR, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#ff1e38';
                ctx.beginPath();
                ctx.arc(vp.x, vp.y, beaconR, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#ffd6dc';
                ctx.beginPath();
                ctx.arc(vp.x, vp.y, 0.7, 0, Math.PI * 2);
                ctx.fill();
            }

            // Defensas armadas texturadas entre las 3 balizas rojas (bases con defenseLevel >= 1)
            this._drawBaseDefenseTurrets(ctx, base, sx, sy, extraPx, now);

            ctx.restore();
        },

        _drawBaseDefenseTurrets(ctx, base, sx, sy, extraPx, now) {
            if (!base || typeof BASE_DEFENSE_LOGIC === 'undefined' || typeof BASE_DEFENSE_TEXTURES === 'undefined') return;
            const defenseLevel = BASE_DEFENSE_LOGIC.normalizeDefenseLevel(base.defenseLevel);
            if (defenseLevel <= 0) return;

            const weapons = BASE_DEFENSE_LOGIC.getBaseDefenseWeapons(defenseLevel);
            if (!weapons.length) return;

            const sprites = BASE_DEFENSE_TEXTURES.getBaseTurretSprites();
            if (!sprites || !sprites.pedestal) return;

            const primaryId = weapons[0];
            const hasSecondary = weapons.length > 1;
            const barrelSprite = sprites.barrels[primaryId] || sprites.barrels[0];
            const mounts = BASE_DEFENSE_LOGIC.getTurretMountPositions(sx, sy, extraPx);
            const turrets = BASE_DEFENSE_LOGIC.ensureBaseTurretState(base);

            const pedSize = 5.6;
            const barrelSize = primaryId === 4 ? 9.2 : (primaryId === 5 || primaryId === 6 ? 8.3 : 7.4);

            for (let i = 0; i < mounts.length; i++) {
                const mount = mounts[i];
                const turret = turrets && turrets[i] ? turrets[i] : { angle: mount.restAngle, recoil: 0, flash: 0 };
                const angle = Number.isFinite(turret.angle) ? turret.angle : mount.restAngle;
                const recoilPx = (turret.recoil || 0) * 1.05;
                const flashAmt = turret.flash || 0;

                ctx.save();
                ctx.translate(mount.x, mount.y);

                // Pre-baked soft textured shadow beneath turret pedestal (zero ctx.filter overhead)
                if (sprites.shadowSprite) {
                    ctx.save();
                    ctx.globalAlpha = 0.42;
                    ctx.drawImage(sprites.shadowSprite, -pedSize * 0.68, -pedSize * 0.64 + 0.75, pedSize * 1.36, pedSize * 1.36);
                    ctx.restore();
                }

                // Textured brushed titanium/gunmetal turret base socket
                ctx.drawImage(sprites.pedestal, -pedSize * 0.5, -pedSize * 0.5, pedSize, pedSize);

                // Rotating weapon barrel assembly (per-pixel bump-lit, zero flat shapes)
                ctx.save();
                ctx.rotate(angle);
                if (hasSecondary && sprites.secondaryCoil) {
                    ctx.drawImage(sprites.secondaryCoil, -2.5 - recoilPx * 0.45, -3.7, 5.8, 7.4);
                }
                if (barrelSprite) {
                    ctx.drawImage(barrelSprite, -barrelSize * 0.36 - recoilPx, -barrelSize * 0.5, barrelSize, barrelSize);
                }

                // Soft feathered muzzle glow halo when firing
                if (flashAmt > 0.04 && sprites.muzzleHalo) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = Math.min(0.88, flashAmt * 0.92);
                    const tipX = barrelSize * 0.48 - recoilPx;
                    const haloR = 3.8 + flashAmt * 3.1;
                    ctx.drawImage(sprites.muzzleHalo, tipX - haloR, -haloR, haloR * 2, haloR * 2);
                    ctx.restore();
                }

                // Subtle idle breathing pulse at rear power socket for composite/armed turrets
                const pulse = 0.35 + 0.35 * Math.sin(now * 0.0055 + i * 2.1);
                if (sprites.muzzleHalo) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = hasSecondary ? (0.30 + pulse * 0.25) : (0.12 + pulse * 0.14);
                    ctx.drawImage(sprites.muzzleHalo, -2.4, -1.4, 2.8, 2.8);
                    ctx.restore();
                }

                ctx.restore();
                ctx.restore();
            }
        },

        drawHomeBase() {
            if (!gameState) return;
            const bases = (typeof HOME_BASE_LOGIC !== 'undefined' && typeof HOME_BASE_LOGIC.getAllHomeBases === 'function')
                ? HOME_BASE_LOGIC.getAllHomeBases(gameState.homeBase, gameState.homeBases)
                : (gameState.homeBase ? [gameState.homeBase] : []);
            for (let i = 0; i < bases.length; i++) {
                this._drawSingleHomeBase(bases[i]);
            }
        },

        drawBaseShockwaves() {
            if (!gameState || !Array.isArray(gameState.baseShockwaves) || gameState.baseShockwaves.length === 0) return;
            if (typeof BASE_DEFENSE_TEXTURES === 'undefined' || !BASE_DEFENSE_TEXTURES) return;
            const sprites = BASE_DEFENSE_TEXTURES.getBaseTurretSprites();
            if (!sprites || !sprites.shockwaveRing) return;

            const ctx = this.ctx;
            const waves = gameState.baseShockwaves;

            for (let i = 0; i < waves.length; i++) {
                const sw = waves[i];
                if (!sw || !Number.isFinite(sw.x) || !Number.isFinite(sw.y)) continue;

                const prog = (typeof BASE_DEFENSE_LOGIC !== 'undefined' && typeof BASE_DEFENSE_LOGIC.getShockwaveProgress === 'function')
                    ? BASE_DEFENSE_LOGIC.getShockwaveProgress(sw)
                    : { p: 0.5, ease: 0.5, curR: (sw.radius || 300) * 0.5 };
                if (prog.p >= 1) continue;

                const pos = this.worldToScreen(sw.x, sw.y);
                const maxR = Number.isFinite(sw.radius) && sw.radius > 0 ? sw.radius : 300;
                if (pos.sx < -maxR * 1.6 || pos.sx > this.logicalW + maxR * 1.6 || pos.sy < -maxR * 1.6 || pos.sy > this.logicalH + maxR * 1.6) {
                    continue;
                }

                const p = prog.p;
                const curR = Math.max(12, prog.curR);
                const seed = Number.isFinite(sw.seed) ? sw.seed : 0;

                // Soft core ignition halo early in expansion
                if (p < 0.30 && sprites.muzzleHalo) {
                    const coreAlpha = Math.pow(1 - p / 0.30, 1.8) * 0.85;
                    const coreR = 24 + p * 120;
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = coreAlpha;
                    ctx.drawImage(sprites.muzzleHalo, pos.sx - coreR, pos.sy - coreR, coreR * 2, coreR * 2);
                    ctx.restore();
                }

                // Single fast blitted primary turbulent fBM shockwave crest (diameter = curR * 2.5 aligns crest at 0.80)
                const primaryDiam = curR * 2.5;
                const primaryAlpha = Math.max(0, (1 - Math.pow(p, 1.85)) * 0.96);
                ctx.save();
                ctx.translate(pos.sx, pos.sy);
                ctx.rotate(seed * 0.01 + p * 0.38);
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = primaryAlpha;
                ctx.drawImage(sprites.shockwaveRing, -primaryDiam * 0.5, -primaryDiam * 0.5, primaryDiam, primaryDiam);
                ctx.restore();

                // Lightweight trailing vapor echo
                const lagDiam = curR * 1.88;
                const lagAlpha = Math.max(0, (1 - Math.pow(p, 1.45)) * 0.44);
                if (lagAlpha > 0.03) {
                    ctx.save();
                    ctx.translate(pos.sx, pos.sy);
                    ctx.rotate(-seed * 0.008 - p * 0.28 + 1.1);
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = lagAlpha;
                    ctx.drawImage(sprites.shockwaveRing, -lagDiam * 0.5, -lagDiam * 0.5, lagDiam, lagDiam);
                    ctx.restore();
                }

                // Keep wisp count lean (10) so old GPUs stay silky smooth
                if (sprites.shockwaveDust) {
                    const wispCount = 10;
                    const wispAlphaBase = Math.max(0, (1 - p) * 0.52);
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    for (let w = 0; w < wispCount; w++) {
                        const a = (w / wispCount) * Math.PI * 2 + seed * 0.017 + Math.sin(seed + w * 2.1) * 0.16;
                        const radialScale = 0.82 + (w % 3) * 0.09;
                        const wx = pos.sx + Math.cos(a) * curR * radialScale;
                        const wy = pos.sy + Math.sin(a) * curR * radialScale;
                        const ws = 34 + (w % 3) * 14 + p * 36;
                        ctx.globalAlpha = wispAlphaBase * (0.7 + (w % 2) * 0.3);
                        ctx.drawImage(sprites.shockwaveDust, wx - ws * 0.5, wy - ws * 0.5, ws, ws);
                    }
                    ctx.restore();
                }
            }
        },

        drawBaseEnergyShields() {
            if (!gameState || !Array.isArray(gameState.baseEnergyShields) || gameState.baseEnergyShields.length === 0) return;
            if (typeof BASE_DEFENSE_TEXTURES === 'undefined' || !BASE_DEFENSE_TEXTURES) return;
            const sprites = BASE_DEFENSE_TEXTURES.getBaseTurretSprites();
            if (!sprites || !sprites.energyShield) return;

            const ctx = this.ctx;
            const shields = gameState.baseEnergyShields;
            const now = this._frameNow || Date.now();
            const warnMs = (typeof BASE_DEFENSE_LOGIC !== 'undefined' && BASE_DEFENSE_LOGIC.BASE_ENERGY_SHIELD_SPEC)
                ? BASE_DEFENSE_LOGIC.BASE_ENERGY_SHIELD_SPEC.warnMs
                : 3500;

            for (let i = 0; i < shields.length; i++) {
                const sh = shields[i];
                if (!sh || !Number.isFinite(sh.x) || !Number.isFinite(sh.y)) continue;
                const dur = Number.isFinite(sh.durationMs) && sh.durationMs > 0 ? sh.durationMs : 20000;
                const elapsed = Number.isFinite(sh.elapsedMs) ? sh.elapsedMs : 0;
                const remaining = dur - elapsed;
                if (remaining <= 0) continue;

                const r = Number.isFinite(sh.radius) && sh.radius > 0 ? sh.radius : 200;
                const pos = this.worldToScreen(sh.x, sh.y);
                if (pos.sx < -r * 1.35 || pos.sx > this.logicalW + r * 1.35 || pos.sy < -r * 1.35 || pos.sy > this.logicalH + r * 1.35) {
                    continue;
                }

                // Soft rise-in during first 450ms, gentle breath, warning pulse in final 3.5s
                const fadeIn = Math.min(1, elapsed / 450);
                const breath = 0.88 + 0.12 * Math.sin(now * 0.0032 + (sh.seed || 0));
                const warnFlicker = remaining < warnMs
                    ? (0.45 + 0.55 * Math.abs(Math.sin(now * 0.012))) * Math.min(1, remaining / 900)
                    : 1;
                const alpha = fadeIn * breath * warnFlicker * 0.78;
                // Rim sits at 0.90 of sprite half-width -> diameter = r * (2 / 0.90) = r * 2.222
                const diam = r * 2.222;

                ctx.save();
                ctx.translate(pos.sx, pos.sy);
                ctx.rotate((sh.seed || 0) * 0.01 + elapsed * 0.00018);
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = alpha;
                ctx.drawImage(sprites.energyShield, -diam * 0.5, -diam * 0.5, diam, diam);
                ctx.restore();

                // Localized impact ripples where enemies/acid/worms were bounced back
                if (sprites.shieldRipple && Array.isArray(sh.ripples) && sh.ripples.length > 0) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    for (let k = 0; k < sh.ripples.length; k++) {
                        const rp = sh.ripples[k];
                        const rpDur = rp.durationMs || 420;
                        const rpP = Math.max(0, Math.min(1, (rp.elapsedMs || 0) / rpDur));
                        const rPos = this.worldToScreen(rp.x, rp.y);
                        const rs = 26 + rpP * 44;
                        ctx.globalAlpha = (1 - rpP) * 0.88;
                        ctx.drawImage(sprites.shieldRipple, rPos.sx - rs * 0.5, rPos.sy - rs * 0.5, rs, rs);
                    }
                    ctx.restore();
                }
            }
        },

        drawExitTriangle() {
            if (typeof gameState === 'undefined' || !gameState) return;
            const list = (Array.isArray(gameState.exitTriangles) && gameState.exitTriangles.length > 0)
                ? gameState.exitTriangles
                : (gameState.exitTriangle ? [gameState.exitTriangle] : []);
            if (list.length === 0) return;

            const ctx = this.ctx;
            const now = this._frameNow || Date.now();
            const shipLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
            const spec = shipLogic && shipLogic.EXO_BOOSTER_SPEC ? shipLogic.EXO_BOOSTER_SPEC : null;
            const worldSize = spec ? spec.worldSize : 32;
            const halfSize = worldSize * 0.5;
            const nx = spec ? spec.nozzleOffsetX : 4.7;
            const nBot = spec ? spec.nozzleBottomY : 13.6;
            const idlePalette = { outer: '#312e81', mid: '#6366f1', core: '#c7d2fe', glowRgb: '99,102,241' };
            const openSprite = this._getExoShipSprite(false);
            const lockPts = [
                { x: 0, y: -8.4 },
                { x: -7.0, y: 5.2 },
                { x: 7.0, y: 5.2 },
            ];

            for (let si = 0; si < list.length; si++) {
                const et = list[si];
                if (!et || !Number.isFinite(et.x) || !Number.isFinite(et.y)) continue;
                if (et.element && et.element.style && et.element.style.display !== 'none') {
                    et.element.style.display = 'none';
                }

                const pos = this.worldToScreen(et.x, et.y);
                if (pos.sx < -44 || pos.sx > this.logicalW + 44 || pos.sy < -44 || pos.sy > this.logicalH + 44) continue;

                const phase = si * 1.15;
                const hoverY = Math.sin(now * 0.0028 + phase) * 1.15;
                const sx = pos.sx;
                const sy = pos.sy + hoverY;
                const pulse = 0.5 + 0.5 * Math.sin(now * 0.0052 + phase);

                ctx.save();
                ctx.translate(sx, sy);
                const rotRad = (shipLogic && typeof shipLogic.resolveExoShipCanvasRotationRad === 'function')
                    ? shipLogic.resolveExoShipCanvasRotationRad(et.angle)
                    : (Number.isFinite(et.angle) ? (et.angle + Math.PI * 0.5) : 0);
                if (rotRad) {
                    ctx.rotate(rotRad);
                }

                // Sombra proyectada de la exonave en flotación
                ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
                ctx.beginPath();
                ctx.moveTo(0, -11.5);
                ctx.lineTo(14.0, 11.2);
                ctx.lineTo(-14.0, 11.2);
                ctx.closePath();
                ctx.fill();

                // Halo frío sutil alrededor del módulo modular y sus propulsores traseros
                if (typeof ctx.createRadialGradient === 'function') {
                    const aura = ctx.createRadialGradient(0, 3, 2, 0, 3, 21);
                    aura.addColorStop(0, `rgba(92, 116, 198, ${(0.22 + pulse * 0.14).toFixed(3)})`);
                    aura.addColorStop(0.6, `rgba(28, 36, 72, ${(0.12 + pulse * 0.08).toFixed(3)})`);
                    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
                    ctx.fillStyle = aura;
                    ctx.beginPath();
                    ctx.arc(0, 3, 21, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Conos de ralentí pre-ignición en los dos propulsores extra traseros
                const idleStrength = 0.24 + pulse * 0.16;
                this._drawThrusterPlume(ctx, -nx, nBot - 0.5, Math.PI / 2, idleStrength, idlePalette, 0.55, 0.78);
                this._drawThrusterPlume(ctx, nx, nBot - 0.5, Math.PI / 2, idleStrength, idlePalette, 0.55, 0.78);

                // Sprite 4x supersampleado de la exonave con cuna triangular vacía
                if (openSprite && typeof ctx.drawImage === 'function') {
                    ctx.drawImage(openSprite, -halfSize, -halfSize, worldSize, worldSize);
                } else {
                    // Fallback vectorial si no hay canvas offscreen (tests headless)
                    ctx.fillStyle = '#0f1320';
                    ctx.beginPath();
                    ctx.moveTo(0, -12.4);
                    ctx.lineTo(13.4, 9.6);
                    ctx.lineTo(-13.4, 9.6);
                    ctx.closePath();
                    ctx.fill();
                }

                // Chevrons guía pulsantes dentro de la cuna central indicando el encastre de la nave
                ctx.strokeStyle = `rgba(147, 197, 253, ${(0.32 + pulse * 0.46).toFixed(3)})`;
                ctx.lineWidth = 1.05;
                ctx.beginPath();
                ctx.moveTo(-2.8, 3.0);
                ctx.lineTo(0, 0.2);
                ctx.lineTo(2.8, 3.0);
                ctx.moveTo(-2.1, -0.8);
                ctx.lineTo(0, -2.9);
                ctx.lineTo(2.1, -0.8);
                ctx.stroke();

                // LEDs de seguro en los 3 puntos de acople
                ctx.fillStyle = `rgba(185, 228, 255, ${(0.5 + pulse * 0.45).toFixed(3)})`;
                for (let i = 0; i < lockPts.length; i++) {
                    ctx.fillRect(lockPts[i].x - 0.65, lockPts[i].y - 0.65, 1.3, 1.3);
                }

                ctx.restore();
            }
        },

        drawDetachedExoShip(deltaTime = 0) {
            const detached = typeof gameState !== 'undefined' && gameState ? gameState.detachedExoShip : null;
            if (!detached) return;

            const shipLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
            if (deltaTime > 0 && !detached._managedByLoop) {
                if (shipLogic && typeof shipLogic.stepDetachedExoShipState === 'function') {
                    const updated = shipLogic.stepDetachedExoShipState(detached, deltaTime);
                    if (!updated) {
                        gameState.detachedExoShip = null;
                        return;
                    }
                } else {
                    detached.life = (detached.life || 0) - deltaTime;
                    if (detached.life <= 0) {
                        gameState.detachedExoShip = null;
                        return;
                    }
                    detached.x += (detached.vx || 0) * deltaTime;
                    detached.y += (detached.vy || 0) * deltaTime;
                    detached.angle = (detached.angle || 0) + (detached.rotVel || 0) * deltaTime;
                }
            }

            if (!Number.isFinite(detached.x) || !Number.isFinite(detached.y)) return;
            const pos = this.worldToScreen(detached.x, detached.y);
            if (pos.sx < -60 || pos.sx > this.logicalW + 60 || pos.sy < -60 || pos.sy > this.logicalH + 60) return;

            const ctx = this.ctx;
            if (!ctx) return;
            const spec = shipLogic && shipLogic.EXO_BOOSTER_SPEC ? shipLogic.EXO_BOOSTER_SPEC : null;
            const worldSize = spec ? spec.worldSize : 32;
            const halfSize = worldSize * 0.5;
            const progress = Number.isFinite(detached.progress)
                ? Math.max(0, Math.min(1, detached.progress))
                : Math.max(0, Math.min(1, 1 - ((detached.life || 0) / Math.max(0.01, detached.maxLife || 1.8))));
            const podSpread = Number.isFinite(detached.podSpread) ? detached.podSpread : Math.max(0, Math.min(1, (progress - 0.1) / 0.45));
            const baseReveal = Number.isFinite(detached.baseReveal) ? detached.baseReveal : Math.max(0, Math.min(1, (progress - 0.28) / 0.5));
            const beaconReveal = Number.isFinite(detached.beaconReveal) ? detached.beaconReveal : Math.max(0, Math.min(1, (progress - 0.6) / 0.36));

            const rotRad = (shipLogic && typeof shipLogic.resolveExoShipCanvasRotationRad === 'function')
                ? shipLogic.resolveExoShipCanvasRotationRad(detached.angle)
                : (Number.isFinite(detached.angle) ? (detached.angle + Math.PI * 0.5) : 0);

            // 1) Halo expansivo de transformación / comienzo de nivel
            if (progress > 0.18) {
                const waveT = Math.min(1, (progress - 0.18) / 0.82);
                const waveRadius = 11 + waveT * 28;
                const waveAlpha = (1 - waveT) * 0.72;
                ctx.save();
                ctx.strokeStyle = `rgba(186, 230, 253, ${waveAlpha.toFixed(3)})`;
                ctx.lineWidth = Math.max(0.8, (1 - waveT) * 2.4);
                ctx.beginPath();
                ctx.arc(pos.sx, pos.sy, waveRadius, 0, Math.PI * 2);
                ctx.stroke();

                if (baseReveal > 0.05 && typeof ctx.createRadialGradient === 'function') {
                    const glow = ctx.createRadialGradient(pos.sx, pos.sy, 2, pos.sx, pos.sy, 22);
                    glow.addColorStop(0, `rgba(255, 255, 255, ${(baseReveal * 0.36).toFixed(3)})`);
                    glow.addColorStop(0.55, `rgba(125, 211, 252, ${(baseReveal * (1 - waveT * 0.6) * 0.28).toFixed(3)})`);
                    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
                    ctx.fillStyle = glow;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, 22, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            // 2) Casco de exonave abriéndose y desprendiendo blindaje negro lateral
            const exoAlpha = Math.max(0, 1 - Math.max(0, (progress - 0.35) / 0.52));
            if (exoAlpha > 0.02) {
                ctx.save();
                ctx.translate(pos.sx, pos.sy);
                if (rotRad) ctx.rotate(rotRad);
                ctx.globalAlpha = exoAlpha * 0.94;
                const spreadScale = 1 + podSpread * 0.24;
                if (typeof ctx.scale === 'function') {
                    ctx.scale(spreadScale, 1 + podSpread * 0.08);
                }

                const openSprite = this._getExoShipSprite(false);
                if (openSprite && typeof ctx.drawImage === 'function') {
                    ctx.drawImage(openSprite, -halfSize, -halfSize, worldSize, worldSize);
                } else {
                    ctx.fillStyle = '#0f1320';
                    ctx.beginPath();
                    ctx.moveTo(0, -12.4);
                    ctx.lineTo(13.4, 9.6);
                    ctx.lineTo(-13.4, 9.6);
                    ctx.closePath();
                    ctx.fill();
                }
                ctx.restore();
                ctx.globalAlpha = 1;
            }

            // 3) Emergencia progresiva de la nueva Base blanco-titanio + encendido de 3 balizas rojas
            if (baseReveal > 0.02) {
                const homeSpec = (typeof HOME_BASE_LOGIC !== 'undefined' && HOME_BASE_LOGIC.HOME_BASE_SPEC)
                    ? HOME_BASE_LOGIC.HOME_BASE_SPEC
                    : null;
                const hw = homeSpec ? homeSpec.halfWidth : 8;
                const hh = homeSpec ? homeSpec.height * 0.5 : 8;
                const extraPx = homeSpec ? homeSpec.extraPeripheryPx : 1;

                ctx.save();
                ctx.translate(pos.sx, pos.sy);
                if (rotRad) ctx.rotate(rotRad * (1 - baseReveal));
                ctx.globalAlpha = baseReveal;

                ctx.beginPath();
                ctx.moveTo(0, -hh);
                ctx.lineTo(hw, hh);
                ctx.lineTo(-hw, hh);
                ctx.closePath();
                ctx.fillStyle = '#ffffff';
                ctx.fill();
                ctx.lineJoin = 'miter';
                ctx.lineWidth = extraPx * 2;
                ctx.strokeStyle = '#ffffff';
                ctx.stroke();

                const platformSprite = this._getHomeBasePlatformSprite();
                if (platformSprite && typeof ctx.drawImage === 'function') {
                    ctx.drawImage(platformSprite, -12, -12, 24, 24);
                }

                if (beaconReveal > 0.02) {
                    const beaconPts = [
                        { x: 0, y: -hh - extraPx * 1.2 },
                        { x: hw + extraPx, y: hh + extraPx },
                        { x: -hw - extraPx, y: hh + extraPx },
                    ];
                    const beaconR = (homeSpec ? homeSpec.beaconRadius : 1.9) * Math.min(1, beaconReveal * 1.15);
                    for (let i = 0; i < beaconPts.length; i++) {
                        const bp = beaconPts[i];
                        ctx.fillStyle = `rgba(255, 30, 56, ${(0.45 * beaconReveal).toFixed(3)})`;
                        ctx.beginPath();
                        ctx.arc(bp.x, bp.y, beaconR * 2.1, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.fillStyle = '#ff1e38';
                        ctx.beginPath();
                        ctx.arc(bp.x, bp.y, beaconR, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                // Preview de los 3 pedestales de torreta emergiendo junto a las balizas
                if (beaconReveal > 0.45 && gameState && Number(gameState.blackTurboCount || 0) > 0 && typeof BASE_DEFENSE_LOGIC !== 'undefined' && typeof BASE_DEFENSE_TEXTURES !== 'undefined') {
                    const sprites = BASE_DEFENSE_TEXTURES.getBaseTurretSprites();
                    const previewMounts = BASE_DEFENSE_LOGIC.getTurretMountPositions(0, 0, extraPx);
                    if (sprites && sprites.pedestal) {
                        const tAlpha = Math.min(1, (beaconReveal - 0.45) / 0.55);
                        ctx.save();
                        ctx.globalAlpha = baseReveal * tAlpha;
                        for (let m = 0; m < previewMounts.length; m++) {
                            const pm = previewMounts[m];
                            ctx.drawImage(sprites.pedestal, pm.x - 2.8, pm.y - 2.8, 5.6, 5.6);
                        }
                        ctx.restore();
                    }
                }

                ctx.restore();
                ctx.globalAlpha = 1;
            }
        },

        _getCorpseSprite(corpseType, variant = 0) {
            if (!this._corpseSprites) this._corpseSprites = {};
            const normType = corpseType === 'fuxia' ? 'fuchsia' : (corpseType || 'fuchsia');
            const normVar = ((Math.floor(variant) || 0) % 4 + 4) % 4;
            const cacheKey = `${normType}_${normVar}`;
            if (this._corpseSprites[cacheKey]) return this._corpseSprites[cacheKey];

            if (
                typeof BEAST_TEXTURES !== 'undefined' &&
                BEAST_TEXTURES &&
                typeof BEAST_TEXTURES.buildBeastCorpseSpriteCanvas === 'function'
            ) {
                const sprite = BEAST_TEXTURES.buildBeastCorpseSpriteCanvas(normType, normVar);
                if (sprite) {
                    this._corpseSprites[cacheKey] = sprite;
                    return sprite;
                }
            }
            return null;
        },

        _drawSingleCorpse(corpse, alpha = 0.95) {
            if (!corpse || !Number.isFinite(corpse.x) || !Number.isFinite(corpse.y)) return;
            if (corpse.transformedEnemy && corpse.transformedEnemy.style && corpse.transformedEnemy.style.display !== 'none') {
                corpse.transformedEnemy.style.display = 'none';
            }

            const ctx = this.ctx;
            if (!ctx) return;
            const pos = this.worldToScreen(corpse.x, corpse.y);
            const rawType = corpse.variant || (corpse.isGreen ? 'green' : (corpse.isViolet ? 'violet' : (corpse.isBlue ? 'blue' : (corpse.isOrange ? 'orange' : 'fuchsia'))));
            const variant =
                (typeof BEAST_TEXTURES !== 'undefined' && BEAST_TEXTURES && typeof BEAST_TEXTURES.getCorpseVariantIndex === 'function')
                    ? BEAST_TEXTURES.getCorpseVariantIndex(corpse)
                    : (Number.isFinite(corpse.visualVariant) ? corpse.visualVariant : 0);
            const sprite = this._getCorpseSprite(rawType, variant);
            const cullR = (sprite && sprite.half) ? sprite.half + 18 : ((corpse.radius || 20) + 28);
            if (pos.sx < -cullR || pos.sx > this.logicalW + cullR || pos.sy < -cullR || pos.sy > this.logicalH + cullR) {
                return;
            }

            const now = this._frameNow || Date.now();
            const rot = Number.isFinite(corpse.impactAngle) ? (corpse.impactAngle + Math.PI) : 0;
            const heave = corpse.isPermanent ? 1 : (1 + 0.014 * Math.sin(now * 0.0024 + corpse.x * 0.03 + corpse.y * 0.02));

            ctx.save();
            ctx.translate(pos.sx, pos.sy);
            if (typeof ctx.rotate === 'function') {
                ctx.rotate(rot);
            }
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

            if (sprite && sprite.canvas && typeof ctx.drawImage === 'function') {
                const drawHalf = sprite.half * heave;
                ctx.drawImage(sprite.canvas, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);
            } else {
                const r = (corpse.radius || 20) * heave;
                ctx.fillStyle =
                    rawType === 'green' ? 'rgba(18, 138, 24, 0.72)'
                        : (rawType === 'blue' ? 'rgba(14, 72, 184, 0.72)'
                            : (rawType === 'violet' ? 'rgba(72, 16, 122, 0.72)'
                                : (rawType === 'orange' ? 'rgba(196, 74, 8, 0.72)' : 'rgba(168, 0, 128, 0.72)')));
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
            ctx.globalAlpha = 1;
        },

        drawCorpses() {
            if (typeof DIRECTED_CORPSE_SYSTEM === 'undefined' || !DIRECTED_CORPSE_SYSTEM) return;
            const permanent = DIRECTED_CORPSE_SYSTEM.permanentCorpses;
            if (Array.isArray(permanent)) {
                for (let i = 0; i < permanent.length; i++) {
                    const c = permanent[i];
                    if (c) {
                        this._drawSingleCorpse(c, 0.85);
                    }
                }
            }
            const active = DIRECTED_CORPSE_SYSTEM.activeCorpses;
            if (Array.isArray(active)) {
                for (let i = 0; i < active.length; i++) {
                    const c = active[i];
                    if (c && c.isActive) {
                        this._drawSingleCorpse(c, 0.96);
                    }
                }
            }

            const fading = DIRECTED_CORPSE_SYSTEM.fadingCorpses;
            if (Array.isArray(fading) && fading.length > 0) {
                const now = this._frameNow || Date.now();
                for (let i = fading.length - 1; i >= 0; i--) {
                    const c = fading[i];
                    if (!c) {
                        fading.splice(i, 1);
                        continue;
                    }
                    const elapsed = Math.max(0, now - (c.fadeStartAt || now));
                    const ratio = 1 - elapsed / 1500;
                    if (ratio <= 0) {
                        fading.splice(i, 1);
                        continue;
                    }
                    this._drawSingleCorpse(c, ratio * 0.96);
                }
            }
        },

        drawShipWrecks() {
            const stains = typeof gameState !== 'undefined' && gameState ? gameState.stains : null;
            if (!Array.isArray(stains) || stains.length === 0 || !this.ctx) return;
            const ctx = this.ctx;
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const logW = this.logicalW || 600;
            const logH = this.logicalH || 600;
            const pad = 42;

            for (let i = 0; i < stains.length; i++) {
                const s = stains[i];
                if (!s || s.type !== 'ship-wreck') continue;
                if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
                if (
                    s.x < camX - pad ||
                    s.x > camX + logW + pad ||
                    s.y < camY - pad ||
                    s.y > camY + logH + pad
                ) {
                    continue;
                }
                this._drawShipWreckStain(ctx, s, camX, camY);
            }
            ctx.globalAlpha = 1;
        },

        _getShipThrusterPalette() {
            if (typeof gameState === 'undefined' || !gameState) {
                return { outer: '#e94560', mid: '#ff6b81', core: '#ffd6dc', glowRgb: '233,69,96' };
            }
            if (gameState.blackTurboActive) {
                return { outer: '#312e81', mid: '#818cf8', core: '#eef2ff', glowRgb: '129,140,248' };
            }
            if (gameState.turboActive) {
                return { outer: '#ff9900', mid: '#ffcc00', core: '#ffffff', glowRgb: '255,204,0' };
            }
            if (gameState.bluePlayerActive) {
                return { outer: '#1e90ff', mid: '#66d9ff', core: '#e0f7ff', glowRgb: '30,144,255' };
            }
            if (gameState.isOnRubble) {
                return { outer: '#777777', mid: '#aaaaaa', core: '#eeeeee', glowRgb: '136,136,136' };
            }
            if (gameState.isInVioletAura || gameState.isOnVioletStain) {
                return { outer: '#9d4edd', mid: '#c77dff', core: '#f3d9ff', glowRgb: '157,78,221' };
            }
            if (gameState.isInCorpse) {
                return { outer: '#ff4d88', mid: '#ff85ad', core: '#ffe0eb', glowRgb: '255,107,157' };
            }
            return { outer: '#e94560', mid: '#ff6b81', core: '#ffe0e6', glowRgb: '233,69,96' };
        },

        _drawThrusterPlume(ctx, originX, originY, angle, strength, palette, lengthScale = 1, widthScale = 1) {
            if (!Number.isFinite(strength) || strength <= 0.02) return;
            const s = Math.min(1.3, Math.max(0, strength));
            const flicker = 0.92 + 0.11 * Math.sin((this._frameNow || 0) * 0.042 + angle * 3.1);
            const len = (3.2 + s * 14.5) * lengthScale * flicker;
            const halfW = (1.1 + s * 2.1) * widthScale;

            ctx.save();
            ctx.translate(originX, originY);
            ctx.rotate(angle);

            // Outer soft thruster glow halo
            ctx.globalAlpha = Math.min(0.45, 0.14 + s * 0.28);
            ctx.fillStyle = palette.outer;
            ctx.beginPath();
            ctx.ellipse(len * 0.36, 0, len * 0.56, halfW * 1.45, 0, 0, Math.PI * 2);
            ctx.fill();

            // Mid tapered plasma plume
            ctx.globalAlpha = Math.min(0.88, 0.26 + s * 0.58);
            ctx.fillStyle = palette.mid;
            ctx.beginPath();
            ctx.moveTo(0, -halfW);
            ctx.quadraticCurveTo(len * 0.45, -halfW * 0.72, len, 0);
            ctx.quadraticCurveTo(len * 0.45, halfW * 0.72, 0, halfW);
            ctx.closePath();
            ctx.fill();

            // Bright hot core near exhaust nozzle
            ctx.globalAlpha = Math.min(0.95, 0.32 + s * 0.6);
            ctx.fillStyle = palette.core;
            ctx.beginPath();
            ctx.moveTo(0, -halfW * 0.46);
            ctx.quadraticCurveTo(len * 0.28, -halfW * 0.3, len * 0.58, 0);
            ctx.quadraticCurveTo(len * 0.28, halfW * 0.3, 0, halfW * 0.46);
            ctx.closePath();
            ctx.fill();

            ctx.restore();
        },

        _fillPoly(ctx, pts) {
            if (!pts || pts.length < 3) return;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) {
                ctx.lineTo(pts[i].x, pts[i].y);
            }
            ctx.closePath();
            ctx.fill();
        },

        drawShipHull(ctx, sx, sy, rotRad, opts = {}) {
            const shipLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
            if (!shipLogic || typeof shipLogic.getPlayerShipHullGeometry !== 'function') return;

            const geom = shipLogic.getPlayerShipHullGeometry();
            const isSplashHit = Boolean(opts.splashHit);

            const pal = shipLogic.getPlayerShipPalette({
                blackTurboActive: Boolean(opts.blackTurboActive),
                turboActive: Boolean(opts.turboActive),
                bluePlayerActive: Boolean(opts.bluePlayerActive),
                isOnRubble: Boolean(opts.isOnRubble),
                isInVioletAura: Boolean(opts.isInVioletAura),
                isOnVioletStain: Boolean(opts.isOnVioletStain),
                isInCorpse: Boolean(opts.isInCorpse),
                slowZonesCount: opts.slowZonesCount || 0,
                splashHit: isSplashHit,
            });

            const shipState = opts.shipVisualState || {};
            const nowMs = this._frameNow || Date.now();
            let glowBlur = pal.glowBlur;
            let glowAlpha = pal.glowAlpha;
            if (
                !isSplashHit &&
                !opts.blackTurboActive &&
                !opts.turboActive &&
                !opts.bluePlayerActive &&
                !opts.isOnRubble &&
                !opts.isInVioletAura &&
                !opts.isOnVioletStain &&
                !opts.isInCorpse &&
                !(opts.slowZonesCount > 0) &&
                shipState.idleBlend > 0.01 &&
                typeof shipLogic.computeIdleRedGlow === 'function'
            ) {
                const idleGlow = shipLogic.computeIdleRedGlow(nowMs, shipState.idleBlend);
                glowBlur = idleGlow.shadowBlurPx;
                glowAlpha = idleGlow.shadowAlpha;
            }

            let drawX = sx;
            let drawY = sy;
            let extraRot = 0;
            if (opts.isOnRubble) {
                drawX += Math.sin(nowMs * 0.055) * 0.9;
                extraRot = Math.cos(nowMs * 0.055) * 0.012;
            }

            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.rotate(rotRad + extraRot);
            if (isSplashHit && typeof ctx.scale === 'function') {
                ctx.scale(1.12, 1.12);
            }

            // Exonave / propulsor extra encastrado durante Turbo Negro
            if (opts.blackTurboActive) {
                const dockedSprite = this._getExoShipSprite(true);
                const exoSize = (shipLogic.EXO_BOOSTER_SPEC && shipLogic.EXO_BOOSTER_SPEC.worldSize) || 32;
                const halfExo = exoSize * 0.5;
                if (dockedSprite && typeof ctx.drawImage === 'function') {
                    ctx.drawImage(dockedSprite, -halfExo, -halfExo, exoSize, exoSize);
                } else if (typeof shipLogic.getExoBoosterGeometry === 'function') {
                    const exoGeom = shipLogic.getExoBoosterGeometry();
                    ctx.fillStyle = '#0d1019';
                    this._fillPoly(ctx, exoGeom.leftWingPod);
                    this._fillPoly(ctx, exoGeom.rightWingPod);
                    this._fillPoly(ctx, exoGeom.noseCollar);
                }
            }

            // 1) Silueta exterior con resplandor de estado o color de escuadra remoto
            ctx.save();
            ctx.shadowColor = `rgba(${pal.glowRgb}, ${glowAlpha.toFixed(3)})`;
            ctx.shadowBlur = glowBlur;
            ctx.fillStyle = pal.wingFlat;
            this._fillPoly(ctx, geom.outline);
            ctx.restore();

            // 2) Alas planas en los triángulos rectos de ambos extremos de la base
            ctx.fillStyle = pal.wingFlat;
            this._fillPoly(ctx, geom.leftWing);
            this._fillPoly(ctx, geom.rightWing);

            // 3) Fuselaje central con degradé simétrico desde la línea central hacia afuera
            if (typeof ctx.createLinearGradient === 'function') {
                const wr = geom.wingRootX;
                const grad = ctx.createLinearGradient(-wr, 0, wr, 0);
                grad.addColorStop(0, pal.edge);
                grad.addColorStop(0.26, pal.mid);
                grad.addColorStop(0.5, pal.spine);
                grad.addColorStop(0.74, pal.mid);
                grad.addColorStop(1, pal.edge);
                ctx.fillStyle = grad;
            } else {
                ctx.fillStyle = pal.mid;
            }
            this._fillPoly(ctx, geom.fuselage);

            // 4) Líneas sutiles de encastre entre fuselaje y alas rectas
            ctx.strokeStyle = pal.seam;
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(-geom.wingRootX, geom.seamY);
            ctx.lineTo(-geom.wingRootX, geom.baseY);
            ctx.moveTo(geom.wingRootX, geom.seamY);
            ctx.lineTo(geom.wingRootX, geom.baseY);
            ctx.stroke();

            // 5) Cabina: elipse celeste en el centro algo desplazada hacia la base
            if (typeof ctx.ellipse === 'function') {
                const c = geom.cockpit;
                ctx.fillStyle = pal.cockpitFrame;
                ctx.beginPath();
                ctx.ellipse(c.cx, c.cy, c.rx + 0.28, c.ry + 0.28, 0, 0, Math.PI * 2);
                ctx.fill();

                if (typeof ctx.createRadialGradient === 'function') {
                    const glass = ctx.createRadialGradient(
                        c.cx - c.rx * 0.28,
                        c.cy - c.ry * 0.25,
                        0.15,
                        c.cx,
                        c.cy,
                        c.ry
                    );
                    glass.addColorStop(0, pal.cockpitHighlight);
                    glass.addColorStop(0.55, pal.cockpitMid);
                    glass.addColorStop(1, pal.cockpitRim);
                    ctx.fillStyle = glass;
                } else {
                    ctx.fillStyle = pal.cockpitMid;
                }
                ctx.beginPath();
                ctx.ellipse(c.cx, c.cy, c.rx, c.ry, 0, 0, Math.PI * 2);
                ctx.fill();

                // Destello sutil sobre el cristal de cabina
                ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
                ctx.beginPath();
                ctx.ellipse(c.cx - 0.4, c.cy - 0.95, 0.42, 0.85, -0.18, 0, Math.PI * 2);
                ctx.fill();
            }

            // Acento discreto de escuadra en punteras de ala para identificar compañeros sin alterar el casco
            if (opts.squadColor) {
                ctx.fillStyle = opts.squadColor;
                ctx.fillRect(-geom.wingRootX - 2.4, geom.baseY - 1.6, 1.5, 1.6);
                ctx.fillRect(geom.wingRootX + 0.9, geom.baseY - 1.6, 1.5, 1.6);
            }

            // Mordazas frontales visibles sobre los hombros al ir encastrada en Turbo Negro
            if (opts.blackTurboActive) {
                ctx.fillStyle = '#526085';
                ctx.fillRect(-6.8, 4.1, 2.2, 1.5);
                ctx.fillRect(4.6, 4.1, 2.2, 1.5);
                ctx.fillStyle = '#c4d7ff';
                ctx.fillRect(-6.2, 4.4, 1.0, 0.9);
                ctx.fillRect(5.2, 4.4, 1.0, 0.9);
            }

            ctx.restore();
        },

        drawRemotePlayers() {
            if (typeof window === 'undefined' || !window.MULTIPLAYER_CLIENT || typeof window.MULTIPLAYER_CLIENT.getRemotePlayersSnapshot !== 'function') {
                return;
            }
            const remotes = window.MULTIPLAYER_CLIENT.getRemotePlayersSnapshot(performance.now());
            if (!remotes || remotes.length === 0) return;

            const ctx = this.ctx;
            if (!ctx || !gameState) return;
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;

            for (let i = 0; i < remotes.length; i++) {
                const rp = remotes[i];
                if (!rp || rp.alive === false || Number(rp.hp) <= 0 || !Number.isFinite(rp.x) || !Number.isFinite(rp.y)) continue;
                const sx = rp.x - camX;
                const sy = rp.y - camY;
                if (sx < -48 || sx > this.logicalW + 48 || sy < -48 || sy > this.logicalH + 48) continue;

                const shipState = rp.shipVisualState || {};
                const rotRad = (Number.isFinite(rp.rot) ? rp.rot : 0) * (Math.PI / 180);
                const rearTrail = Number.isFinite(shipState.rearTrail) ? shipState.rearTrail : 0;
                const leftTrail = Number.isFinite(shipState.leftTrail) ? shipState.leftTrail : 0;
                const rightTrail = Number.isFinite(shipState.rightTrail) ? shipState.rightTrail : 0;
                const leftRev = Number.isFinite(shipState.leftReverseBlend) ? shipState.leftReverseBlend : 0;
                const rightRev = Number.isFinite(shipState.rightReverseBlend) ? shipState.rightReverseBlend : 0;

                if (rearTrail > 0.02 || leftTrail > 0.02 || rightTrail > 0.02) {
                    const savedBlue = gameState.bluePlayerActive;
                    const savedBlack = gameState.blackTurboActive;
                    const savedTurbo = gameState.turboActive;
                    gameState.bluePlayerActive = Boolean(rp.bluePlayerActive);
                    gameState.blackTurboActive = Boolean(rp.blackTurboActive);
                    gameState.turboActive = Boolean(rp.turboActive);
                    const palette = this._getShipThrusterPalette();
                    gameState.bluePlayerActive = savedBlue;
                    gameState.blackTurboActive = savedBlack;
                    gameState.turboActive = savedTurbo;

                    ctx.save();
                    ctx.translate(sx, sy);
                    ctx.rotate(rotRad);
                    if (rearTrail > 0.02) {
                        this._drawThrusterPlume(ctx, 0, 8, Math.PI / 2, rearTrail, palette, 1.0, 1.0);
                    }
                    if (leftTrail > 0.02) {
                        this._drawThrusterPlume(ctx, -4.6 + leftRev * 1.4, 1.4 - leftRev * 2.6, Math.PI - 0.28 + leftRev * 1.0, leftTrail, palette, 0.78, 0.8);
                    }
                    if (rightTrail > 0.02) {
                        this._drawThrusterPlume(ctx, 4.6 - rightRev * 1.4, 1.4 - rightRev * 2.6, 0.28 - rightRev * 1.0, rightTrail, palette, 0.78, 0.8);
                    }
                    ctx.restore();
                    ctx.globalAlpha = 1;
                }

                if (rp.blackTurboActive) {
                    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.014 + i);
                    const haloR = 16 + pulse * 8;
                    ctx.save();
                    const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, haloR);
                    grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
                    grad.addColorStop(0.65, `rgba(125, 211, 252, ${(0.28 + pulse * 0.22).toFixed(3)})`);
                    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.55 + pulse * 0.35).toFixed(3)})`;
                    ctx.lineWidth = 1.1;
                    ctx.beginPath();
                    ctx.arc(sx, sy, 12.5 + pulse * 4, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }

                this.drawShipHull(ctx, sx, sy, rotRad, {
                    blackTurboActive: rp.blackTurboActive,
                    turboActive: rp.turboActive,
                    bluePlayerActive: rp.bluePlayerActive,
                    shipVisualState: shipState,
                    squadColor: rp.color || '#0cc0df',
                });

                const label = (rp.name || 'Piloto').slice(0, 16);
                const badgeColor = rp.color || '#0cc0df';
                ctx.save();
                ctx.font = 'bold 8.5px "Courier New", monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                const textW = Math.min(84, ctx.measureText(label).width + 8);
                ctx.fillStyle = 'rgba(5, 8, 20, 0.72)';
                ctx.fillRect(sx - textW * 0.5, sy - 23, textW, 11);
                ctx.strokeStyle = badgeColor;
                ctx.lineWidth = 0.7;
                ctx.strokeRect(sx - textW * 0.5, sy - 23, textW, 11);
                ctx.fillStyle = '#e6f7ff';
                ctx.fillText(label, sx, sy - 13.5);
                ctx.restore();
            }
        },

        drawPlayerShip(ctx, sx, sy, rotRad) {
            if (!this._playerEl && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
                this._playerEl = document.getElementById('player');
            }
            const playerEl = this._playerEl;
            const isSplashHit = Boolean(playerEl && playerEl.classList && playerEl.classList.contains('splash-hit'));

            this.drawShipHull(ctx, sx, sy, rotRad, {
                blackTurboActive: gameState.blackTurboActive,
                turboActive: gameState.turboActive,
                bluePlayerActive: gameState.bluePlayerActive,
                isOnRubble: gameState.isOnRubble,
                isInVioletAura: gameState.isInVioletAura,
                isOnVioletStain: gameState.isOnVioletStain,
                isInCorpse: gameState.isInCorpse,
                slowZonesCount: gameState.playerSlowZonesCount || 0,
                splashHit: isSplashHit,
                shipVisualState: gameState.shipVisualState || {},
            });
        },

        drawPlayerEffects() {
            if (typeof gameState === 'undefined' || !gameState || !gameState.gameStarted || !gameState.gameActive) return;
            const ctx = this.ctx;
            if (!ctx || !Number.isFinite(gameState.playerX) || !Number.isFinite(gameState.playerY)) return;

            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const ox = Number.isFinite(gameState.playerVisualOffsetX) ? gameState.playerVisualOffsetX : 0;
            const oy = Number.isFinite(gameState.playerVisualOffsetY) ? gameState.playerVisualOffsetY : 0;
            const sx = gameState.playerX - camX + ox;
            const sy = gameState.playerY - camY + oy;
            if (sx < -40 || sx > this.logicalW + 40 || sy < -40 || sy > this.logicalH + 40) return;

            const shipState = gameState.shipVisualState || {};

            // Estelas direccionales (trasera al avanzar / izquierda al ir derecha / derecha al ir izquierda / ambas al retroceder)
            const palette = this._getShipThrusterPalette();
            const rotRad = (Number.isFinite(gameState.playerRotation) ? gameState.playerRotation : 0) * (Math.PI / 180);
            const rearTrail = Number.isFinite(shipState.rearTrail) ? shipState.rearTrail : 0;
            const leftTrail = Number.isFinite(shipState.leftTrail) ? shipState.leftTrail : 0;
            const rightTrail = Number.isFinite(shipState.rightTrail) ? shipState.rightTrail : 0;
            const leftRev = Number.isFinite(shipState.leftReverseBlend) ? shipState.leftReverseBlend : 0;
            const rightRev = Number.isFinite(shipState.rightReverseBlend) ? shipState.rightReverseBlend : 0;

            if (rearTrail > 0.02 || leftTrail > 0.02 || rightTrail > 0.02) {
                ctx.save();
                ctx.translate(sx, sy);
                ctx.rotate(rotRad);

                if (rearTrail > 0.02) {
                    if (gameState.blackTurboActive) {
                        const shipLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
                        const exoSpec = shipLogic && shipLogic.EXO_BOOSTER_SPEC ? shipLogic.EXO_BOOSTER_SPEC : null;
                        const nx = exoSpec ? exoSpec.nozzleOffsetX : 4.9;
                        const nBot = exoSpec ? exoSpec.nozzleBottomY : 13.4;
                        this._drawThrusterPlume(ctx, -nx, nBot - 0.2, Math.PI / 2, rearTrail, palette, 1.05, 0.95);
                        this._drawThrusterPlume(ctx, nx, nBot - 0.2, Math.PI / 2, rearTrail, palette, 1.05, 0.95);
                    } else {
                        this._drawThrusterPlume(ctx, 0, 8, Math.PI / 2, rearTrail, palette, 1.0, 1.0);
                    }
                }
                if (leftTrail > 0.02) {
                    const leftAnchorX = -4.6 + leftRev * 1.4;
                    const leftAnchorY = 1.4 - leftRev * 2.6;
                    const leftAng = Math.PI - 0.28 + leftRev * 1.0;
                    this._drawThrusterPlume(ctx, leftAnchorX, leftAnchorY, leftAng, leftTrail, palette, 0.78, 0.8);
                }
                if (rightTrail > 0.02) {
                    const rightAnchorX = 4.6 - rightRev * 1.4;
                    const rightAnchorY = 1.4 - rightRev * 2.6;
                    const rightAng = 0.28 - rightRev * 1.0;
                    this._drawThrusterPlume(ctx, rightAnchorX, rightAnchorY, rightAng, rightTrail, palette, 0.78, 0.8);
                }

                ctx.restore();
                ctx.globalAlpha = 1;
            }

            this.drawPlayerShip(ctx, sx, sy, rotRad);
        },

        drawParticles(deltaTime) {
            this.updateParticles(deltaTime);
            const arr = this.particles;
            if (arr.length === 0) return;
            const ctx = this.ctx;
            for (let i = 0; i < arr.length; i++) {
                const p = arr[i];
                
                // Si es un rayo (bolt), delegar en el módulo RAYO
                if (p.shape === 'bolt' && typeof RAYO !== 'undefined' && RAYO.dibujarBolt) {
                    RAYO.dibujarBolt(ctx, p, (wx, wy) => this.worldToScreen(wx, wy), this.logicalW, this.logicalH);
                    continue;
                }
    
                let drawWx = p.x;
                let drawWy = p.y;
                let flashAngle = p.angle || 0;
                if (
                    p.shape === 'muzzle-flash' &&
                    p.followPlayer &&
                    typeof gameState !== 'undefined' &&
                    gameState &&
                    Number.isFinite(gameState.playerX) &&
                    Number.isFinite(gameState.playerY)
                ) {
                    const baseRot = Number.isFinite(p.spawnPlayerRot) ? p.spawnPlayerRot : (gameState.playerRotation || 0);
                    const curRot = Number.isFinite(gameState.playerRotation) ? gameState.playerRotation : baseRot;
                    const deltaRotRad = (curRot - baseRot) * (Math.PI / 180);
                    const ox = Number.isFinite(gameState.playerVisualOffsetX) ? gameState.playerVisualOffsetX : 0;
                    const oy = Number.isFinite(gameState.playerVisualOffsetY) ? gameState.playerVisualOffsetY : 0;
                    flashAngle = (p.baseAngle !== undefined ? p.baseAngle : flashAngle) + deltaRotRad;
                    drawWx = gameState.playerX + ox + Math.cos(flashAngle) * (p.muzzleOffset || 8);
                    drawWy = gameState.playerY + oy + Math.sin(flashAngle) * (p.muzzleOffset || 8);
                }

                const pos = this.worldToScreen(drawWx, drawWy);
                const cullMargin = p.shape === 'shockwave'
                    ? ((p.expandTo || p.size * 3.2) + 24)
                    : (p.shape === 'glow'
                        ? ((p.expandTo || p.size * 1.6) + 28)
                        : (p.shape === 'flame'
                            ? ((p.length || p.size * 3.2) * Math.max(1, p.expandTo || 1.2) + 42)
                            : (p.shape === 'muzzle-flash'
                                ? (Math.max(p.length || 24, p.ringRadius || 16) + 28)
                                : (p.shape === 'collision-flash' ? (p.size * 1.6 + 24) : 28))));
                if (pos.sx < -cullMargin || pos.sx > this.logicalW + cullMargin || pos.sy < -cullMargin || pos.sy > this.logicalH + cullMargin) continue;
                const lifeRatio = Math.max(0, p.life / p.maxLife);
                const alpha = lifeRatio * p.alphaDecay;
                ctx.globalAlpha = alpha;
                if (p.shape === 'flame') {
                    // Llamarada caótica con 12 siluetas x 4 tonos x espejo vertical para que ninguna llama se repita
                    const progress = 1 - lifeRatio;
                    const growScale = progress < 0.24
                        ? ((p.expandFrom || 0.40) + ((p.expandTo || 1.12) - (p.expandFrom || 0.40)) * (progress / 0.24))
                        : ((p.expandTo || 1.12) * (1 + Math.max(0, progress - 0.24) * 0.16));
                    const len = Math.max(10, (p.length || p.size * 2.8) * growScale);
                    const thick = Math.max(9, (p.width || p.size * 1.85) * growScale * (1 + progress * 0.20));
                    const seed = p.seed || 0.5;
                    const variant = Number.isFinite(p.flameVariant) ? p.flameVariant : (Math.floor(seed * 100) % 12);
                    const tone = p.flameTone || (
                        (p.color && String(p.color).includes('198')) || (p.color && String(p.color).includes('234'))
                            ? 'deep'
                            : 'hot'
                    );
                    const sprite = (typeof ctx.drawImage === 'function') ? this._getFlameSprite(tone, variant) : null;
                    const fadeIn = progress < 0.08 ? (progress / 0.08) : 1;
                    const flameAlpha = Math.max(0, Math.pow(lifeRatio, 0.85) * fadeIn * p.alphaDecay);
                    const ws = p.wobbleSpeed || 7.2;
                    const wobbleAng = Math.sin(seed * 41.3 + progress * ws) * 0.20 + (p.spread || 0) * 0.22 * progress;
                    const baseAng = (p.angle !== undefined ? p.angle : (p.baseAngle || 0)) + wobbleAng;

                    ctx.save();
                    ctx.translate(pos.sx, pos.sy);
                    ctx.rotate(baseAng);
                    if (p.flameFlipY) ctx.scale(1, -1);
                    if (sprite) {
                        const backVariant = (variant + 5) % 12;
                        const backTone = tone === 'hot' ? 'amber' : (tone === 'amber' ? 'deep' : 'ember');
                        const backSprite = this._getFlameSprite(backTone, backVariant) || sprite;
                        ctx.globalAlpha = flameAlpha * 0.56;
                        ctx.drawImage(
                            backSprite,
                            -len * 0.24,
                            -thick * 0.62,
                            len * 1.12,
                            thick * 1.24
                        );

                        const driftY = Math.cos(seed * 29.7 + progress * (ws * 1.15)) * thick * 0.12;
                        ctx.globalAlpha = flameAlpha * 0.90;
                        ctx.drawImage(
                            sprite,
                            -len * 0.16,
                            -thick * 0.5 + driftY,
                            len * 1.04,
                            thick
                        );
                    } else {
                        const fallbackColor = p.color || '#ff5c10';
                        ctx.fillStyle = fallbackColor;
                        ctx.globalAlpha = flameAlpha * 0.55;
                        ctx.beginPath();
                        ctx.arc(len * 0.3, 0, Math.max(4, thick * 0.45), 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                } else if (p.shape === 'fire-wisp') {
                    // Bocanada pequeña caótica y difusa (sin puntas afiladas ni formas idénticas)
                    const spd = Math.hypot(p.vx, p.vy);
                    const ang = spd > 1 ? Math.atan2(p.vy, p.vx) : (p.angle || 0);
                    const len = Math.max(9, (p.length || p.size * 3.4) * (0.72 + 0.48 * lifeRatio));
                    const thick = Math.max(6, (p.width || p.size * 1.55) * (0.65 + 0.55 * lifeRatio));
                    const variant = Number.isFinite(p.flameVariant) ? p.flameVariant : (Math.floor((p.seed || 0.3) * 37) % 12);
                    const tone = p.flameTone || ((p.seed || 0.5) > 0.5 ? 'hot' : 'amber');
                    const sprite = (typeof ctx.drawImage === 'function')
                        ? this._getFlameSprite(tone, variant)
                        : null;
                    ctx.save();
                    ctx.translate(pos.sx, pos.sy);
                    ctx.rotate(ang);
                    if (p.flameFlipY) ctx.scale(1, -1);
                    ctx.globalAlpha = Math.pow(lifeRatio, 0.92) * p.alphaDecay * 0.78;
                    if (sprite) {
                        ctx.drawImage(sprite, -len * 0.65, -thick * 0.5, len * 1.15, thick);
                    } else if (typeof ctx.createRadialGradient === 'function') {
                        const r = Math.max(3, thick * 0.55);
                        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
                        g.addColorStop(0, p.coreColor || 'rgba(255, 240, 160, 0.85)');
                        g.addColorStop(0.55, p.color || 'rgba(255, 110, 20, 0.45)');
                        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        ctx.fillStyle = g;
                        ctx.beginPath();
                        ctx.arc(0, 0, r, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                } else if (p.shape === 'short-spark') {
                    // Destello difuso diminuto de cortocircuito (sin contorno duro)
                    const radius = Math.max(2, p.size * (0.75 + (1 - lifeRatio) * 0.9));
                    if (typeof ctx.createRadialGradient === 'function') {
                        const g = ctx.createRadialGradient(pos.sx, pos.sy, 0, pos.sx, pos.sy, radius);
                        g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
                        g.addColorStop(0.32, p.color || 'rgba(125, 211, 252, 0.65)');
                        g.addColorStop(0.7, 'rgba(56, 189, 248, 0.16)');
                        g.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
                        ctx.fillStyle = g;
                    } else {
                        ctx.fillStyle = p.color || '#7dd3fc';
                    }
                    ctx.globalAlpha = Math.pow(lifeRatio, 1.35) * p.alphaDecay;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, radius, 0, Math.PI * 2);
                    ctx.fill();
                } else if (p.shape === 'muzzle-flash') {
                    const progress = 1 - lifeRatio;
                    const scale = 1 - progress * 0.25;
                    const len = (p.length || 16) * scale;
                    const halfW = ((p.width || 8) * 0.5) * (1 - progress * 0.35);
                    const spikes = p.spikes || 3;
                    const spread = p.spread || 0.45;
                    const ang = flashAngle;

                    ctx.save();
                    ctx.translate(pos.sx, pos.sy);
                    ctx.rotate(ang);

                    // Halo cálido/luminoso en la boquilla (sin blur costoso)
                    ctx.globalAlpha = alpha * 0.26;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.ellipse(len * 0.35, 0, len * 0.55, Math.max(halfW * 1.15, 4), 0, 0, Math.PI * 2);
                    ctx.fill();

                    // Anillo de presión opcional (Sniper / Bazooka)
                    if (p.ringRadius > 0) {
                        const ringR = p.ringRadius * (0.35 + progress * 0.95);
                        ctx.globalAlpha = alpha * 0.55;
                        ctx.strokeStyle = p.color;
                        ctx.lineWidth = 1.6;
                        ctx.beginPath();
                        ctx.ellipse(3, 0, ringR * 0.42, ringR, 0, 0, Math.PI * 2);
                        ctx.stroke();
                    }

                    // Púas/lenguas direccionales del fogonazo
                    ctx.globalAlpha = alpha * 0.92;
                    ctx.fillStyle = p.color;
                    for (let s = 0; s < spikes; s++) {
                        const t = spikes === 1 ? 0 : (s / (spikes - 1) - 0.5) * 2;
                        const spikeAng = t * spread;
                        const spikeLen = len * (1 - Math.abs(t) * 0.32);
                        const spikeW = Math.max(1.4, halfW * (0.48 - Math.abs(t) * 0.14));

                        ctx.save();
                        ctx.rotate(spikeAng);
                        ctx.beginPath();
                        ctx.moveTo(-2, 0);
                        ctx.lineTo(spikeLen * 0.28, -spikeW);
                        ctx.lineTo(spikeLen, 0);
                        ctx.lineTo(spikeLen * 0.28, spikeW);
                        ctx.closePath();
                        ctx.fill();
                        ctx.restore();
                    }

                    // Núcleo blanco incandescente central
                    ctx.globalAlpha = Math.min(1, alpha * 1.15);
                    ctx.fillStyle = p.coreColor || '#ffffff';
                    ctx.beginPath();
                    ctx.moveTo(-1.5, 0);
                    ctx.lineTo(len * 0.22, -Math.max(1.1, halfW * 0.38));
                    ctx.lineTo(len * 0.62, 0);
                    ctx.lineTo(len * 0.22, Math.max(1.1, halfW * 0.38));
                    ctx.closePath();
                    ctx.fill();

                    ctx.restore();
                } else if (p.shape === 'collision-flash') {
                    const progress = 1 - lifeRatio;
                    const radius = p.size * (0.42 + progress * 0.85);
                    const flashSprite = (typeof ctx.drawImage === 'function') ? this._getSmokeSprite(p.color || 'rgba(255, 255, 255, 0.85)') : null;
                    if (flashSprite) {
                        const haloD = radius * 2.35;
                        ctx.globalAlpha = alpha * 0.68;
                        ctx.drawImage(flashSprite, pos.sx - haloD * 0.5, pos.sy - haloD * 0.5, haloD, haloD);
                    }

                    // Núcleo radial difuminado sin aristas geométricas sólidas
                    if (typeof ctx.createRadialGradient === 'function') {
                        const grad = ctx.createRadialGradient(pos.sx, pos.sy, 0, pos.sx, pos.sy, Math.max(2, radius * 0.88));
                        grad.addColorStop(0, '#ffffff');
                        grad.addColorStop(0.35, 'rgba(255, 245, 220, 0.72)');
                        grad.addColorStop(0.75, 'rgba(210, 225, 255, 0.22)');
                        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
                        ctx.fillStyle = grad;
                    } else {
                        ctx.fillStyle = p.color || '#ffffff';
                    }
                    ctx.globalAlpha = alpha * 0.85;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, radius * 0.88, 0, Math.PI * 2);
                    ctx.fill();

                    // Arcos rotos/texturizados de esquirlas alrededor del punto de choque
                    const baseSeed = (p.seed || 0.37) * 6.28318;
                    ctx.globalAlpha = alpha * 0.65;
                    ctx.strokeStyle = p.color || '#ffffff';
                    ctx.lineWidth = Math.max(0.7, 1.5 * (1 - progress * 0.55));
                    for (let seg = 0; seg < 4; seg++) {
                        const a0 = baseSeed + seg * 1.57 + ((seg % 2) * 0.25);
                        const span = 0.45 + ((seg * 0.19) % 0.35);
                        ctx.beginPath();
                        ctx.arc(pos.sx, pos.sy, radius * (0.72 + (seg % 2) * 0.24), a0, a0 + span);
                        ctx.stroke();
                    }

                    // Micro-chispas y granos de fractura dispersos (sin estrella sólida)
                    const speckCount = p.size >= 8 ? 8 : 5;
                    for (let k = 0; k < speckCount; k++) {
                        const ang = baseSeed + k * 2.39996;
                        const dist = radius * (0.38 + ((k * 0.29) % 0.85)) * (0.55 + progress * 0.85);
                        const sxk = pos.sx + Math.cos(ang) * dist;
                        const syk = pos.sy + Math.sin(ang) * dist;
                        const len = Math.max(1.2, radius * 0.22 * (1 - progress * 0.5));
                        ctx.globalAlpha = alpha * (0.55 + (k % 3) * 0.14);
                        ctx.strokeStyle = k % 3 === 0 ? '#ffd89a' : '#ffffff';
                        ctx.lineWidth = k % 2 === 0 ? 1.15 : 0.8;
                        ctx.beginPath();
                        ctx.moveTo(sxk - Math.cos(ang) * len * 0.5, syk - Math.sin(ang) * len * 0.5);
                        ctx.lineTo(sxk + Math.cos(ang) * len, syk + Math.sin(ang) * len);
                        ctx.stroke();
                    }
                } else if (p.shape === 'shockwave') {
                    const progress = 1 - (p.life / p.maxLife);
                    const radius = (p.expandFrom !== undefined && p.expandTo !== undefined)
                        ? (p.expandFrom + (p.expandTo - p.expandFrom) * progress)
                        : (p.size * (0.3 + progress * 3));
                    const lw = (p.startLineWidth !== undefined && p.endLineWidth !== undefined)
                        ? (p.startLineWidth + (p.endLineWidth - p.startLineWidth) * progress)
                        : 2;
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = lw;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, Math.max(0.5, radius), 0, Math.PI * 2);
                    ctx.stroke();
                } else if (p.shape === 'glow') {
                    if (Array.isArray(p.gradientStops) && p.gradientStops.length > 0 && typeof ctx.createRadialGradient === 'function') {
                        const progress = 1 - lifeRatio;
                        const radius = Math.max(1, (p.expandFrom || p.size) + ((p.expandTo || p.size) - (p.expandFrom || p.size)) * progress);
                        const hold = p.holdUntil || 0;
                        const fadeRatio = progress <= hold
                            ? (1 - (progress / Math.max(0.01, hold)) * 0.1)
                            : Math.max(0, 0.9 * (1 - (progress - hold) / Math.max(0.01, 1 - hold)));
                        ctx.globalAlpha = fadeRatio * p.alphaDecay;
                        const grad = ctx.createRadialGradient(pos.sx, pos.sy, 0, pos.sx, pos.sy, radius);
                        for (let g = 0; g < p.gradientStops.length; g++) {
                            grad.addColorStop(p.gradientStops[g][0], p.gradientStops[g][1]);
                        }
                        ctx.fillStyle = grad;
                        ctx.beginPath();
                        ctx.arc(pos.sx, pos.sy, radius, 0, Math.PI * 2);
                        ctx.fill();
                    } else {
                        ctx.fillStyle = p.color;
                        ctx.beginPath();
                        ctx.arc(pos.sx, pos.sy, p.size * 1.4, 0, Math.PI * 2);
                        ctx.fill();
                    }
                } else if (p.shape === 'debris' || p.shape === 'rect') {
                    const s = Math.max(1.2, p.size * (0.75 + 0.25 * lifeRatio));
                    const skew = 0.72 + (p.seed || 0.35) * 0.45;
                    ctx.save();
                    ctx.translate(pos.sx, pos.sy);
                    ctx.rotate(p.angle || 0);
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.moveTo(-s * skew, -s * 0.55);
                    ctx.lineTo(s * 0.75, -s * 0.85 * skew);
                    ctx.lineTo(s * skew, s * 0.45);
                    ctx.lineTo(-s * 0.55, s * 0.78);
                    ctx.closePath();
                    ctx.fill();

                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
                    ctx.lineWidth = 0.7;
                    ctx.beginPath();
                    ctx.moveTo(-s * skew, -s * 0.55);
                    ctx.lineTo(s * 0.75, -s * 0.85 * skew);
                    ctx.stroke();

                    ctx.strokeStyle = 'rgba(14, 18, 24, 0.55)';
                    ctx.beginPath();
                    ctx.moveTo(s * skew, s * 0.45);
                    ctx.lineTo(-s * 0.55, s * 0.78);
                    ctx.stroke();
                    ctx.restore();
                } else if (p.shape === 'droplet') {
                    const zHeight = p.hasZPhysics && p.z > 0 ? p.z : 0;
                    const vzLift = p.hasZPhysics ? p.vz : 0;
                    const apparentVy = p.vy - vzLift * 0.55;
                    const spd = Math.hypot(p.vx, apparentVy);
                    const ang = spd > 1 ? Math.atan2(apparentVy, p.vx) : (p.angle || 0);
                    const altScale = zHeight > 0 ? (1 + Math.min(0.42, zHeight * 0.0065)) : 1;
                    const r = Math.max(1, p.size * (0.72 + 0.28 * lifeRatio) * altScale);
                    const stretch = zHeight > 1 || !p.hasZPhysics
                        ? Math.min(1.75, 1.02 + spd * 0.0042)
                        : 1.02;

                    if (p.hasZPhysics && zHeight > 0.8) {
                        const shadowRadius = Math.max(0.9, p.size * (0.94 - Math.min(0.42, zHeight * 0.005)));
                        ctx.globalAlpha = Math.min(0.52, alpha * 0.44 * (1 - Math.min(0.52, zHeight * 0.0038)));
                        ctx.fillStyle = '#05070b';
                        ctx.beginPath();
                        ctx.ellipse(pos.sx, pos.sy + 1.5, shadowRadius * 1.18, shadowRadius * 0.74, 0, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.globalAlpha = alpha;
                    }

                    const drawSy = pos.sy - zHeight * 0.55;
                    ctx.save();
                    ctx.translate(pos.sx, drawSy);
                    ctx.rotate(ang);
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.moveTo(-r * stretch, 0);
                    if (typeof ctx.quadraticCurveTo === 'function') {
                        ctx.quadraticCurveTo(-r * 0.12, -r * 1.08, r * 0.88, 0);
                        ctx.quadraticCurveTo(-r * 0.12, r * 1.08, -r * stretch, 0);
                    } else {
                        ctx.lineTo(-r * 0.15, -r * 0.85);
                        ctx.lineTo(r * 0.88, 0);
                        ctx.lineTo(-r * 0.15, r * 0.85);
                    }
                    ctx.closePath();
                    ctx.fill();

                    if (spd > 55 && r >= 1.2) {
                        ctx.globalAlpha = alpha * 0.78;
                        ctx.beginPath();
                        ctx.arc(-r * (stretch + 0.62), 0, Math.max(0.65, r * 0.42), 0, Math.PI * 2);
                        ctx.fill();
                    }

                    if (r >= 1.5) {
                        ctx.globalAlpha = Math.min(1, alpha * 0.52);
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(r * 0.24, -r * 0.22, Math.max(0.45, r * 0.26), 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                } else if (p.shape === 'ember') {
                    const r = Math.max(1.0, p.size * (0.65 + 0.35 * lifeRatio));
                    const spd = Math.hypot(p.vx, p.vy);
                    if (spd > 8) {
                        const inv = 1 / spd;
                        const tailLen = Math.min(12, r * 2.2 + spd * 0.045);
                        ctx.globalAlpha = alpha * 0.42;
                        ctx.strokeStyle = p.color;
                        ctx.lineWidth = Math.max(1, r * 0.95);
                        ctx.beginPath();
                        ctx.moveTo(pos.sx, pos.sy);
                        ctx.lineTo(pos.sx - p.vx * inv * tailLen, pos.sy - p.vy * inv * tailLen);
                        ctx.stroke();
                    }

                    ctx.globalAlpha = alpha * 0.30;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, r * 1.7, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.globalAlpha = alpha * 0.95;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, r, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.globalAlpha = Math.min(1, alpha * 1.1);
                    ctx.fillStyle = p.coreColor || '#fff8dc';
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, Math.max(0.65, r * 0.46), 0, Math.PI * 2);
                    ctx.fill();
                } else if (p.shape === 'smoke') {
                    const progress = 1 - lifeRatio;
                    const r = Math.max(1.2, p.size * (0.72 + progress * 1.18));
                    const smokeSprite = (typeof ctx.drawImage === 'function') ? this._getSmokeSprite(p.color) : null;
                    if (smokeSprite) {
                        const drawSize = r * 2.4;
                        ctx.save();
                        ctx.translate(pos.sx, pos.sy);
                        ctx.rotate((p.angle || 0) + p.seed * 6.28);
                        ctx.globalAlpha = alpha * 0.72;
                        ctx.drawImage(smokeSprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
                        ctx.restore();
                    } else {
                        const off = (p.seed - 0.5) * r * 0.45;
                        ctx.fillStyle = p.color;
                        ctx.globalAlpha = alpha * 0.32;
                        ctx.beginPath();
                        ctx.arc(pos.sx, pos.sy, r, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.globalAlpha = alpha * 0.2;
                        ctx.beginPath();
                        ctx.arc(pos.sx + off, pos.sy - off * 0.7, r * 0.72, 0, Math.PI * 2);
                        ctx.fill();
                    }
                } else if (p.shape === 'shard') {
                    const ang = p.angle || 0;
                    const tipX = pos.sx + Math.cos(ang) * p.size * 2.8;
                    const tipY = pos.sy + Math.sin(ang) * p.size * 2.8;
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = Math.max(1.1, p.size * 0.75);
                    ctx.beginPath();
                    ctx.moveTo(pos.sx, pos.sy);
                    ctx.lineTo(tipX, tipY);
                    ctx.stroke();

                    ctx.globalAlpha = Math.min(1, alpha * 1.1);
                    ctx.strokeStyle = p.coreColor || '#ffffff';
                    ctx.lineWidth = Math.max(0.6, p.size * 0.3);
                    ctx.beginPath();
                    ctx.moveTo(
                        pos.sx + Math.cos(ang) * p.size * 0.6,
                        pos.sy + Math.sin(ang) * p.size * 0.6
                    );
                    ctx.lineTo(tipX, tipY);
                    ctx.stroke();
                } else {
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, p.size, 0, Math.PI * 2);
                    ctx.fill();
                    if (p.size >= 2.2) {
                        ctx.globalAlpha = alpha * 0.35;
                        ctx.fillStyle = '#ffffff';
                        ctx.beginPath();
                        ctx.arc(pos.sx - p.size * 0.25, pos.sy - p.size * 0.25, p.size * 0.36, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }
            ctx.globalAlpha = 1;
        },
    
        drawFloorSlabs() {
            const ctx = this.ctx;
            if (!ctx || !gameState) return;
            const patterns = this._ensurePatterns();
            if (!patterns || !patterns.floorSlabs) return;

            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const w = this.logicalW || 600;
            const h = this.logicalH || 600;
            const texMod = typeof TERRAIN_TEXTURES !== 'undefined' ? TERRAIN_TEXTURES : null;

            ctx.save();
            if (texMod && typeof texMod.setPatternWorldOffset === 'function' && texMod.setPatternWorldOffset(patterns.floorSlabs, -camX, -camY)) {
                ctx.fillStyle = patterns.floorSlabs;
                ctx.fillRect(0, 0, w, h);
            } else {
                const tileSize = (texMod && texMod.TEXTURE_SPEC && texMod.TEXTURE_SPEC.floorSlabsSize) || 192;
                const ox = -(((camX % tileSize) + tileSize) % tileSize);
                const oy = -(((camY % tileSize) + tileSize) % tileSize);
                if (typeof ctx.translate === 'function') {
                    ctx.translate(ox, oy);
                }
                ctx.fillStyle = patterns.floorSlabs;
                ctx.fillRect(-tileSize, -tileSize, w + tileSize * 2, h + tileSize * 2);
            }
            ctx.restore();
        },

        triggerMapFlash(colorHex, opts) {
            if (!Array.isArray(this.mapFlashes)) this.mapFlashes = [];
            const options = opts && typeof opts === 'object' ? opts : {};
            const hex = typeof colorHex === 'string' && colorHex.trim() ? colorHex.trim() : '#00ff44';
            const durationMs = Math.max(250, Math.min(2400, Number(options.durationMs) || 950));
            const peakAlpha = Math.max(0.08, Math.min(0.65, Number(options.peakAlpha) || 0.34));
            const nowMs = Date.now();
            // Avoid flooding duplicate flashes of identical color
            this.mapFlashes = this.mapFlashes.filter((f) => f && f.expiresAt > nowMs && f.color !== hex);
            this.mapFlashes.push({
                color: hex,
                startedAt: nowMs,
                durationMs,
                expiresAt: nowMs + durationMs,
                peakAlpha,
            });
            if (this.mapFlashes.length > 4) {
                this.mapFlashes.splice(0, this.mapFlashes.length - 4);
            }
        },

        _hexToRgbTuple(hex) {
            if (typeof hex !== 'string') return '0, 255, 68';
            const clean = hex.trim().replace(/^#/, '');
            if (clean.length === 3) {
                const r = parseInt(clean[0] + clean[0], 16) || 0;
                const g = parseInt(clean[1] + clean[1], 16) || 0;
                const b = parseInt(clean[2] + clean[2], 16) || 0;
                return `${r}, ${g}, ${b}`;
            }
            if (clean.length >= 6) {
                const r = parseInt(clean.slice(0, 2), 16) || 0;
                const g = parseInt(clean.slice(2, 4), 16) || 0;
                const b = parseInt(clean.slice(4, 6), 16) || 0;
                return `${r}, ${g}, ${b}`;
            }
            return '0, 255, 68';
        },

        drawMapFlashes() {
            const ctx = this.ctx;
            if (!ctx || !Array.isArray(this.mapFlashes) || this.mapFlashes.length === 0) return;
            const nowMs = Number.isFinite(this._frameNow) ? this._frameNow : Date.now();
            const w = this.logicalW || 600;
            const h = this.logicalH || 600;
            const cx = w * 0.5;
            const cy = h * 0.5;
            const maxR = Math.hypot(cx, cy);

            const alive = [];
            for (let i = 0; i < this.mapFlashes.length; i++) {
                const f = this.mapFlashes[i];
                if (!f) continue;
                const elapsed = nowMs - f.startedAt;
                if (elapsed < 0 || elapsed >= f.durationMs) continue;
                alive.push(f);

                const progress = elapsed / f.durationMs;
                // Crisp dual-beat pulse: fast strike, brief dip, smooth fade out
                let env;
                if (progress < 0.14) {
                    env = progress / 0.14;
                } else if (progress < 0.34) {
                    env = 1 - ((progress - 0.14) / 0.20) * 0.42;
                } else if (progress < 0.48) {
                    env = 0.58 + ((progress - 0.34) / 0.14) * 0.24;
                } else {
                    const tail = (progress - 0.48) / 0.52;
                    env = 0.82 * (1 - tail) * (1 - tail);
                }

                const alpha = Math.max(0, Math.min(0.65, f.peakAlpha * env));
                if (alpha <= 0.005) continue;
                const rgb = this._hexToRgbTuple(f.color);

                ctx.save();
                if (typeof ctx.createRadialGradient === 'function') {
                    const grad = ctx.createRadialGradient(cx, cy, maxR * 0.18, cx, cy, maxR);
                    grad.addColorStop(0, `rgba(${rgb}, ${(alpha * 0.22).toFixed(3)})`);
                    grad.addColorStop(0.62, `rgba(${rgb}, ${(alpha * 0.52).toFixed(3)})`);
                    grad.addColorStop(1, `rgba(${rgb}, ${alpha.toFixed(3)})`);
                    ctx.fillStyle = grad;
                } else {
                    ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.45).toFixed(3)})`;
                }
                ctx.fillRect(0, 0, w, h);

                ctx.strokeStyle = `rgba(${rgb}, ${Math.min(0.85, alpha * 1.45).toFixed(3)})`;
                ctx.lineWidth = 4;
                ctx.strokeRect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4));
                ctx.restore();
            }
            this.mapFlashes = alive;
        },

        drawMiniWorm(e, pos) {
            const ctx = this.ctx;
            if (!ctx || !e) return;
            const now = Number.isFinite(this._frameNow) ? this._frameNow : Date.now();
            const angle = Number.isFinite(e.angle)
                ? e.angle
                : Math.atan2(e.speedY || 0, e.speedX || 1);
            const seed = Number.isFinite(e.wigglePhase) ? e.wigglePhase : 0;
            const phase = now * 0.036 + seed;
            // Extra-fine lightning-filament scale: ~8–9.5px long, delicate writhing blue-green thread
            const nodes = 6;
            const segLen = 1.5;

            ctx.save();
            ctx.translate(pos.sx, pos.sy);
            ctx.rotate(angle);

            // Compute jagged frantic filament nodes (resembling contact-weapon arcs)
            const ptsX = new Array(nodes);
            const ptsY = new Array(nodes);
            for (let i = 0; i < nodes; i++) {
                const t = i / (nodes - 1);
                const zig = (i % 2 === 0 ? 1 : -1) * (0.48 + 0.52 * Math.sin(phase * 1.5 + i * 2.2));
                const wave = Math.sin(phase - i * 1.75) * (0.72 + t * 1.25);
                ptsX[i] = -i * segLen;
                ptsY[i] = (wave + zig * 0.72) * (0.42 + t * 0.62);
            }

            // Pass 1: Soft dark abyssal teal shadow specks along the filament (no solid stroke)
            for (let i = 0; i < nodes; i++) {
                const x = ptsX[i];
                const y = ptsY[i];
                const s = 0.85 - (i / nodes) * 0.34;
                ctx.fillStyle = 'rgba(4, 14, 18, 0.38)';
                ctx.beginPath();
                ctx.arc(x + 0.4, y + 0.75, s, 0, Math.PI * 2);
                ctx.fill();
            }

            // Pass 2: Mottled teal/verdigris/sea-aqua micro-stipples bridging each jagged node
            for (let i = 0; i < nodes - 1; i++) {
                const x0 = ptsX[i];
                const y0 = ptsY[i];
                const x1 = ptsX[i + 1];
                const y1 = ptsY[i + 1];
                const subSteps = 3;
                for (let s = 0; s < subSteps; s++) {
                    const u = (i + s / subSteps) / (nodes - 1);
                    const px = x0 + (x1 - x0) * (s / subSteps);
                    const py = y0 + (y1 - y0) * (s / subSteps);
                    const h1 = Math.sin(seed * 11.7 + i * 5.9 + s * 3.1);
                    const h2 = Math.cos(seed * 6.3 + i * 9.7 + s * 4.7);
                    const jx = h1 * 0.28;
                    const jy = h2 * 0.3;
                    const rad = Math.max(0.32, (0.78 - u * 0.44) * (0.86 + Math.abs(h1) * 0.26));

                    // Weathered petrol-teal / sea-green grain cluster
                    ctx.fillStyle = (i + s) % 2 === 0
                        ? `rgba(26, 108, 108, ${(0.92 - u * 0.22).toFixed(3)})`
                        : `rgba(48, 152, 142, ${(0.88 - u * 0.22).toFixed(3)})`;
                    ctx.beginPath();
                    ctx.ellipse(px + jx, py + jy, rad * 1.12, rad * 0.78, h1, 0, Math.PI * 2);
                    ctx.fill();

                    // Pale aqua-bone spine glint (high contrast against dark navy blue zones)
                    if ((i + s) % 2 === 0 || i === 0) {
                        const gs = Math.max(0.24, rad * 0.54);
                        ctx.fillStyle = i === 0
                            ? 'rgba(196, 244, 236, 0.94)'
                            : `rgba(136, 218, 210, ${(0.76 - u * 0.32).toFixed(3)})`;
                        ctx.beginPath();
                        ctx.arc(px - jx * 0.3, py - rad * 0.34, gs, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }

            // Pass 3: Microscopic forked sea-bone biting tip
            const tipFlick = Math.sin(phase * 2.1) * 0.3;
            ctx.fillStyle = 'rgba(198, 242, 234, 0.94)';
            ctx.beginPath();
            ctx.ellipse(1.05, -0.58 - tipFlick * 0.28, 0.7, 0.24, 0.32, 0, Math.PI * 2);
            ctx.ellipse(1.05, 0.58 + tipFlick * 0.28, 0.7, 0.24, -0.32, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(8, 26, 32, 0.9)';
            ctx.beginPath();
            ctx.arc(0.32, 0, 0.48, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        },

        drawDuneWorms() {
            const ctx = this.ctx;
            if (!ctx || !gameState || !Array.isArray(gameState.duneWorms) || gameState.duneWorms.length === 0) return;
            if (typeof DUNE_WORM_LOGIC === 'undefined' || !DUNE_WORM_LOGIC) return;
            const now = Number.isFinite(this._frameNow) ? this._frameNow : Date.now();
            const tex = typeof DUNE_WORM_TEXTURES !== 'undefined' ? DUNE_WORM_TEXTURES : null;
            if (tex && !this._wormGulletPattern && typeof tex.getGulletPatternCanvas === 'function') {
                const gc = tex.getGulletPatternCanvas();
                if (gc) this._wormGulletPattern = ctx.createPattern(gc, 'repeat');
            }
            const siltRing = tex && typeof tex.getSiltRing === 'function' ? tex.getSiltRing() : null;
            const dustWave = tex && typeof tex.getDustWave === 'function' ? tex.getDustWave() : null;
            const fangSprite = tex && typeof tex.getFang === 'function' ? tex.getFang() : null;

            for (let wIdx = 0; wIdx < gameState.duneWorms.length; wIdx++) {
                const worm = gameState.duneWorms[wIdx];
                if (!worm) continue;
                const pitPos = this.worldToScreen(worm.pitX, worm.pitY);
                const reach = (worm.maxLength || 200) + (worm.radius || 40) * 2.5;
                if (
                    pitPos.sx + reach < -80 ||
                    pitPos.sx - reach > this.logicalW + 80 ||
                    pitPos.sy + reach < -80 ||
                    pitPos.sy - reach > this.logicalH + 80
                ) {
                    continue;
                }

                const chain = DUNE_WORM_LOGIC.computeWormSegmentChain(worm, now);
                const st = chain.state;
                if (st.phase === 'done') continue;

                const pitRadius = (worm.radius || 32) * (1.32 + st.emergence * 0.36 + (st.phase === 'telegraph' ? st.phaseProgress * 0.42 : 0));

                // 1. Textured churning abyssal sinkhole pit inside the overlapping blue zones
                ctx.save();
                ctx.translate(pitPos.sx, pitPos.sy);

                // Textured tremor dust rings expanding slowly during heavy telegraph buildup
                if (st.phase === 'telegraph' && dustWave) {
                    const pulse = (now * 0.0018) % 1;
                    for (let ring = 0; ring < 2; ring++) {
                        const rp = (pulse + ring * 0.5) % 1;
                        const size = pitRadius * (1.8 + rp * 2.4);
                        ctx.globalAlpha = (1 - rp) * 0.52 * (0.35 + st.phaseProgress * 0.65);
                        ctx.save();
                        ctx.rotate(now * 0.0005 * (ring === 0 ? 1 : -1) + (worm.seed || 0));
                        ctx.drawImage(dustWave, -size * 0.5, -size * 0.5, size, size);
                        ctx.restore();
                    }
                    ctx.globalAlpha = 1;
                }

                // Irregular radiating silt fissure dust specks before breach (no solid geometric lines)
                if (st.phase === 'telegraph') {
                    for (let c = 0; c < 11; c++) {
                        const ca = (c / 11) * Math.PI * 2 + (worm.seed || 0);
                        const steps = 6;
                        for (let s = 0; s < steps; s++) {
                            const frac = s / (steps - 1);
                            const rr = pitRadius * (0.58 + frac * (0.48 + st.phaseProgress * 0.38));
                            const jag = Math.sin(c * 4.7 + s * 6.3 + (worm.seed || 0)) * 5.2;
                            const px = Math.cos(ca) * rr - Math.sin(ca) * jag;
                            const py = Math.sin(ca) * rr + Math.cos(ca) * jag;
                            const sz = (1 - frac * 0.55) * (2.6 + (c % 3) * 0.9);
                            ctx.fillStyle = s % 2 === 0
                                ? `rgba(8, 22, 26, ${(0.56 * (0.4 + st.phaseProgress * 0.6)).toFixed(3)})`
                                : `rgba(56, 146, 144, ${(0.42 * st.phaseProgress).toFixed(3)})`;
                            ctx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz * 0.85);
                        }
                    }
                }

                // Cached procedural churning silt & abyss crater sprite
                if (siltRing) {
                    const spin = now * 0.0011 * (st.phase === 'retreat' ? -1.2 : 1) + (worm.seed || 0);
                    ctx.save();
                    ctx.rotate(spin);
                    const pitDraw = pitRadius * 2.45;
                    ctx.drawImage(siltRing, -pitDraw * 0.5, -pitDraw * 0.5, pitDraw, pitDraw);
                    ctx.restore();
                } else {
                    const pitGrad = ctx.createRadialGradient(0, 0, pitRadius * 0.08, 0, 0, pitRadius * 1.15);
                    pitGrad.addColorStop(0, 'rgba(3, 4, 8, 0.96)');
                    pitGrad.addColorStop(0.55, 'rgba(8, 14, 24, 0.88)');
                    pitGrad.addColorStop(1, 'rgba(12, 24, 42, 0)');
                    ctx.fillStyle = pitGrad;
                    ctx.beginPath();
                    ctx.arc(0, 0, pitRadius * 1.15, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Heavy textured slam dust shockwave radiating across the blue overlap edge
                if (st.phase === 'slam' && st.slamPulse > 0.02 && dustWave) {
                    const impactHead = chain.head;
                    if (impactHead) {
                        const hp = this.worldToScreen(impactHead.x, impactHead.y);
                        const dx = hp.sx - pitPos.sx;
                        const dy = hp.sy - pitPos.sy;
                        const waveSize = (worm.radius || 32) * (2.6 + (1 - st.slamPulse) * 6.4);
                        ctx.save();
                        ctx.translate(dx, dy);
                        ctx.rotate(now * 0.0009 + (worm.seed || 0));
                        ctx.globalAlpha = Math.min(0.88, st.slamPulse * 0.82);
                        ctx.drawImage(dustWave, -waveSize * 0.5, -waveSize * 0.5, waveSize, waveSize);
                        ctx.globalAlpha = Math.min(0.52, st.slamPulse * 0.48);
                        const innerSize = waveSize * 0.68;
                        ctx.rotate(-0.8);
                        ctx.drawImage(dustWave, -innerSize * 0.5, -innerSize * 0.5, innerSize, innerSize);
                        ctx.restore();
                        ctx.globalAlpha = 1;
                    }
                }
                ctx.restore();

                const segments = chain.segments;
                if (!segments || segments.length === 0) continue;

                // 2. Feathered ground shadow beneath the heavy arching anterior half-body
                ctx.save();
                for (let i = 0; i < segments.length; i++) {
                    const seg = segments[i];
                    const sp = this.worldToScreen(seg.x, seg.y);
                    const sGrad = ctx.createRadialGradient(
                        sp.sx + 7, sp.sy + 14, seg.radius * 0.15,
                        sp.sx + 7, sp.sy + 14, seg.radius * 1.18
                    );
                    sGrad.addColorStop(0, 'rgba(3, 5, 10, 0.5)');
                    sGrad.addColorStop(0.65, 'rgba(4, 6, 12, 0.24)');
                    sGrad.addColorStop(1, 'rgba(4, 6, 12, 0)');
                    ctx.fillStyle = sGrad;
                    ctx.beginPath();
                    ctx.ellipse(sp.sx + 7, sp.sy + 14, seg.radius * 1.12, seg.radius * 0.92, seg.angle, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                // 3. Textured per-pixel bump-mapped chitinous armor segments (pit -> head)
                for (let i = 0; i < segments.length - 1; i++) {
                    const seg = segments[i];
                    const sp = this.worldToScreen(seg.x, seg.y);
                    const sr = seg.radius;
                    const pitFade = i < 4 ? Math.min(1, (i + 0.35) / 4) : 1;

                    ctx.save();
                    ctx.translate(sp.sx, sp.sy);
                    ctx.rotate(seg.angle);
                    ctx.globalAlpha = 0.28 + pitFade * 0.72;

                    const sprite = tex && typeof tex.getSegmentSprite === 'function'
                        ? tex.getSegmentSprite(i + Math.floor(worm.seed || 0))
                        : null;
                    if (sprite) {
                        const drawSz = sr * 2.24;
                        ctx.drawImage(sprite, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
                    } else {
                        const g = ctx.createRadialGradient(0, -sr * 0.3, sr * 0.1, 0, 0, sr);
                        g.addColorStop(0, '#785c3e');
                        g.addColorStop(1, '#22170f');
                        ctx.fillStyle = g;
                        ctx.beginPath();
                        ctx.ellipse(0, 0, sr * 0.74, sr * 1.0, 0, 0, Math.PI * 2);
                        ctx.fill();
                    }

                    ctx.restore();
                }

                // 3b. Soft feathered abyss + swirling silt dust collar over base segments so worm erupts organically FROM the pit
                ctx.save();
                ctx.translate(pitPos.sx, pitPos.sy);
                ctx.rotate(worm.angle + Math.PI);

                const collarGrad = ctx.createRadialGradient(
                    pitRadius * 0.22, 0, pitRadius * 0.08,
                    pitRadius * 0.08, 0, pitRadius * 1.12
                );
                collarGrad.addColorStop(0, 'rgba(3, 4, 8, 0.96)');
                collarGrad.addColorStop(0.42, 'rgba(6, 9, 15, 0.78)');
                collarGrad.addColorStop(0.76, 'rgba(12, 16, 24, 0.26)');
                collarGrad.addColorStop(1, 'rgba(12, 16, 24, 0)');
                ctx.fillStyle = collarGrad;
                ctx.beginPath();
                ctx.ellipse(pitRadius * 0.14, 0, pitRadius * 1.02, pitRadius * 1.12, 0, 0, Math.PI * 2);
                ctx.fill();

                if (siltRing) {
                    ctx.save();
                    ctx.globalAlpha = 0.55;
                    ctx.beginPath();
                    ctx.arc(0, 0, pitRadius * 1.25, -Math.PI * 0.55, Math.PI * 0.55);
                    ctx.lineTo(0, 0);
                    ctx.closePath();
                    ctx.clip();
                    const sd = pitRadius * 2.52;
                    ctx.rotate(now * 0.0006);
                    ctx.drawImage(siltRing, -sd * 0.5, -sd * 0.5, sd, sd);
                    ctx.restore();
                }

                // Organic rounded mineral pebbles scattered softly around the churning crater lip
                for (let clod = 0; clod < 18; clod++) {
                    const ca = -Math.PI * 0.58 + (clod / 17) * Math.PI * 1.16 + Math.sin(clod * 7.1 + (worm.seed || 0)) * 0.08;
                    const cr = pitRadius * (0.76 + ((clod * 13) % 9) * 0.044);
                    const cxClod = Math.cos(ca) * cr;
                    const cyClod = Math.sin(ca) * cr;
                    const sz = 1.6 + ((clod * 5) % 4) * 0.72;
                    ctx.fillStyle = clod % 3 === 0
                        ? 'rgba(84, 178, 172, 0.46)'
                        : clod % 3 === 1
                            ? 'rgba(34, 96, 102, 0.5)'
                            : 'rgba(10, 28, 34, 0.58)';
                    ctx.beginPath();
                    ctx.ellipse(cxClod, cyClod, sz * 1.35, sz * 0.82, ca + (clod % 5) * 0.4, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                // 4. Textured Tri-Lobe Dune Maw with striated organic mandibles, mottled wet gullet & porous bone fangs
                const head = chain.head;
                if (head) {
                    const hp = this.worldToScreen(head.x, head.y);
                    const hr = head.radius * (1.08 + st.jawOpen * 0.3);
                    const jaw = Math.max(0.08, Math.min(1, st.jawOpen));

                    ctx.save();
                    ctx.translate(hp.sx, hp.sy);
                    ctx.rotate(head.angle);

                    // Textured outer collar ring behind splitting petals
                    const collarSprite = tex && typeof tex.getSegmentSprite === 'function' ? tex.getSegmentSprite(1) : null;
                    if (collarSprite) {
                        const cs = hr * 2.38;
                        ctx.drawImage(collarSprite, -cs * 0.5, -cs * 0.5, cs, cs);
                    }

                    // Three splitting textured serrated mandible petals (chitin exterior + vascular wet inner flesh)
                    const petalCount = 3;
                    for (let p = 0; p < petalCount; p++) {
                        const pa = (p * Math.PI * 2) / petalCount + Math.PI * 0.16;
                        const spread = hr * (0.24 + jaw * 0.32);
                        ctx.save();
                        ctx.rotate(pa);
                        ctx.translate(spread, 0);

                        const mSprite = tex && typeof tex.getMandibleSprite === 'function'
                            ? tex.getMandibleSprite(p + Math.floor(worm.seed || 0))
                            : null;
                        if (mSprite) {
                            const mw = hr * 1.15;
                            const mh = hr * 1.38;
                            ctx.drawImage(mSprite, -mw * 0.3, -mh * 0.5, mw, mh);
                        }
                        ctx.restore();
                    }

                    // Organic irregular gullet opening (no crisp geometric circle) blending into mandible flesh
                    const mawR = hr * (0.53 + jaw * 0.34);
                    const traceOrganicMaw = (radiusScale) => {
                        const steps = 28;
                        ctx.beginPath();
                        for (let s = 0; s < steps; s++) {
                            const a = (s / steps) * Math.PI * 2;
                            const lobe = Math.cos(a * 3 - Math.PI * 0.48) * 0.055;
                            const ripple = Math.sin(a * 7 + (worm.seed || 0)) * 0.032 + Math.cos(a * 11 - (worm.seed || 0) * 0.6) * 0.018;
                            const rr = mawR * radiusScale * (1 + lobe + ripple);
                            const mx = Math.cos(a) * rr;
                            const my = Math.sin(a) * rr;
                            if (s === 0) ctx.moveTo(mx, my);
                            else ctx.lineTo(mx, my);
                        }
                        ctx.closePath();
                    };

                    if (this._wormGulletPattern) {
                        ctx.save();
                        traceOrganicMaw(1.0);
                        ctx.clip();
                        ctx.fillStyle = this._wormGulletPattern;
                        ctx.fillRect(-mawR * 1.2, -mawR * 1.2, mawR * 2.4, mawR * 2.4);
                        const voidGrad = ctx.createRadialGradient(0, 0, mawR * 0.04, 0, 0, mawR * 1.08);
                        voidGrad.addColorStop(0, 'rgba(1, 2, 4, 0.99)');
                        voidGrad.addColorStop(0.54, 'rgba(2, 10, 14, 0.88)');
                        voidGrad.addColorStop(0.8, 'rgba(16, 62, 68, 0.44)');
                        voidGrad.addColorStop(0.95, 'rgba(8, 28, 34, 0.82)');
                        voidGrad.addColorStop(1, 'rgba(5, 18, 24, 0.96)');
                        ctx.fillStyle = voidGrad;
                        ctx.fillRect(-mawR * 1.2, -mawR * 1.2, mawR * 2.4, mawR * 2.4);
                        ctx.restore();
                    } else {
                        const throatGrad = ctx.createRadialGradient(0, 0, mawR * 0.05, 0, 0, mawR);
                        throatGrad.addColorStop(0, '#010204');
                        throatGrad.addColorStop(0.55, '#030d12');
                        throatGrad.addColorStop(1, '#18545c');
                        ctx.fillStyle = throatGrad;
                        traceOrganicMaw(1.0);
                        ctx.fill();
                    }

                    // 3 dense concentric rings of textured porous bone/ivory fangs
                    const toothRings = [
                        { count: 18, baseR: mawR * 0.98, len: mawR * 0.35, w: mawR * 0.16, alpha: 0.96 },
                        { count: 14, baseR: mawR * 0.72, len: mawR * 0.27, w: mawR * 0.135, alpha: 0.84 },
                        { count: 10, baseR: mawR * 0.49, len: mawR * 0.21, w: mawR * 0.11, alpha: 0.68 },
                    ];
                    for (let rIdx = 0; rIdx < toothRings.length; rIdx++) {
                        const ring = toothRings[rIdx];
                        ctx.globalAlpha = ring.alpha;
                        for (let ti = 0; ti < ring.count; ti++) {
                            const ta = (ti / ring.count) * Math.PI * 2 + rIdx * 0.31;
                            ctx.save();
                            ctx.rotate(ta);
                            ctx.translate(ring.baseR, 0);
                            ctx.rotate(-Math.PI * 0.5 + (rIdx % 2 === 0 ? 0.06 : -0.06));
                            if (fangSprite) {
                                ctx.drawImage(fangSprite, -ring.w * 0.5, -ring.len, ring.w, ring.len);
                            } else {
                                ctx.fillStyle = '#d4bf9b';
                                ctx.beginPath();
                                ctx.moveTo(-ring.w * 0.4, 0);
                                ctx.lineTo(0, -ring.len);
                                ctx.lineTo(ring.w * 0.4, 0);
                                ctx.closePath();
                                ctx.fill();
                            }
                            ctx.restore();
                        }
                    }
                    ctx.globalAlpha = 1;

                    // Soft feathered center void ensuring terrifying abyssal depth
                    const abyssGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, mawR * 0.34);
                    abyssGrad.addColorStop(0, 'rgba(1, 1, 2, 0.96)');
                    abyssGrad.addColorStop(0.6, 'rgba(2, 1, 2, 0.72)');
                    abyssGrad.addColorStop(1, 'rgba(2, 1, 2, 0)');
                    ctx.fillStyle = abyssGrad;
                    ctx.beginPath();
                    ctx.arc(0, 0, mawR * 0.34, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.restore();
                }
            }
        },

        render(deltaTime) {
            if (!this.ctx || !gameState) return;
            const ctx = this.ctx;
            this._frameNow = Date.now();
    
            ctx.clearRect(0, 0, this.logicalW, this.logicalH);

            this.drawFloorSlabs();
            this.drawStains();
            this.drawAcidPools();
            this.drawCorpses();
            this.drawShipWrecks();
            this.drawObstacles();
            this.drawDuneWorms();
            this.drawHomeBase();
            this.drawBaseEnergyShields();
            this.drawBaseShockwaves();
            this.drawExitTriangle();
            this.drawDetachedExoShip(deltaTime);
            this.drawTentacles();
    
            const enemies = gameState.enemies || [];
            for (let i = 0; i < enemies.length; i++) {
                const e = enemies[i];
                if (e.element && e.active && e.element.style.display !== 'none') {
                    e.element.style.display = 'none';
                }
                if (e.type === 'violet') {
                    this.drawEnemy(e);
                }
            }
            for (let i = 0; i < enemies.length; i++) {
                const e = enemies[i];
                if (e.type !== 'violet') {
                    this.drawEnemy(e);
                }
            }
    
            const projectiles = gameState.projectiles || [];
            for (let i = 0; i < projectiles.length; i++) {
                const p = projectiles[i];
                if (p.element && p.element.style.display !== 'none') {
                    p.element.style.display = 'none';
                }
                this.drawProjectile(p);
            }

            this.drawAcidSpits();

            this.drawRemotePlayers();
            this.drawPlayerEffects();
            this.drawParticles(deltaTime);
            this.drawMapFlashes();
        },
    
        start() {
            if (this.running) return;
            this.running = true;
            this.lastTime = performance.now();
            const loop = (time) => {
                if (!this.running) return;
                const deltaTime = (time - this.lastTime) / 1000;
                this.lastTime = time;
                this.render(deltaTime);
                requestAnimationFrame(loop);
            };
            requestAnimationFrame(loop);
        },
    
        stop() {
            this.running = false;
            if (this.ctx) this.ctx.clearRect(0, 0, this.logicalW, this.logicalH);
        }
    };
    
    window.CANVAS_RENDER = CANVAS_RENDER;