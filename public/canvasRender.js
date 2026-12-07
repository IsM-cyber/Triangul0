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
        _violetPtsX: [],
        _violetPtsY: [],
        _violetGradCache: null,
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
        _greenTentacleSprites: null,
        _waterCanvas: null,
        _waterCtx: null,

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

            if (e.type === 'blue' && (e.auraSlowed || e.slowZonesCount > 0)) {
                ctx.save();
                ctx.strokeStyle = 'rgba(175, 245, 255, 0.55)';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(pos.sx, pos.sy, (r - 2) * pulse, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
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

                    if (isBlue) {
                        // Tentáculos azules se mantienen sin cambios ("las azules despues vemos")
                        if (segs.length > 1) {
                            ctx.beginPath();
                            ctx.moveTo(sx0, sy0);
                            for (let i = 1; i < segs.length; i++) {
                                ctx.lineTo(segs[i].x - camX, segs[i].y - camY);
                            }
                            ctx.strokeStyle = grabbing ? 'rgba(255,153,0,0.45)' : 'rgba(0,185,255,0.45)';
                            ctx.lineWidth = 3.5;
                            ctx.lineCap = 'round';
                            ctx.lineJoin = 'round';
                            ctx.stroke();
                        }

                        for (let i = 0; i < segs.length; i++) {
                            const seg = segs[i];
                            const sx = seg.x - camX;
                            const sy = seg.y - camY;
                            let rad = seg.size * 0.5;
                            if (grabbing && i === segs.length - 1) {
                                rad *= 1 + 0.1 * Math.sin(now * 0.01);
                            }

                            if (grabbing) {
                                ctx.fillStyle = i === 0 ? '#ff9900' : (i < segs.length - 1 ? '#ffaa22' : '#ffcc55');
                            } else {
                                ctx.fillStyle = i === 0 ? '#0077ff' : (i < segs.length - 1 ? '#00bfff' : '#7be8ff');
                            }

                            ctx.beginPath();
                            ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                            ctx.fill();
                        }
                        continue;
                    }

                    // Tentáculos de Bestia Verde en sintonía: tallo muscular cónico + nódulos rugosos con pústulas/úlceras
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

                            ctx.fillStyle = grabbing ? '#8f2708' : '#0f5e14';
                            ctx.fill();

                            ctx.strokeStyle = grabbing ? 'rgba(64, 10, 2, 0.78)' : 'rgba(5, 38, 8, 0.82)';
                            ctx.lineWidth = 1.05;
                            ctx.stroke();

                            // Vena dorsal iluminada superior-izquierda a lo largo del tentáculo
                            ctx.strokeStyle = grabbing ? 'rgba(255, 142, 42, 0.55)' : 'rgba(112, 238, 66, 0.45)';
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

                        const sprite = this._getGreenTentacleSprite((tentacle.index || 0) + i, grabbing);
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
                                : (i === 0 ? '#118819' : '#26ba2e');
                            ctx.beginPath();
                            ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                            ctx.fill();
                        }

                        if (i === segs.length - 1) {
                            // Destello purulento húmedo en la punta del tentáculo
                            ctx.fillStyle = grabbing ? 'rgba(255, 224, 128, 0.72)' : 'rgba(182, 255, 76, 0.65)';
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
            if (pos.sx < -20 || pos.sx > this.logicalW + 20 || pos.sy < -20 || pos.sy > this.logicalH + 20) return;
            const ang = p.originalAngle !== undefined ? p.originalAngle : Math.atan2(p.speedY, p.speedX);
    
            ctx.save();
            ctx.translate(pos.sx, pos.sy);
            ctx.rotate(ang);
    
            const type = p.weaponType;
            let color, len, thick;
    
            switch (type) {
                case 'machinegun':
                    color = '#ff3333'; len = 4; thick = 2; break;
                case 'sniper':
                    color = '#00ff00'; len = 12; thick = 1.5; break;
                case 'bazooka':
                    color = '#ff00ff'; len = 8; thick = 4; break;
                case 'minigun':
                    color = '#ff00ff'; len = 6; thick = 3; break;
                case 'shotgun':
                    color = '#ffcc00';
                    len = thick = 3 * (0.8 + 0.4 * ((p.sizeVariation) || 0.5));
                    break;
                default: // rifle
                    color = '#222222'; len = thick = 2; break;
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
                    ? o.damageLevel
                    : brickHealth - (o.health != null ? o.health : brickHealth);
                const clampedDmg = Math.max(0, Math.min(6, dmg));
                const brickTones = [132, 144, 158, 174, 196, 222, 240];
                const baseTone = brickTones[clampedDmg] || 132;
                const variation = texMod ? Math.round((texMod.hash2D(o.x, o.y, 13) - 0.5) * 18) : 0;
                const rTone = Math.max(40, Math.min(248, baseTone + variation + (clampedDmg >= 4 ? 8 : 0)));
                const gTone = Math.max(40, Math.min(245, baseTone + variation));
                const bTone = Math.max(40, Math.min(242, baseTone + variation - 6));

                ctx.save();
                ctx.fillStyle = `rgb(${rTone},${gTone},${bTone})`;
                ctx.fillRect(left, top, w, h);

                if (patterns && patterns.stoneGrain && texMod) {
                    if (texMod.setPatternWorldOffset(patterns.stoneGrain, -camX, -camY)) {
                        ctx.globalAlpha = 0.38;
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

                // Grietas progresivas según nivel de daño
                if (clampedDmg >= 1 && texMod) {
                    const seed = texMod.hash2D(o.x, o.y, 97);
                    const cracks = texMod.computeBrickCracks(seed, clampedDmg, w, h);
                    if (cracks.length > 0) {
                        ctx.strokeStyle = 'rgba(14, 17, 22, 0.88)';
                        ctx.lineWidth = Math.max(1, Math.min(1.8, Math.min(w, h) * 0.14));
                        ctx.beginPath();
                        for (let c = 0; c < cracks.length; c++) {
                            const seg = cracks[c];
                            ctx.moveTo(left + seg.x0, top + seg.y0);
                            ctx.lineTo(left + seg.midX, top + seg.midY);
                            ctx.lineTo(left + seg.endX, top + seg.endY);
                        }
                        ctx.stroke();
                    }
                }

                if (o.isCritical || clampedDmg >= 5 || (element && element.classList && element.classList.contains('critical'))) {
                    const pulse = 0.5 + 0.5 * Math.sin(this._frameNow * 0.005);
                    ctx.strokeStyle = `rgba(255,153,0,${(0.5 + 0.45 * pulse).toFixed(2)})`;
                    ctx.lineWidth = 2;
                    ctx.strokeRect(left - 1, top - 1, w + 2, h + 2);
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
    
        _drawSingleStain(ctx, s, originX, originY) {
            if (!s) return;
            if (s.type === 'violet') {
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
            if (s.type === 'acid') {
                const sx = s.x - originX;
                const sy = s.y - originY;
                const r = (typeof s.size === 'number' ? s.size : 2.5) * 0.75;
                ctx.globalAlpha = typeof s.opacity === 'number' ? s.opacity : 0.25;
                ctx.fillStyle = s.color || '#8cff00';
                ctx.beginPath();
                ctx.arc(sx, sy, r, 0, Math.PI * 2);
                ctx.fill();
                return;
            }
            if (s.type !== 'brick' && s.type !== 'brick-fragment') return;
            const sx = s.x - originX;
            const sy = s.y - originY;
            ctx.globalAlpha = 1;
            let sz = s.size || 0.5;
            sz = 2 + sz * 6;
            if (s.grayValue === undefined) {
                s.grayValue = 100 + Math.floor(Math.random() * 80);
            }
            const gray = s.grayValue;
            ctx.fillStyle = 'rgba(' + gray + ',' + gray + ',' + gray + ',0.5)';
            if ((s.shape || 0.5) > 0.5) {
                ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
            } else {
                ctx.beginPath();
                ctx.arc(sx, sy, sz * 0.5, 0, Math.PI * 2);
                ctx.fill();
            }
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
                if (!s || (s.type !== 'violet' && s.type !== 'acid' && s.type !== 'brick' && s.type !== 'brick-fragment')) {
                    continue;
                }
                const tx = Math.floor(s.x / tileSize);
                const ty = Math.floor(s.y / tileSize);
                const key = `${tx},${ty}`;
                let tile = this._stainTiles.get(key);
                if (!tile) {
                    tile = { tx, ty, items: [], canvas: null, ctx: null, dirty: true };
                    this._stainTiles.set(key, tile);
                }
                tile.items.push(s);
                tile.dirty = true;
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
                        tile.dirty = false;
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
    
        // ========== SISTEMA DE PARTÍCULAS ==========
        particles: [],
    
        // Crea una partícula. Coords en ESPACIO MUNDO.
        // ← FIX: preservar points/branches/strokeWidth para los bolts, y angle para los shards.
        spawnParticle(opts) {
            if (!(window.USE_CANVAS_RENDER || USE_CANVAS_RENDER)) return;
            const p = {
                x: opts.x, y: opts.y,
                vx: opts.vx || 0, vy: opts.vy || 0,
                life: opts.life || 0.5,
                maxLife: opts.life || 0.5,
                size: opts.size || 2,
                color: opts.color || '#ffffff',
                alphaDecay: opts.alphaDecay !== undefined ? opts.alphaDecay : 1,
                gravity: opts.gravity || 0,
                shape: opts.shape || 'circle'
            };
            // Preservar geometría del bolt (rayo)
            if (opts.shape === 'bolt') {
                p.points = opts.points;
                p.branches = opts.branches;
                p.strokeWidth = opts.strokeWidth;
                p.flicker = opts.flicker;
                p.angle = opts.angle;
            }
            // Preservar ángulo del shard (chispa)
            if (opts.shape === 'shard') {
                p.angle = opts.angle;
            }
            // Preservar geometría del fogonazo direccional (muzzle-flash) y seguimiento al jugador
            if (opts.shape === 'muzzle-flash') {
                p.angle = opts.angle || 0;
                p.baseAngle = opts.angle || 0;
                p.length = opts.length || 16;
                p.width = opts.width || 8;
                p.spikes = opts.spikes || 3;
                p.spread = opts.spread || 0.45;
                p.coreColor = opts.coreColor || '#ffffff';
                p.ringRadius = opts.ringRadius || 0;
                p.followPlayer = Boolean(opts.followPlayer);
                p.muzzleOffset = opts.muzzleOffset !== undefined ? opts.muzzleOffset : 8;
                p.spawnPlayerX = opts.spawnPlayerX;
                p.spawnPlayerY = opts.spawnPlayerY;
                p.spawnPlayerRot = opts.spawnPlayerRot;
            }
            if (opts.shape === 'glow' && opts.gradientStops) {
                p.gradientStops = opts.gradientStops;
                p.expandFrom = opts.expandFrom !== undefined ? opts.expandFrom : p.size;
                p.expandTo = opts.expandTo !== undefined ? opts.expandTo : p.size * 1.4;
                p.holdUntil = opts.holdUntil !== undefined ? opts.holdUntil : 0;
            }
            if (opts.shape === 'shockwave' && (opts.expandFrom !== undefined || opts.expandTo !== undefined || opts.endLineWidth !== undefined)) {
                p.expandFrom = opts.expandFrom !== undefined ? opts.expandFrom : p.size * 0.3;
                p.expandTo = opts.expandTo !== undefined ? opts.expandTo : p.size * 3.3;
                p.startLineWidth = opts.startLineWidth !== undefined ? opts.startLineWidth : 2;
                p.endLineWidth = opts.endLineWidth !== undefined ? opts.endLineWidth : 2;
            }
            this.particles.push(p);
        },
    
        updateParticles(deltaTime) {
            const arr = this.particles;
            for (let i = arr.length - 1; i >= 0; i--) {
                const p = arr[i];
                p.x += p.vx * deltaTime;
                p.y += p.vy * deltaTime;
                p.vy += p.gravity * deltaTime;
                p.life -= deltaTime;
                if (p.life <= 0) {
                    arr.splice(i, 1);
                }
            }
        },
    
        drawHomeBase() {
            const base = gameState && gameState.homeBase;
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

            // Red beacon at each vertex (placed on the +1px periphery vertices)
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

            ctx.restore();
        },

        _getShipThrusterPalette() {
            if (typeof gameState === 'undefined' || !gameState) {
                return { outer: '#e94560', mid: '#ff6b81', core: '#ffd6dc', glowRgb: '233,69,96' };
            }
            if (gameState.blackTurboActive) {
                return { outer: '#22223b', mid: '#666699', core: '#e0e0ff', glowRgb: '90,90,140' };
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

        drawPlayerShip(ctx, sx, sy, rotRad) {
            const shipLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
            if (!shipLogic || typeof shipLogic.getPlayerShipHullGeometry !== 'function') return;

            const geom = shipLogic.getPlayerShipHullGeometry();
            if (!this._playerEl && typeof document !== 'undefined' && typeof document.getElementById === 'function') {
                this._playerEl = document.getElementById('player');
            }
            const playerEl = this._playerEl;
            const isSplashHit = Boolean(playerEl && playerEl.classList && playerEl.classList.contains('splash-hit'));

            const pal = shipLogic.getPlayerShipPalette({
                blackTurboActive: gameState.blackTurboActive,
                turboActive: gameState.turboActive,
                bluePlayerActive: gameState.bluePlayerActive,
                isOnRubble: gameState.isOnRubble,
                isInVioletAura: gameState.isInVioletAura,
                isOnVioletStain: gameState.isOnVioletStain,
                isInCorpse: gameState.isInCorpse,
                slowZonesCount: gameState.playerSlowZonesCount || 0,
                splashHit: isSplashHit,
            });

            const shipState = gameState.shipVisualState || {};
            const nowMs = this._frameNow || Date.now();
            let glowBlur = pal.glowBlur;
            let glowAlpha = pal.glowAlpha;
            if (
                !isSplashHit &&
                !gameState.blackTurboActive &&
                !gameState.turboActive &&
                !gameState.bluePlayerActive &&
                !gameState.isOnRubble &&
                !gameState.isInVioletAura &&
                !gameState.isOnVioletStain &&
                !gameState.isInCorpse &&
                !(gameState.playerSlowZonesCount > 0) &&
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
            if (gameState.isOnRubble) {
                drawX += Math.sin(nowMs * 0.055) * 0.9;
                extraRot = Math.cos(nowMs * 0.055) * 0.012;
            }

            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.rotate(rotRad + extraRot);
            if (isSplashHit && typeof ctx.scale === 'function') {
                ctx.scale(1.12, 1.12);
            }

            // 1) Silueta exterior con resplandor de estado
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

            ctx.restore();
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
                    this._drawThrusterPlume(ctx, 0, 8, Math.PI / 2, rearTrail, palette, 1.0, 1.0);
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
                        : (p.shape === 'muzzle-flash'
                            ? (Math.max(p.length || 24, p.ringRadius || 16) + 28)
                            : (p.shape === 'collision-flash' ? (p.size * 1.6 + 24) : 24)));
                if (pos.sx < -cullMargin || pos.sx > this.logicalW + cullMargin || pos.sy < -cullMargin || pos.sy > this.logicalH + cullMargin) continue;
                const lifeRatio = Math.max(0, p.life / p.maxLife);
                const alpha = lifeRatio * p.alphaDecay;
                ctx.globalAlpha = alpha;
                if (p.shape === 'muzzle-flash') {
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
                    const radius = p.size * (0.5 + progress * 1.0);
                    ctx.fillStyle = p.color || '#ffffff';
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, radius, 0, Math.PI * 2);
                    ctx.fill();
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
                } else if (p.shape === 'shard') {
                    const ang = p.angle || 0;
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = Math.max(1, p.size * 0.6);
                    ctx.beginPath();
                    ctx.moveTo(pos.sx, pos.sy);
                    ctx.lineTo(
                        pos.sx + Math.cos(ang) * p.size * 2.5,
                        pos.sy + Math.sin(ang) * p.size * 2.5
                    );
                    ctx.stroke();
                } else {
                    ctx.fillStyle = p.color;
                    if (p.shape === 'rect') {
                        ctx.fillRect(pos.sx - p.size * 0.5, pos.sy - p.size * 0.5, p.size, p.size);
                    } else {
                        ctx.beginPath();
                        ctx.arc(pos.sx, pos.sy, p.size, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }
            ctx.globalAlpha = 1;
        },
    
        render(deltaTime) {
            if (!this.ctx || !gameState) return;
            const ctx = this.ctx;
            this._frameNow = Date.now();
    
            ctx.clearRect(0, 0, this.logicalW, this.logicalH);

            this.drawStains();
            this.drawAcidPools();
            this.drawObstacles();
            this.drawHomeBase();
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

            this.drawPlayerEffects();
            this.drawParticles(deltaTime);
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