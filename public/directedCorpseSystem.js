// ========== SISTEMA DE CADÁVERES CON SALPICADURA DIRECCIONAL ==========
const DIRECTED_CORPSE_SYSTEM = {
    ORANGE_CORPSE_RADIUS: 12,
    CORPSE_RADIUS: 20,
    VIOLET_CORPSE_RADIUS: 44,
    BLUE_CORPSE_RADIUS: 45,
    GREEN_CORPSE_RADIUS: 80,
    CORPSE_DURATION: 20000,
    DAMAGE_PER_SECOND: 2,
    DAMAGE_INTERVAL: 500,
    
    PARTICLE_COUNT: 105,
    ORANGE_PARTICLE_COUNT: 14,
    VIOLET_PARTICLE_COUNT: 260,
    BLUE_PARTICLE_COUNT: 260,
    GREEN_PARTICLE_COUNT: 260,
    PARTICLE_SIZE: 2,
    GRAVITY: 0.15,
    ALPHA_DECAY: 0.03,
    MAX_SPEED: 2.8,
    MIN_SPEED: 0.7,
    
    STAIN_COUNT: 165,
    BLUE_STAIN_COUNT: 380,
    VIOLET_STAIN_COUNT: 380,
    GREEN_STAIN_COUNT: 380,
    MAX_PERMANENT_CORPSES: 500,
    
    ORGANIC_COLORS: [
        '#ff6600', '#ff3300', '#cc5500', '#ff5500', '#dd4400',
        '#ff0066', '#cc0055', '#990044', '#ff3388', '#ff6b9d'
    ],

    ORANGE_ORGANIC_COLORS: [
        '#ff9a00', '#ff6600', '#ff4500', '#ffb703', '#d9480f', '#ff7700'
    ],

    VIOLET_ORGANIC_COLORS: [
        '#9d4edd', '#7b2cbf', '#c77dff', '#5a189a', '#e0aaff', '#3c096c'
    ],
    
    BLUE_ORGANIC_COLORS: [
        '#1e90ff', '#00bfff', '#0077ff', '#33aaff', '#80e5ff',
        '#0055cc', '#29b6f6', '#76ff03', '#9eff00', '#0099ff'
    ],
    
    GREEN_ORGANIC_COLORS: [
        '#00ff00', '#33ff33', '#66ff66', '#99ff99', '#ccffcc',
        '#00cc00', '#33cc33', '#66cc66', '#99cc99', '#00aa00',
        '#33aa33', '#66aa66', '#009900', '#339933', '#669966'
    ],
    
    activeCorpses: [],
    fadingCorpses: [],
    permanentCorpses: [],
    lastDamageTime: 0,
    splashDamageTotal: 0,

    _getParticleColors(corpse, isGreen = false) {
        if (isGreen || (corpse && corpse.isGreen)) return this.GREEN_ORGANIC_COLORS;
        if (corpse && corpse.isBlue) return this.BLUE_ORGANIC_COLORS;
        if (corpse && corpse.isViolet) return this.VIOLET_ORGANIC_COLORS;
        if (corpse && corpse.isOrange) return this.ORANGE_ORGANIC_COLORS;
        return this.ORGANIC_COLORS;
    },

    _getStainType(corpse, isGreen = false) {
        if (isGreen || (corpse && corpse.isGreen)) return 'corpse-green';
        if (corpse && corpse.isBlue) return 'corpse-blue';
        if (corpse && corpse.isViolet) return 'violet';
        if (corpse && corpse.isOrange) return 'orange';
        return 'corpse-fuchsia';
    },

    _getTierConfig(corpse, isGreen = false) {
        const greenTier = Boolean(isGreen || (corpse && corpse.isGreen));
        const heavy = Boolean(greenTier || (corpse && (corpse.isBlue || corpse.isViolet)));
        const orange = !heavy && Boolean(corpse && corpse.isOrange);
        if (heavy) {
            return {
                tier: 'heavy',
                burstCount: 250,
                waveMin: 38,
                waveSpan: 20,
                waveIntervalMs: 360,
                waveStampCap: 130,
                speedMultiplier: greenTier ? 0.67 : 0.62,
                maxLaunchSpeed: 204,
                dragScale: greenTier ? 0.68 : 1.0,
                zGravityScale: greenTier ? 0.86 : 1.0,
                sizeMultiplier: 1.44,
                stainCount: this.GREEN_STAIN_COUNT,
                stainReachBase: Math.max(corpse && corpse.radius ? corpse.radius : 72, 72),
                stainDirMult: greenTier ? 4.9 : 4.4,
                stainSurroundMult: greenTier ? 3.05 : 2.75,
                stainSizeMult: 1.54,
                vzMin: greenTier ? 56 : 46,
                vzSpan: greenTier ? 130 : 112,
                lifeMin: greenTier ? 1.85 : 1.65,
                lifeSpan: greenTier ? 1.3 : 1.2,
                curveMax: greenTier ? 28 : 26
            };
        }
        if (orange) {
            return {
                tier: 'orange',
                burstCount: this.ORANGE_PARTICLE_COUNT,
                waveMin: 3,
                waveSpan: 3,
                waveIntervalMs: 620,
                waveStampCap: 0,
                speedMultiplier: 0.21,
                sizeMultiplier: 0.72,
                stainCount: 12,
                stainReachBase: 12,
                stainDirMult: 1.8,
                stainSurroundMult: 1.25,
                stainSizeMult: 0.75,
                vzMin: 24,
                vzSpan: 38,
                lifeMin: 0.65,
                lifeSpan: 0.4,
                curveMax: 8
            };
        }
        return {
            tier: 'fuchsia',
            burstCount: this.PARTICLE_COUNT,
            waveMin: 16,
            waveSpan: 9,
            waveIntervalMs: 440,
            waveStampCap: 55,
            speedMultiplier: 0.40,
            sizeMultiplier: 1.05,
            stainCount: this.STAIN_COUNT,
            stainReachBase: corpse && corpse.radius ? corpse.radius : this.CORPSE_RADIUS,
            stainDirMult: 3.4,
            stainSurroundMult: 2.15,
            stainSizeMult: 1.12,
            vzMin: 38,
            vzSpan: 70,
            lifeMin: 1.2,
            lifeSpan: 0.8,
            curveMax: 16
        };
    },

    _spawnChaoticSplashDroplet(corpse, isGreen, baseAngle, tierCfg, colors, isWave) {
        const heavy = tierCfg.tier === 'heavy';
        const isOrange = tierCfg.tier === 'orange';
        // 68% dirección dominante con caída tipo campana (sin bordes rectos de cono); 32% salpicadura lateral/caótica
        const isChaoticOutlier = Math.random() < 0.32;
        const spreadLimit = isWave
            ? (heavy ? 1.55 : (isOrange ? 1.05 : 1.32))
            : (heavy ? 1.78 : (isOrange ? 1.25 : 1.48));
        const angleVariation = isChaoticOutlier
            ? (Math.random() - 0.5) * Math.PI * (isOrange ? 1.35 : 1.72)
            : (Math.random() + Math.random() - 1) * spreadLimit;
        const particleAngle = baseAngle + angleVariation;

        // Dispersar origen sobre el cuerpo (evita vértice agudo y concavidad artificial en arco uniforme)
        const baseR = Number.isFinite(corpse.radius) && corpse.radius > 0
            ? corpse.radius
            : (heavy ? this.GREEN_CORPSE_RADIUS : this.CORPSE_RADIUS);
        const jitterR = Math.random() * Math.max(isOrange ? 3 : 5, baseR * 0.52);
        const jitterAng = Math.random() * Math.PI * 2;
        const spawnX = corpse.x + Math.cos(jitterAng) * jitterR;
        const spawnY = corpse.y + Math.sin(jitterAng) * jitterR;

        // Mezcla espesa y pesada de goterones viscosos con arco lento y denso
        const baseSpan = isWave ? (this.MAX_SPEED * 1.22 - this.MIN_SPEED) : (this.MAX_SPEED * 1.18 - this.MIN_SPEED);
        const rawSpeed = (Math.pow(Math.random(), 0.88) * baseSpan + this.MIN_SPEED * 0.5) * tierCfg.speedMultiplier;
        const outlierScale = isChaoticOutlier ? (0.50 + Math.random() * 0.90) : (0.68 + Math.random() * 0.92);
        const speedLimit = tierCfg.maxLaunchSpeed || 205;
        const speed = Math.min(speedLimit, rawSpeed * (isWave ? 58 : 70) * outlierScale);
        const isBigGlob = Math.random() < (isOrange ? 0.18 : 0.38);
        const dropSize = isBigGlob
            ? (3.8 + Math.random() * 3.2) * tierCfg.sizeMultiplier
            : (2.1 + Math.random() * 2.3) * tierCfg.sizeMultiplier;

        const cosA = Math.cos(particleAngle);
        const sinA = Math.sin(particleAngle);
        const vx = cosA * speed + (Math.random() - 0.5) * (isOrange ? 8 : 14);
        const vy = sinA * speed + (Math.random() - 0.5) * (isOrange ? 8 : 14);
        const lateralSign = (Math.random() - 0.5) * 2;
        const curveMag = (0.28 + Math.random() * 0.72) * tierCfg.curveMax;
        const z0 = 3 + Math.random() * (isOrange ? 4 : 8);
        const vz = (tierCfg.vzMin + Math.random() * tierCfg.vzSpan) * (isWave ? 0.88 : 1.0);
        const zGravScale = tierCfg.zGravityScale !== undefined ? tierCfg.zGravityScale : 1.0;
        const zGravity = (185 + Math.random() * 65) * (isBigGlob ? 1.1 : 0.94) * zGravScale;
        const dragScale = tierCfg.dragScale !== undefined ? tierCfg.dragScale : 1.0;

        const color = colors[Math.floor(Math.random() * colors.length)];
        const waveCap = corpse.waveStampCap !== undefined ? corpse.waveStampCap : (tierCfg.waveStampCap || 0);
        const canWaveStamp = isWave && (corpse.waveStampsUsed || 0) < waveCap && Math.random() < 0.18;
        const shouldStamp = !isWave || canWaveStamp;

        let stampStainType = null;
        let stampColor = color;
        let stampSize = dropSize;
        let stampOpacity = 0.36;
        if (shouldStamp) {
            if (isWave) {
                corpse.waveStampsUsed = (corpse.waveStampsUsed || 0) + 1;
            }
            stampStainType = this._getStainType(corpse, isGreen);
            if (stampStainType === 'violet' && typeof VIOLET_BEAST_LOGIC !== 'undefined' && Array.isArray(VIOLET_BEAST_LOGIC.VIOLET_GRIME_COLORS)) {
                const grime = VIOLET_BEAST_LOGIC.VIOLET_GRIME_COLORS;
                stampColor = grime[Math.floor(Math.random() * grime.length)];
            }
            const rawStampSize = dropSize * (isBigGlob ? 1.14 : 0.96);
            stampSize = stampStainType === 'violet'
                ? Math.min(9.6, Math.max(2.1, rawStampSize))
                : (isOrange
                    ? Math.min(3.8, Math.max(1.5, rawStampSize))
                    : (heavy
                        ? Math.min(12.2, Math.max(2.3, rawStampSize))
                        : Math.min(8.4, Math.max(2.0, rawStampSize))));
            stampOpacity = stampStainType === 'violet'
                ? Number((0.44 + Math.random() * 0.34).toFixed(2))
                : (isOrange
                    ? Number((0.36 + Math.random() * 0.24).toFixed(2))
                    : Number((0.24 + Math.random() * 0.32).toFixed(2)));
        }

        const landTimeEst = (vz + Math.sqrt(vz * vz + 2 * z0 * zGravity)) / zGravity;
        const baseLife = (isWave ? tierCfg.lifeMin * 0.9 : tierCfg.lifeMin) + Math.random() * tierCfg.lifeSpan;
        const life = stampStainType ? Math.max(baseLife, landTimeEst + 0.38) : baseLife;

        CANVAS_RENDER.spawnParticle({
            x: spawnX,
            y: spawnY,
            z: z0,
            vx: vx,
            vy: vy,
            vz: vz,
            zGravity: zGravity,
            curveAx: -sinA * lateralSign * curveMag,
            curveAy: cosA * lateralSign * curveMag,
            gravity: this.GRAVITY * (isWave ? 0.16 : 0.2) * (20 + Math.random() * 14),
            drag: ((isWave ? 0.44 : 0.32) + Math.random() * (isOrange ? 0.55 : 0.28)) * dragScale,
            life: life,
            size: dropSize,
            color: color,
            shape: 'droplet',
            stampStainType: stampStainType,
            stampColor: stampColor,
            stampSize: Number(stampSize.toFixed(2)),
            stampOpacity: stampOpacity
        });
    },
    
    transformEnemyToCorpse(enemy, impactAngle, options = {}) {
        const rawType = options.variant || enemy.type;
        const isGreen = rawType === 'green' || (!rawType && enemy.radius > 60);
        const isViolet = !isGreen && rawType === 'violet';
        const isBlue = !isGreen && !isViolet && rawType === 'blue';
        const isOrange = !isGreen && !isViolet && !isBlue && rawType === 'orange';
        const variant = isGreen ? 'green' : (isViolet ? 'violet' : (isBlue ? 'blue' : (isOrange ? 'orange' : 'fuchsia')));
        
        const x = enemy.x;
        const y = enemy.y;
        
        const corpseRadius = isGreen
            ? this.GREEN_CORPSE_RADIUS
            : (isViolet
                ? this.VIOLET_CORPSE_RADIUS
                : (isBlue
                    ? this.BLUE_CORPSE_RADIUS
                    : (isOrange ? this.ORANGE_CORPSE_RADIUS : this.CORPSE_RADIUS)));

        const resolvedVariant =
            (typeof BEAST_TEXTURES !== 'undefined' && BEAST_TEXTURES && typeof BEAST_TEXTURES.getEnemyVariantIndex === 'function')
                ? BEAST_TEXTURES.getEnemyVariantIndex(enemy)
                : (Number.isFinite(enemy.visualVariant) ? enemy.visualVariant : 0);
        
        const corpse = {
            id: `corpse_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            x: x,
            y: y,
            radius: corpseRadius,
            impactAngle: impactAngle,
            createdAt: Date.now(),
            particles: [],
            stains: [],
            isActive: true,
            enemyElement: enemy.element,
            splashInterval: null,
            particleInterval: null,
            damageInterval: null,
            isGreen: isGreen,
            isBlue: isBlue,
            isViolet: isViolet,
            isOrange: isOrange,
            skipDamage: Boolean(options.skipDamage),
            damagePerTick: Number.isFinite(options.damagePerTick) ? options.damagePerTick : (isGreen ? 3 : (isViolet ? 1 : 2)),
            visualVariant: resolvedVariant,
            variant: variant,
            fadeStartAt: 0,
            waveStampsUsed: 0,
            waveStampCap: isViolet ? 60 : (isGreen || isBlue ? 130 : (isOrange ? 0 : 55))
        };
        
        this.transformEnemyVisual(enemy, corpse, isGreen, variant);
        const useCanvasForStains = typeof USE_CANVAS_RENDER !== 'undefined' && Boolean(USE_CANVAS_RENDER) && Boolean(window.CANVAS_RENDER);
        if (!options.skipStaticStains && !isOrange && !isViolet) {
            this.createStaticStains(corpse, isGreen, variant, { coreOnly: useCanvasForStains });
        }
        this.startDirectedParticleSystem(corpse, isGreen, variant);
        if (!corpse.skipDamage) {
            this.startContactDamageSystem(corpse);
        }
        
        // SONIDO: Explosión orgánica al crear cadáver
        if (!options.silentSound && window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('organic_explosion', 0.7, 0.9 + Math.random() * 0.2);
        }
        
        this.activeCorpses.push(corpse);
        
        const defaultDuration = isGreen
            ? this.CORPSE_DURATION * 1.5
            : (isBlue ? this.CORPSE_DURATION * 1.25 : (isViolet ? this.CORPSE_DURATION * 1.2 : (isOrange ? 11000 : this.CORPSE_DURATION)));
        const duration = Number.isFinite(options.duration) ? options.duration : defaultDuration;
        setTimeout(() => {
            this.removeOrganicCorpse(corpse);
        }, duration);
        
        return corpse;
    },
    
    transformEnemyVisual(enemy, corpse, isGreen, variant = isGreen ? 'green' : 'fuchsia') {
        // Con canvas render el enemigo vivo no tiene div (element null):
        // mantenemos el nodo oculto si existe o para compatibilidad con estado muerto.
        const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER;
        const container = document.getElementById('world-container');
        let el = enemy.element;
        if (!el && container) {
            el = document.createElement('div');
            el.className = 'enemy';
            el.style.position = 'absolute';
            container.appendChild(el);
            enemy.element = el;
        }
        
        // Marca de estado: gameFunctions la usa para los chequeos de vivo/muerto.
        enemy.deadClass = variant === 'green'
            ? 'green'
            : (variant === 'blue'
                ? 'blue'
                : (variant === 'violet'
                    ? 'violet'
                    : (variant === 'orange' ? 'orange' : 'fuxia')));

        if (el) {
            if (variant === 'green') {
                el.className = 'enemy dead-green';
            } else if (variant === 'blue') {
                el.className = 'enemy dead-blue';
            } else if (variant === 'violet') {
                el.className = 'enemy dead-violet';
            } else if (variant === 'orange') {
                el.className = 'enemy dead-orange';
            } else {
                el.className = 'enemy dead-fuxia';
            }
            
            el.style.width = `${corpse.radius * 2}px`;
            el.style.height = `${corpse.radius * 2}px`;
            el.style.left = `${enemy.x - corpse.radius}px`;
            el.style.top = `${enemy.y - corpse.radius}px`;
            el.style.zIndex = '4';
            el.style.opacity = '0.85';
            el.style.pointerEvents = 'none';
            el.style.transform = 'translate(0, 0)';
            if (useCanvas) {
                el.style.display = 'none';
            }
        }
        
        corpse.transformedEnemy = el || null;
    },

    
    createStaticStains(corpse, isGreen, variant = isGreen ? 'green' : 'fuchsia', options = {}) {
        const isBlue = variant === 'blue';
        const isViolet = variant === 'violet';
        const isOrange = variant === 'orange';
        const tierCfg = this._getTierConfig({ ...corpse, isGreen, isBlue, isViolet, isOrange }, isGreen);
        const coreOnly = Boolean(options && options.coreOnly);
        const stainCount = coreOnly
            ? (tierCfg.tier === 'heavy' ? 24 : (tierCfg.tier === 'fuchsia' ? 12 : 0))
            : tierCfg.stainCount;
        const colors = isGreen
            ? this.GREEN_ORGANIC_COLORS
            : (isBlue
                ? this.BLUE_ORGANIC_COLORS
                : (isViolet ? this.VIOLET_ORGANIC_COLORS : (isOrange ? this.ORANGE_ORGANIC_COLORS : this.ORGANIC_COLORS)));
        const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
        const container = (!useCanvas && typeof document !== 'undefined') ? document.getElementById('world-container') : null;
        
        const baseAngle = Number.isFinite(corpse.impactAngle) ? (corpse.impactAngle + Math.PI) : 0;
        const maxDirectionalRadius = tierCfg.stainReachBase * tierCfg.stainDirMult;
        const surroundRadius = tierCfg.stainReachBase * tierCfg.stainSurroundMult;
        const coreRadius = Math.max(8, Number.isFinite(corpse.radius) ? corpse.radius * 0.85 : 16);

        for (let i = 0; i < stainCount; i++) {
            const sizeMultiplier = tierCfg.stainSizeMult;
            const isDirectional = !coreOnly && Math.random() < 0.66;
            const spreadNorm = coreOnly
                ? Math.pow(Math.random(), 0.7)
                : (isDirectional ? Math.pow(Math.random(), 0.78) : Math.pow(Math.random(), 0.88));
            const angle = isDirectional
                ? baseAngle + (Math.random() + Math.random() - 1) * 1.48
                : Math.random() * Math.PI * 2;
            const distance = coreOnly
                ? spreadNorm * coreRadius
                : spreadNorm * (isDirectional ? maxDirectionalRadius : surroundRadius);
            const heavyPool = Math.random() < (coreOnly ? 0.5 : 0.34) && spreadNorm < 0.82;
            const size = heavyPool
                ? (4.8 + Math.random() * 5.2) * sizeMultiplier
                : (2.0 + Math.random() * 3.4) * sizeMultiplier;
            const colorIndex = Math.floor(Math.random() * colors.length);
            const color = colors[colorIndex];
            const opacity = Math.random() * 0.34 + (coreOnly ? 0.24 : 0.16);
            const stainX = corpse.x + Math.cos(angle) * distance;
            const stainY = corpse.y + Math.sin(angle) * distance;
            const shape = Number(Math.random().toFixed(2));

            let stain = null;
            if (container) {
                stain = document.createElement('div');
                stain.className = 'static-organic-stain';
                stain.style.width = `${size}px`;
                stain.style.height = `${size}px`;
                stain.style.backgroundColor = color;
                stain.style.opacity = opacity.toString();
                stain.style.left = `${stainX}px`;
                stain.style.top = `${stainY}px`;
                stain.style.borderRadius = '50%';
                stain.style.position = 'absolute';
                stain.style.pointerEvents = 'none';
                stain.style.zIndex = '3';
                stain.style.filter = 'blur(0.5px)';
                stain.style.animation = `staticStainPulse ${Math.random() * 5 + 5}s infinite alternate`;
                container.appendChild(stain);
            }
            
            const stainObj = {
                element: stain,
                createdAt: Date.now(),
                type: isGreen ? 'corpse-green' : (isBlue ? 'corpse-blue' : 'corpse-fuchsia'),
                x: stainX,
                y: stainY,
                size: size,
                color: color,
                opacity: opacity,
                shape: shape
            };
            corpse.stains.push(stainObj);
            const activeGs = (typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.stains))
                ? gameState
                : (typeof window !== 'undefined' && window.gameState && Array.isArray(window.gameState.stains) ? window.gameState : null);
            if (activeGs) {
                activeGs.stains.push(stainObj);
            }
        }
    },

    restoreStaticStain(savedStain) {
        if (!savedStain) return null;
        const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
        const container = (!useCanvas && typeof document !== 'undefined') ? document.getElementById('world-container') : null;
        if (!useCanvas && !container) return null;

        const isGreen = savedStain.type === 'corpse-green';
        const isBlue = savedStain.type === 'corpse-blue';
        const fallbackColors = isGreen ? this.GREEN_ORGANIC_COLORS : (isBlue ? this.BLUE_ORGANIC_COLORS : this.ORGANIC_COLORS);
        const size = typeof savedStain.size === 'number' && Number.isFinite(savedStain.size)
            ? savedStain.size
            : (isGreen ? 3.5 : (isBlue ? 3.0 : 2.5));
        const color = savedStain.color || fallbackColors[0];
        const opacity = typeof savedStain.opacity === 'number' && Number.isFinite(savedStain.opacity)
            ? savedStain.opacity
            : 0.28;
        const shape = typeof savedStain.shape === 'number' && Number.isFinite(savedStain.shape)
            ? savedStain.shape
            : 0.5;

        let stain = null;
        if (container) {
            stain = document.createElement('div');
            stain.className = 'static-organic-stain';
            stain.style.width = `${size}px`;
            stain.style.height = `${size}px`;
            stain.style.backgroundColor = color;
            stain.style.opacity = opacity.toString();
            stain.style.left = `${savedStain.x}px`;
            stain.style.top = `${savedStain.y}px`;
            stain.style.borderRadius = '50%';
            stain.style.position = 'absolute';
            stain.style.pointerEvents = 'none';
            stain.style.zIndex = '3';
            stain.style.filter = 'blur(0.5px)';
            stain.style.animation = `staticStainPulse ${Math.random() * 5 + 5}s infinite alternate`;
            container.appendChild(stain);
        }

        const stainObj = {
            element: stain,
            createdAt: Date.now(),
            type: isGreen ? 'corpse-green' : (isBlue ? 'corpse-blue' : 'corpse-fuchsia'),
            x: savedStain.x,
            y: savedStain.y,
            size: size,
            color: color,
            opacity: opacity,
            shape: shape
        };
        const activeGs = (typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.stains))
            ? gameState
            : (typeof window !== 'undefined' && window.gameState && Array.isArray(window.gameState.stains) ? window.gameState : null);
        if (activeGs) {
            activeGs.stains.push(stainObj);
        }
        return stainObj;
    },
    
    startDirectedParticleSystem(corpse, isGreen) {
        const tierCfg = this._getTierConfig(corpse, isGreen);
        const particleCount = isGreen
            ? this.GREEN_PARTICLE_COUNT
            : (corpse.isBlue
                ? this.BLUE_PARTICLE_COUNT
                : (corpse.isViolet ? this.VIOLET_PARTICLE_COUNT : (corpse.isOrange ? this.ORANGE_PARTICLE_COUNT : this.PARTICLE_COUNT)));
        this.createInitialParticles(corpse, isGreen, particleCount);
        
        corpse.particleInterval = setInterval(() => {
            if (corpse.isActive) {
                this.emitDirectedParticleWave(corpse, isGreen);
            }
        }, tierCfg.waveIntervalMs);
    },
    
    createInitialParticles(corpse, isGreen, particleCount) {
        if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
            const tierCfg = this._getTierConfig(corpse, isGreen);
            const colors = this._getParticleColors(corpse, isGreen);
            const canvasBurst = Math.min(particleCount, tierCfg.burstCount);
            const baseAngle = corpse.impactAngle + Math.PI;
            for (let i = 0; i < canvasBurst; i++) {
                this._spawnChaoticSplashDroplet(corpse, isGreen, baseAngle, tierCfg, colors, false);
            }
            return;
        }
        for (let i = 0; i < particleCount; i++) {
            setTimeout(() => {
                if (!corpse.isActive) return;
                this.createDirectedParticle(corpse, i, isGreen);
            }, i * 10);
        }
    },
    
    createDirectedParticle(corpse, index, isGreen) {
        const particle = document.createElement('div');
        particle.className = 'directed-splash-particle';
        
        const sizeMultiplier = isGreen ? 1.5 : (corpse.isBlue ? 1.25 : 1);
        const size = (Math.random() * 2 + 1) * sizeMultiplier;
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        
        const colors = isGreen ? this.GREEN_ORGANIC_COLORS : (corpse.isBlue ? this.BLUE_ORGANIC_COLORS : this.ORGANIC_COLORS);
        const colorIndex = Math.floor(Math.random() * colors.length);
        particle.style.backgroundColor = colors[colorIndex];
        
        particle.style.left = `${corpse.x}px`;
        particle.style.top = `${corpse.y}px`;
        
        particle.style.cssText += `
            position: absolute;
            border-radius: 50%;
            pointer-events: none;
            z-index: 5;
            opacity: 1;
            transform: translate(-50%, -50%);
            will-change: transform, opacity;
        `;
        
        document.getElementById('world-container').appendChild(particle);
        
        const baseAngle = corpse.impactAngle + Math.PI;
        const angleVariation = (Math.random() - 0.5) * (isGreen ? 1.5 : 1.0);
        const particleAngle = baseAngle + angleVariation;
        
        const speedMultiplier = isGreen ? 1.3 : 1;
        const speed = (Math.random() * (this.MAX_SPEED - this.MIN_SPEED) + this.MIN_SPEED) * speedMultiplier;
        
        const particleObj = {
            id: `particle_${corpse.id}_${index}`,
            element: particle,
            x: corpse.x,
            y: corpse.y,
            vx: Math.cos(particleAngle) * speed,
            vy: Math.sin(particleAngle) * speed,
            gravity: this.GRAVITY * (isGreen ? 1.2 : 1),
            alpha: 0.8 + Math.random() * 0.2,
            alphaDecay: this.ALPHA_DECAY * (0.5 + Math.random() * 0.5),
            color: colors[colorIndex],
            size: size,
            corpseId: corpse.id,
            isActive: true,
            order: index,
            createdAt: Date.now(),
            lifeTime: 0,
            maxLifeTime: 1000 + Math.random() * 500
        };
        
        corpse.particles.push(particleObj);
        this.animateParticle(particleObj);
        
        return particleObj;
    },
    
    animateParticle(particle) {
        if (!particle.isActive) return;
        
        const update = () => {
            if (!particle.isActive || !particle.element.parentNode) return;
            
            particle.lifeTime += 16;
            
            particle.vy += particle.gravity;
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.alpha -= particle.alphaDecay;
            
            particle.element.style.left = `${particle.x}px`;
            particle.element.style.top = `${particle.y}px`;
            particle.element.style.opacity = particle.alpha.toString();
            
            if (particle.alpha <= 0 || particle.lifeTime >= particle.maxLifeTime) {
                this.resetParticle(particle);
            } else {
                requestAnimationFrame(update);
            }
        };
        
        requestAnimationFrame(update);
    },
    
    resetParticle(particle) {
        const corpse = this.activeCorpses.find(c => c.id === particle.corpseId);
        if (!corpse || !corpse.isActive) {
            this.removeParticle(particle);
            return;
        }
        
        particle.x = corpse.x;
        particle.y = corpse.y;
        
        const baseAngle = corpse.impactAngle + Math.PI;
        const angleVariation = (Math.random() - 0.5) * (corpse.isGreen ? 1.2 : 1.0);
        const particleAngle = baseAngle + angleVariation;
        
        const speedMultiplier = corpse.isGreen ? 1.3 : 1;
        const speed = (Math.random() * (this.MAX_SPEED - this.MIN_SPEED) + this.MIN_SPEED) * speedMultiplier;
        
        particle.vx = Math.cos(particleAngle) * speed;
        particle.vy = Math.sin(particleAngle) * speed;
        particle.alpha = 0.8 + Math.random() * 0.2;
        particle.lifeTime = 0;
        
        particle.element.style.left = `${particle.x}px`;
        particle.element.style.top = `${particle.y}px`;
        particle.element.style.opacity = particle.alpha.toString();
        
        this.animateParticle(particle);
    },
    
    removeParticle(particle) {
        particle.isActive = false;
        if (particle.element && particle.element.parentNode) {
            particle.element.remove();
        }
    },
    
    emitDirectedParticleWave(corpse, isGreen) {
        const tierCfg = this._getTierConfig(corpse, isGreen);
        const waveParticleCount = Math.floor(Math.random() * tierCfg.waveSpan) + tierCfg.waveMin;

        if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
            const colors = this._getParticleColors(corpse, isGreen);
            const baseAngle = corpse.impactAngle + Math.PI;
            for (let i = 0; i < waveParticleCount; i++) {
                this._spawnChaoticSplashDroplet(corpse, isGreen, baseAngle, tierCfg, colors, true);
            }
            if (!corpse.skipDamage) {
                this.checkDirectedSplashDamage(corpse, isGreen);
            }
            return;
        }
        
        for (let i = 0; i < waveParticleCount; i++) {
            setTimeout(() => {
                if (!corpse.isActive) return;
                this.createWaveParticle(corpse, isGreen);
            }, i * 30);
        }
        
        if (!corpse.skipDamage) {
            this.checkDirectedSplashDamage(corpse, isGreen);
        }
    },
    
    createWaveParticle(corpse, isGreen) {
        const particle = document.createElement('div');
        particle.className = 'directed-wave-particle';
        
        const sizeMultiplier = isGreen ? 1.5 : (corpse.isBlue ? 1.25 : 1);
        const size = (Math.random() * 2 + 1) * sizeMultiplier;
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        
        const colors = isGreen ? this.GREEN_ORGANIC_COLORS : (corpse.isBlue ? this.BLUE_ORGANIC_COLORS : this.ORGANIC_COLORS);
        const colorIndex = Math.floor(Math.random() * colors.length);
        particle.style.backgroundColor = colors[colorIndex];
        particle.style.opacity = '0.9';
        
        particle.style.cssText += `
            position: absolute;
            border-radius: 50%;
            pointer-events: none;
            z-index: 6;
            transform: translate(-50%, -50%);
        `;
        
        particle.style.left = `${corpse.x}px`;
        particle.style.top = `${corpse.y}px`;
        
        document.getElementById('world-container').appendChild(particle);
        
        const baseAngle = corpse.impactAngle + Math.PI;
        const angleVariation = (Math.random() - 0.5) * (isGreen ? 1.0 : 0.8);
        const particleAngle = baseAngle + angleVariation;
        
        const speedMultiplier = isGreen ? 1.5 : 1;
        const speed = (Math.random() * (this.MAX_SPEED * 1.2 - this.MIN_SPEED) + this.MIN_SPEED) * speedMultiplier;
        
        const particleObj = {
            id: `wave_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            element: particle,
            x: corpse.x,
            y: corpse.y,
            vx: Math.cos(particleAngle) * speed,
            vy: Math.sin(particleAngle) * speed,
            gravity: this.GRAVITY * 0.7 * (isGreen ? 1.2 : 1),
            alpha: 0.9,
            alphaDecay: this.ALPHA_DECAY * 0.8,
            color: colors[colorIndex],
            size: size,
            isActive: true,
            createdAt: Date.now()
        };
        
        this.animateWaveParticle(particleObj);
    },
    
    animateWaveParticle(particle) {
        if (!particle.isActive) return;
        
        const update = () => {
            if (!particle.isActive || !particle.element.parentNode) return;
            
            particle.vy += particle.gravity;
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.alpha -= particle.alphaDecay;
            
            particle.element.style.left = `${particle.x}px`;
            particle.element.style.top = `${particle.y}px`;
            particle.element.style.opacity = particle.alpha.toString();
            
            if (particle.alpha <= 0) {
                particle.isActive = false;
                if (particle.element.parentNode) {
                    particle.element.remove();
                }
            } else {
                requestAnimationFrame(update);
            }
        };
        
        requestAnimationFrame(update);
    },
    
    checkDirectedSplashDamage(corpse, isGreen) {
        if (
            !gameState.gameActive ||
            gameState.playerLives <= 0 ||
            corpse.skipDamage ||
            gameState.blackTurboActive ||
            (typeof isPlayerProtectedByEnergyShield === 'function' && isPlayerProtectedByEnergyShield()) ||
            (gameState.spawnInvulnerableUntil && Date.now() < gameState.spawnInvulnerableUntil)
        ) return;
        
        const dx = gameState.playerX - corpse.x;
        const dy = gameState.playerY - corpse.y;
        const splashRadius = corpse.radius * (isGreen ? 2.75 : 3);
        
        if (dx * dx + dy * dy < splashRadius * splashRadius) {
            const playerAngle = Math.atan2(dy, dx);
            const splashDirection = corpse.impactAngle + Math.PI;
            
            let angleDiff = Math.abs(playerAngle - splashDirection);
            if (angleDiff > Math.PI) angleDiff = (2 * Math.PI) - angleDiff;
            
            const directionFactor = 1.0 - (angleDiff / Math.PI) * 0.5;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const proximityFactor = 1 - (distance / splashRadius);
            
            const baseDamage = Number.isFinite(corpse.damagePerTick) ? corpse.damagePerTick : (isGreen ? 3 : 2);
            const damage = Math.ceil(baseDamage * directionFactor * (0.3 + proximityFactor * 0.7));
            
            this.applyDirectedSplashDamage(corpse, gameState.playerX, gameState.playerY, damage, isGreen);
            this.createDirectedSplashEffect(gameState.playerX, gameState.playerY, damage, isGreen, corpse.isBlue, corpse.isViolet);
        }
    },
    
    applyDirectedSplashDamage(corpse, playerX, playerY, damage, isGreen) {
        if (
            !gameState.gameActive ||
            gameState.playerLives <= 0 ||
            gameState.blackTurboActive ||
            (typeof isPlayerProtectedByEnergyShield === 'function' && isPlayerProtectedByEnergyShield()) ||
            (gameState.spawnInvulnerableUntil && Date.now() < gameState.spawnInvulnerableUntil)
        ) return;
        gameState.playerLives -= damage;
        gameState.pestilenceDamageReceived = (gameState.pestilenceDamageReceived || 0) + damage;
        this.splashDamageTotal += damage;
        
        // SONIDO: Daño por partículas de cadáver
        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('player_damage', 0.5, 0.9 + Math.random() * 0.2);
        }
        
        updateHealthBar();
        this.createDirectedKnockback(playerX, playerY, corpse, isGreen);
        
        const playerEl = document.getElementById('player');
        if (playerEl) {
            playerEl.classList.add('pestilent');
            playerEl.classList.add('splash-hit');
            setTimeout(() => {
                playerEl.classList.remove('pestilent');
                playerEl.classList.remove('splash-hit');
            }, 400);
        }
        
        if (gameState.playerLives <= 0) {
            endGame();
        }
    },
    
    createDirectedSplashEffect(x, y, damage, isGreen, isBlue = false, isViolet = false) {
        const indicator = document.createElement('div');
        indicator.className = 'directed-damage-indicator';
        indicator.textContent = `-${damage}`;
        const color = isGreen ? '#00ff00' : (isBlue ? '#1e90ff' : (isViolet ? '#c77dff' : '#ff3300'));
        indicator.style.cssText = `
            left:${x}px;
            top:${y - 15}px;
            color: ${color};
            font-size: 11px;
            font-weight: bold;
            text-shadow: 0 0 3px #000;
            position: absolute;
            pointer-events: none;
            z-index: 20;
            animation: damageFloat 1.2s forwards;
        `;
        
        document.getElementById('world-container').appendChild(indicator);
        
        const particleCount = isGreen ? 12 : (isBlue || isViolet ? 10 : 8);
        const particleColor = isGreen ? '#00ff00' : (isBlue ? '#00bfff' : (isViolet ? '#c77dff' : '#ff3300'));
        
        for (let i = 0; i < particleCount; i++) {
            const impactParticle = document.createElement('div');
            impactParticle.className = 'impact-particle';
            const spread = isGreen ? 20 : 15;
            impactParticle.style.cssText = `
                left:${x + (Math.random() - 0.5) * spread}px;
                top:${y + (Math.random() - 0.5) * spread}px;
                width:${Math.random() * 2 + 1}px;
                height:${Math.random() * 2 + 1}px;
                background-color: ${particleColor};
                border-radius: 50%;
                position: absolute;
                pointer-events: none;
                z-index: 5;
                opacity: 0.8;
            `;
            
            document.getElementById('world-container').appendChild(impactParticle);
            
            setTimeout(() => {
                if (impactParticle.parentNode) {
                    impactParticle.style.opacity = '0';
                    impactParticle.style.transform = `translate(${(Math.random() - 0.5) * 25}px, ${(Math.random() - 0.5) * 25}px)`;
                    setTimeout(() => {
                        if (impactParticle.parentNode) {
                            impactParticle.remove();
                        }
                    }, 300);
                }
            }, 50);
        }
        
        setTimeout(() => {
            if (indicator.parentNode) {
                indicator.remove();
            }
        }, 1200);
    },
    
    createDirectedKnockback(playerX, playerY, corpse, isGreen) {
        const dx = playerX - corpse.x;
        const dy = playerY - corpse.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > 0) {
            const knockbackForce = isGreen ? 12 : 8;
            const knockbackX = (dx / distance) * knockbackForce;
            const knockbackY = (dy / distance) * knockbackForce;
            
            let remainingForce = knockbackForce;
                        const applyKnockback = () => {
                            if (remainingForce > 0.5 && gameState.gameActive) {
                                const nextX = gameState.playerX + knockbackX * (remainingForce / knockbackForce);
                                const nextY = gameState.playerY + knockbackY * (remainingForce / knockbackForce);
                    
                                // No empujar al jugador dentro de un obstáculo (muro de ladrillos):
                                // si el destino choca, cortar el empuje y quedarse pegado al borde.
                                const collisionCheck = checkPlayerCollisionAtPosition(
                                    nextX,
                                    nextY,
                                    gameState.playerX,
                                    gameState.playerY
                                );
                                if (collisionCheck.collided) {
                                    gameState.playerX = collisionCheck.safeX;
                                    gameState.playerY = collisionCheck.safeY;
                                    return;
                                }
                    
                                gameState.playerX = nextX;
                                gameState.playerY = nextY;
                                remainingForce *= 0.8;
                    
                                requestAnimationFrame(applyKnockback);
                            }
                        };
            
            applyKnockback();
        }
    },
    
    startContactDamageSystem(corpse) {
        corpse.damageInterval = setInterval(() => {
            if (corpse.isActive) {
                this.checkContactDamage(corpse);
            }
        }, this.DAMAGE_INTERVAL);
    },
    
    checkContactDamage(corpse) {
        if (
            !gameState.gameActive ||
            gameState.playerLives <= 0 ||
            corpse.skipDamage ||
            gameState.blackTurboActive ||
            (gameState.spawnInvulnerableUntil && Date.now() < gameState.spawnInvulnerableUntil)
        ) return;
        
        const dx = gameState.playerX - corpse.x;
        const dy = gameState.playerY - corpse.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        const contactRadius = corpse.radius * (corpse.isGreen ? 1.5 : 1);
        
        if (distance < contactRadius) {
            this.applyContactDamage(corpse, gameState.playerX, gameState.playerY);
        }
    },
    
    applyContactDamage(corpse, playerX, playerY) {
        const now = Date.now();
        if (now - this.lastDamageTime >= this.DAMAGE_INTERVAL) {
            const damage = Number.isFinite(corpse.damagePerTick) ? corpse.damagePerTick : (corpse.isGreen ? 3 : 2);
            gameState.playerLives -= damage;
            
            // SONIDO: Daño
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.play('player_damage', 0.5, 0.9 + Math.random() * 0.2);
            }
            gameState.pestilenceDamageReceived = (gameState.pestilenceDamageReceived || 0) + damage;
            
            updateHealthBar();
            this.createContactDamageEffect(playerX, playerY, corpse.isGreen, corpse.isBlue, damage, corpse.isViolet);
            
            this.lastDamageTime = now;
            
            if (gameState.playerLives <= 0) {
                endGame();
            }
        }
    },
    
    createContactDamageEffect(x, y, isGreen, isBlue = false, damageOverride = null, isViolet = false) {
        const indicator = document.createElement('div');
        indicator.className = 'directed-damage-indicator';
        const damage = Number.isFinite(damageOverride) ? damageOverride : (isGreen ? 3 : 2);
        indicator.textContent = `-${damage}`;
        const color = isGreen ? '#00ff00' : (isBlue ? '#1e90ff' : (isViolet ? '#c77dff' : '#ff0066'));
        indicator.style.cssText = `left:${x}px;top:${y - 20}px;color:${color};`;
        document.getElementById('world-container').appendChild(indicator);
        
        setTimeout(() => {
            if (indicator.parentNode) {
                indicator.remove();
            }
        }, 1500);
    },
    
    checkPlayerInCorpse(playerX, playerY) {
        let playerInCorpse = false;
        
        for (let corpse of this.activeCorpses) {
            if (!corpse.isActive || corpse.skipDamage) continue;
            
            const dx = playerX - corpse.x;
            const dy = playerY - corpse.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < corpse.radius) {
                playerInCorpse = true;
                break;
            }
        }
        
        return playerInCorpse;
    },
    
    removeOrganicCorpse(corpse, skipPermanent = false) {
        const wasActive = corpse.isActive;
        corpse.isActive = false;
        
        if (corpse.particleInterval) {
            clearInterval(corpse.particleInterval);
            corpse.particleInterval = null;
        }
        
        if (corpse.damageInterval) {
            clearInterval(corpse.damageInterval);
            corpse.damageInterval = null;
        }
        
        if (Array.isArray(corpse.particles)) {
            corpse.particles.forEach(particle => {
                this.removeParticle(particle);
            });
            corpse.particles.length = 0;
        }
        
        // Al concluir el período tóxico activo, el cadáver colapsado permanece en el mapa como marca visual liviana
        if (corpse.transformedEnemy && corpse.transformedEnemy.parentNode) {
            if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER) {
                corpse.transformedEnemy.remove();
            } else if (!skipPermanent) {
                corpse.transformedEnemy.style.opacity = '0.78';
            } else {
                corpse.transformedEnemy.remove();
            }
            corpse.transformedEnemy = null;
        }
        
        const index = this.activeCorpses.indexOf(corpse);
        if (index !== -1) {
            this.activeCorpses.splice(index, 1);
            if (wasActive && !skipPermanent) {
                if (!Array.isArray(this.permanentCorpses)) {
                    this.permanentCorpses = [];
                }
                if (this.permanentCorpses.length >= this.MAX_PERMANENT_CORPSES) {
                    this.permanentCorpses.shift();
                }
                this.permanentCorpses.push({
                    x: corpse.x,
                    y: corpse.y,
                    radius: corpse.radius,
                    impactAngle: corpse.impactAngle,
                    variant: corpse.variant,
                    visualVariant: corpse.visualVariant,
                    isGreen: corpse.isGreen,
                    isBlue: corpse.isBlue,
                    isViolet: corpse.isViolet,
                    isOrange: corpse.isOrange,
                    isPermanent: true
                });
            }
        }
    },
    
    update() {
        // Las partículas se actualizan con requestAnimationFrame
    },
    
    clearAllCorpses() {
        while (this.activeCorpses.length > 0) {
            const corpse = this.activeCorpses[0];
            this.removeOrganicCorpse(corpse, true);
        }
        this.activeCorpses = [];
        this.fadingCorpses = [];
        this.permanentCorpses = [];
        this.splashDamageTotal = 0;
    }
};

window.DIRECTED_CORPSE_SYSTEM = DIRECTED_CORPSE_SYSTEM;