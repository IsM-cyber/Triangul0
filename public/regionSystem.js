// ========== SISTEMA DE REGIONES INFINITAS ==========
const regionState = {
    loadedRegions: new Map(),
    regionScales: new Map(), // T8: Guardar la escala original de cada región
    lastUpdate: 0
};
if (typeof window !== 'undefined') {
    window.regionState = regionState;
}

function resetAllRegions() {
    console.log("Reseteando todas las regiones para Entropía Inversa...");
    for (const [regionKey, regionData] of regionState.loadedRegions) {
        unloadRegion(regionData.x, regionData.y);
    }
    regionState.loadedRegions.clear();
    gameState.exploredRegions.clear();
    // Limpiar el grid de obstáculos también para evitar colisiones fantasmas
    obstacleGrid.clear();
}

function getRegionKey(x, y) {
    return `${x},${y}`;
}

function getRegionFromWorldCoords(worldX, worldY) {
    return {
        x: Math.floor(worldX / REGION_WIDTH),
        y: Math.floor(worldY / REGION_HEIGHT)
    };
}

function isRegionLoaded(regionX, regionY) {
    return regionState.loadedRegions.has(getRegionKey(regionX, regionY));
}

function loadRegion(regionX, regionY) {
    const regionKey = getRegionKey(regionX, regionY);
    
    if (regionState.loadedRegions.has(regionKey)) {
        return;
    }
    
    regionState.loadedRegions.set(regionKey, {
        x: regionX,
        y: regionY,
        loadedAt: Date.now()
    });
    
    const playerRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
    if (regionX === playerRegion.x && regionY === playerRegion.y) {
        gameState.exploredRegions.add(regionKey);
    }
    
    createRegionContent(regionX, regionY);

    if (
        regionX === 1 &&
        regionY === 1 &&
        typeof gameState !== 'undefined' &&
        gameState &&
        gameState.homeBase &&
        typeof HOME_BASE_LOGIC !== 'undefined' &&
        typeof HOME_BASE_LOGIC.ensureSafeHomeBaseInRegion11 === 'function'
    ) {
        const safeBase = HOME_BASE_LOGIC.ensureSafeHomeBaseInRegion11(
            gameState.homeBase,
            gameState.obstacles,
            REGION_WIDTH,
            REGION_HEIGHT
        );
        gameState.homeBase.x = safeBase.x;
        gameState.homeBase.y = safeBase.y;
    }

    if (typeof ensureActiveExitTriangleAccessible === 'function') {
        ensureActiveExitTriangleAccessible();
    }
}

function getScaleFactorForRegion(regionX, regionY) {
    const regionKey = getRegionKey(regionX, regionY);
    
    // T8: Si la región ya tiene una escala asignada (porque ya se visitó), mantenerla.
    // Esto garantiza que el territorio explorado no cambie con inversiones posteriores de entropía.
    if (regionState.regionScales.has(regionKey)) {
        return regionState.regionScales.get(regionKey);
    }

    let scale;
    if (
        typeof SHIP_EFFECTS_LOGIC !== 'undefined' &&
        SHIP_EFFECTS_LOGIC &&
        typeof SHIP_EFFECTS_LOGIC.computeRegionScaleFactor === 'function'
    ) {
        scale = SHIP_EFFECTS_LOGIC.computeRegionScaleFactor(regionX, regionY, {
            regionSize: REGION_WIDTH,
            decompressionMode: Boolean(gameState.decompressionMode),
            decompressionOrigin: gameState.decompressionOrigin || null,
            contractionOrigin: gameState.contractionOrigin || null,
            contractionBaseScale: gameState.contractionBaseScale,
            contractionRadiusOffset: gameState.contractionRadiusOffset,
        });
    } else if (gameState.decompressionMode && gameState.decompressionOrigin) {
        // Lógica de Entropía Inversa (Descompresión Procedural Tenue)
        const originRegion = getRegionFromWorldCoords(gameState.decompressionOrigin.x, gameState.decompressionOrigin.y);
        const distOriginFromCenter = Math.abs(originRegion.x) + Math.abs(originRegion.y);
        const originBaseScale = 1.0 + (distOriginFromCenter * 0.5);
        const distanceToOrigin = Math.abs(regionX - originRegion.x) + Math.abs(regionY - originRegion.y);
        scale = Math.max(0.4, originBaseScale / (1.0 + (distanceToOrigin * 0.05)));
    } else {
        // Lógica normal de compresión (Entropía Estándar)
        const distanceFromOrigin = Math.abs(regionX) + Math.abs(regionY);
        scale = 1.0 + (distanceFromOrigin * 0.5);
    }
    
    // Sellar la escala para esta región para siempre
    regionState.regionScales.set(regionKey, scale);
    return scale;
}

function createRegionContent(regionX, regionY) {
    const scaleFactor = getScaleFactorForRegion(regionX, regionY);
    
    if (gameState.centralRegionTemplate.obstacles.length === 0) {
        createCentralRegionTemplate();
    }
    
    const regionColor = COLOR_SYSTEM.getFloorColorForState
        ? COLOR_SYSTEM.getFloorColorForState(gameState)
        : COLOR_SYSTEM.getColorForLevel(gameState.currentLevel);
    const regionColorString = COLOR_SYSTEM.rgbToString(regionColor);
    
    const regionBg = document.createElement('div');
    regionBg.className = 'region-bg';
    regionBg.style.cssText = `
        left:${regionX * REGION_WIDTH}px;
        top:${regionY * REGION_HEIGHT}px;
        width:${REGION_WIDTH}px;
        height:${REGION_HEIGHT}px;
        background-color:${regionColorString};
        transition:background-color ${COLOR_SYSTEM.TRANSITION_SPEED}s ease;
    `;
    worldContainer.appendChild(regionBg);
    
    gameState.regionBackgrounds.push({
        element: regionBg,
        regionX: regionX,
        regionY: regionY
    });
    
    gameState.centralRegionTemplate.obstacles.forEach(obstacleTemplate => {
        if (obstacleTemplate.isSlow) {
            createScaledObstacleFromTemplate(obstacleTemplate, regionX, regionY, scaleFactor);
        }
    });
    
    gameState.centralRegionTemplate.obstacles.forEach((obstacleTemplate, wallIndex) => {
        if (obstacleTemplate.isBrickWall) {
            createBrickWallFromDefinition(obstacleTemplate, regionX, regionY, scaleFactor, wallIndex);
        }
    });
    
    gameState.centralRegionTemplate.obstacles.forEach(obstacleTemplate => {
        if (obstacleTemplate.isBlack) {
            createScaledObstacleFromTemplate(obstacleTemplate, regionX, regionY, scaleFactor);
        }
    });
    
    const enemyCount = Math.floor(Math.random() * 8) + 4;
    for (let i = 0; i < enemyCount; i++) {
        createEnemyInRegion('orange', regionX, regionY);
    }
    
    if (Math.random() < 0.3) {
        createEnemyInRegion('fuchsia', regionX, regionY);
    }
    
    const distanceFromCenter = Math.abs(regionX) + Math.abs(regionY);
    if (distanceFromCenter >= 2 && Math.random() < 0.1) {
        createEnemyInRegion('green', regionX, regionY);
    }

    if (
        typeof VIOLET_BEAST_LOGIC !== 'undefined' &&
        VIOLET_BEAST_LOGIC.shouldSpawnVioletBeast(regionX, regionY, gameState) &&
        !(gameState.enemies || []).some(
            e => e && e.type === 'violet' && !e.deadClass &&
                Math.floor(e.x / REGION_WIDTH) === regionX &&
                Math.floor(e.y / REGION_HEIGHT) === regionY
        ) &&
        Math.random() < 0.45
    ) {
        if (typeof createVioletEnemyInRegion === 'function') {
            createVioletEnemyInRegion(regionX, regionY);
        } else {
            createEnemyInRegion('violet', regionX, regionY);
        }
    }
    
    createRegionVisuals(regionX, regionY);
}

function createBrickWallFromDefinition(wallDef, regionX, regionY, scaleFactor, wallIndex = 0) {
    const bricks = BRICK_SYSTEM.createBricksFromWall(wallDef, regionX, regionY, scaleFactor);
    
    bricks.forEach((brickData, brickIndex) => {
        const brickKey = `${regionX},${regionY}:${wallIndex}:${brickIndex}`;
        if (gameState.destroyedBricks instanceof Set && gameState.destroyedBricks.has(brickKey)) {
            if (
                !(gameState.restoredRubbleBricks instanceof Set) ||
                !gameState.restoredRubbleBricks.has(brickKey)
            ) {
                if (gameState.restoredRubbleBricks instanceof Set) {
                    gameState.restoredRubbleBricks.add(brickKey);
                }
                if (typeof BRICK_SYSTEM !== 'undefined' && BRICK_SYSTEM.createPersistentBrickRubble) {
                    BRICK_SYSTEM.createPersistentBrickRubble(
                        brickData.x,
                        brickData.y,
                        brickData.width,
                        brickData.height
                    );
                }
            }
            return;
        }

        const useCanvasBricks = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
        let brick = null;
        const left = brickData.x - brickData.width / 2;
        const top = brickData.y - brickData.height / 2;

        if (!useCanvasBricks) {
            brick = document.createElement('div');
            brick.className = 'obstacle brick';
            brick.classList.add(wallDef.orientation);
            brick.style.cssText = `width:${brickData.width}px;height:${brickData.height}px;left:${left}px;top:${top}px;z-index:${wallDef.wallType === 'principal' ? 6 : 5};background-color:${BRICK_SYSTEM.DAMAGE_COLORS[0]}`;
            brick.classList.add('damaged-1');
            worldContainer.appendChild(brick);
        }
        
        const brickObj = {
            element: brick,
            brickKey: brickKey,
            x: brickData.x,
            y: brickData.y,
            width: brickData.width,
            height: brickData.height,
            isBrick: true,
            isDestructible: true,
            health: brickData.health,
            isPrincipal: brickData.isPrincipal,
            orientation: brickData.orientation,
            left: left,
            top: top,
            right: left + brickData.width,
            bottom: top + brickData.height,
            regionX: regionX,
            regionY: regionY
        };
        
        gameState.obstacles.push(brickObj);
        obstacleGrid.addObstacle(brickObj);
    });
}

function createRegionVisuals(regionX, regionY) {
    // Bordes punteados de región removidos para mantener el suelo continuo sin rayas
    return;
}

function createEnemyInRegion(type, regionX, regionY) {
    let attempts = 0;
    const maxAttempts = 50;
    
    while (attempts < maxAttempts) {
        const worldX = regionX * REGION_WIDTH + Math.random() * (REGION_WIDTH - 40) + 20;
        const worldY = regionY * REGION_HEIGHT + Math.random() * (REGION_HEIGHT - 40) + 20;
        
        const distanceToPlayer = Math.sqrt((worldX - gameState.playerX)**2 + (worldY - gameState.playerY)**2);
        if (distanceToPlayer < 80) {
            attempts++;
            continue;
        }
        
        let positionValid = true;
        const enemyRadius = type === 'violet' ? 40 : (type === 'green' ? 80 : (type === 'blue' ? 45 : (type === 'fuchsia' ? 20 : 10)));
        
        for (let obstacle of gameState.obstacles) {
            if (obstacle.isBlack || obstacle.isDestructible) {
                if (worldX + enemyRadius >= obstacle.left && worldX - enemyRadius <= obstacle.right && 
                    worldY + enemyRadius >= obstacle.top && worldY - enemyRadius <= obstacle.bottom) {
                    positionValid = false;
                    break;
                }
            }
        }
        
        if (!positionValid) {
            attempts++;
            continue;
        }
        
        let tooCloseToOtherEnemy = false;
        for (let existingEnemy of gameState.enemies) {
            const dx = worldX - existingEnemy.x;
            const dy = worldY - existingEnemy.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < (enemyRadius + existingEnemy.radius + 15)) {
                tooCloseToOtherEnemy = true;
                break;
            }
        }
        
        if (tooCloseToOtherEnemy) {
            attempts++;
            continue;
        }
        
        const enemy = createEnemy(type, worldX, worldY);
        
        const playerRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
        if (regionX === playerRegion.x && regionY === playerRegion.y) {
            enemy.active = true;
        }
        
        return enemy;
    }
    
    const worldX = regionX * REGION_WIDTH + Math.random() * (REGION_WIDTH - 40) + 20;
    const worldY = regionY * REGION_HEIGHT + Math.random() * (REGION_HEIGHT - 40) + 20;
    const enemy = createEnemy(type, worldX, worldY);
    
    const playerRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
    if (regionX === playerRegion.x && regionY === playerRegion.y) {
        enemy.active = true;
    }
    
    return enemy;
}

function unloadRegion(regionX, regionY) {
    const regionKey = getRegionKey(regionX, regionY);
    const regionData = regionState.loadedRegions.get(regionKey);
    
    if (!regionData) return;
    
    gameState.enemies = gameState.enemies.filter(enemy => {
        const enemyRegion = getRegionFromWorldCoords(enemy.x, enemy.y);
        if (enemyRegion.x === regionX && enemyRegion.y === regionY) {
            if (enemy.type === 'green' || enemy.type === 'blue') {
                TENTACLE_SYSTEM.removeAllTentaclesForEnemy(enemy.id);
                if (enemy.type === 'green') {
                    gameState.greenEnemiesCount = Math.max(0, (gameState.greenEnemiesCount || 0) - 1);
                } else {
                    gameState.blueEnemiesCount = Math.max(0, (gameState.blueEnemiesCount || 0) - 1);
                }
            } else if (enemy.type === 'violet') {
                if (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.releaseAbsorbedBeastsForViolet) {
                    VIOLET_BEAST_LOGIC.releaseAbsorbedBeastsForViolet(enemy.id, gameState.enemies, enemy.x, enemy.y, 2.5);
                }
                gameState.violetEnemiesCount = Math.max(0, (gameState.violetEnemiesCount || 0) - 1);
            }
            if (enemy.absorbedByVioletId) {
                enemy.absorbedByVioletId = null;
            }
            // Canvas guard: enemies rendered in canvas don't have DOM elements
            if (enemy.element && worldContainer.contains(enemy.element)) {
                enemy.element.remove();
            }
            return false;
        }
        return true;
    });
    
    gameState.obstacles = gameState.obstacles.filter(obstacle => {
        const obstacleRegion = getRegionFromWorldCoords(obstacle.x, obstacle.y);
        if (obstacleRegion.x === regionX && obstacleRegion.y === regionY) {
            if (typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.removeObstacle === 'function') {
                obstacleGrid.removeObstacle(obstacle);
            }
            // Canvas guard: some obstacles might not have DOM elements
            if (obstacle.element && worldContainer.contains(obstacle.element)) {
                obstacle.element.remove();
            }
            return false;
        }
        return true;
    });
    
    gameState.regionBackgrounds = gameState.regionBackgrounds.filter(bg => {
        if (bg.regionX === regionX && bg.regionY === regionY) {
            if (bg.element && worldContainer.contains(bg.element)) {
                bg.element.remove();
            }
            return false;
        }
        return true;
    });
    
    regionState.loadedRegions.delete(regionKey);
}

function unloadDistantRegions() {
    const currentRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
    
    for (const [regionKey, regionData] of regionState.loadedRegions) {
        const distanceX = Math.abs(regionData.x - currentRegion.x);
        const distanceY = Math.abs(regionData.y - currentRegion.y);
        
        if (distanceX > REGION_UNLOAD_DISTANCE || distanceY > REGION_UNLOAD_DISTANCE) {
            unloadRegion(regionData.x, regionData.y);
        }
    }
}

function updateDynamicLoading() {
    const now = Date.now();
    const currentRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
    const currentRegionKey = getRegionKey(currentRegion.x, currentRegion.y);
    const forceLoad = Boolean(gameState.blackTurboActive) || !regionState.loadedRegions.has(currentRegionKey);
    if (!forceLoad && now - regionState.lastUpdate < 100) return;
    regionState.lastUpdate = now;
    if (!gameState.exploredRegions.has(currentRegionKey)) {
        gameState.exploredRegions.add(currentRegionKey);
        if (typeof updateWorldColorBasedOnLevel === 'function') {
            updateWorldColorBasedOnLevel();
        }
        if (window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.onProgressChange) {
            window.TRIANGUL0_PERSISTENCE.onProgressChange();
        }
    }
    
    for (let y = currentRegion.y - LOAD_RADIUS; y <= currentRegion.y + LOAD_RADIUS; y++) {
        for (let x = currentRegion.x - LOAD_RADIUS; x <= currentRegion.x + LOAD_RADIUS; x++) {
            loadRegion(x, y);
        }
    }
    
    unloadDistantRegions();
    if (typeof ensureVioletEnemiesInFrontier === 'function') {
        ensureVioletEnemiesInFrontier();
    }
    updateEnemyActivity();
    
    if (gameState.levelUpdateCooldown <= 0) {
        updateWorldColorBasedOnLevel();
        gameState.levelUpdateCooldown = 10;
    } else {
        gameState.levelUpdateCooldown--;
    }
}

let _cachedActiveEnemies = [];
let _cachedActiveFrame = -1;
let _cachedActiveEnemyCount = -1;

function updateEnemyActivity() {
    const playerRegionX = Math.floor(gameState.playerX / REGION_WIDTH);
    const playerRegionY = Math.floor(gameState.playerY / REGION_HEIGHT);
    
    for (let i = 0; i < gameState.enemies.length; i++) {
        const enemy = gameState.enemies[i];
        const enemyRegionX = Math.floor(enemy.x / REGION_WIDTH);
        const enemyRegionY = Math.floor(enemy.y / REGION_HEIGHT);
        
        const shouldBeActive = Math.abs(enemyRegionX - playerRegionX) <= 1 && 
                              Math.abs(enemyRegionY - playerRegionY) <= 1;
        
        enemy.active = shouldBeActive;
        
        if (enemy.element) {
            enemy.element.style.display = shouldBeActive ? 'block' : 'none';
        }
    }
    _cachedActiveFrame = -1;
}

function getActiveEnemies() {
    const frameId = window._triangul0FrameId || 0;
    const len = gameState.enemies.length;
    if (frameId > 0 && _cachedActiveFrame === frameId && _cachedActiveEnemyCount === len) {
        return _cachedActiveEnemies;
    }
    _cachedActiveEnemies.length = 0;
    for (let i = 0; i < len; i++) {
        const e = gameState.enemies[i];
        if (e.active) _cachedActiveEnemies.push(e);
    }
    _cachedActiveFrame = frameId;
    _cachedActiveEnemyCount = len;
    return _cachedActiveEnemies;
}