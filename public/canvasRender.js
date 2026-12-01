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
            if (!this.canvas) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const logicalW = 600;
            const logicalH = 600;
            this.canvas.width = logicalW * dpr;
            this.canvas.height = logicalH * dpr;
            this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            this.logicalW = logicalW;
            this.logicalH = logicalH;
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
        _frameNow: 0,
        _enemySprites: null,

        _getEnemySprite(type) {
            if (!this._enemySprites) this._enemySprites = {};
            if (this._enemySprites[type]) return this._enemySprites[type];

            let r, color, rgb, spread;
            switch (type) {
                case 'fuchsia':
                    r = 20; color = '#ff00ff'; rgb = '255,0,255'; spread = 11; break;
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

            octx.fillStyle = color;
            octx.beginPath();
            octx.arc(cx, cy, r, 0, Math.PI * 2);
            octx.fill();

            const entry = { canvas: off, half: r + pad };
            this._enemySprites[type] = entry;
            return entry;
        },

        drawEnemy(e) {
            if (!e || e.deadClass) return;
            const ctx = this.ctx;
            const pos = this.worldToScreen(e.x, e.y);
            const r = e.radius;
    
            if (pos.sx + r < -32 || pos.sx - r > this.logicalW + 32 ||
                pos.sy + r < -32 || pos.sy - r > this.logicalH + 32) return;
    
            const sprite = this._getEnemySprite(e.type);
            const pulse = 1 + 0.03 * Math.sin(this._frameNow * 0.00333 + e.x * 0.01);
            const drawHalf = sprite.half * pulse;

            ctx.drawImage(
                sprite.canvas,
                pos.sx - drawHalf,
                pos.sy - drawHalf,
                drawHalf * 2,
                drawHalf * 2
            );
        },

        drawTentacles() {
            if (typeof TENTACLE_SYSTEM === 'undefined' || !TENTACLE_SYSTEM.activeTentacles || TENTACLE_SYSTEM.activeTentacles.size === 0) {
                return;
            }
            const ctx = this.ctx;
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const maxX = this.logicalW + 120;
            const maxY = this.logicalH + 120;

            TENTACLE_SYSTEM.activeTentacles.forEach((tentacles) => {
                for (let t = 0; t < tentacles.length; t++) {
                    const tentacle = tentacles[t];
                    const segs = tentacle.segments;
                    if (!segs || segs.length === 0) continue;

                    const sx0 = segs[0].x - camX;
                    const sy0 = segs[0].y - camY;
                    if (sx0 < -140 || sx0 > maxX || sy0 < -140 || sy0 > maxY) continue;

                    const grabbing = tentacle.isGrabbing;

                    // Conector orgánico suave entre segmentos para enfatizar la onda
                    if (segs.length > 1) {
                        ctx.beginPath();
                        ctx.moveTo(sx0, sy0);
                        for (let i = 1; i < segs.length; i++) {
                            ctx.lineTo(segs[i].x - camX, segs[i].y - camY);
                        }
                        ctx.strokeStyle = grabbing ? 'rgba(255,153,0,0.45)' : 'rgba(0,220,0,0.38)';
                        ctx.lineWidth = 3;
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
                            rad *= 1 + 0.1 * Math.sin(this._frameNow * 0.01);
                        }

                        if (grabbing) {
                            ctx.fillStyle = i === 0 ? '#ff9900' : (i < segs.length - 1 ? '#ffaa22' : '#ffcc55');
                        } else if (i === 0) {
                            ctx.fillStyle = '#00ee00';
                        } else if (i < segs.length - 1) {
                            ctx.fillStyle = '#33ff33';
                        } else {
                            ctx.fillStyle = '#66ff66';
                        }

                        ctx.beginPath();
                        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            });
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
    
        drawObstacle(o) {
            if (!o) return;
            const ctx = this.ctx;
            const pos = this.worldToScreen(o.x, o.y);
            const w = o.width, h = o.height;
            const left = pos.sx - w / 2;
            const top = pos.sy - h / 2;
    
            if (left + w < 0 || left > this.logicalW || top + h < 0 || top > this.logicalH) return;
    
            let fill, border, halo = null, borderW = 2, radius = 6;
            const element = o.element;
    
            if (o.isBrick || (element && element.classList && element.classList.contains('brick'))) {
                const dmg = o.damageLevel != null
                    ? o.damageLevel
                    : BRICK_SYSTEM.BRICK_HEALTH - (o.health != null ? o.health : BRICK_SYSTEM.BRICK_HEALTH);
                const brickColors = ['#888888','#888888','#999999','#aaaaaa','#cccccc','#eeeeee','#ffffff'];
                fill = brickColors[Math.min(dmg, 6)] || '#888888';
                ctx.fillStyle = fill;
                if (o.isCritical || dmg >= 5 || (element && element.classList && element.classList.contains('critical'))) {
                    const pulse = 0.5 + 0.5 * Math.sin(this._frameNow * 0.005);
                    ctx.strokeStyle = `rgba(255,153,0,${(0.45 + 0.45 * pulse).toFixed(2)})`;
                    ctx.lineWidth = 2;
                    ctx.fillRect(left, top, w, h);
                    ctx.strokeRect(left - 1, top - 1, w + 2, h + 2);
                } else {
                    ctx.fillRect(left, top, w, h);
                }
                return;
            } else if (o.isBlack || (element && element.classList && element.classList.contains('black'))) {
                fill = '#000000';
                border = '#333333';
                halo = 'rgba(0,0,0,0.45)';
                borderW = 2;
                radius = 6;
            } else if (o.isSlow || (element && element.classList && element.classList.contains('slow'))) {
                fill = '#0f3460';
                border = '#0cc0df';
                halo = 'rgba(12,192,223,0.22)';
                borderW = 2;
                radius = 6;
            } else {
                fill = '#0f3460';
                border = '#0cc0df';
                borderW = 2;
                radius = 6;
            }
    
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
            if (halo) {
                ctx.strokeStyle = halo;
                ctx.lineWidth = 6;
                ctx.stroke();
            }
            ctx.fillStyle = fill;
            ctx.fill();
            if (border) {
                ctx.strokeStyle = border;
                ctx.lineWidth = borderW;
                ctx.stroke();
            }
        },
    
        drawObstacles() {
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const useGrid = typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.getNearbyObstacles === 'function';
            const obstacles = useGrid
                ? obstacleGrid.getNearbyObstacles(camX + this.logicalW * 0.5, camY + this.logicalH * 0.5, this.logicalW * 0.5 + 160)
                : (gameState.obstacles || []);
            const seen = this._seenObstacles;
            if (useGrid) seen.clear();

            for (let i = 0; i < obstacles.length; i++) {
                const o = obstacles[i];
                if (useGrid) {
                    if (seen.has(o)) continue;
                    seen.add(o);
                }
                if (o.element && o.element.style.display !== 'none') {
                    o.element.style.display = 'none';
                }
                if (o.x + o.width < camX || o.x - o.width > camX + this.logicalW) continue;
                if (o.y + o.height < camY || o.y - o.height > camY + this.logicalH) continue;
                this.drawObstacle(o);
            }
        },
    
        drawStains() {
            const stains = gameState.stains || [];
            if (stains.length === 0) return;
            const camX = gameState.cameraX || 0;
            const camY = gameState.cameraY || 0;
            const maxX = this.logicalW + 15;
            const maxY = this.logicalH + 15;
            const ctx = this.ctx;
            for (let i = 0; i < stains.length; i++) {
                const s = stains[i];
                if (s.type !== 'brick' && s.type !== 'brick-fragment') continue;
                const sx = s.x - camX;
                if (sx < -15 || sx > maxX) continue;
                const sy = s.y - camY;
                if (sy < -15 || sy > maxY) continue;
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
            }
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
    
                const pos = this.worldToScreen(p.x, p.y);
                if (pos.sx < -20 || pos.sx > this.logicalW + 20 || pos.sy < -20 || pos.sy > this.logicalH + 20) continue;
                const alpha = Math.max(0, p.life / p.maxLife) * p.alphaDecay;
                ctx.globalAlpha = alpha;
                if (p.shape === 'shockwave') {
                    const progress = 1 - (p.life / p.maxLife);
                    const radius = p.size * (0.3 + progress * 3);
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, radius, 0, Math.PI * 2);
                    ctx.stroke();
                } else if (p.shape === 'glow') {
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(pos.sx, pos.sy, p.size * 1.4, 0, Math.PI * 2);
                    ctx.fill();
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
            this.drawObstacles();
            this.drawTentacles();
    
            const enemies = gameState.enemies || [];
            for (let i = 0; i < enemies.length; i++) {
                const e = enemies[i];
                if (e.element && e.active && e.element.style.display !== 'none') {
                    e.element.style.display = 'none';
                }
                this.drawEnemy(e);
            }
    
            const projectiles = gameState.projectiles || [];
            for (let i = 0; i < projectiles.length; i++) {
                const p = projectiles[i];
                if (p.element && p.element.style.display !== 'none') {
                    p.element.style.display = 'none';
                }
                this.drawProjectile(p);
            }
    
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