// ========== CAPTURADOR DE ERRORES DE CONSOLA (guarda en localStorage para ver sin F12) ==========
(function() {
    const errores = [];
    window.addEventListener('error', (e) => {
        const msg = e.message || String(e.error && e.error.stack ? e.error.stack : e);
        const file = e.filename || '';
        const line = e.lineno || 0;
        const entry = `[${new Date().toISOString()}] ${msg} (${file}:${line})`;
        errores.push(entry);
        try { localStorage.setItem('triangul0_errores', errores.slice(-50).join('\n')); } catch (_) {}
    });
    window.addEventListener('unhandledrejection', (e) => {
        const msg = e.reason && e.reason.stack ? e.reason.stack : String(e.reason);
        const entry = `[${new Date().toISOString()}] Promise rechazada: ${msg}`;
        errores.push(entry);
        try { localStorage.setItem('triangul0_errores', errores.slice(-50).join('\n')); } catch (_) {}
    });
})();

// ========== CACHE DE ELEMENTOS DOM ==========
    const startScreen = document.getElementById('start-screen');
    const gameContainer = document.getElementById('game-container');
    const worldContainer = document.getElementById('world-container');
    const gameWrapper = document.getElementById('game-wrapper');
    const startButton = document.getElementById('start-button');
    const player = document.getElementById('player');
    const cursor = document.getElementById('cursor');
    const scoreDisplay = document.getElementById('score-display');
    const healthBar = document.getElementById('health-bar');
    const turboBar = document.getElementById('turbo-bar');
    const levelBar = document.getElementById('level-bar');
    const gameOverScreen = document.getElementById('game-over-screen');
    const finalScoreElement = document.getElementById('final-score');
    const gameOverMessage = document.getElementById('game-over-message');
    const restartButton = document.getElementById('restart-button');
    const minimap = document.getElementById('minimap');
    const instructionsToggle = document.getElementById('instructions-toggle');
    const instructionsBox = document.getElementById('instructions-box');
    const cooldownIndicator = document.getElementById('cooldown-indicator');
    const cooldownBar = document.getElementById('cooldown-bar');
    const cooldownText = document.getElementById('cooldown-text');
    const weaponIcon = document.getElementById('weapon-icon');
    const weaponName = document.getElementById('weapon-name');
    const ammoContainer = document.getElementById('ammo-container');
    const ammoIndicator = document.getElementById('ammo-indicator');
    const ammoBar = document.getElementById('ammo-bar');
    
    // Ensure window.gameState reference exists for touch controls
    window.gameState = window.gameState || {};
    
    // ========== CANVAS RENDER (feature flag) ==========
    // Cuando está activo, enemigos y proyectiles se dibujan en canvas y NO tocan el DOM
    const USE_CANVAS_RENDER = true;
    // ← Exponer en window para que weaponSystem.js y canvasRender.js lo vean
    //   aunque se carguen ANTES que main.js en el index.html.
    window.USE_CANVAS_RENDER = USE_CANVAS_RENDER;
    
    // ========== INICIALIZACIÓN ==========
    
    let _lastTeleExplored = '';
    let _lastTeleLevel = '';
    let _lastTeleSpawnX = '';
    let _lastTeleSpawnY = '';
    let _lastTeleScore = '';

    function syncBodyTelemetry() {
        const explored = String(gameState.exploredRegions ? gameState.exploredRegions.size : 0);
        const level = String(gameState.currentLevel || 0);
        const spawnX = String(Math.round(gameState.playerX || 900));
        const spawnY = String(Math.round(gameState.playerY || 900));
        const score = String(gameState.score || 0);
        if (explored !== _lastTeleExplored) { _lastTeleExplored = explored; document.body.dataset.exploredCount = explored; }
        if (level !== _lastTeleLevel) { _lastTeleLevel = level; document.body.dataset.level = level; }
        if (spawnX !== _lastTeleSpawnX) { _lastTeleSpawnX = spawnX; document.body.dataset.spawnX = spawnX; }
        if (spawnY !== _lastTeleSpawnY) { _lastTeleSpawnY = spawnY; document.body.dataset.spawnY = spawnY; }
        if (score !== _lastTeleScore) { _lastTeleScore = score; document.body.dataset.score = score; }
    }

    function requestGameplayFullscreen() {
        try {
            if (document.fullscreenElement) return;
            const target = document.documentElement;
            if (target && typeof target.requestFullscreen === 'function') {
                const promise = target.requestFullscreen();
                if (promise && typeof promise.catch === 'function') {
                    promise.catch(() => {});
                }
            }
        } catch (_) {
            // Ignorar si el navegador bloquea fullscreen sin gesto
        }
    }

    function initGame(hydratedSave = null) {
        console.log("Iniciando juego...", hydratedSave ? "(desde partida guardada)" : "(nueva partida)");

        if (window.gameState && window.gameState.blackTurboTimer) {
            clearTimeout(window.gameState.blackTurboTimer);
            window.gameState.blackTurboTimer = null;
        }
        if (typeof clearPendingShipDestruction === 'function') {
            clearPendingShipDestruction();
        }
        if (typeof cleanupExitTriangle === 'function') {
            cleanupExitTriangle();
        }
        if (window.SOUND_SYSTEM && typeof SOUND_SYSTEM.stopAll === 'function') {
            SOUND_SYSTEM.stopAll();
        }

        if (worldContainer) worldContainer.innerHTML = '';

        // Inicializar canvas render (enemigos + proyectiles)
        if (USE_CANVAS_RENDER && window.CANVAS_RENDER) {
            CANVAS_RENDER.init();
        }

        const hasSavedWorld = hydratedSave && Array.isArray(hydratedSave.exploredRegions);
        const restoredExplored = hasSavedWorld
            ? new Set(hydratedSave.exploredRegions)
            : new Set(['1,1']);
        restoredExplored.add('1,1');

        const restoredTemplate =
            hydratedSave &&
            hydratedSave.centralRegionTemplate &&
            Array.isArray(hydratedSave.centralRegionTemplate.obstacles) &&
            hydratedSave.centralRegionTemplate.obstacles.length > 0
                ? {
                    obstacles: hydratedSave.centralRegionTemplate.obstacles.map((o) => ({ ...o })),
                    enemies: []
                }
                : {
                    obstacles: [],
                    enemies: []
                };

        const spawnTargetX =
            hydratedSave && hydratedSave.spawn && Number.isFinite(hydratedSave.spawn.x)
                ? Number(hydratedSave.spawn.x)
                : 900;
        const spawnTargetY =
            hydratedSave && hydratedSave.spawn && Number.isFinite(hydratedSave.spawn.y)
                ? Number(hydratedSave.spawn.y)
                : 900;
        const spawnRegionX = Math.floor(spawnTargetX / REGION_WIDTH);
        const spawnRegionY = Math.floor(spawnTargetY / REGION_HEIGHT);
        const restoredAmmo =
            hydratedSave && hydratedSave.ammoCount
                ? {
                    rifle: Number(hydratedSave.ammoCount.rifle || 0),
                    shotgun: Number(hydratedSave.ammoCount.shotgun || 0),
                    machinegun: Number(hydratedSave.ammoCount.machinegun || 0),
                    sniper: Number(hydratedSave.ammoCount.sniper || 0),
                    bazooka: Number(hydratedSave.ammoCount.bazooka || 0),
                    minigun: Number(hydratedSave.ammoCount.minigun || 0)
                }
                : {
                    rifle: 0,
                    shotgun: 0,
                    machinegun: 0,
                    sniper: 0,
                    bazooka: 0,
                    minigun: 0
                };

        // Estado inicial completo - expose on window for touch controls
        window.gameState = gameState = {
            schemaVersion: (hydratedSave && Number(hydratedSave.schemaVersion)) || 2,
            seed: (hydratedSave && hydratedSave.seed) || `T0-${Date.now().toString(36)}`,
            playerX: spawnTargetX,
            playerY: spawnTargetY,
            playerRotation: 0,
            playerSpeed: 3.75,
            turboMode: false,
            turboActive: false,
            turboCurrent: hydratedSave && typeof hydratedSave.turboCurrent === 'number' ? hydratedSave.turboCurrent : 12.0,
            turboMax: 12.0,
            turboDepletionRate: 0.5,
            turboRechargeRate: 0.25,
            turboAngle: 0,
            score: hydratedSave ? Number(hydratedSave.score || 0) : 0,
            hits: hydratedSave ? Number(hydratedSave.hits || 0) : 0,
            wallsDestroyed: hydratedSave ? Number(hydratedSave.wallsDestroyed || 0) : 0,
            specialHits: hydratedSave ? Number(hydratedSave.specialHits || 0) : 0,
            greenHits: hydratedSave ? Number(hydratedSave.greenHits || 0) : 0,
            blueHits: hydratedSave ? Number(hydratedSave.blueHits || 0) : 0,
            violetHits: hydratedSave ? Number(hydratedSave.violetHits || 0) : 0,
            pestilenceDamageReceived: hydratedSave ? Number(hydratedSave.pestilenceDamageReceived || 0) : 0,
            splashDamageReceived: hydratedSave ? Number(hydratedSave.splashDamageReceived || 0) : 0,
            tentacleDamageReceived: hydratedSave ? Number(hydratedSave.tentacleDamageReceived || 0) : 0,
            tentaclesDestroyed: hydratedSave ? Number(hydratedSave.tentaclesDestroyed || 0) : 0,
            rifleShots: hydratedSave ? Number(hydratedSave.rifleShots || 0) : 0,
            shotgunShots: hydratedSave ? Number(hydratedSave.shotgunShots || 0) : 0,
            machinegunShots: hydratedSave ? Number(hydratedSave.machinegunShots || 0) : 0,
            minigunShots: hydratedSave ? Number(hydratedSave.minigunShots || 0) : 0,
            mouseX: 300,
            mouseY: 300,
            gameStarted: true,
            gameActive: true,
            isPaused: false,
            spawnInvulnerableUntil: Date.now() + 2500,
            playerLives: hydratedSave && Number(hydratedSave.playerLives) > 0 ? Number(hydratedSave.playerLives) : 99,
            playerSlowZonesCount: 0,
            cameraX: 0,
            cameraY: 0,
            currentRegionX: spawnRegionX,
            currentRegionY: spawnRegionY,
            isSpecialEvent: false,
            mergingEnemies: false,
            currentEnemyCount: 0,
            orangeEnemiesToCreate: 30,
            fuchsiaEnemiesCount: 0,
            greenEnemiesCount: 0,
            blueEnemiesCount: 0,
            violetEnemiesCount: 0,
            lastVioletAlertAt: 0,
            keys: {},
            projectiles: [],
            acidSpits: [],
            acidPools: [],
            enemies: [],
            obstacles: [],
            playerPrevX: spawnTargetX,
            playerPrevY: spawnTargetY,
            stains: [],
            damagedBricks:
                hydratedSave && hydratedSave.damagedBricks instanceof Map
                    ? new Map(hydratedSave.damagedBricks)
                    : (hydratedSave && hydratedSave.damagedBricks && typeof hydratedSave.damagedBricks === 'object'
                        ? new Map(
                            Object.entries(hydratedSave.damagedBricks).filter(
                                ([, hp]) => Number.isFinite(Number(hp)) && Number(hp) > 0
                            ).map(([k, hp]) => [k, Number(hp)])
                        )
                        : new Map()),
            destroyedBricks:
                hydratedSave && Array.isArray(hydratedSave.destroyedBricks)
                    ? new Set(hydratedSave.destroyedBricks)
                    : new Set(),
            restoredRubbleBricks:
                hydratedSave && hydratedSave.hasRestoredBrickStains && Array.isArray(hydratedSave.destroyedBricks)
                    ? new Set(hydratedSave.destroyedBricks)
                    : new Set(),
            minimapVisible: false,
            centralRegionTemplate: restoredTemplate,
            shotsFired: 0,
            canShoot: true,
            isCooldownActive: false,
            cooldownTimer: null,
            lastTurboUpdate: Date.now(),
            turboRequested: false,
            turboRunning: false,
            currentLevel: hydratedSave ? Number(hydratedSave.currentLevel || 0) : 0,
            previousLevel: hydratedSave ? Number(hydratedSave.previousLevel || 0) : 0,
            maxLevelReached: hydratedSave ? Number(hydratedSave.maxLevelReached || 0) : 0,
            colorCycleDirection: hydratedSave && hydratedSave.colorCycleDirection === 'to-blue' ? 'to-blue' : 'to-red',
            colorCycleAnchorCount: hydratedSave && Number.isFinite(hydratedSave.colorCycleAnchorCount)
                ? Math.max(1, Math.floor(hydratedSave.colorCycleAnchorCount))
                : 1,
            colorCycleStartRgb: (hydratedSave && hydratedSave.colorCycleStartRgb) || null,
            colorCycleLevel: 0,
            previousColorCycleLevel: 0,
            regionBackgrounds: [],
            levelUpdateCooldown: 0,
            exploredRegions: restoredExplored,
            decompressionMode: Boolean(hydratedSave && hydratedSave.decompressionMode),
            decompressionOrigin: (hydratedSave && hydratedSave.decompressionOrigin) || null,
            contractionOrigin: (hydratedSave && hydratedSave.contractionOrigin) || null,
            contractionBaseScale: hydratedSave && Number.isFinite(Number(hydratedSave.contractionBaseScale))
                ? Math.min(10, Math.max(0.4, Number(hydratedSave.contractionBaseScale)))
                : 1.0,
            contractionRadiusOffset: hydratedSave && Number.isFinite(hydratedSave.contractionRadiusOffset)
                ? Number(hydratedSave.contractionRadiusOffset)
                : 2,
            blackTurboActive: false,
            blackTurboRemainingMs: 0,
            blackTurboTotalMs: 0,
            blackTurboTimer: null,
            detachedExoShip: null,
            bluePlayerActive: Boolean(hydratedSave && hydratedSave.bluePlayerActive),
            preBlackTurboBlueActive: false,
            blueBeastsUnlocked: Boolean(
                hydratedSave && (
                    hydratedSave.bluePlayerActive ||
                    Number(hydratedSave.blueHits || 0) > 0 ||
                    Number(hydratedSave.colorCycleAnchorCount || 1) > 1 ||
                    (Array.isArray(hydratedSave.extraBases) && hydratedSave.extraBases.length > 0)
                )
            ),
            blackTurboCount: hydratedSave && Number.isFinite(Number(hydratedSave.blackTurboCount))
                ? Math.max(0, Math.floor(Number(hydratedSave.blackTurboCount)))
                : (hydratedSave && Array.isArray(hydratedSave.extraBases) ? hydratedSave.extraBases.length : 0),
            duneWorms: [],
            duneWormNextSpawnAt: Date.now() + 4500,
            isOnRubble: false,
            rubbleDeviationX: 0,
            rubbleDeviationY: 0,
            rubbleEffectActive: false,
            lastRubbleCheck: 0,
            isInCorpse: false,
            lastCorpseDamage: 0,
            isInVioletAura: false,
            lastVioletPoisonAt: 0,
            hasVioletStains: false,
            isOnVioletStain: false,
            violetSlipState: { vx: 0, vy: 0, phase: 0, active: false },
            lastDebrisSound: 0,
            lowHealthSoundActive: false,
            cooldownWeaponType: null,
            ammoCount: restoredAmmo,
            ammoPickups: [],
            homeBase: null,
            homeBases: [],
            playerVisualOffsetX: 0,
            playerVisualOffsetY: 0,
            roomCode: (hydratedSave && hydratedSave.roomCode) || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.getSummary().roomCode) || null,
            localPlayerId: (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.getLocalPlayerId()) || null,
            squadColor: (hydratedSave && hydratedSave.squadColor) || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.getSummary().color) || null,
            remotePlayers: [],
            shipVisualState: {
                isIdle: true,
                isMoving: false,
                idleBlend: 1,
                rearTrail: 0,
                leftTrail: 0,
                rightTrail: 0,
                leftReverseBlend: 0,
                rightReverseBlend: 0,
                isReversing: false,
                lastTrailSpawnAt: 0
            }
        };

        WEAPON_SYSTEM.init();
        WEAPON_SYSTEM.resetStats();
        if (hydratedSave) {
            WEAPON_SYSTEM.rifleShots = gameState.rifleShots;
            WEAPON_SYSTEM.shotgunShots = gameState.shotgunShots;
            WEAPON_SYSTEM.machinegunShots = gameState.machinegunShots;
            WEAPON_SYSTEM.minigunShots = gameState.minigunShots;
            if (typeof hydratedSave.currentWeaponId === 'number') {
                const weaponId = hydratedSave.currentWeaponId;
                if (weaponId === 0) WEAPON_SYSTEM.currentWeapon = WEAPON_SYSTEM.CONTACT;
                else if (weaponId === 1) WEAPON_SYSTEM.currentWeapon = WEAPON_SYSTEM.RIFLE;
                else if (weaponId === 2) WEAPON_SYSTEM.currentWeapon = WEAPON_SYSTEM.SHOTGUN;
                else if (weaponId === 3) WEAPON_SYSTEM.currentWeapon = WEAPON_SYSTEM.MACHINEGUN;
                else if (weaponId === 4) WEAPON_SYSTEM.currentWeapon = WEAPON_SYSTEM.SNIPER;
                else if (weaponId === 5) WEAPON_SYSTEM.currentWeapon = WEAPON_SYSTEM.BAZOOKA;
                else if (weaponId === 6) WEAPON_SYSTEM.currentWeapon = WEAPON_SYSTEM.MINIGUN;
            }
        }
        COOLDOWN_SYSTEM.init();
        RUBBLE_SYSTEM.reset();
        if (typeof resetSpecialEventState === 'function') {
            resetSpecialEventState();
        }
        window._pendingExoClaimId = null;
        if (typeof minimapRegionCache !== 'undefined') {
            minimapRegionCache = null;
        }

        // SONIDO: Limpiar sonidos activos y voces acumuladas al iniciar/reiniciar
        clearActiveInputs();
        if (window.SOUND_SYSTEM) {
            if (typeof SOUND_SYSTEM.stopAll === 'function') {
                SOUND_SYSTEM.stopAll();
            } else {
                SOUND_SYSTEM.stop('turbo_on');
            }
            if (typeof SOUND_SYSTEM.ensureContextRunning === 'function') {
                SOUND_SYSTEM.ensureContextRunning();
            }
        }
        loadGameSounds();
        DIRECTED_CORPSE_SYSTEM.clearAllCorpses();
        if (hydratedSave && Array.isArray(hydratedSave.permanentCorpses) && hydratedSave.permanentCorpses.length > 0 && typeof DIRECTED_CORPSE_SYSTEM !== 'undefined') {
            const maxPermanent = DIRECTED_CORPSE_SYSTEM.MAX_PERMANENT_CORPSES || 250;
            DIRECTED_CORPSE_SYSTEM.permanentCorpses = hydratedSave.permanentCorpses
                .filter((c) => c && Number.isFinite(c.x) && Number.isFinite(c.y))
                .slice(-maxPermanent)
                .map((c) => ({ ...c, isPermanent: true }));
        }
        TENTACLE_SYSTEM.clearAllTentacles();

        if (hydratedSave && Array.isArray(hydratedSave.permanentStains)) {
            hydratedSave.permanentStains.forEach((savedStain) => {
                if (!savedStain || !Number.isFinite(savedStain.x) || !Number.isFinite(savedStain.y)) return;
                if (savedStain.type === 'orange' && typeof restoreOrangeStain === 'function') {
                    restoreOrangeStain(savedStain);
                } else if (
                    (savedStain.type === 'corpse-fuchsia' || savedStain.type === 'corpse-green' || savedStain.type === 'corpse-blue') &&
                    typeof DIRECTED_CORPSE_SYSTEM !== 'undefined' &&
                    typeof DIRECTED_CORPSE_SYSTEM.restoreStaticStain === 'function'
                ) {
                    DIRECTED_CORPSE_SYSTEM.restoreStaticStain(savedStain);
                } else if (savedStain.type === 'acid') {
                    gameState.stains.push({
                        x: savedStain.x,
                        y: savedStain.y,
                        type: 'acid',
                        createdAt: Date.now(),
                        size: typeof savedStain.size === 'number' ? savedStain.size : 2.5,
                        color: typeof savedStain.color === 'string' ? savedStain.color : '#8cff00',
                        opacity: typeof savedStain.opacity === 'number' ? savedStain.opacity : 0.25
                    });
                } else if (savedStain.type === 'violet') {
                    gameState.hasVioletStains = true;
                    gameState.stains.push({
                        x: savedStain.x,
                        y: savedStain.y,
                        type: 'violet',
                        createdAt: Date.now(),
                        size: typeof savedStain.size === 'number' ? savedStain.size : 14,
                        color: typeof savedStain.color === 'string' ? savedStain.color : '#7b2cbf',
                        opacity: typeof savedStain.opacity === 'number' ? savedStain.opacity : 0.4,
                        shape: typeof savedStain.shape === 'number' ? savedStain.shape : 0.5
                    });
                } else if (savedStain.type === 'brick' || savedStain.type === 'brick-fragment') {
                    gameState.stains.push({
                        x: savedStain.x,
                        y: savedStain.y,
                        type: savedStain.type,
                        createdAt: Date.now(),
                        size: typeof savedStain.size === 'number' ? savedStain.size : 0.5,
                        shape: typeof savedStain.shape === 'number' ? savedStain.shape : 0.5,
                        grayValue: savedStain.grayValue
                    });
                } else if (savedStain.type === 'ship-wreck') {
                    if (typeof applyRemoteShipWreck === 'function') {
                        applyRemoteShipWreck(savedStain);
                    } else {
                        gameState.stains.push({
                            x: savedStain.x,
                            y: savedStain.y,
                            type: 'ship-wreck',
                            createdAt: Date.now(),
                            color: typeof savedStain.color === 'string' ? savedStain.color : '#e94560',
                            size: typeof savedStain.size === 'number' ? savedStain.size : 1,
                            opacity: typeof savedStain.opacity === 'number' ? savedStain.opacity : 0.92,
                            shape: typeof savedStain.shape === 'number' ? savedStain.shape : 0.5,
                            grayValue: savedStain.grayValue
                        });
                    }
                }
            });
        }

        regionState.loadedRegions.clear();
        regionState.regionScales = new Map();
        if (hydratedSave && hydratedSave.regionScales && typeof hydratedSave.regionScales === 'object') {
            Object.entries(hydratedSave.regionScales).forEach(([regionKey, rawVal]) => {
                const parsed = Number(rawVal);
                if (Number.isFinite(parsed)) {
                    regionState.regionScales.set(regionKey, Math.min(1000, Math.max(0.4, parsed)));
                }
            });
        }
        regionState.lastUpdate = 0;

        obstacleGrid.clear();

        if (minimap) minimap.style.display = 'none';
        if (cooldownIndicator) cooldownIndicator.style.display = 'none';
        if (cooldownBar) cooldownBar.style.transform = 'scaleX(1)';
        if (cooldownText) cooldownText.textContent = 'RECARGANDO...';
        if (gameOverScreen) gameOverScreen.style.display = 'none';
        if (ammoContainer) ammoContainer.style.display = 'none';
        WEAPON_SYSTEM.updateWeaponDisplay();
        WEAPON_SYSTEM.updateAmmoDisplay();

        window._lastPlayerCss = '';
        window._lastPlayerSlowTier = -1;

        if (player) {
            player.classList.remove('slowed', 'slowed2', 'turbo-active', 'unstable', 'pestilent', 'splash-hit', 'black-turbo', 'blue-player');
            player.style.borderBottomColor = '';
            if (gameState.bluePlayerActive) {
                player.classList.add('blue-player');
                player.style.borderBottomColor = '#16213e';
            }
            player.style.opacity = '1';
            player.style.setProperty('--player-rotation', '0deg');
            player.style.transform = 'translate(-50%, -50%) rotate(0deg)';
        }

        updateScoreDisplay();
        updateHealthBar();
        updateTurboBar();

        const computedLevel = Math.min(COLOR_SYSTEM.MAX_LEVEL, Math.max(0, gameState.exploredRegions.size - 1));
        gameState.currentLevel = Math.max(gameState.currentLevel, computedLevel);
        gameState.maxLevelReached = Math.max(gameState.maxLevelReached, gameState.currentLevel);
        const hydratedCycle = typeof COLOR_SYSTEM.getCycleProgress === 'function'
            ? COLOR_SYSTEM.getCycleProgress(gameState)
            : { direction: 'to-red', stepsExplored: gameState.currentLevel, floorColor: COLOR_SYSTEM.getColorForLevel(gameState.currentLevel) };
        gameState.colorCycleLevel = hydratedCycle.stepsExplored;
        gameState.previousColorCycleLevel = hydratedCycle.stepsExplored;
        document.body.dataset.colorCycleDirection = hydratedCycle.direction;
        document.body.dataset.colorCycleLevel = String(hydratedCycle.stepsExplored);
        const startColor = hydratedCycle.floorColor;
        updateGameContainerColor(startColor);
        COLOR_SYSTEM.updateVisualProgress(gameState);

        if (cursor) cursor.style.display = 'block';

        if (gameState.centralRegionTemplate.obstacles.length === 0) {
            createCentralRegionTemplate(gameState.seed);
            if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.sendTemplateIfHost === 'function') {
                window.MULTIPLAYER_CLIENT.sendTemplateIfHost(gameState.centralRegionTemplate);
            }
        } else {
            gameState.centralRegionTemplate.obstacles.forEach((obstacleTemplate) => {
                if (obstacleTemplate.isSlow) {
                    const worldX = obstacleTemplate.relX * REGION_WIDTH;
                    const worldY = obstacleTemplate.relY * REGION_HEIGHT;
                    obstacleGrid.addObstacle({
                        x: worldX,
                        y: worldY,
                        width: obstacleTemplate.width,
                        height: obstacleTemplate.height,
                        left: worldX - obstacleTemplate.width / 2,
                        right: worldX + obstacleTemplate.width / 2,
                        top: worldY - obstacleTemplate.height / 2,
                        bottom: worldY + obstacleTemplate.height / 2,
                        isBlack: false,
                        isSlow: true
                    });
                }
            });
        }

        const startRegion = {x: spawnRegionX, y: spawnRegionY};

        loadRegion(startRegion.x, startRegion.y);

        gameState.exploredRegions.add(getRegionKey(startRegion.x, startRegion.y));

        for (let y = startRegion.y - LOAD_RADIUS; y <= startRegion.y + LOAD_RADIUS; y++) {
            for (let x = startRegion.x - LOAD_RADIUS; x <= startRegion.x + LOAD_RADIUS; x++) {
                if (x !== startRegion.x || y !== startRegion.y) {
                    loadRegion(x, y);
                }
            }
        }

        const safePosition = findSafeStartPosition(spawnTargetX, spawnTargetY);
        gameState.playerX = safePosition.x;
        gameState.playerY = safePosition.y;
        gameState.playerPrevX = safePosition.x;
        gameState.playerPrevY = safePosition.y;

        const baseRadius = (typeof HOME_BASE_LOGIC !== 'undefined' && HOME_BASE_LOGIC.HOME_BASE_SPEC)
            ? HOME_BASE_LOGIC.HOME_BASE_SPEC.triggerRadius
            : 9;
        const isFreshWorldRun =
            !hydratedSave ||
            (hydratedSave.exploredRegions &&
                hydratedSave.exploredRegions.length <= 1 &&
                (!hydratedSave.centralRegionTemplate ||
                    !Array.isArray(hydratedSave.centralRegionTemplate.obstacles) ||
                    hydratedSave.centralRegionTemplate.obstacles.length === 0));
        let baseOrigin;
        if (isFreshWorldRun && spawnRegionX === 1 && spawnRegionY === 1) {
            baseOrigin = { x: safePosition.x, y: safePosition.y };
        } else if (hydratedSave && hydratedSave.homeBase && Number.isFinite(hydratedSave.homeBase.x) && Number.isFinite(hydratedSave.homeBase.y)) {
            baseOrigin = { x: Number(hydratedSave.homeBase.x), y: Number(hydratedSave.homeBase.y) };
        } else {
            baseOrigin = { x: 900, y: 900 };
        }
        if (
            isRegionLoaded(1, 1) &&
            typeof HOME_BASE_LOGIC !== 'undefined' &&
            typeof HOME_BASE_LOGIC.ensureSafeHomeBaseInRegion11 === 'function'
        ) {
            baseOrigin = HOME_BASE_LOGIC.ensureSafeHomeBaseInRegion11(
                baseOrigin,
                gameState.obstacles,
                REGION_WIDTH,
                REGION_HEIGHT
            );
        }
        gameState.homeBase = {
            x: baseOrigin.x,
            y: baseOrigin.y,
            radius: baseRadius,
            recharging: false,
            lastSparkAt: 0
        };
        const hydratedExtraBases = Array.isArray(hydratedSave && hydratedSave.extraBases)
            ? hydratedSave.extraBases
                .filter((b) => b && Number.isFinite(b.x) && Number.isFinite(b.y))
                .map((b) => ({
                    x: Number(b.x),
                    y: Number(b.y),
                    radius: baseRadius,
                    recharging: false,
                    soundActive: false,
                    lastSparkAt: 0,
                    isExoBase: true,
                    defenseLevel: Number.isFinite(Number(b.defenseLevel)) ? Math.max(0, Math.floor(Number(b.defenseLevel))) : 0
                }))
            : [];
        gameState.homeBases = [gameState.homeBase, ...hydratedExtraBases];

        gameState.currentRegionX = Math.floor(gameState.playerX / REGION_WIDTH);
        gameState.currentRegionY = Math.floor(gameState.playerY / REGION_HEIGHT);

        const inCoopRoom = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isInRoom && window.MULTIPLAYER_CLIENT.isInRoom());
        const isCoopGuest = Boolean(inCoopRoom && (!window.MULTIPLAYER_CLIENT.isHost || !window.MULTIPLAYER_CLIENT.isHost()));
        const isCoopRoomRespawn = Boolean(inCoopRoom && hydratedSave && hydratedSave.isCoopRespawn);
        const roomPlayerCount = (inCoopRoom && window.MULTIPLAYER_CLIENT.getSummary)
            ? Number(window.MULTIPLAYER_CLIENT.getSummary().playerCount || 1)
            : 1;

        if (isCoopGuest || (isCoopRoomRespawn && roomPlayerCount > 1)) {
            const cachedEnemies = (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getLatestEnemies === 'function')
                ? window.MULTIPLAYER_CLIENT.getLatestEnemies()
                : [];
            const initialEnemies = (hydratedSave && Array.isArray(hydratedSave.enemies) && hydratedSave.enemies.length > 0)
                ? hydratedSave.enemies
                : cachedEnemies;
            if (typeof syncRemoteEnemiesFromServer === 'function' && initialEnemies.length > 0) {
                syncRemoteEnemiesFromServer(initialEnemies);
            }
            const cachedPickups = (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getLatestPickups === 'function')
                ? window.MULTIPLAYER_CLIENT.getLatestPickups()
                : [];
            const initialPickups = (hydratedSave && Array.isArray(hydratedSave.pickups) && hydratedSave.pickups.length > 0)
                ? hydratedSave.pickups
                : cachedPickups;
            if (typeof applyRemotePickupSpawned === 'function' && initialPickups.length > 0) {
                initialPickups.forEach((pk) => applyRemotePickupSpawned(pk));
            }
            updateEnemyActivity();
            if (!isCoopGuest && inCoopRoom && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.maybeSendEnemiesSync === 'function') {
                window.MULTIPLAYER_CLIENT.maybeSendEnemiesSync(gameState.enemies, performance.now(), true);
            }
        } else {
            for (let i = 0; i < 30; i++) {
                createEnemy('orange');
            }

            createEnemy('fuchsia');
            createEnemy('fuchsia');
            createEnemy('fuchsia');

            updateEnemyActivity();
            if (typeof shouldCreateBlueEnemy === 'function' && shouldCreateBlueEnemy() && typeof ensureBlueEnemiesPack === 'function') {
                ensureBlueEnemiesPack();
            }
            if (inCoopRoom && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.maybeSendEnemiesSync === 'function') {
                window.MULTIPLAYER_CLIENT.maybeSendEnemiesSync(gameState.enemies, performance.now(), true);
            }
        }
        if (inCoopRoom && window.MULTIPLAYER_CLIENT) {
            if (typeof window.MULTIPLAYER_CLIENT.getLatestCorpses === 'function' && typeof window.applyRemoteCorpseList === 'function') {
                const cachedCorpses = window.MULTIPLAYER_CLIENT.getLatestCorpses();
                if (cachedCorpses.length > 0) {
                    window.applyRemoteCorpseList(cachedCorpses);
                }
            }
            if (typeof window.MULTIPLAYER_CLIENT.getLatestExitTriangles === 'function' && typeof window.applySyncedExitTriangles === 'function') {
                const cachedExos = window.MULTIPLAYER_CLIENT.getLatestExitTriangles();
                if (cachedExos.length > 0) {
                    window.applySyncedExitTriangles(cachedExos, { isWelcome: true });
                }
            }
        }
        updateExistingRegionBackgrounds();
        updateCamera();

        const playerScreenX = gameState.playerX - gameState.cameraX;
        const playerScreenY = gameState.playerY - gameState.cameraY;
        if (player) {
            player.style.cssText = `left:${playerScreenX}px;top:${playerScreenY}px;transform:translate(-50%,-50%) rotate(${gameState.playerRotation}deg)`;
        }

        document.body.dataset.state = 'playing';
        syncBodyTelemetry();
        if (inCoopRoom && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.maybeSendPlayerState === 'function') {
            window.MULTIPLAYER_CLIENT.maybeSendPlayerState(gameState, performance.now(), true);
        }
        if (window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.onProgressChange) {
            window.TRIANGUL0_PERSISTENCE.onProgressChange();
        }

        console.log("Juego inicializado correctamente. Posición:", gameState.playerX, gameState.playerY, "Regiones:", gameState.exploredRegions.size);
    }
    
        function toggleInstructions() {
            if (instructionsBox && instructionsToggle) {
                instructionsBox.classList.toggle('expanded');
                instructionsToggle.textContent = instructionsBox.classList.contains('expanded') ? 'OCULTAR INSTRUCCIONES' : 'VER INSTRUCCIONES';
            }
        }
    
        let lastTime = 0;
        let _pausedFrameRendered = false;
    
        function gameLoop(timestamp) {
            try {
                if (!lastTime) lastTime = timestamp;
                const rawDeltaTime = (timestamp - lastTime) / 1000;
                const deltaTime = Math.min(Math.max(rawDeltaTime, 0), 0.05);
                lastTime = timestamp;
                window._triangul0FrameId = (window._triangul0FrameId || 0) + 1;

                if (gameState.gameStarted && gameState.gameActive && !gameState.isPaused) {
                    _pausedFrameRendered = false;
                    updateTurbo(deltaTime);
                    updatePlayerPosition(deltaTime);
                    if (typeof updateDetachedExoShip === 'function') {
                        updateDetachedExoShip(deltaTime);
                    }
                    if (typeof updateHomeBase === 'function') {
                        updateHomeBase(deltaTime);
                    }
                    if (typeof updateBaseDefenses === 'function') {
                        updateBaseDefenses(deltaTime);
                    }
                    if (typeof updateBaseShockwavesAndShields === 'function') {
                        updateBaseShockwavesAndShields(deltaTime);
                    }
                    updateProjectiles();
                    updateEnemies(deltaTime);
                    if (typeof updateAcidSpits === 'function') {
                        updateAcidSpits(deltaTime);
                    }
                    if (typeof updateDuneWorms === 'function') {
                        updateDuneWorms(deltaTime);
                    }
                    if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.maybeSendPlayerState === 'function') {
                        window.MULTIPLAYER_CLIENT.maybeSendPlayerState(gameState, performance.now());
                    }

                    if (gameState.gameActive) {
                        updateDynamicLoading();

                        // Verificar aislamiento (burbuja) periódicamente solo si el jugador sigue vivo
                        if (!window.lastIsolationCheck || timestamp - window.lastIsolationCheck > 3000) {
                            window.lastIsolationCheck = timestamp;
                            if (typeof detectIsolation === 'function') {
                                detectIsolation();
                            }
                        }
                        if (((Array.isArray(gameState.exitTriangles) && gameState.exitTriangles.length > 0) || gameState.exitTriangle) && (!window.lastExoAccessCheck || timestamp - window.lastExoAccessCheck > 400)) {
                            window.lastExoAccessCheck = timestamp;
                            if (typeof ensureActiveExitTriangleAccessible === 'function') {
                                ensureActiveExitTriangleAccessible();
                            }
                        }

                        const isCoopGuestLoop = Boolean(
                            window.MULTIPLAYER_CLIENT &&
                            window.MULTIPLAYER_CLIENT.isInRoom &&
                            window.MULTIPLAYER_CLIENT.isInRoom() &&
                            (!window.MULTIPLAYER_CLIENT.isHost || !window.MULTIPLAYER_CLIENT.isHost())
                        );
                        if (!isCoopGuestLoop) {
                            if (shouldCreateGreenEnemy() && gameState.greenEnemiesCount === 0) {
                                createGreenEnemy();
                            }

                            if (typeof shouldCreateBlueEnemy === 'function' && shouldCreateBlueEnemy()) {
                                if (typeof ensureBlueEnemiesPack === 'function') {
                                    ensureBlueEnemiesPack();
                                } else {
                                    createBlueEnemy();
                                }
                            }
                        }

                        if (Math.random() < 0.01) {
                            cleanupOldStains();
                        }

                        // T5: Detección de colisión con cualquier exonave activa del escuadrón (se consumen de a una hasta agotarse)
                        const activeExoList = typeof getActiveExitTriangles === 'function'
                            ? getActiveExitTriangles()
                            : (gameState.exitTriangle ? [gameState.exitTriangle] : []);
                        if (activeExoList.length > 0) {
                            let nearestShip = null;
                            let nearestDist = Infinity;
                            for (let ei = 0; ei < activeExoList.length; ei++) {
                                const ship = activeExoList[ei];
                                if (!ship || !Number.isFinite(ship.x) || !Number.isFinite(ship.y)) continue;
                                const dx = gameState.playerX - ship.x;
                                const dy = gameState.playerY - ship.y;
                                const d = Math.sqrt(dx * dx + dy * dy);
                                if (d < nearestDist) {
                                    nearestDist = d;
                                    nearestShip = ship;
                                }
                            }

                            if (nearestShip) {
                                gameState.exitTriangle = nearestShip;
                                // ACTIVACIÓN DEL TURBO NEGRO (30px de radio)
                                if (nearestDist < 30 && !gameState.blackTurboActive) {
                                    const isCoopConnected = Boolean(
                                        window.MULTIPLAYER_CLIENT &&
                                        typeof window.MULTIPLAYER_CLIENT.isConnected === 'function' &&
                                        window.MULTIPLAYER_CLIENT.isConnected() &&
                                        typeof window.MULTIPLAYER_CLIENT.sendExoClaim === 'function'
                                    );
                                    if (isCoopConnected) {
                                        if (!window._pendingExoClaimId) {
                                            window._pendingExoClaimId = nearestShip.id;
                                            if (window._pendingExoClaimTimer) clearTimeout(window._pendingExoClaimTimer);
                                            window._pendingExoClaimTimer = setTimeout(() => {
                                                window._pendingExoClaimId = null;
                                                window._pendingExoClaimTimer = null;
                                            }, 2000);
                                            window.MULTIPLAYER_CLIENT.sendExoClaim(nearestShip.id);
                                        }
                                    } else {
                                        console.log("¡Colisión con triángulo de escape! Activando Turbo Negro.");
                                        const launchAngle = nearestShip.angle;
                                        if (typeof removeExitTriangleById === 'function') {
                                            removeExitTriangleById(nearestShip.id);
                                        } else if (typeof cleanupExitTriangle === 'function') {
                                            cleanupExitTriangle();
                                        }
                                        startBlackTurbo(launchAngle);
                                    }
                                } else {
                                    // Actualizar volumen del sonido (Radar) según la exonave más cercana
                                    const radarObj = window._exoRadarSound || nearestShip.sound;
                                    if (radarObj && radarObj.gainNode) {
                                        const maxDist = 800;
                                        const vol = Math.max(0.1, Math.min(1.0, 1 - (nearestDist / maxDist)));
                                        radarObj.gainNode.gain.value = vol;
                                    }
                                }
                            }
                        }
                    }

                    syncBodyTelemetry();
                }

                // Render en canvas (enemigos + proyectiles) solo durante gameplay activo (o 1 frame al pausar)
                if (gameState.gameStarted && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                    if (!gameState.isPaused) {
                        CANVAS_RENDER.render(deltaTime);
                    } else if (!_pausedFrameRendered) {
                        CANVAS_RENDER.render(0);
                        _pausedFrameRendered = true;
                    }
                }

                // Flush render batch at end of frame
                if (gameState.useRenderBatching && window.RENDER_BATCH) {
                    RENDER_BATCH.flush();
                }
            } catch (err) {
                console.error('Error recuperado en gameLoop:', err);
            } finally {
                requestAnimationFrame(gameLoop);
            }
        }
    
        // ========== EVENT LISTENERS ==========
    
    function clearActiveInputs() {
        gameState.keys = {};
        WEAPON_SYSTEM.isMouseDown = false;
        WEAPON_SYSTEM.stopMachinegun();
        WEAPON_SYSTEM.stopMinigun();
    }

    window.addEventListener('blur', clearActiveInputs);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) clearActiveInputs();
    });

    document.addEventListener('keydown', (e) => {
        const activeTag = document.activeElement ? document.activeElement.tagName : '';
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
            return;
        }

        if (typeof e.key !== 'string') return;
        const key = e.key.toLowerCase();

        // Pausa con ESC o P cuando la partida está en curso
        if ((e.key === 'Escape' || key === 'p') && !e.repeat && gameState.gameStarted && gameState.gameActive) {
            e.preventDefault();
            if (window.TRIANGUL0_GAME && window.TRIANGUL0_GAME.togglePause) {
                window.TRIANGUL0_GAME.togglePause();
            }
            return;
        }

        // Salir / Cerrar sesión con tecla O (en partida, pausa o game over)
        if (key === 'o' && !e.repeat && gameState.gameStarted) {
            e.preventDefault();
            if (window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.logout) {
                window.TRIANGUL0_PERSISTENCE.logout();
            }
            return;
        }

        // Guardar partida manualmente con tecla G (funciona incluso en pausa o mergingEnemies)
        if (key === 'g' && !e.repeat && gameState.gameStarted && gameState.gameActive) {
            e.preventDefault();
            if (window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.saveGame) {
                window.TRIANGUL0_PERSISTENCE.saveGame('manual');
            }
            return;
        }

        if (!gameState.gameStarted || !gameState.gameActive || gameState.isPaused || gameState.mergingEnemies) return;
        
        if (key === 'w' || key === 'a' || key === 's' || key === 'd') {
            gameState.keys[key] = true;
            e.preventDefault();
        }
        
        if (e.key === ' ') {
            if (!gameState.blackTurboActive && !gameState.turboRunning && gameState.turboCurrent > 0) {
                gameState.turboRequested = true;
                gameState.turboRunning = true;
                gameState.turboActive = true;
                gameState.turboMode = true;
                
                // SONIDO: Turbo
                if (window.SOUND_SYSTEM) {
                    window.currentTurboSound = SOUND_SYSTEM.play('turbo_on', 0.5, 1.0, true, true); // Loop=true, forceStop=true
                }

                
                const mouseWorldX = gameState.mouseX + gameState.cameraX;
                const mouseWorldY = gameState.mouseY + gameState.cameraY;
                const dx = mouseWorldX - gameState.playerX;
                const dy = mouseWorldY - gameState.playerY;
                gameState.turboAngle = Math.atan2(dy, dx);
            }
            e.preventDefault();
        }
        
        // ============================================
        // TECLAS DE ARMAS
        // IDs: 0=CONTACT, 1=RIFLE, 2=SHOTGUN, 3=MACHINEGUN,
        //      4=SNIPER, 5=BAZOOKA, 6=MINIGUN
        // ============================================
        if (e.key === '0') {
            WEAPON_SYSTEM.switchWeapon(0);  // CONTACT
        }
        
        if (e.key === '1') {
            WEAPON_SYSTEM.switchWeapon(1);  // RIFLE
        }
        
        if (e.key === '2') {
            WEAPON_SYSTEM.switchWeapon(2);  // ESCOPETA
        }
        
        if (e.key === '3') {
            WEAPON_SYSTEM.switchWeapon(3);  // AMETRALLADORA
        }
    
        if (e.key === '4') {
            WEAPON_SYSTEM.switchWeapon(4);  // SNIPER
        }
        
        if (e.key === '5') {
            WEAPON_SYSTEM.switchWeapon(5);  // BAZOOKA
        }
        
        if (e.key === '6') {
            WEAPON_SYSTEM.switchWeapon(6);  // MINIGUN
        }
        
        // T: atajo de prueba para ver el evento especial sin tener que
        // matar enemigos naranjas. Usa el mismo entry point que el juego.
        if (key === 't' && !e.repeat) {
            startSpecialEvent();
        }
        
        if (e.key === 'r' || e.key === 'R') {
            console.log("Reiniciando juego con tecla R...");
            const savedProfile = window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.getActiveWorldForRespawn
                ? window.TRIANGUL0_PERSISTENCE.getActiveWorldForRespawn()
                : null;
            initGame(savedProfile);
        }
        
        if (e.key === 'm' || e.key === 'M') {
            toggleMinimap();
        }
        
        // TECLA DE DEBUG: Forzar spawn inmediato de Triángulo de Escape
        if (key === 'e') {
            console.log("-> DEBUG: Tecla E presionada. Forzando spawn...");
            triggerBubbleEvent({ x: gameState.playerX + 50, y: gameState.playerY + 50 });
        }
    });
    
    document.addEventListener('keyup', (e) => {
        if (typeof e.key !== 'string') return;
        const key = e.key.toLowerCase();
        if (key === 'w' || key === 'a' || key === 's' || key === 'd') {
            gameState.keys[key] = false;
        }
    });
    
    if (gameContainer) {
        gameContainer.addEventListener('mousemove', (e) => {
            // Skip if touch controls are active (right joystick controls aim)
            if (window.TouchControls && window.TouchControls.enabled && window.TouchControls.lookTouchId !== null) {
                return;
            }
            const rect = cachedGameContainerRect || gameContainer.getBoundingClientRect();
            const scale = cachedViewportScale || (Math.max(window.innerWidth, window.innerHeight) / 600 * 1.15);
            const innerLeft = rect.left + (gameContainer.clientLeft || 0) * scale;
            const innerTop = rect.top + (gameContainer.clientTop || 0) * scale;
            gameState.mouseX = (e.clientX - innerLeft) / scale;
            gameState.mouseY = (e.clientY - innerTop) / scale;
            if (cursor) cursor.style.cssText = `left:${gameState.mouseX}px;top:${gameState.mouseY}px;display:block`;
        });
    
        gameContainer.addEventListener('touchmove', (e) => {
                // When touch controls are enabled, ONLY the right joystick should control aim
                // Disable all screen touchmove aim updates
                if (window.TouchControls && window.TouchControls.enabled) {
                    return;
                }
                // Allow single-touch mouse emulation for desktop-like behavior (only when touch controls disabled)
                if (e.touches.length === 1) {
                    const touch = e.touches[0];
                    const rect = cachedGameContainerRect || gameContainer.getBoundingClientRect();
                    const scale = cachedViewportScale || (Math.max(window.innerWidth, window.innerHeight) / 600 * 1.15);
                    const innerLeft = rect.left + (gameContainer.clientLeft || 0) * scale;
                    const innerTop = rect.top + (gameContainer.clientTop || 0) * scale;
                    gameState.mouseX = (touch.clientX - innerLeft) / scale;
                    gameState.mouseY = (touch.clientY - innerTop) / scale;
                    if (cursor) cursor.style.cssText = `left:${gameState.mouseX}px;top:${gameState.mouseY}px;display:block`;
                }
            }, { passive: true });
    
            gameContainer.addEventListener('touchstart', (e) => {
                // Block touchstart on gameContainer if touch controls are enabled
                if (window.TouchControls && window.TouchControls.enabled) {
                    e.preventDefault();
                    return;
                }
            }, { passive: false });
    
            gameContainer.addEventListener('touchend', (e) => {
                // Block touchend on gameContainer if touch controls are enabled
                if (window.TouchControls && window.TouchControls.enabled) {
                    e.preventDefault();
                    return;
                }
            }, { passive: false });
    
        gameContainer.addEventListener('mousedown', (e) => {
            e.preventDefault(); // Inhibir arrastre
            if (!gameState.gameStarted || !gameState.gameActive || gameState.isPaused || gameState.mergingEnemies) {
                WEAPON_SYSTEM.isMouseDown = false;
                WEAPON_SYSTEM.stopMachinegun();
                WEAPON_SYSTEM.stopMinigun();
                return;
            }
            WEAPON_SYSTEM.isMouseDown = true;
            
            if (WEAPON_SYSTEM.currentWeapon.type === 'machinegun') {
                WEAPON_SYSTEM.startMachinegun();
            } else if (WEAPON_SYSTEM.currentWeapon.type === 'minigun') {
                WEAPON_SYSTEM.startMinigun();
            } else if (gameState.canShoot) {
                shoot();
            }
        });
    
        gameContainer.addEventListener('mouseup', () => {
            WEAPON_SYSTEM.isMouseDown = false;
            WEAPON_SYSTEM.stopMachinegun();
            WEAPON_SYSTEM.stopMinigun();
        });
    
        gameContainer.addEventListener('mouseenter', () => {
            if (cursor) cursor.style.display = 'block';
        });
    
        gameContainer.addEventListener('mouseleave', () => {
            if (cursor) cursor.style.display = 'none';
            WEAPON_SYSTEM.isMouseDown = false;
            WEAPON_SYSTEM.stopMachinegun();
            WEAPON_SYSTEM.stopMinigun();
        });
    }
    
    const SOUND_CATALOG = {
        'shot_rifle': '/sounds/rifle.mp3',
        'shot_shotgun': '/sounds/shotgun.mp3',
        'shot_machinegun': '/sounds/machinegun.mp3',
        'shot_sniper': '/sounds/sniper.mp3',
        'shot_bazooka': '/sounds/bazooka.mp3',
        'shot_minigun': '/sounds/minigun.mp3',
        'shot_contact': '/sounds/bolt.mp3',
        'brick_hit': '/sounds/brick_hit.mp3',
        'brick_destroy': '/sounds/brick_destroy.mp3',
        'tentacle_hit': '/sounds/tentacle_hit.mp3',
        'tentacle_explosion': '/sounds/tentacle_explosion.mp3',
        'player_damage': '/sounds/player_damage.mp3',
        'turbo_on': '/sounds/turbo.mp3',
        'game_over': '/sounds/game_over.mp3',
        'ammo_pickup': '/sounds/AMMO PICKUP.mp3',
        'click_menu': '/sounds/clickMenu.mp3',
        'cooldown': '/sounds/cooldown.mp3',
        'empty_click': '/sounds/empty.mp3',
        'organic_explosion': '/sounds/explosionOrganica.mp3',
        'level_up': '/sounds/levelUp.mp3',
        'debris_step': '/sounds/lightmetalcrash.mp3',
        'beast_pain': '/sounds/rugidoDolor.mp3',
        'spawn_start': '/sounds/spawn.mp3',
        'low_health_warn': '/sounds/vidaBaja.mp3',
        'energy_recharge': '/assets/aistudio/recargaEnergetica_a00758fe.mp3',
        'ship_idle': '/assets/aistudio/IDLE_40739431.mp3',
        'ship_move': '/assets/aistudio/IDLE_40739431.mp3'
    };

    function loadGameSounds() {
        if (!window.SOUND_SYSTEM) return;
        SOUND_SYSTEM.init();
        if (typeof SOUND_SYSTEM.ensureLoaded === 'function') {
            SOUND_SYSTEM.ensureLoaded(SOUND_CATALOG);
        } else {
            Object.entries(SOUND_CATALOG).forEach(([name, url]) => {
                if (!SOUND_SYSTEM.buffers[name]) {
                    SOUND_SYSTEM.load(name, url);
                }
            });
        }
    }

    const unlockAudioContext = () => {
        if (window.SOUND_SYSTEM) {
            if (!window.SOUND_SYSTEM.context && typeof SOUND_SYSTEM.init === 'function') {
                SOUND_SYSTEM.init();
            }
            if (typeof SOUND_SYSTEM.ensureContextRunning === 'function') {
                SOUND_SYSTEM.ensureContextRunning();
            }
        }
    };
    document.addEventListener('pointerdown', unlockAudioContext, { passive: true });
    document.addEventListener('click', unlockAudioContext, { passive: true });
    document.addEventListener('touchstart', unlockAudioContext, { passive: true });
    document.addEventListener('keydown', unlockAudioContext, { passive: true });

    function startWithProfile(hydratedSave = null) {
        requestGameplayFullscreen();
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        document.body.dataset.state = 'playing';
        if (startScreen) {
            startScreen.style.opacity = '0';
            startScreen.style.pointerEvents = 'none';
            startScreen.style.display = 'none';
        }
        if (window.TouchControls) window.TouchControls.setEnabled(true);
        const topHud = document.getElementById('top-hud');
        if (topHud) topHud.style.display = 'flex';
        if (gameWrapper) gameWrapper.style.display = 'flex';

        loadGameSounds();
        gameState.gameStarted = true;
        gameState.lastTime = performance.now();

        initGame(hydratedSave);
        handleResize();

        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('spawn_start', 0.6, 1.0);
        }
    }

    function returnToTitle() {
        clearActiveInputs();
        if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.leaveRoom === 'function') {
            window.MULTIPLAYER_CLIENT.leaveRoom();
        }
        if (gameState.blackTurboTimer) {
            clearTimeout(gameState.blackTurboTimer);
            gameState.blackTurboTimer = null;
        }
        gameState.blackTurboActive = false;
        gameState.blackTurboRemainingMs = 0;
        gameState.blackTurboTotalMs = 0;
        gameState.detachedExoShip = null;
        gameState.turboRunning = false;
        gameState.turboActive = false;
        gameState.turboMode = false;
        gameState.gameStarted = false;
        gameState.gameActive = false;
        gameState.isPaused = false;
        if (gameState.cooldownTimer) {
            clearTimeout(gameState.cooldownTimer);
            gameState.cooldownTimer = null;
        }
        if (typeof clearPendingShipDestruction === 'function') {
            clearPendingShipDestruction();
        }
        if (typeof cleanupExitTriangle === 'function') {
            cleanupExitTriangle();
        }
        if (window.SOUND_SYSTEM) {
            if (typeof SOUND_SYSTEM.stopAll === 'function') {
                SOUND_SYSTEM.stopAll();
            } else {
                SOUND_SYSTEM.stop('turbo_on');
                SOUND_SYSTEM.stop('spawn_start');
                SOUND_SYSTEM.stop('energy_recharge');
                SOUND_SYSTEM.stop('ship_idle');
                SOUND_SYSTEM.stop('ship_move');
            }
        }
        if (typeof getAllActiveHomeBases === 'function') {
            getAllActiveHomeBases().forEach((b) => {
                b.recharging = false;
                b.soundActive = false;
            });
        } else if (gameState.homeBase) {
            gameState.homeBase.recharging = false;
            gameState.homeBase.soundActive = false;
        }
        gameState.lowHealthSoundActive = false;
        if (window.TouchControls) window.TouchControls.setEnabled(false);
        try {
            if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
                document.exitFullscreen().catch(() => {});
            }
        } catch (_) {}

        const topHud = document.getElementById('top-hud');
        if (topHud) topHud.style.display = 'none';
        if (minimap) minimap.style.display = 'none';
        if (cooldownIndicator) cooldownIndicator.style.display = 'none';
        if (gameOverScreen) gameOverScreen.style.display = 'none';
        if (gameWrapper) gameWrapper.style.display = 'none';
        if (startScreen) {
            startScreen.style.display = 'flex';
            startScreen.style.opacity = '1';
            startScreen.style.pointerEvents = 'auto';
        }
        document.body.dataset.state = 'title';
    }

    function setPaused(paused) {
        const nextPaused = Boolean(paused);
        gameState.isPaused = nextPaused;
        if (nextPaused) {
            clearActiveInputs();
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.stop('turbo_on');
                SOUND_SYSTEM.stop('energy_recharge');
                SOUND_SYSTEM.stop('ship_idle');
                SOUND_SYSTEM.stop('ship_move');
            }
            if (typeof getAllActiveHomeBases === 'function') {
                getAllActiveHomeBases().forEach((b) => { b.soundActive = false; });
            } else if (gameState.homeBase) {
                gameState.homeBase.soundActive = false;
            }
            document.body.dataset.state = 'paused';
        } else if (gameState.gameStarted && gameState.gameActive) {
            gameState.lastTurboUpdate = Date.now();
            if (gameState.blackTurboActive && window.SOUND_SYSTEM && !SOUND_SYSTEM.activeSounds?.['turbo_on']) {
                const totalMs = Number.isFinite(gameState.blackTurboTotalMs) && gameState.blackTurboTotalMs > 0
                    ? gameState.blackTurboTotalMs
                    : (typeof getBlackTurboSoundDurationMs === 'function' ? getBlackTurboSoundDurationMs() : 86136);
                const elapsedSec = Math.max(0, (totalMs - (gameState.blackTurboRemainingMs || 0)) / 1000);
                if (typeof playBlackTurboSoundSynced === 'function') {
                    playBlackTurboSoundSynced(elapsedSec);
                } else {
                    window.currentTurboSound = SOUND_SYSTEM.play('turbo_on', 0.5, 1.0, false, true, { offsetSec: elapsedSec });
                }
            }
            document.body.dataset.state = 'playing';
        }
        if (window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.onPauseChange) {
            window.TRIANGUL0_PERSISTENCE.onPauseChange(nextPaused);
        }
    }

    function togglePause() {
        if (!gameState.gameStarted || !gameState.gameActive) return;
        setPaused(!gameState.isPaused);
    }

    function getSavePayload() {
        const exploredSet = new Set(gameState.exploredRegions || ['1,1']);
        const currRegion = typeof getRegionFromWorldCoords === 'function'
            ? getRegionFromWorldCoords(gameState.playerX, gameState.playerY)
            : { x: gameState.currentRegionX || 1, y: gameState.currentRegionY || 1 };
        if (typeof getRegionKey === 'function') {
            exploredSet.add(getRegionKey(currRegion.x, currRegion.y));
        }
        const derivedLevel = Math.min(32, Math.max(0, exploredSet.size - 1));
        const currentLevel = Math.max(Number(gameState.currentLevel || 0), derivedLevel);
        const maxLevelReached = Math.max(Number(gameState.maxLevelReached || 0), currentLevel);
        const validStains = Array.isArray(gameState.stains)
            ? gameState.stains.filter((s) => s && Number.isFinite(s.x) && Number.isFinite(s.y) && s.type)
            : [];
        const permanentStains = validStains
            .filter((s) => s.type !== 'brick' && s.type !== 'brick-fragment')
            .slice(-1600)
            .map((s) => {
                const entry = {
                    type: s.type,
                    x: Math.round(s.x * 10) / 10,
                    y: Math.round(s.y * 10) / 10
                };
                if (typeof s.color === 'string') entry.color = s.color;
                if (s.size !== undefined) entry.size = s.size;
                if (typeof s.opacity === 'number') entry.opacity = Math.round(s.opacity * 100) / 100;
                if (typeof s.shape === 'number') entry.shape = Math.round(s.shape * 100) / 100;
                if (typeof s.grayValue === 'number') entry.grayValue = s.grayValue;
                return entry;
            });
        const destroyedBricks =
            gameState.destroyedBricks instanceof Set
                ? Array.from(gameState.destroyedBricks).slice(0, 10000)
                : [];
        return {
            schemaVersion: gameState.schemaVersion || 2,
            seed: gameState.seed || 'T0-DEFAULT',
            exploredRegions: Array.from(exploredSet),
            regionScales: Object.fromEntries(regionState.regionScales || []),
            decompressionMode: Boolean(gameState.decompressionMode),
            decompressionOrigin: gameState.decompressionOrigin || null,
            contractionOrigin: gameState.contractionOrigin || null,
            contractionBaseScale: Number.isFinite(gameState.contractionBaseScale) ? gameState.contractionBaseScale : 1.0,
            contractionRadiusOffset: Number.isFinite(gameState.contractionRadiusOffset) ? gameState.contractionRadiusOffset : 2,
            colorCycleDirection: gameState.colorCycleDirection === 'to-blue' ? 'to-blue' : 'to-red',
            colorCycleAnchorCount: Number.isFinite(gameState.colorCycleAnchorCount) ? Math.max(1, Math.floor(gameState.colorCycleAnchorCount)) : 1,
            colorCycleStartRgb: gameState.colorCycleStartRgb || null,
            centralRegionTemplate: {
                obstacles: (gameState.centralRegionTemplate && gameState.centralRegionTemplate.obstacles) || []
            },
            permanentStains,
            destroyedBricks,
            homeBase: gameState.homeBase ? { x: gameState.homeBase.x, y: gameState.homeBase.y } : null,
            extraBases: (typeof getAllActiveHomeBases === 'function' ? getAllActiveHomeBases() : [])
                .filter((b) => b && b !== gameState.homeBase && Number.isFinite(b.x) && Number.isFinite(b.y))
                .map((b) => ({
                    x: b.x,
                    y: b.y,
                    ...(Number.isFinite(Number(b.defenseLevel)) && Number(b.defenseLevel) > 0
                        ? { defenseLevel: Math.floor(Number(b.defenseLevel)) }
                        : {}),
                })),
            spawn: {
                x: Number(gameState.playerX ?? 900),
                y: Number(gameState.playerY ?? 900),
                regionX: Number(currRegion.x),
                regionY: Number(currRegion.y)
            },
            ammoCount: {
                rifle: Number(gameState.ammoCount?.rifle || 0),
                shotgun: Number(gameState.ammoCount?.shotgun || 0),
                machinegun: Number(gameState.ammoCount?.machinegun || 0),
                sniper: Number(gameState.ammoCount?.sniper || 0),
                bazooka: Number(gameState.ammoCount?.bazooka || 0),
                minigun: Number(gameState.ammoCount?.minigun || 0)
            },
            score: Number(gameState.score || 0),
            hits: Number(gameState.hits || 0),
            wallsDestroyed: Number(gameState.wallsDestroyed || 0),
            specialHits: Number(gameState.specialHits || 0),
            greenHits: Number(gameState.greenHits || 0),
            blueHits: Number(gameState.blueHits || 0),
            violetHits: Number(gameState.violetHits || 0),
            pestilenceDamageReceived: Number(gameState.pestilenceDamageReceived || 0),
            splashDamageReceived: Number(gameState.splashDamageReceived || 0),
            tentacleDamageReceived: Number(gameState.tentacleDamageReceived || 0),
            tentaclesDestroyed: Number(gameState.tentaclesDestroyed || 0),
            rifleShots: Number(WEAPON_SYSTEM.rifleShots || 0),
            shotgunShots: Number(WEAPON_SYSTEM.shotgunShots || 0),
            machinegunShots: Number(WEAPON_SYSTEM.machinegunShots || 0),
            minigunShots: Number(WEAPON_SYSTEM.minigunShots || 0),
            currentLevel,
            previousLevel: Number(gameState.previousLevel || currentLevel),
            maxLevelReached,
            playerLives: Number(gameState.playerLives || 99),
            turboCurrent: Number(gameState.turboCurrent ?? 12.0),
            currentWeaponId: WEAPON_SYSTEM.currentWeapon ? WEAPON_SYSTEM.currentWeapon.id : 0,
            blackTurboActive: Boolean(gameState.blackTurboActive),
            bluePlayerActive: Boolean(gameState.bluePlayerActive || (player && player.classList.contains('blue-player'))),
            blackTurboCount: Math.max(0, Math.floor(Number(gameState.blackTurboCount || 0)))
        };
    }

    function getCoopRespawnPayload() {
        const baseWorld = getSavePayload();
        const validStains = Array.isArray(gameState.stains)
            ? gameState.stains.filter((s) => s && Number.isFinite(s.x) && Number.isFinite(s.y) && s.type)
            : [];
        const permanentStains = validStains
            .slice(-4500)
            .map((s) => {
                const entry = {
                    type: s.type,
                    x: Math.round(s.x * 10) / 10,
                    y: Math.round(s.y * 10) / 10
                };
                if (typeof s.color === 'string') entry.color = s.color;
                if (s.size !== undefined) entry.size = s.size;
                if (typeof s.opacity === 'number') entry.opacity = Math.round(s.opacity * 100) / 100;
                if (typeof s.shape === 'number') entry.shape = Math.round(s.shape * 100) / 100;
                if (typeof s.grayValue === 'number') entry.grayValue = s.grayValue;
                return entry;
            });

        const permanentCorpses = [];
        if (typeof DIRECTED_CORPSE_SYSTEM !== 'undefined' && DIRECTED_CORPSE_SYSTEM) {
            const settled = Array.isArray(DIRECTED_CORPSE_SYSTEM.permanentCorpses)
                ? DIRECTED_CORPSE_SYSTEM.permanentCorpses
                : [];
            for (let i = 0; i < settled.length; i++) {
                const c = settled[i];
                if (c && Number.isFinite(c.x) && Number.isFinite(c.y)) {
                    permanentCorpses.push({ ...c, isPermanent: true });
                }
            }
            const active = Array.isArray(DIRECTED_CORPSE_SYSTEM.activeCorpses)
                ? DIRECTED_CORPSE_SYSTEM.activeCorpses
                : [];
            for (let i = 0; i < active.length; i++) {
                const c = active[i];
                if (c && Number.isFinite(c.x) && Number.isFinite(c.y)) {
                    permanentCorpses.push({
                        x: c.x,
                        y: c.y,
                        radius: c.radius,
                        impactAngle: c.impactAngle,
                        variant: c.variant,
                        visualVariant: c.visualVariant,
                        isGreen: Boolean(c.isGreen),
                        isBlue: Boolean(c.isBlue),
                        isViolet: Boolean(c.isViolet),
                        isOrange: Boolean(c.isOrange),
                        isPermanent: true,
                    });
                }
            }
        }

        let spawnBase = (baseWorld.homeBase && Number.isFinite(Number(baseWorld.homeBase.x)) && Number.isFinite(Number(baseWorld.homeBase.y)))
            ? baseWorld.homeBase
            : { x: 900, y: 900 };
        if (Array.isArray(baseWorld.extraBases) && baseWorld.extraBases.length > 0) {
            for (let i = baseWorld.extraBases.length - 1; i >= 0; i--) {
                const eb = baseWorld.extraBases[i];
                if (eb && Number.isFinite(Number(eb.x)) && Number.isFinite(Number(eb.y))) {
                    spawnBase = eb;
                    break;
                }
            }
        }
        const hb = spawnBase;
        const hbRegionX = Math.floor(Number(hb.x) / REGION_WIDTH);
        const hbRegionY = Math.floor(Number(hb.y) / REGION_HEIGHT);
        const isHost = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isHost && window.MULTIPLAYER_CLIENT.isHost());
        let liveEnemies = (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getLatestEnemies === 'function')
            ? window.MULTIPLAYER_CLIENT.getLatestEnemies()
            : [];
        if (isHost && Array.isArray(gameState.enemies) && gameState.enemies.length > 0) {
            liveEnemies = gameState.enemies
                .filter((e) => e && !e.deadClass && e.id)
                .slice(0, 720)
                .map((e) => ({
                    id: e.id,
                    type: e.type,
                    x: Math.round(e.x * 10) / 10,
                    y: Math.round(e.y * 10) / 10,
                    vx: Math.round((Number.isFinite(e._realVx) ? e._realVx : (e.speedX || 0)) * 100) / 100,
                    vy: Math.round((Number.isFinite(e._realVy) ? e._realVy : (e.speedY || 0)) * 100) / 100,
                    hitsTaken: Number(e.hitsTaken || 0),
                    hitsRequired: Number(e.hitsRequired || 1),
                    active: Boolean(e.active),
                    auraSlowed: Boolean(e.auraSlowed),
                    absorbedByVioletId: e.absorbedByVioletId || null,
                }));
        }
        const livePickups = (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getLatestPickups === 'function')
            ? window.MULTIPLAYER_CLIENT.getLatestPickups()
            : [];

        return {
            ...baseWorld,
            roomCode: gameState.roomCode || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.getSummary().roomCode) || null,
            squadColor: gameState.squadColor || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.getSummary().color) || null,
            permanentStains,
            permanentCorpses,
            damagedBricks:
                gameState.damagedBricks instanceof Map
                    ? Object.fromEntries(gameState.damagedBricks)
                    : {},
            hasRestoredBrickStains: true,
            isCoopRespawn: true,
            enemies: liveEnemies,
            pickups: livePickups,
            spawn: {
                x: Number(hb.x ?? 900),
                y: Number(hb.y ?? 900),
                regionX: hbRegionX,
                regionY: hbRegionY,
            },
            ammoCount: {
                rifle: 0,
                shotgun: 0,
                machinegun: 0,
                sniper: 0,
                bazooka: 0,
                minigun: 0,
            },
            score: 0,
            hits: 0,
            wallsDestroyed: 0,
            specialHits: 0,
            greenHits: 0,
            blueHits: 0,
            violetHits: 0,
            pestilenceDamageReceived: 0,
            splashDamageReceived: 0,
            tentacleDamageReceived: 0,
            tentaclesDestroyed: 0,
            rifleShots: 0,
            shotgunShots: 0,
            machinegunShots: 0,
            minigunShots: 0,
            playerLives: 99,
            turboCurrent: 12.0,
            currentWeaponId: 0,
            blackTurboActive: false,
            bluePlayerActive: false,
        };
    }

    window.TRIANGUL0_GAME = {
        startWithProfile,
        returnToTitle,
        initGame,
        setPaused,
        togglePause,
        getSavePayload,
        getCoopRespawnPayload,
        requestFullscreen: requestGameplayFullscreen,
        unlockAudio: unlockAudioContext,
        isPlaying: () => Boolean(gameState.gameStarted && gameState.gameActive),
        isPaused: () => Boolean(gameState.isPaused)
    };

    if (startButton) {
        const handleStartClick = () => {
            requestGameplayFullscreen();
            if (window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.handleStartRequest) {
                window.TRIANGUL0_PERSISTENCE.handleStartRequest();
                return;
            }
            startWithProfile(null);
        };
        startButton.addEventListener('click', handleStartClick);
        startButton.addEventListener('touchend', (e) => { e.preventDefault(); handleStartClick(); }, { passive: false });
    }
    
    if (restartButton) {
        restartButton.addEventListener('click', () => {
            console.log("Reiniciando juego desde botón...");
            requestGameplayFullscreen();
            loadGameSounds();
            if (gameOverScreen) gameOverScreen.style.display = 'none';
            const topHud = document.getElementById('top-hud');
            if (topHud) topHud.style.display = 'flex';
            const savedProfile = window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.getActiveWorldForRespawn
                ? window.TRIANGUL0_PERSISTENCE.getActiveWorldForRespawn()
                : null;
            initGame(savedProfile);
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.play('spawn_start', 0.6, 1.0);
            }
        });
    }
    
    if (instructionsToggle) {
        instructionsToggle.addEventListener('click', toggleInstructions);
    }
    
    function runInitialHudSync() {
        if (typeof updateScoreDisplay === 'function') updateScoreDisplay();
        if (typeof updateHealthBar === 'function') updateHealthBar();
        if (typeof updateTurboBar === 'function') updateTurboBar();
    }
    runInitialHudSync();
    if (typeof updateScoreDisplay !== 'function' || typeof updateHealthBar !== 'function' || typeof updateTurboBar !== 'function') {
        window.addEventListener('load', runInitialHudSync, { once: true });
    }
    
    // ========== RESPONSIVE: zoom IN to cover full screen ==========
    let cachedGameContainerRect = null;
    let cachedViewportScale = 1;

    function handleResize() {
        // Scale to cover entire screen (overflow on all 4 sides)
        const scale = Math.max(window.innerWidth, window.innerHeight) / 600 * 1.15;
        cachedViewportScale = scale;
        if (gameWrapper) {
            gameWrapper.style.transform = `scale(${scale})`;
            gameWrapper.style.transformOrigin = 'center center';
        }
        if (gameContainer) {
            cachedGameContainerRect = gameContainer.getBoundingClientRect();
        }
        _pausedFrameRendered = false;
        if (gameState.gameStarted && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
            CANVAS_RENDER.render(0);
        }
    }
    window.addEventListener('resize', handleResize);
    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            clearActiveInputs();
        }
        handleResize();
        requestAnimationFrame(() => {
            handleResize();
            if (gameState.gameStarted && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                CANVAS_RENDER.resize();
                CANVAS_RENDER.render(0);
            }
        });
    });
    handleResize();

    document.body.dataset.state = 'title';
    
    // Iniciar el bucle del juego
    gameLoop();
    
    // Mover game-over-screen al body para sacarlo del wrapper escalado
    // (position:fixed se rompe dentro de un ancestro con transform:scale)
    // y para que initGame() (worldContainer.innerHTML='') no lo borre.
    if (gameOverScreen) {
        gameOverScreen.style.position = 'fixed';
        gameOverScreen.style.zIndex = '1000';
        document.body.appendChild(gameOverScreen);
    }