// ========== FUNCIONES DEL JUEGO ==========

function calculateDirectionalSpeed(moveAngle, lookAngle) {
    let angleDiff = Math.abs(moveAngle - lookAngle);
    
    if (angleDiff > Math.PI) {
        angleDiff = (2 * Math.PI) - angleDiff;
    }
    
    let angleDeg = angleDiff * (180 / Math.PI);
    let baseSpeed = gameState.playerSpeed;
    let speedMultiplier;
    
    if (angleDeg <= 45) {
        speedMultiplier = 1.5 - (angleDeg / 45) * 0.5;
    } else if (angleDeg <= 135) {
        const t = (angleDeg - 45) / 90;
        speedMultiplier = 1.0 - t * 0.5;
    } else {
        const t = (angleDeg - 135) / 45;
        speedMultiplier = 0.5 + t * 0.25;
    }
    
    return baseSpeed * speedMultiplier;
}

// Match the compact 16px player silhouette instead of adding a broad
// invisible hitbox. The swept solver still prevents tunneling.
const PLAYER_COLLISION_RADIUS = 8;

function isSolidObstacle(obstacle) {
    return Boolean(obstacle && (obstacle.isBlack || obstacle.isDestructible));
}

const _sweptRawScratch = [];
const _sweptSeenScratch = new Set();
const _sweptCandidatesScratch = [];

function getSweptObstacles(prevX, prevY, x, y, radius) {
    // The broad-phase must cover the whole segment. Querying only the final
    // position lets a fast entity skip a wall between two frames.
    const midpointX = (prevX + x) / 2;
    const midpointY = (prevY + y) / 2;
    const halfDistance = Math.hypot(x - prevX, y - prevY) / 2;
    const queryRadius = halfDistance + radius + 1;
    const nearby = obstacleGrid.getNearbyObstacles(midpointX, midpointY, queryRadius, _sweptRawScratch);
    _sweptSeenScratch.clear();
    _sweptCandidatesScratch.length = 0;

    for (let i = 0; i < nearby.length; i++) {
        const obstacle = nearby[i];
        if (!obstacle || _sweptSeenScratch.has(obstacle) || !isSolidObstacle(obstacle)) continue;
        _sweptSeenScratch.add(obstacle);
        _sweptCandidatesScratch.push(obstacle);
    }

    return _sweptCandidatesScratch;
}

function sweepEntityAgainstObstacles(prevX, prevY, x, y, radius) {
    const collisionSystem = window.CollisionSystem;
    if (!collisionSystem || typeof collisionSystem.sweepCircleAgainstObstacles !== 'function') {
        return { x, y, collision: false, obstacle: null };
    }

    return collisionSystem.sweepCircleAgainstObstacles(
        prevX,
        prevY,
        x,
        y,
        radius,
        getSweptObstacles(prevX, prevY, x, y, radius)
    );
}

function checkPlayerCollisionAtPosition(x, y, prevX = gameState.playerX, prevY = gameState.playerY) {
    const result = sweepEntityAgainstObstacles(
        prevX,
        prevY,
        x,
        y,
        PLAYER_COLLISION_RADIUS
    );

    if (!result.collision) return { collided: false };

    const hitX = Number.isFinite(result.hitX) ? result.hitX : result.x;
    const hitY = Number.isFinite(result.hitY) ? result.hitY : result.y;
    const dx = hitX - result.x;
    const dy = hitY - result.y;
    const distance = Math.hypot(dx, dy);

    return {
        collided: true,
        obstacle: result.obstacle,
        distance,
        dx,
        dy,
        safeX: result.x,
        safeY: result.y,
    };
}

function updateHealthBar(pulse = true) {
    if (!healthBar) return;
    const rawPercent = (gameState.playerLives / MAX_LIVES) * 100;
    const healthPercent = Math.max(0, Math.min(100, Math.round(rawPercent * 100) / 100));
    healthBar.style.width = `${healthPercent}%`;
    if (pulse) {
        healthBar.style.transform = 'scale(1.05)';
    }
    
    // SONIDO: Vida baja
    if (healthPercent < 25 && gameState.playerLives > 0) {
        if (!gameState.lowHealthSoundActive) {
            gameState.lowHealthSoundActive = true;
            if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('low_health_warn', 0.4, 1.0, true, false); // Loop=true
        }
    } else {
        if (gameState.lowHealthSoundActive) {
            if (window.SOUND_SYSTEM) SOUND_SYSTEM.stop('low_health_warn');
            gameState.lowHealthSoundActive = false;
        }
    }
    
    if (pulse) {
        setTimeout(() => {
            if (healthBar) healthBar.style.transform = 'scale(1)';
        }, 200);
    }
}

function getAllActiveHomeBases() {
    if (!gameState) return [];
    if (typeof HOME_BASE_LOGIC !== 'undefined' && typeof HOME_BASE_LOGIC.getAllHomeBases === 'function') {
        return HOME_BASE_LOGIC.getAllHomeBases(gameState.homeBase, gameState.homeBases);
    }
    const list = [];
    if (gameState.homeBase && Number.isFinite(gameState.homeBase.x) && Number.isFinite(gameState.homeBase.y)) {
        list.push(gameState.homeBase);
    }
    if (Array.isArray(gameState.homeBases)) {
        for (let i = 0; i < gameState.homeBases.length; i++) {
            const b = gameState.homeBases[i];
            if (b && b !== gameState.homeBase && Number.isFinite(b.x) && Number.isFinite(b.y)) {
                list.push(b);
            }
        }
    }
    return list;
}

function updateHomeBase(deltaTime) {
    const bases = getAllActiveHomeBases();
    if (bases.length === 0 || !gameState.gameActive || gameState.playerLives <= 0) {
        let anySoundActive = false;
        for (let i = 0; i < bases.length; i++) {
            bases[i].recharging = false;
            if (bases[i].soundActive) {
                anySoundActive = true;
                bases[i].soundActive = false;
            }
        }
        if (anySoundActive || (window.SOUND_SYSTEM && SOUND_SYSTEM.activeSounds && SOUND_SYSTEM.activeSounds['energy_recharge'])) {
            if (window.SOUND_SYSTEM) SOUND_SYSTEM.stop('energy_recharge');
        }
        return;
    }

    let result;
    if (typeof HOME_BASE_LOGIC !== 'undefined' && typeof HOME_BASE_LOGIC.stepMultiHomeBaseRecharge === 'function') {
        result = HOME_BASE_LOGIC.stepMultiHomeBaseRecharge(
            gameState.playerX,
            gameState.playerY,
            gameState.playerLives,
            MAX_LIVES,
            bases,
            deltaTime
        );
    } else if (typeof HOME_BASE_LOGIC !== 'undefined' && typeof HOME_BASE_LOGIC.stepHomeBaseRecharge === 'function') {
        let matched = null;
        for (let i = 0; i < bases.length; i++) {
            const dx = gameState.playerX - bases[i].x;
            const dy = gameState.playerY - bases[i].y;
            const r = bases[i].radius || 9;
            if (dx * dx + dy * dy <= r * r) {
                matched = bases[i];
                break;
            }
        }
        const single = matched
            ? HOME_BASE_LOGIC.stepHomeBaseRecharge(gameState.playerX, gameState.playerY, gameState.playerLives, MAX_LIVES, matched, deltaTime)
            : { lives: gameState.playerLives, recharging: false, onBase: false, full: gameState.playerLives >= MAX_LIVES };
        result = { ...single, activeBase: matched };
    } else {
        let matched = null;
        for (let i = 0; i < bases.length; i++) {
            const dx = gameState.playerX - bases[i].x;
            const dy = gameState.playerY - bases[i].y;
            const radius = bases[i].radius || 9;
            if (dx * dx + dy * dy <= radius * radius) {
                matched = bases[i];
                break;
            }
        }
        if (matched && gameState.playerLives < MAX_LIVES) {
            const dt = Math.min(0.25, Math.max(0, deltaTime || 0.016));
            const fallbackRate = (0.0065 * 1000) / (2 * Math.PI);
            const nextLives = Math.min(MAX_LIVES, gameState.playerLives + fallbackRate * dt);
            result = { lives: nextLives, recharging: nextLives > gameState.playerLives, onBase: true, full: nextLives >= MAX_LIVES, activeBase: matched };
        } else {
            result = { lives: gameState.playerLives, recharging: false, onBase: Boolean(matched), full: gameState.playerLives >= MAX_LIVES, activeBase: matched };
        }
    }

    const activeBase = result.recharging ? (result.activeBase || bases[0]) : null;
    for (let i = 0; i < bases.length; i++) {
        bases[i].recharging = Boolean(activeBase && bases[i] === activeBase);
    }

    if (result.recharging && activeBase) {
        gameState.playerLives = result.lives;
        updateHealthBar(false);

        if (window.SOUND_SYSTEM) {
            const isPlaying = Boolean(SOUND_SYSTEM.activeSounds && SOUND_SYSTEM.activeSounds['energy_recharge']);
            if (!isPlaying) {
                const rechargeVol = (typeof HOME_BASE_LOGIC !== 'undefined' && HOME_BASE_LOGIC.HOME_BASE_SPEC && Number.isFinite(HOME_BASE_LOGIC.HOME_BASE_SPEC.rechargeAudioVolume))
                    ? HOME_BASE_LOGIC.HOME_BASE_SPEC.rechargeAudioVolume
                    : 1.15;
                const handle = SOUND_SYSTEM.play('energy_recharge', rechargeVol, 1.0, true, true);
                activeBase.soundActive = Boolean(handle);
            } else {
                activeBase.soundActive = true;
            }
        }

        const now = Date.now();
        if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER &&
            now - (activeBase.lastSparkAt || 0) >= 60) {
            activeBase.lastSparkAt = now;
            const redShades = ['#ff1e38', '#ff3b5c', '#ff5270'];
            const verts = (typeof HOME_BASE_LOGIC !== 'undefined' && HOME_BASE_LOGIC.getHomeBaseVertices)
                ? HOME_BASE_LOGIC.getHomeBaseVertices(activeBase.x, activeBase.y)
                : null;
            const vertList = verts ? [verts.top, verts.right, verts.left] : null;

            for (let p = 0; p < 3; p++) {
                const fromVertex = vertList && p === 0;
                const origin = fromVertex
                    ? vertList[Math.floor(Math.random() * vertList.length)]
                    : null;
                const ang = Math.random() * Math.PI * 2;
                const dist = 5 + Math.random() * 14;
                CANVAS_RENDER.spawnParticle({
                    x: origin ? origin.x + (Math.random() - 0.5) * 3 : activeBase.x + Math.cos(ang) * dist,
                    y: origin ? origin.y + (Math.random() - 0.5) * 3 : activeBase.y + Math.sin(ang) * dist,
                    vx: Math.cos(ang) * (10 + Math.random() * 14),
                    vy: Math.sin(ang) * (10 + Math.random() * 14) - (10 + Math.random() * 10),
                    life: 0.45 + Math.random() * 0.25,
                    size: 1.5 + Math.random() * 1.1,
                    color: redShades[Math.floor(Math.random() * redShades.length)],
                    shape: 'circle',
                    alphaDecay: 0.92,
                });
            }
        }
    } else {
        let hadSound = false;
        for (let i = 0; i < bases.length; i++) {
            if (bases[i].soundActive) {
                hadSound = true;
                bases[i].soundActive = false;
            }
        }
        if (hadSound || (window.SOUND_SYSTEM && SOUND_SYSTEM.activeSounds && SOUND_SYSTEM.activeSounds['energy_recharge'])) {
            if (window.SOUND_SYSTEM) SOUND_SYSTEM.stop('energy_recharge');
        }
    }
}

function getWeaponTemplateForTurret(weaponId) {
    if (typeof WEAPON_SYSTEM === 'undefined' || !WEAPON_SYSTEM) return null;
    if (weaponId === 1) return WEAPON_SYSTEM.RIFLE;
    if (weaponId === 2) return WEAPON_SYSTEM.SHOTGUN;
    if (weaponId === 3) return WEAPON_SYSTEM.MACHINEGUN;
    if (weaponId === 4) return WEAPON_SYSTEM.SNIPER;
    if (weaponId === 5) return WEAPON_SYSTEM.BAZOOKA;
    if (weaponId === 6) return WEAPON_SYSTEM.MINIGUN;
    return null;
}

function fireBaseTurretWeapon(base, mount, turret, weaponSpec, target, nowMs) {
    if (!base || !mount || !turret || !weaponSpec || !target) return false;
    const tipDist = (typeof BASE_DEFENSE_LOGIC !== 'undefined' && BASE_DEFENSE_LOGIC.BASE_DEFENSE_SPEC)
        ? BASE_DEFENSE_LOGIC.BASE_DEFENSE_SPEC.barrelTipPx
        : 6.2;
    const aimAngle = target.angle;
    const tipX = mount.x + Math.cos(aimAngle) * tipDist;
    const tipY = mount.y + Math.sin(aimAngle) * tipDist;

    turret.recoil = 1.0;
    turret.flash = 1.0;
    turret.lastWeaponFired = weaponSpec.id;
    turret.targetX = target.x;
    turret.targetY = target.y;

    const distToPlayer = Math.hypot((gameState.playerX || 0) - mount.x, (gameState.playerY || 0) - mount.y);
    const audioVol = distToPlayer < 560 ? Math.max(0.06, 0.24 * (1 - distToPlayer / 560)) : 0;

    const inCoopTurret = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isInRoom && window.MULTIPLAYER_CLIENT.isInRoom());
    const isCoopHostTurret = Boolean(inCoopTurret && window.MULTIPLAYER_CLIENT.isHost && window.MULTIPLAYER_CLIENT.isHost());

    if (weaponSpec.id === 0) {
        // Weapon 0: Contact electric arc (autonomous, zero player ammo)
        const arcLen = Math.min(weaponSpec.range, Math.max(8, target.dist - tipDist * 0.4));
        const endX = tipX + Math.cos(aimAngle) * arcLen;
        const endY = tipY + Math.sin(aimAngle) * arcLen;
        if (typeof RAYO !== 'undefined' && window.CANVAS_RENDER && typeof CANVAS_RENDER.spawnParticle === 'function') {
            const bolt = RAYO.crearBolt(tipX, tipY, endX, endY, { VIDA: 0.16, ESPESOR: 0.55 });
            CANVAS_RENDER.spawnParticle(bolt);
            if (typeof RAYO.crearChispas === 'function') {
                const chispas = RAYO.crearChispas(endX, endY, Math.cos(aimAngle), Math.sin(aimAngle), 4, { VIDA: 0.15 });
                for (let c = 0; c < chispas.length; c++) CANVAS_RENDER.spawnParticle(chispas[c]);
            }
        }
        if (isCoopHostTurret && typeof window.MULTIPLAYER_CLIENT.sendMuzzleFx === 'function') {
            window.MULTIPLAYER_CLIENT.sendMuzzleFx({
                fromBaseDefense: true,
                weaponType: weaponSpec.key || 'contact',
                x: mount.x,
                y: mount.y,
                muzzleX: tipX,
                muzzleY: tipY,
                angle: aimAngle,
                speed: 0,
                maxDistance: weaponSpec.range || 75,
                color: '#00ffcc',
                visualEndX: endX,
                visualEndY: endY,
            });
        }
        if (target.kind === 'enemy' && target.ref && !target.ref.deadClass) {
            const died = handleEnemyHit(target.ref, weaponSpec.damage, aimAngle, {
                fromBaseDefense: true,
                triggerSpecialEvent: false
            });
            if (died) {
                const idx = gameState.enemies.indexOf(target.ref);
                if (idx >= 0) {
                    gameState.enemies.splice(idx, 1);
                    gameState.currentEnemyCount = Math.max(0, gameState.currentEnemyCount - 1);
                }
            }
        } else if (target.kind === 'worm' && target.ref && !target.ref.forcedRetreatAt && typeof DUNE_WORM_LOGIC !== 'undefined') {
            const worm = target.ref;
            worm.hitsTaken = (worm.hitsTaken || 0) + weaponSpec.damage;
            if (window.CANVAS_RENDER && typeof CANVAS_RENDER.spawnParticle === 'function') {
                for (let k = 0; k < 3; k++) {
                    const ang = Math.random() * Math.PI * 2;
                    CANVAS_RENDER.spawnParticle({
                        x: target.x,
                        y: target.y,
                        vx: Math.cos(ang) * (40 + Math.random() * 55),
                        vy: Math.sin(ang) * (40 + Math.random() * 55),
                        life: 0.2 + Math.random() * 0.12,
                        size: 2.0,
                        color: k % 2 === 0 ? '#7af7e4' : '#e6d8be',
                        drag: 0.86,
                        shape: 'droplet',
                    });
                }
            }
            if (worm.hitsTaken >= DUNE_WORM_LOGIC.DUNE_WORM_SPEC.retreatHitsThreshold) {
                const chain = DUNE_WORM_LOGIC.computeWormSegmentChain(worm, nowMs);
                worm.forcedRetreatAt = nowMs;
                worm.forcedRetreatEmergence = chain.state.emergence;
                gameState.score += DUNE_WORM_LOGIC.DUNE_WORM_SPEC.retreatScoreBonus;
                if (typeof updateScoreDisplay === 'function') updateScoreDisplay();
            }
        }
        if (audioVol > 0 && window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('shot_contact', audioVol * 0.8, 1.05 + Math.random() * 0.12);
        }
        return true;
    }

    const template = getWeaponTemplateForTurret(weaponSpec.id);
    if (!template || typeof WEAPON_SYSTEM.createProjectile !== 'function') return false;

    const turretWeapon = {
        ...template,
        damagePerShot: weaponSpec.damage,
        speed: weaponSpec.speed,
        maxDistance: weaponSpec.maxDistance,
        areaDamage: weaponSpec.areaDamage || template.areaDamage || 0,
        explosionRadius: weaponSpec.explosionRadius || template.explosionRadius || 0,
        penetrationLoss: weaponSpec.penetrationLoss || template.penetrationLoss || 0,
    };

    let firedAngles = null;
    let mainFiredAngle = aimAngle;
    if (weaponSpec.id === 2) {
        // Shotgun fan (8 pellets)
        const count = weaponSpec.projectileCount || 8;
        const spread = weaponSpec.spreadAngle || (35 * Math.PI) / 180;
        const startAng = aimAngle - spread * 0.5;
        const step = count > 1 ? spread / (count - 1) : 0;
        firedAngles = [];
        for (let p = 0; p < count; p++) {
            const ang = startAng + step * p + (Math.random() - 0.5) * (spread / 8);
            firedAngles.push(ang);
            const proj = WEAPON_SYSTEM.createProjectile(tipX, tipY, ang, turretWeapon, p);
            if (proj) {
                proj.fromBaseDefense = true;
                gameState.projectiles.push(proj);
            }
        }
    } else {
        const jitter = weaponSpec.spreadAngle > 0 ? (Math.random() - 0.5) * weaponSpec.spreadAngle : 0;
        mainFiredAngle = aimAngle + jitter;
        const proj = WEAPON_SYSTEM.createProjectile(tipX, tipY, mainFiredAngle, turretWeapon, 0);
        if (proj) {
            proj.fromBaseDefense = true;
            gameState.projectiles.push(proj);
        }
    }

    if (isCoopHostTurret && typeof window.MULTIPLAYER_CLIENT.sendMuzzleFx === 'function') {
        window.MULTIPLAYER_CLIENT.sendMuzzleFx({
            fromBaseDefense: true,
            weaponType: weaponSpec.key || 'rifle',
            x: tipX,
            y: tipY,
            muzzleX: tipX,
            muzzleY: tipY,
            angle: mainFiredAngle,
            speed: turretWeapon.speed,
            maxDistance: turretWeapon.maxDistance,
            explosionRadius: turretWeapon.explosionRadius || 0,
            color: weaponSpec.muzzleColor || '#ffdd88',
            pellets: firedAngles || undefined,
        });
    }

    // Soft textured muzzle flash sparks (no solid primitive shapes)
    if (window.CANVAS_RENDER && typeof CANVAS_RENDER.spawnParticle === 'function') {
        const sparkCount = weaponSpec.id === 5 || weaponSpec.id === 4 ? 4 : 2;
        for (let s = 0; s < sparkCount; s++) {
            const sang = aimAngle + (Math.random() - 0.5) * 0.65;
            const sspd = 70 + Math.random() * 55;
            CANVAS_RENDER.spawnParticle({
                x: tipX,
                y: tipY,
                vx: Math.cos(sang) * sspd,
                vy: Math.sin(sang) * sspd,
                life: 0.08 + Math.random() * 0.05,
                size: 1.5 + Math.random() * 0.8,
                color: weaponSpec.muzzleColor || '#ffdd88',
                shape: 'shard',
                angle: sang,
                alphaDecay: 0.9,
            });
        }
    }

    if (audioVol > 0 && window.SOUND_SYSTEM) {
        const soundKey = weaponSpec.id === 6 ? 'shot_minigun'
            : (weaponSpec.id === 3 ? 'shot_machinegun' : `shot_${weaponSpec.key}`);
        if (weaponSpec.id !== 3 && weaponSpec.id !== 6) {
            SOUND_SYSTEM.play(soundKey, audioVol, 0.96 + Math.random() * 0.16);
        }
    }
    return true;
}

function pulseNearestBaseTurretVisual(x, y, angle, weaponId) {
    if (typeof BASE_DEFENSE_LOGIC === 'undefined' || !BASE_DEFENSE_LOGIC) return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const bases = getAllActiveHomeBases();
    if (!bases.length) return;
    let bestTurret = null;
    let bestDistSq = 36 * 36;
    for (let b = 0; b < bases.length; b++) {
        const base = bases[b];
        if (!base) continue;
        const mounts = BASE_DEFENSE_LOGIC.getTurretMountPositions(base.x, base.y);
        const turrets = BASE_DEFENSE_LOGIC.ensureBaseTurretState(base);
        for (let i = 0; i < mounts.length; i++) {
            const dx = mounts[i].x - x;
            const dy = mounts[i].y - y;
            const dSq = dx * dx + dy * dy;
            if (dSq < bestDistSq && turrets[i]) {
                bestDistSq = dSq;
                bestTurret = turrets[i];
            }
        }
    }
    if (!bestTurret) return;
    if (Number.isFinite(angle)) bestTurret.angle = angle;
    bestTurret.recoil = 1.0;
    bestTurret.flash = 1.0;
    if (Number.isFinite(weaponId)) bestTurret.lastWeaponFired = weaponId;
}

function updateBaseDefenses(deltaTime) {
    if (!gameState || !gameState.gameActive || !gameState.gameStarted || gameState.isPaused) return;
    if (typeof BASE_DEFENSE_LOGIC === 'undefined' || !BASE_DEFENSE_LOGIC) return;

    const bases = getAllActiveHomeBases();
    if (!bases.length) return;

    const dt = Number.isFinite(deltaTime) && deltaTime > 0 ? Math.min(0.1, deltaTime) : 0.016;
    const now = Date.now();
    const spec = BASE_DEFENSE_LOGIC.BASE_DEFENSE_SPEC;

    // Precompute active emerged Dune worm chains once per frame only if any base is armed
    let hasArmedBase = false;
    for (let b = 0; b < bases.length; b++) {
        if (bases[b] && Number(bases[b].defenseLevel || 0) > 0) {
            hasArmedBase = true;
            break;
        }
    }
    if (!hasArmedBase) return;

    const wormChainEntries = [];
    if (Array.isArray(gameState.duneWorms) && gameState.duneWorms.length > 0 && typeof DUNE_WORM_LOGIC !== 'undefined') {
        for (let w = 0; w < gameState.duneWorms.length; w++) {
            const worm = gameState.duneWorms[w];
            if (!worm || worm.forcedRetreatAt) continue;
            const chain = DUNE_WORM_LOGIC.computeWormSegmentChain(worm, now);
            if (chain && chain.state && chain.state.emergence >= 0.25 && chain.segments.length > 0) {
                wormChainEntries.push({ worm, state: chain.state, segments: chain.segments });
            }
        }
    }

    const inCoop = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isInRoom && window.MULTIPLAYER_CLIENT.isInRoom());
    const isCoopHost = Boolean(!inCoop || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isHost && window.MULTIPLAYER_CLIENT.isHost()));

    for (let b = 0; b < bases.length; b++) {
        const base = bases[b];
        if (!base) continue;
        const defenseLevel = BASE_DEFENSE_LOGIC.normalizeDefenseLevel(base.defenseLevel);
        if (defenseLevel <= 0) continue;

        const weapons = BASE_DEFENSE_LOGIC.getBaseDefenseWeapons(defenseLevel);
        if (!weapons.length) continue;

        const mounts = BASE_DEFENSE_LOGIC.getTurretMountPositions(base.x, base.y);
        const turrets = BASE_DEFENSE_LOGIC.ensureBaseTurretState(base);
        const maxRange = BASE_DEFENSE_LOGIC.getMaxWeaponRange(defenseLevel);

        for (let i = 0; i < mounts.length; i++) {
            const mount = mounts[i];
            const turret = turrets[i];
            if (!turret) continue;

            turret.recoil = Math.max(0, (turret.recoil || 0) - dt * spec.recoilDecayPerSec);
            turret.flash = Math.max(0, (turret.flash || 0) - dt * spec.flashDecayPerSec);
            turret.spinPhase = (turret.spinPhase || 0) + dt * 2.2;

            const target = BASE_DEFENSE_LOGIC.selectBestTarget(
                mount.x,
                mount.y,
                maxRange,
                gameState.enemies,
                wormChainEntries
            );

            if (!target) {
                turret.targetX = null;
                turret.targetY = null;
                turret.angle = BASE_DEFENSE_LOGIC.stepTurretAngle(
                    turret.angle,
                    mount.restAngle,
                    dt * spec.turnSpeedRadPerSec * 0.35
                );
                continue;
            }

            turret.targetX = target.x;
            turret.targetY = target.y;
            turret.angle = BASE_DEFENSE_LOGIC.stepTurretAngle(
                turret.angle,
                target.angle,
                dt * spec.turnSpeedRadPerSec
            );

            // In co-op rooms, only the host authorizes projectile hits from autonomous base turrets
            if (inCoop && !isCoopHost) continue;
            if (!BASE_DEFENSE_LOGIC.isAimAligned(turret.angle, target.angle, 0.42)) continue;

            if (!Array.isArray(turret.nextFireAt)) turret.nextFireAt = [];

            for (let wIdx = 0; wIdx < weapons.length; wIdx++) {
                const weaponId = weapons[wIdx];
                const weaponSpec = BASE_DEFENSE_LOGIC.TURRET_WEAPON_SPECS[weaponId];
                if (!weaponSpec) continue;
                if (target.edgeDist > weaponSpec.range) continue;

                const readyAt = turret.nextFireAt[wIdx] || 0;
                if (now < readyAt) continue;

                const staggerMs = Math.random() * Math.min(95, weaponSpec.cooldownMs * 0.14);
                turret.nextFireAt[wIdx] = now + weaponSpec.cooldownMs + staggerMs;
                fireBaseTurretWeapon(base, mount, turret, weaponSpec, target, now);
            }
        }
    }
}

function isPlayerProtectedByEnergyShield() {
    if (!gameState || typeof BASE_DEFENSE_LOGIC === 'undefined' || !BASE_DEFENSE_LOGIC) return false;
    if (!Array.isArray(gameState.baseEnergyShields) || gameState.baseEnergyShields.length === 0) return false;
    return BASE_DEFENSE_LOGIC.isPointProtectedByAnyShield(gameState.playerX, gameState.playerY, gameState.baseEnergyShields, 0);
}

function addEnergyShieldRipple(shield, hitX, hitY) {
    if (!shield || !Number.isFinite(hitX) || !Number.isFinite(hitY)) return;
    if (!Array.isArray(shield.ripples)) shield.ripples = [];
    if (shield.ripples.length >= 10) shield.ripples.shift();
    shield.ripples.push({
        x: hitX,
        y: hitY,
        elapsedMs: 0,
        durationMs: 420,
    });
}

function enforceEnergyShieldsOnEnemies(enemies) {
    if (!Array.isArray(enemies) || enemies.length === 0) return;
    if (!Array.isArray(gameState.baseEnergyShields) || gameState.baseEnergyShields.length === 0) return;
    if (typeof BASE_DEFENSE_LOGIC === 'undefined' || !BASE_DEFENSE_LOGIC) return;

    const shields = gameState.baseEnergyShields;
    for (let s = 0; s < shields.length; s++) {
        const shield = shields[s];
        if (!shield || shield.elapsedMs >= shield.durationMs) continue;
        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (!e || e.deadClass || e.active === false) continue;
            const er = BASE_DEFENSE_LOGIC.getEnemyTargetRadius(e);
            const res = BASE_DEFENSE_LOGIC.pushPointOutsideEnergyShield(e.x, e.y, shield, er);
            if (res.pushed) {
                e.x = res.x;
                e.y = res.y;
                if (Number.isFinite(e.vx)) {
                    const vn = e.vx * res.nx + (e.vy || 0) * res.ny;
                    if (vn < 0) {
                        e.vx -= res.nx * vn * 1.35;
                        e.vy = (e.vy || 0) - res.ny * vn * 1.35;
                    }
                }
                const nowMs = Date.now();
                if (!e._lastShieldRippleAt || nowMs - e._lastShieldRippleAt > 240) {
                    e._lastShieldRippleAt = nowMs;
                    addEnergyShieldRipple(shield, shield.x + res.nx * shield.radius, shield.y + res.ny * shield.radius);
                }
            }
        }
    }
}

function triggerBaseDeploymentShockwave(anchorX, anchorY, options = {}) {
    if (!gameState || typeof BASE_DEFENSE_LOGIC === 'undefined' || !BASE_DEFENSE_LOGIC) return null;
    const cx = Number.isFinite(anchorX) ? anchorX : gameState.playerX;
    const cy = Number.isFinite(anchorY) ? anchorY : gameState.playerY;
    const spec = BASE_DEFENSE_LOGIC.BASE_SHOCKWAVE_SPEC || { radius: 300, durationMs: 1150, lethalDamage: 9999, maxObstaclesPerTick: 5, maxEnemiesPerTick: 3 };
    const shieldSpec = BASE_DEFENSE_LOGIC.BASE_ENERGY_SHIELD_SPEC || { radius: 200, durationMs: 20000 };
    const radius = spec.radius || 300;
    const fromRemote = Boolean(options && options.fromRemote);
    const now = Date.now();

    // 1. Pre-collect destructible obstacles sorted by distance (NO heavy destruction in frame 0 -> zero freeze!)
    const rawCandidates = (typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.getNearbyObstacles === 'function')
        ? obstacleGrid.getNearbyObstacles(cx, cy, radius + 60)
        : (gameState.obstacles || []);
    const seenObs = new Set();
    const pendingObstacles = [];
    for (let i = 0; i < rawCandidates.length; i++) {
        const obs = rawCandidates[i];
        if (!obs || seenObs.has(obs)) continue;
        seenObs.add(obs);
        if (!BASE_DEFENSE_LOGIC.shouldShockwaveDestroyObstacle(obs)) continue;
        if (!BASE_DEFENSE_LOGIC.isRectInShockwave(obs, cx, cy, radius)) continue;
        const left = Number.isFinite(obs.left) ? obs.left : (obs.x - (obs.width || 0) * 0.5);
        const right = Number.isFinite(obs.right) ? obs.right : (obs.x + (obs.width || 0) * 0.5);
        const top = Number.isFinite(obs.top) ? obs.top : (obs.y - (obs.height || 0) * 0.5);
        const bottom = Number.isFinite(obs.bottom) ? obs.bottom : (obs.y + (obs.height || 0) * 0.5);
        const clX = Math.max(left, Math.min(cx, right));
        const clY = Math.max(top, Math.min(cy, bottom));
        pendingObstacles.push({
            obs,
            dist: Math.hypot(clX - cx, clY - cy),
        });
    }
    pendingObstacles.sort((a, b) => a.dist - b.dist);

    // 2. Pre-collect enemies inside blast radius sorted by distance (killed progressively as wave front reaches them!)
    const pendingEnemies = [];
    if (!fromRemote && Array.isArray(gameState.enemies) && gameState.enemies.length > 0) {
        for (let i = 0; i < gameState.enemies.length; i++) {
            const e = gameState.enemies[i];
            if (!e || e.deadClass || e.active === false) continue;
            const er = BASE_DEFENSE_LOGIC.getEnemyTargetRadius(e);
            if (BASE_DEFENSE_LOGIC.isPointInShockwave(e.x, e.y, cx, cy, radius, er)) {
                pendingEnemies.push({
                    enemy: e,
                    dist: Math.max(0, Math.hypot(e.x - cx, e.y - cy) - er),
                });
            }
        }
        pendingEnemies.sort((a, b) => a.dist - b.dist);
    }

    // 3. Register progressive shockwave state (elapsedMs advances via clamped dt so slow PCs always see it!)
    if (!Array.isArray(gameState.baseShockwaves)) {
        gameState.baseShockwaves = [];
    }
    const wave = BASE_DEFENSE_LOGIC.createBaseShockwaveState(cx, cy, radius, now);
    wave.pendingObstacles = pendingObstacles;
    wave.pendingEnemies = pendingEnemies;
    wave.fromRemote = fromRemote;
    gameState.baseShockwaves.push(wave);

    // 4. Activate immediate 200 px / 20 s protective energy shield around the new base
    if (!Array.isArray(gameState.baseEnergyShields)) {
        gameState.baseEnergyShields = [];
    }
    // Avoid duplicate stacked shield at the exact same anchor
    let existingShield = null;
    for (let s = 0; s < gameState.baseEnergyShields.length; s++) {
        const sh = gameState.baseEnergyShields[s];
        if (sh && ((sh.x - cx) ** 2 + (sh.y - cy) ** 2) < 144) {
            existingShield = sh;
            break;
        }
    }
    if (existingShield) {
        existingShield.elapsedMs = 0;
        existingShield.durationMs = shieldSpec.durationMs || 20000;
        existingShield.radius = shieldSpec.radius || 200;
    } else {
        gameState.baseEnergyShields.push(
            BASE_DEFENSE_LOGIC.createBaseEnergyShieldState(cx, cy, shieldSpec.radius || 200, shieldSpec.durationMs || 20000)
        );
    }

    // 5. Lightweight ignition flick (very cheap even on old hardware)
    if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER && typeof CANVAS_RENDER.spawnParticle === 'function') {
        const sparkColors = ['#e0f2fe', '#7dd3fc', '#bae6fd'];
        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
            const spd = 95 + Math.random() * 140;
            CANVAS_RENDER.spawnParticle({
                x: cx + Math.cos(ang) * 8,
                y: cy + Math.sin(ang) * 8,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0.25 + Math.random() * 0.18,
                size: 1.0 + Math.random() * 1.1,
                color: sparkColors[i % sparkColors.length],
                drag: 0.86,
                shape: 'droplet',
                alphaDecay: 0.92,
            });
        }
    }

    return {
        x: cx,
        y: cy,
        radius,
        queuedObstacles: pendingObstacles.length,
        queuedEnemies: pendingEnemies.length,
        shieldRadius: shieldSpec.radius || 200,
        shieldDurationMs: shieldSpec.durationMs || 20000,
    };
}

function updateBaseShockwavesAndShields(deltaTime) {
    if (!gameState || typeof BASE_DEFENSE_LOGIC === 'undefined' || !BASE_DEFENSE_LOGIC) return;
    // Clamp dt to 50ms so even a heavy frame hitch on an old PC NEVER skips the shockwave animation
    const dt = Number.isFinite(deltaTime) && deltaTime > 0 ? Math.min(0.05, deltaTime) : 0.016;
    const dtMs = dt * 1000;
    const spec = BASE_DEFENSE_LOGIC.BASE_SHOCKWAVE_SPEC || { radius: 300, durationMs: 1150, lethalDamage: 9999, maxObstaclesPerTick: 5, maxEnemiesPerTick: 3 };
    const lethalDamage = spec.lethalDamage || 9999;
    const maxObsPerTick = spec.maxObstaclesPerTick || 5;
    const maxEnemiesPerTick = spec.maxEnemiesPerTick || 3;
    const now = Date.now();

    // --- 1. Progressive shockwave sweep ---
    if (Array.isArray(gameState.baseShockwaves) && gameState.baseShockwaves.length > 0) {
        const waves = gameState.baseShockwaves;
        for (let w = waves.length - 1; w >= 0; w--) {
            const sw = waves[w];
            if (!sw || !Number.isFinite(sw.x) || !Number.isFinite(sw.y)) {
                waves.splice(w, 1);
                continue;
            }
            sw.elapsedMs = (Number.isFinite(sw.elapsedMs) ? sw.elapsedMs : 0) + dtMs;
            const prog = BASE_DEFENSE_LOGIC.getShockwaveProgress(sw);
            const curR = prog.curR;
            sw.currentRadius = curR;

            // Destroy destructible obstacles touched by the expanding front (capped per frame -> zero lag!)
            if (Array.isArray(sw.pendingObstacles) && sw.pendingObstacles.length > 0) {
                let destroyedThisTick = 0;
                while (
                    sw.pendingObstacles.length > 0 &&
                    sw.pendingObstacles[0].dist <= curR + 10 &&
                    destroyedThisTick < maxObsPerTick
                ) {
                    const entry = sw.pendingObstacles.shift();
                    if (entry && entry.obs && BASE_DEFENSE_LOGIC.shouldShockwaveDestroyObstacle(entry.obs)) {
                        tryDestroyObstacle(entry.obs, -1, true);
                        destroyedThisTick++;
                    }
                }
            }

            // Clear acid spits & pools touched by the expanding front (cheap)
            if (Array.isArray(gameState.acidSpits) && gameState.acidSpits.length > 0) {
                for (let i = gameState.acidSpits.length - 1; i >= 0; i--) {
                    const spit = gameState.acidSpits[i];
                    if (!spit) continue;
                    if (BASE_DEFENSE_LOGIC.isPointInShockwave(spit.x, spit.y, sw.x, sw.y, curR, spit.radius || 5)) {
                        if (spit.element && spit.element.parentNode) spit.element.remove();
                        gameState.acidSpits.splice(i, 1);
                    }
                }
            }
            if (Array.isArray(gameState.acidPools) && gameState.acidPools.length > 0) {
                for (let i = gameState.acidPools.length - 1; i >= 0; i--) {
                    const pool = gameState.acidPools[i];
                    if (!pool) continue;
                    if (BASE_DEFENSE_LOGIC.isPointInShockwave(pool.x, pool.y, sw.x, sw.y, curR, pool.radius || 22)) {
                        if (pool.element && pool.element.parentNode) pool.element.remove();
                        gameState.acidPools.splice(i, 1);
                    }
                }
            }

            // Kill queued enemies touched by the expanding front (capped per frame -> free farm with zero freeze!)
            if (!sw.fromRemote && Array.isArray(sw.pendingEnemies) && sw.pendingEnemies.length > 0) {
                let killedThisTick = 0;
                while (
                    sw.pendingEnemies.length > 0 &&
                    sw.pendingEnemies[0].dist <= curR + 8 &&
                    killedThisTick < maxEnemiesPerTick
                ) {
                    const entry = sw.pendingEnemies.shift();
                    const e = entry && entry.enemy;
                    if (!e || e.deadClass || e.active === false) continue;
                    const idxCheck = gameState.enemies.indexOf(e);
                    if (idxCheck < 0) continue;
                    const angle = Math.atan2(e.y - sw.y, e.x - sw.x);
                    const died = handleEnemyHit(e, lethalDamage, angle, {
                        fromShockwave: true,
                        triggerSpecialEvent: false
                    });
                    if (died) {
                        const idx = gameState.enemies.indexOf(e);
                        if (idx >= 0) {
                            gameState.enemies.splice(idx, 1);
                            gameState.currentEnemyCount = Math.max(0, gameState.currentEnemyCount - 1);
                        }
                    }
                    killedThisTick++;
                }
            }

            // Retreat emerged Dune worms touched by the advancing front
            if (!sw.fromRemote && Array.isArray(gameState.duneWorms) && gameState.duneWorms.length > 0 && typeof DUNE_WORM_LOGIC !== 'undefined') {
                let scoreAdded = false;
                for (let dw = 0; dw < gameState.duneWorms.length; dw++) {
                    const worm = gameState.duneWorms[dw];
                    if (!worm || worm.forcedRetreatAt) continue;
                    const chain = DUNE_WORM_LOGIC.computeWormSegmentChain(worm, now);
                    if (!chain || !chain.state || chain.state.emergence < 0.25 || !Array.isArray(chain.segments)) continue;
                    let hitSegment = false;
                    for (let s = 0; s < chain.segments.length; s++) {
                        const seg = chain.segments[s];
                        if (!seg) continue;
                        if (BASE_DEFENSE_LOGIC.isPointInShockwave(seg.x, seg.y, sw.x, sw.y, curR, seg.radius || 28)) {
                            hitSegment = true;
                            break;
                        }
                    }
                    if (hitSegment) {
                        worm.forcedRetreatAt = now;
                        worm.forcedRetreatEmergence = chain.state.emergence;
                        gameState.score += DUNE_WORM_LOGIC.DUNE_WORM_SPEC.retreatScoreBonus;
                        scoreAdded = true;
                    }
                }
                if (scoreAdded && typeof updateScoreDisplay === 'function') {
                    updateScoreDisplay();
                }
            }

            const obsDone = !Array.isArray(sw.pendingObstacles) || sw.pendingObstacles.length === 0;
            const enemiesDone = !Array.isArray(sw.pendingEnemies) || sw.pendingEnemies.length === 0;
            if (sw.elapsedMs >= sw.durationMs && obsDone && enemiesDone) {
                waves.splice(w, 1);
            }
        }
    }

    // --- 2. Active 200 px / 20 s energy shields ---
    if (Array.isArray(gameState.baseEnergyShields) && gameState.baseEnergyShields.length > 0) {
        const shields = gameState.baseEnergyShields;
        for (let i = shields.length - 1; i >= 0; i--) {
            const shield = shields[i];
            if (!shield || !Number.isFinite(shield.x) || !Number.isFinite(shield.y)) {
                shields.splice(i, 1);
                continue;
            }
            shield.elapsedMs = (Number.isFinite(shield.elapsedMs) ? shield.elapsedMs : 0) + dtMs;
            if (Array.isArray(shield.ripples)) {
                for (let r = shield.ripples.length - 1; r >= 0; r--) {
                    shield.ripples[r].elapsedMs += dtMs;
                    if (shield.ripples[r].elapsedMs >= shield.ripples[r].durationMs) {
                        shield.ripples.splice(r, 1);
                    }
                }
            }
            if (shield.elapsedMs >= shield.durationMs) {
                shields.splice(i, 1);
                continue;
            }
            // Continuously scrub any acid pool that somehow appeared inside the shield perimeter
            if (Array.isArray(gameState.acidPools) && gameState.acidPools.length > 0) {
                for (let p = gameState.acidPools.length - 1; p >= 0; p--) {
                    const pool = gameState.acidPools[p];
                    if (pool && BASE_DEFENSE_LOGIC.isPointInsideEnergyShield(pool.x, pool.y, shield, pool.radius || 22)) {
                        if (pool.element && pool.element.parentNode) pool.element.remove();
                        gameState.acidPools.splice(p, 1);
                    }
                }
            }
        }
    }
}

let _lastTurboPct = -1;
let _lastTurboBgTier = -1;

function updateTurboBar() {
    if (!turboBar) return;
    const turboPercent = Math.round(((gameState.turboCurrent / gameState.turboMax) * 100) * 10) / 10;
    if (turboPercent === _lastTurboPct) return;
    _lastTurboPct = turboPercent;
    turboBar.style.width = `${turboPercent}%`;
    
    const tier = turboPercent > 50 ? 2 : (turboPercent > 20 ? 1 : 0);
    if (tier !== _lastTurboBgTier) {
        _lastTurboBgTier = tier;
        if (tier === 2) {
            turboBar.style.background = 'linear-gradient(to right, #ffcc00, #ff9900)';
        } else if (tier === 1) {
            turboBar.style.background = 'linear-gradient(to right, #ff9900, #ff6600)';
        } else {
            turboBar.style.background = 'linear-gradient(to right, #ff6600, #ff3300)';
        }
    }
}

function updateTurbo(deltaTime) {
    if (!gameState) return;
    const now = Date.now();
    const rawDt = Number.isFinite(deltaTime)
        ? deltaTime
        : ((now - (gameState.lastTurboUpdate || now)) / 1000);
    const dt = Math.min(0.05, Math.max(0, rawDt));
    gameState.lastTurboUpdate = now;
    let changed = false;

    if (gameState.blackTurboActive) {
        if (gameState.turboCurrent !== gameState.turboMax) {
            gameState.turboCurrent = gameState.turboMax;
            changed = true;
        }
        gameState.turboRequested = true;
        gameState.turboRunning = true;
        gameState.turboActive = true;
        gameState.turboMode = true;

        if (!Number.isFinite(gameState.blackTurboRemainingMs)) {
            const specDur = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC.blackTurboDurationMs) || 86136;
            gameState.blackTurboRemainingMs = specDur;
            if (!Number.isFinite(gameState.blackTurboTotalMs) || gameState.blackTurboTotalMs <= 0) {
                gameState.blackTurboTotalMs = specDur;
            }
        }
        gameState.blackTurboRemainingMs -= dt * 1000;
        if (gameState.blackTurboRemainingMs <= 0) {
            if (shouldKeepBlackTurboFlyingForFortress()) {
                restartBlackTurboSoundLoop();
            } else {
                finishBlackTurbo();
            }
        }
        if (changed) {
            updateTurboBar();
        }
        return;
    }

    if (gameState.turboRunning) {
        if (gameState.turboCurrent > 0) {
            gameState.turboCurrent -= gameState.turboDepletionRate * dt;
            changed = true;
            if (gameState.turboCurrent <= 0) {
                gameState.turboCurrent = 0;
                gameState.turboRunning = false;
                gameState.turboActive = false;
                gameState.turboMode = false;
                if (typeof player !== 'undefined' && player) {
                    player.classList.remove('turbo-active');
                }
                if (window.SOUND_SYSTEM) {
                    SOUND_SYSTEM.stop('turbo_on');
                    if (window.currentTurboSound) { try { window.currentTurboSound.source.stop(); } catch (e) {} window.currentTurboSound = null; }
                }
            }
        }
    } else {
        if (gameState.turboCurrent < gameState.turboMax) {
            gameState.turboCurrent += gameState.turboRechargeRate * dt;
            if (gameState.turboCurrent > gameState.turboMax) {
                gameState.turboCurrent = gameState.turboMax;
            }
            changed = true;
        }
    }

    if (changed) {
        updateTurboBar();
    }
}

function formatScore(score) {
    return score.toString().padStart(4, '0');
}

function updateScoreDisplay() {
    if (scoreDisplay) scoreDisplay.textContent = formatScore(gameState.score);
}

function updateCamera() {
    gameState.cameraX = gameState.playerX - REGION_WIDTH / 2;
    gameState.cameraY = gameState.playerY - REGION_HEIGHT / 2;
    
    worldContainer.style.transform = `translate(${-gameState.cameraX}px, ${-gameState.cameraY}px)`;
    updateCurrentRegion();
    // El minimap se actualiza de forma cacheada (solo se reconstruye al cambiar de región)
    updateMinimapCached();
}

// Caché para el minimap: las 26 celdas (25 regiones + jugador) se construyen
// UNA SOLA VEZ y se reutilizan. Evita reconstruir el DOM del minimap cada frame
// (que mataba `innerHTML` y recreaba ~26 nodos 60 veces/segundo = reflow continuo).
let minimapRegionCache = null;   // { centerX, centerY, elements: [divs...] }
let minimapPlayerEl = null;      // div del indicador del jugador (se mueve a mano)

    const MINIMAP_SIZE = 120;
    const MINIMAP_CENTER = MINIMAP_SIZE / 2;
    const MINIMAP_SPAN = REGION_WIDTH * 3;
    const MINIMAP_SCALE = MINIMAP_SIZE / MINIMAP_SPAN;
    const MINIMAP_RANGE = MINIMAP_SPAN / 2;
    const MINIMAP_THROTTLE_MS = 66;
    const MINIMAP_ENEMY_MIN_R = 2;
    const MINIMAP_OBSTACLE_MARGIN = 140;
    const MINIMAP_MIN_SIZ = 1;
    const MINIMAP_WALL_SIZ = 2;
    const MINIMAP_SLOW = { fill: '#0f3460', border: '#0cc0df' };
    const MINIMAP_BLACK = { fill: '#000000', border: '#333333' };
    const MINIMAP_BRICK_COLORS = ['#888888','#888888','#999999','#aaaaaa','#cccccc','#eeeeee','#ffffff'];
    const MINIMAP_ENEMY_COLORS = { orange: '#ff9a00', fuchsia: '#ff00ff', blue: '#1e90ff', green: '#00ff00', violet: '#9d4edd' };
    const MINIMAP_PLAYER_COLOR = '#e94560';
    let minimapCanvas = null;
    let minimapCtx = null;
    let minimapLastUpdate = 0;
    const minimapObstacleSeen = new Set();

    function ensureMinimapCanvas() {
        if (minimapCanvas && minimapCanvas.isConnected) return true;
        if (!minimap) return false;
        minimap.innerHTML = '';
        minimapCanvas = document.createElement('canvas');
        const dpr = window.devicePixelRatio || 1;
        minimapCanvas.width = MINIMAP_SIZE * dpr;
        minimapCanvas.height = MINIMAP_SIZE * dpr;
        minimapCanvas.style.width = MINIMAP_SIZE + 'px';
        minimapCanvas.style.height = MINIMAP_SIZE + 'px';
        minimapCtx = minimapCanvas.getContext('2d');
        minimapCtx.scale(dpr, dpr);
        minimap.appendChild(minimapCanvas);
        return true;
    }

    function updateMinimapCached() {
        if (!gameState.minimapVisible || !minimap) return;
        const now = performance.now();
        if (now - minimapLastUpdate < MINIMAP_THROTTLE_MS) return;
        minimapLastUpdate = now;
        if (!ensureMinimapCanvas()) return;
        const ctx = minimapCtx;
        const px = gameState.playerX;
        const py = gameState.playerY;
        ctx.clearRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE);
        if (gameState.exploredRegions) {
            const minRx = Math.floor((px - MINIMAP_RANGE) / REGION_WIDTH);
            const maxRx = Math.floor((px + MINIMAP_RANGE) / REGION_WIDTH);
            const minRy = Math.floor((py - MINIMAP_RANGE) / REGION_HEIGHT);
            const maxRy = Math.floor((py + MINIMAP_RANGE) / REGION_HEIGHT);
            ctx.fillStyle = 'rgba(12, 192, 223, 0.12)';
            for (let ry = minRy; ry <= maxRy; ry++) {
                for (let rx = minRx; rx <= maxRx; rx++) {
                    if (!gameState.exploredRegions.has(`${rx},${ry}`)) continue;
                    const x0 = MINIMAP_CENTER + (rx * REGION_WIDTH - px) * MINIMAP_SCALE;
                    const y0 = MINIMAP_CENTER + (ry * REGION_HEIGHT - py) * MINIMAP_SCALE;
                    const rw = REGION_WIDTH * MINIMAP_SCALE;
                    const rh = REGION_HEIGHT * MINIMAP_SCALE;
                    ctx.fillRect(x0, y0, rw, rh);
                }
            }
        }
        const nearby = obstacleGrid.getNearbyObstacles(px, py, MINIMAP_RANGE + MINIMAP_OBSTACLE_MARGIN);
        minimapObstacleSeen.clear();
        for (let pass = 0; pass < 3; pass++) {
            for (let i = 0; i < nearby.length; i++) {
                const o = nearby[i];
                const isSlow = !!o.isSlow;
                const isBlack = !!o.isBlack;
                const isBrick = !!o.isBrick;
                if (!isSlow && !isBlack && !isBrick) continue;
                if (pass === 0 && !isSlow) continue;
                if (pass === 1 && (!isBrick || isBlack || isSlow)) continue;
                if (pass === 2 && !isBlack) continue;
                const w0 = (o.width || 0) * MINIMAP_SCALE;
                const h0 = (o.height || 0) * MINIMAP_SCALE;
                if (w0 <= 0 || h0 <= 0) continue;
                const minSiz = isBrick ? MINIMAP_WALL_SIZ : MINIMAP_MIN_SIZ;
                const w = Math.max(w0, minSiz);
                const h = Math.max(h0, minSiz);
                const x = MINIMAP_CENTER + (o.x - px) * MINIMAP_SCALE - w / 2;
                const y = MINIMAP_CENTER + (o.y - py) * MINIMAP_SCALE - h / 2;
                if (x + w < 0 || x > MINIMAP_SIZE || y + h < 0 || y > MINIMAP_SIZE) continue;
                if (minimapObstacleSeen.has(o)) continue;
                minimapObstacleSeen.add(o);
                let fill, border = null;
                if (isSlow) { fill = MINIMAP_SLOW.fill; border = MINIMAP_SLOW.border; }
                else if (isBlack) { fill = MINIMAP_BLACK.fill; border = MINIMAP_BLACK.border; }
                else {
                    const dmg = BRICK_SYSTEM.BRICK_HEALTH - (o.health != null ? o.health : BRICK_SYSTEM.BRICK_HEALTH);
                    fill = MINIMAP_BRICK_COLORS[Math.max(0, Math.min(6, dmg))] || MINIMAP_BRICK_COLORS[0];
                }
                ctx.fillStyle = fill;
                ctx.fillRect(x, y, w, h);
            }
        }
        const enemies = gameState.enemies;
        if (enemies) {
            for (let i = 0; i < enemies.length; i++) {
                const e = enemies[i];
                if (!e || !e.active) continue;
                const ex = MINIMAP_CENTER + (e.x - px) * MINIMAP_SCALE;
                const ey = MINIMAP_CENTER + (e.y - py) * MINIMAP_SCALE;
                if (ex < -2 || ex > MINIMAP_SIZE + 2 || ey < -2 || ey > MINIMAP_SIZE + 2) continue;
                ctx.fillStyle = MINIMAP_ENEMY_COLORS[e.type] || MINIMAP_ENEMY_COLORS.orange;
                ctx.beginPath();
                const dotR = e.type === 'violet' ? 3.5 : (e.type === 'green' ? 3 : (e.type === 'blue' ? 2.5 : MINIMAP_ENEMY_MIN_R));
                ctx.arc(ex, ey, dotR, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.fillStyle = MINIMAP_PLAYER_COLOR;
        ctx.beginPath();
        ctx.moveTo(MINIMAP_CENTER, MINIMAP_CENTER - 4.5);
        ctx.lineTo(MINIMAP_CENTER + 3.6, MINIMAP_CENTER + 3);
        ctx.lineTo(MINIMAP_CENTER - 3.6, MINIMAP_CENTER + 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Home Base markers (original + every base transformed from an exo-ship)
        const allBases = getAllActiveHomeBases();
        const nearestBase = (typeof HOME_BASE_LOGIC !== 'undefined' && typeof HOME_BASE_LOGIC.getNearestHomeBase === 'function')
            ? HOME_BASE_LOGIC.getNearestHomeBase(px, py, allBases)
            : (function () {
                let best = null;
                let bestDistSq = Infinity;
                for (let i = 0; i < allBases.length; i++) {
                    const candidate = allBases[i];
                    if (!candidate || !Number.isFinite(candidate.x) || !Number.isFinite(candidate.y)) continue;
                    const dx = candidate.x - px;
                    const dy = candidate.y - py;
                    const dSq = dx * dx + dy * dy;
                    if (dSq < bestDistSq) {
                        bestDistSq = dSq;
                        best = candidate;
                    }
                }
                return best;
            })();

        for (let bIdx = 0; bIdx < allBases.length; bIdx++) {
            const b = allBases[bIdx];
            const bx = MINIMAP_CENTER + (b.x - px) * MINIMAP_SCALE;
            const by = MINIMAP_CENTER + (b.y - py) * MINIMAP_SCALE;
            if (bx >= 4 && bx <= MINIMAP_SIZE - 4 && by >= 4 && by <= MINIMAP_SIZE - 4) {
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(bx, by - 4);
                ctx.lineTo(bx + 3.5, by + 3);
                ctx.lineTo(bx - 3.5, by + 3);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#ff1e38';
                ctx.fillRect(bx - 0.75, by - 4.5, 1.5, 1.5);
            }
        }

        if (nearestBase) {
            const nbx = MINIMAP_CENTER + (nearestBase.x - px) * MINIMAP_SCALE;
            const nby = MINIMAP_CENTER + (nearestBase.y - py) * MINIMAP_SCALE;
            if (nbx < 4 || nbx > MINIMAP_SIZE - 4 || nby < 4 || nby > MINIMAP_SIZE - 4) {
                const dx = nbx - MINIMAP_CENTER;
                const dy = nby - MINIMAP_CENTER;
                const maxComp = Math.max(Math.abs(dx), Math.abs(dy), 1);
                const halfSpan = MINIMAP_CENTER - 6;
                const mx = MINIMAP_CENTER + (dx / maxComp) * halfSpan;
                const my = MINIMAP_CENTER + (dy / maxComp) * halfSpan;
                const ang = Math.atan2(dy, dx);
                ctx.save();
                ctx.translate(mx, my);
                ctx.rotate(ang + Math.PI / 2);
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(0, -4.5);
                ctx.lineTo(3.5, 3);
                ctx.lineTo(-3.5, 3);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#ff1e38';
                ctx.beginPath();
                ctx.arc(0, -4.5, 1.4, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // Exit Triangles (escuadrón de exonaves siempre visibles en el minimapa, dentro o fijadas al borde si están lejos)
        const activeExoMinimap = (Array.isArray(gameState.exitTriangles) && gameState.exitTriangles.length > 0)
            ? gameState.exitTriangles
            : (gameState.exitTriangle ? [gameState.exitTriangle] : []);
        for (let ei = 0; ei < activeExoMinimap.length; ei++) {
            const exoItem = activeExoMinimap[ei];
            if (!exoItem || !Number.isFinite(exoItem.x) || !Number.isFinite(exoItem.y)) continue;
            const ex = MINIMAP_CENTER + (exoItem.x - px) * MINIMAP_SCALE;
            const ey = MINIMAP_CENTER + (exoItem.y - py) * MINIMAP_SCALE;
            if (ex >= 4 && ex <= MINIMAP_SIZE - 4 && ey >= 4 && ey <= MINIMAP_SIZE - 4) {
                ctx.save();
                ctx.translate(ex, ey);
                ctx.fillStyle = '#0b1120';
                ctx.strokeStyle = '#7dd3fc';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(0, -5);
                ctx.lineTo(4.6, 4.2);
                ctx.lineTo(-4.6, 4.2);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            } else {
                const dx = ex - MINIMAP_CENTER;
                const dy = ey - MINIMAP_CENTER;
                const maxComp = Math.max(Math.abs(dx), Math.abs(dy), 1);
                const halfSpan = MINIMAP_CENTER - 6;
                const mx = MINIMAP_CENTER + (dx / maxComp) * halfSpan;
                const my = MINIMAP_CENTER + (dy / maxComp) * halfSpan;
                const ang = Math.atan2(dy, dx);
                ctx.save();
                ctx.translate(mx, my);
                ctx.rotate(ang + Math.PI / 2);
                ctx.fillStyle = '#0b1120';
                ctx.strokeStyle = '#7dd3fc';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(0, -5);
                ctx.lineTo(4.2, 3.6);
                ctx.lineTo(-4.2, 3.6);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(0, -5, 1.3, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // Compañeros de escuadra Co-op en el minimapa (dentro o flecha en borde si están lejos)
        if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getRemotePlayersSnapshot === 'function') {
            const mates = window.MULTIPLAYER_CLIENT.getRemotePlayersSnapshot(performance.now());
            for (let m = 0; m < mates.length; m++) {
                const mate = mates[m];
                if (!mate || !Number.isFinite(mate.x) || !Number.isFinite(mate.y)) continue;
                const rx = MINIMAP_CENTER + (mate.x - px) * MINIMAP_SCALE;
                const ry = MINIMAP_CENTER + (mate.y - py) * MINIMAP_SCALE;
                const mateColor = mate.color || '#0cc0df';
                if (rx >= 4 && rx <= MINIMAP_SIZE - 4 && ry >= 4 && ry <= MINIMAP_SIZE - 4) {
                    ctx.save();
                    ctx.translate(rx, ry);
                    ctx.rotate(((mate.rot || 0) * Math.PI) / 180);
                    ctx.fillStyle = mateColor;
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 0.8;
                    ctx.beginPath();
                    ctx.moveTo(0, -4);
                    ctx.lineTo(3.2, 3);
                    ctx.lineTo(-3.2, 3);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                } else {
                    const dx = rx - MINIMAP_CENTER;
                    const dy = ry - MINIMAP_CENTER;
                    const maxComp = Math.max(Math.abs(dx), Math.abs(dy), 1);
                    const halfSpan = MINIMAP_CENTER - 6;
                    const mx = MINIMAP_CENTER + (dx / maxComp) * halfSpan;
                    const my = MINIMAP_CENTER + (dy / maxComp) * halfSpan;
                    const ang = Math.atan2(dy, dx);
                    ctx.save();
                    ctx.translate(mx, my);
                    ctx.rotate(ang + Math.PI / 2);
                    ctx.fillStyle = mateColor;
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 0.8;
                    ctx.beginPath();
                    ctx.moveTo(0, -4.2);
                    ctx.lineTo(3.2, 2.8);
                    ctx.lineTo(-3.2, 2.8);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                }
            }
        }
    }
function updateCurrentRegion() {
    const regionX = Math.floor(gameState.playerX / REGION_WIDTH);
    const regionY = Math.floor(gameState.playerY / REGION_HEIGHT);
    gameState.currentRegionX = regionX;
    gameState.currentRegionY = regionY;
}

function updateMinimap() {
    if (!gameState.minimapVisible || !minimap) return;
    minimap.innerHTML = '';
    
    const centerX = gameState.currentRegionX;
    const centerY = gameState.currentRegionY;
    
    for (let y = centerY - 2; y <= centerY + 2; y++) {
        for (let x = centerX - 2; x <= centerX + 2; x++) {
            const region = document.createElement('div');
            region.className = 'minimap-region';
            region.style.cssText = `
                width:20px;
                height:20px;
                left:${(x - (centerX - 2)) * 22 + 10}px;
                top:${(y - (centerY - 2)) * 22 + 10}px;
            `;
            
            if (x === centerX && y === centerY) {
                region.classList.add('active');
            }
            
            if (isRegionLoaded(x, y)) {
                region.style.backgroundColor = 'rgba(12,192,223,0.3)';
            }
            
            minimap.appendChild(region);
        }
    }
    
    const playerIndicator = document.createElement('div');
    playerIndicator.className = 'minimap-player';
    
    const playerRelX = (gameState.playerX % REGION_WIDTH) / REGION_WIDTH;
    const playerRelY = (gameState.playerY % REGION_HEIGHT) / REGION_HEIGHT;
    
    playerIndicator.style.left = `${(2 * 22 + 10) + playerRelX * 20}px`;
    playerIndicator.style.top = `${(2 * 22 + 10) + playerRelY * 20}px`;
    minimap.appendChild(playerIndicator);
}

function createCollisionEffect(x, y) {
    if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
        CANVAS_RENDER.spawnParticle({
            x,
            y,
            life: 0.3,
            size: 15,
            color: '#ffffff',
            shape: 'collision-flash',
            alphaDecay: 0.7
        });
        return;
    }
    const effect = document.createElement('div');
    effect.className = 'collision-effect';
    effect.style.cssText = `left:${x - 15}px;top:${y - 15}px`;
    worldContainer.appendChild(effect);
    setTimeout(() => effect.remove(), 300);
}

function createOrangeStain(x, y, size = 'medium') {
    if (gameState.stains.length >= 1500) {
        cleanupExcessStains();
    }

    const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
    const orangeColors = ['#ff9900', '#ff6600', '#ff3300', '#ff9933', '#ffcc00', '#ff9966', '#ff6633'];
    const color = orangeColors[Math.floor(Math.random() * orangeColors.length)];
    const offsetX = (Math.random() - 0.5) * 10;
    const offsetY = (Math.random() - 0.5) * 10;
    const shape = Number(Math.random().toFixed(2));
    const opacity = Number((0.42 + Math.random() * 0.28).toFixed(2));

    let stain = null;
    if (!useCanvas && worldContainer) {
        stain = document.createElement('div');
        stain.className = 'organic-stain';
        if (size === 'small') {
            stain.classList.add('small-stain');
        } else if (size === 'large') {
            stain.classList.add('large-stain');
        } else {
            stain.classList.add('medium-stain');
        }
        stain.style.backgroundColor = color;
        stain.style.left = `${x + offsetX}px`;
        stain.style.top = `${y + offsetY}px`;
        stain.classList.add('stain-fade-out');
        worldContainer.appendChild(stain);
    }

    const stainObj = {
        element: stain,
        createdAt: Date.now(),
        type: 'orange',
        x: x + offsetX,
        y: y + offsetY,
        size: size,
        color: color,
        opacity: opacity,
        shape: shape
    };

    gameState.stains.push(stainObj);
    return stainObj;
}

function restoreOrangeStain(savedStain) {
    if (!savedStain) return null;
    const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
    if (!useCanvas && !worldContainer) return null;

    const size = savedStain.size === 'small' || savedStain.size === 'large' || savedStain.size === 'medium'
        ? savedStain.size
        : 'medium';
    const color = savedStain.color || '#ff9900';
    const shape = typeof savedStain.shape === 'number' && Number.isFinite(savedStain.shape)
        ? savedStain.shape
        : 0.5;
    const opacity = typeof savedStain.opacity === 'number' && Number.isFinite(savedStain.opacity)
        ? savedStain.opacity
        : 0.52;

    let stain = null;
    if (!useCanvas && worldContainer) {
        stain = document.createElement('div');
        stain.className = 'organic-stain';
        if (size === 'small') {
            stain.classList.add('small-stain');
        } else if (size === 'large') {
            stain.classList.add('large-stain');
        } else {
            stain.classList.add('medium-stain');
        }
        stain.style.backgroundColor = color;
        stain.style.left = `${savedStain.x}px`;
        stain.style.top = `${savedStain.y}px`;
        stain.classList.add('stain-fade-out');
        worldContainer.appendChild(stain);
    }

    const stainObj = {
        element: stain,
        createdAt: Date.now(),
        type: 'orange',
        x: savedStain.x,
        y: savedStain.y,
        size: size,
        color: color,
        opacity: opacity,
        shape: shape
    };
    gameState.stains.push(stainObj);
    return stainObj;
}

function cleanupExcessStains() {
    const orangeStains = gameState.stains.filter(stain => stain.type === 'orange');
    
    if (orangeStains.length > 800) {
        orangeStains.sort((a, b) => a.createdAt - b.createdAt);
        
        const toRemove = orangeStains.slice(0, 200);
        toRemove.forEach(stain => {
            const index = gameState.stains.findIndex(s => s === stain);
            if (index !== -1) {
                if (stain.element && worldContainer.contains(stain.element)) {
                    stain.element.remove();
                }
                gameState.stains.splice(index, 1);
            }
        });
    }
}

function createOrganicOrangeExplosion(x, y, radius = 10) {
    // SONIDO: Explosión orgánica al morir bestia naranja
    if (window.SOUND_SYSTEM) {
        SOUND_SYSTEM.play('organic_explosion', 0.7, 0.9 + Math.random() * 0.2);
    }

    const shockwave = document.createElement('div');
    shockwave.className = 'organic-shockwave';
    shockwave.style.cssText = `left:${x}px;top:${y}px;width:${radius * 4}px;height:${radius * 4}px`;
    worldContainer.appendChild(shockwave);
    
    const fragmentCount = Math.floor(Math.random() * 2) + 3;
    for (let i = 0; i < fragmentCount; i++) {
        const fragment = document.createElement('div');
        fragment.className = 'organic-fragment';
        const size = Math.random() * 2.2 + 2.2;
        fragment.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px`;
        
        const orangeColors = ['#ff9900', '#ff6600', '#ff3300', '#ff9933', '#ffcc00', '#ff9966', '#ff6633'];
        fragment.style.backgroundColor = orangeColors[Math.floor(Math.random() * orangeColors.length)];
        
        const fragmentShapes = ['fragment-triangle', 'fragment-irregular1', 'fragment-irregular2', 'fragment-irregular3', 'fragment-blob1', 'fragment-blob2', 'fragment-blob3', 'fragment-spike'];
        fragment.classList.add(fragmentShapes[Math.floor(Math.random() * fragmentShapes.length)]);
        
        const angle = Math.random() * Math.PI * 2;
        const speedVariation = Math.random() * 0.6 + 0.4;
        const distance = Math.random() * 14 + 8;
        const tx = Math.cos(angle) * distance * speedVariation;
        const ty = Math.sin(angle) * distance * speedVariation;
        const rotation = Math.random() * 720 - 360;
        
        fragment.style.setProperty('--frag-tx', `${tx}px`);
        fragment.style.setProperty('--frag-ty', `${ty}px`);
        fragment.style.setProperty('--frag-rotate', `${rotation}deg`);
        
        worldContainer.appendChild(fragment);
        
        setTimeout(() => {
            createOrangeStain(x + tx, y + ty, size > 3.8 ? 'medium' : 'small');
            setTimeout(() => fragment.remove(), 2000);
        }, 600);
    }
    
    createOrangeStain(x, y, 'medium');
    
    for (let i = 0; i < 2; i++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * 9;
        createOrangeStain(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 'small');
    }
    
    gameContainer.classList.add('orange-screen-shake');
    setTimeout(() => gameContainer.classList.remove('orange-screen-shake'), 300);
    
    setTimeout(() => shockwave.remove(), 600);
}

function createGreenExplosion(x, y, radius) {
    const explosion = document.createElement('div');
    explosion.className = 'explosion green-explosion';
    explosion.style.cssText = `left:${x}px;top:${y}px;width:${radius * 4}px;height:${radius * 4}px`;
    worldContainer.appendChild(explosion);
    
    const shockwave = document.createElement('div');
    shockwave.className = 'explosion-shockwave';
    shockwave.style.cssText = `left:${x}px;top:${y}px;width:${radius * 2}px;height:${radius * 2}px`;
    worldContainer.appendChild(shockwave);
    
    gameContainer.classList.add('screen-shake');
    setTimeout(() => gameContainer.classList.remove('screen-shake'), 500);
    
    setTimeout(() => {
        explosion.remove();
        shockwave.remove();
    }, 800);
    
    return explosion;
}

function createBlueExplosion(x, y, radius) {
    const explosion = document.createElement('div');
    explosion.className = 'explosion blue-explosion';
    explosion.style.cssText = `left:${x}px;top:${y}px;width:${radius * 3.5}px;height:${radius * 3.5}px`;
    worldContainer.appendChild(explosion);
    
    const shockwave = document.createElement('div');
    shockwave.className = 'explosion-shockwave';
    shockwave.style.cssText = `left:${x}px;top:${y}px;width:${radius * 2}px;height:${radius * 2}px;border-color:rgba(30,144,255,0.85)`;
    worldContainer.appendChild(shockwave);
    
    setTimeout(() => {
        explosion.remove();
        shockwave.remove();
    }, 800);
    
    return explosion;
}

function cleanupOldStains() {
    const now = Date.now();
    const maxAge = 3000000;
    
    for (let i = gameState.stains.length - 1; i >= 0; i--) {
        const stain = gameState.stains[i];
        if (!stain || stain.type === 'ship-wreck') continue;
        if (now - stain.createdAt > maxAge) {
            if (stain.element && worldContainer.contains(stain.element)) {
                stain.element.remove();
            }
            gameState.stains.splice(i, 1);
        }
    }
}

function createSeededRandom(seedInput) {
    const str = String(seedInput || 'T0-DEFAULT');
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    let state = (hash >>> 0) || 0x9e3779b9;
    return function () {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createCentralRegionTemplate(seedOverride) {
    const seedVal = seedOverride || (typeof gameState !== 'undefined' && gameState && gameState.seed) || `T0-${Date.now()}`;
    const rng = createSeededRandom(seedVal);
    gameState.centralRegionTemplate.obstacles = [];
    obstacleGrid.clear();

    const slowObstacleCount = Math.floor(rng() * 5) + 3;

    for (let i = 0; i < slowObstacleCount; i++) {
        const width = (rng() * 15 + 10) * 3;
        const height = (rng() * 15 + 10) * 3;

        let relX, relY;
        let attempts = 0;
        const maxAttempts = 20;

        do {
            relX = rng() * 0.7 + 0.15;
            relY = rng() * 0.7 + 0.15;
            attempts++;

            const distanceToCenter = Math.sqrt(Math.pow(relX - 0.5, 2) + Math.pow(relY - 0.5, 2));

            if (distanceToCenter > 0.25) {
                break;
            }
        } while (attempts < maxAttempts);

        const obstacle = {
            isBlack: false,
            isSlow: true,
            width: width,
            height: height,
            relX: relX,
            relY: relY
        };

        gameState.centralRegionTemplate.obstacles.push(obstacle);

        const worldX = 0 * REGION_WIDTH + relX * REGION_WIDTH;
        const worldY = 0 * REGION_HEIGHT + relY * REGION_HEIGHT;
        const gridObstacle = {
            x: worldX,
            y: worldY,
            width: width,
            height: height,
            left: worldX - width / 2,
            right: worldX + width / 2,
            top: worldY - height / 2,
            bottom: worldY + height / 2,
            isBlack: false,
            isSlow: true
        };
        obstacleGrid.addObstacle(gridObstacle);
    }

    const brickWallCount = Math.floor(rng() * 6) + 10;

    for (let i = 0; i < brickWallCount; i++) {
        const isPrincipal = rng() > 0.5;
        const orientation = rng() > 0.5 ? 'horizontal' : 'vertical';

        let relX, relY;
        let attempts = 0;
        const maxAttempts = 15;

        do {
            relX = rng() * 0.7 + 0.15;
            relY = rng() * 0.7 + 0.15;
            attempts++;

            const distanceToCenter = Math.sqrt(Math.pow(relX - 0.5, 2) + Math.pow(relY - 0.5, 2));

            if (distanceToCenter > 0.2) {
                break;
            }
        } while (attempts < maxAttempts);

        const wallDef = {
            isDestructible: true,
            isBrickWall: true,
            wallType: isPrincipal ? 'principal' : 'menor',
            orientation: orientation,
            length: isPrincipal ?
                rng() * (BRICK_SYSTEM.PRINCIPAL_MAX_LENGTH - BRICK_SYSTEM.PRINCIPAL_MIN_LENGTH) + BRICK_SYSTEM.PRINCIPAL_MIN_LENGTH :
                rng() * (BRICK_SYSTEM.MENOR_MAX_LENGTH - BRICK_SYSTEM.MENOR_MIN_LENGTH) + BRICK_SYSTEM.MENOR_MIN_LENGTH,
            relX: relX,
            relY: relY
        };

        gameState.centralRegionTemplate.obstacles.push(wallDef);

        const worldX = 0 * REGION_WIDTH + wallDef.relX * REGION_WIDTH;
        const worldY = 0 * REGION_HEIGHT + wallDef.relY * REGION_HEIGHT;

        const tempObstacle = {
            x: worldX,
            y: worldY,
            width: wallDef.length,
            height: isPrincipal ? BRICK_SYSTEM.PRINCIPAL_THICKNESS : BRICK_SYSTEM.MENOR_THICKNESS,
            left: worldX - wallDef.length / 2,
            right: worldX + wallDef.length / 2,
            top: worldY - (isPrincipal ? BRICK_SYSTEM.PRINCIPAL_THICKNESS : BRICK_SYSTEM.MENOR_THICKNESS) / 2,
            bottom: worldY + (isPrincipal ? BRICK_SYSTEM.PRINCIPAL_THICKNESS : BRICK_SYSTEM.MENOR_THICKNESS) / 2,
            isBrickWall: true
        };

        if (orientation === 'vertical') {
            tempObstacle.width = isPrincipal ? BRICK_SYSTEM.PRINCIPAL_THICKNESS : BRICK_SYSTEM.MENOR_THICKNESS;
            tempObstacle.height = wallDef.length;
            tempObstacle.left = worldX - (isPrincipal ? BRICK_SYSTEM.PRINCIPAL_THICKNESS : BRICK_SYSTEM.MENOR_THICKNESS) / 2;
            tempObstacle.right = worldX + (isPrincipal ? BRICK_SYSTEM.PRINCIPAL_THICKNESS : BRICK_SYSTEM.MENOR_THICKNESS) / 2;
            tempObstacle.top = worldY - wallDef.length / 2;
            tempObstacle.bottom = worldY + wallDef.length / 2;
        }

        obstacleGrid.addObstacle(tempObstacle);
    }

    const blackObstacleCount = Math.floor(rng() * 5) + 7;
    let placedCount = 0;
    let attempts = 0;
    const maxAttempts = 150;

    while (placedCount < blackObstacleCount && attempts < maxAttempts) {
        attempts++;

        const width = (rng() * 15 + 10) * 3;
        const height = (rng() * 15 + 10) * 3;

        let relX, relY;
        let localAttempts = 0;
        const localMaxAttempts = 10;

        do {
            relX = rng() * 0.7 + 0.15;
            relY = rng() * 0.7 + 0.15;
            localAttempts++;

            const distanceToCenter = Math.sqrt(Math.pow(relX - 0.5, 2) + Math.pow(relY - 0.5, 2));
            
            if (distanceToCenter > 0.3) {
                break;
            }
        } while (localAttempts < localMaxAttempts);
        
        const worldX = 0 * REGION_WIDTH + relX * REGION_WIDTH;
        const worldY = 0 * REGION_HEIGHT + relY * REGION_HEIGHT;
        
        const tempObstacle = {
            x: worldX,
            y: worldY,
            width: width,
            height: height,
            left: worldX - width / 2,
            right: worldX + width / 2,
            top: worldY - height / 2,
            bottom: worldY + height / 2,
            isBlack: true
        };
        
        let hasCollision = false;
        const startCellX = Math.floor(tempObstacle.left / obstacleGrid.cellSize);
        const endCellX = Math.floor(tempObstacle.right / obstacleGrid.cellSize);
        const startCellY = Math.floor(tempObstacle.top / obstacleGrid.cellSize);
        const endCellY = Math.floor(tempObstacle.bottom / obstacleGrid.cellSize);
        
        for (let cellX = startCellX; cellX <= endCellX; cellX++) {
            for (let cellY = startCellY; cellY <= endCellY; cellY++) {
                const key = `${cellX},${cellY}`;
                const obstaclesInCell = obstacleGrid.grid.get(key);
                if (obstaclesInCell) {
                    for (const existingObstacle of obstaclesInCell) {
                        if (tempObstacle.left < existingObstacle.right + MIN_OBSTACLE_DISTANCE && 
                            tempObstacle.right > existingObstacle.left - MIN_OBSTACLE_DISTANCE && 
                            tempObstacle.top < existingObstacle.bottom + MIN_OBSTACLE_DISTANCE && 
                            tempObstacle.bottom > existingObstacle.top - MIN_OBSTACLE_DISTANCE) {
                            hasCollision = true;
                            break;
                        }
                    }
                }
                if (hasCollision) break;
            }
            if (hasCollision) break;
        }
        
        if (hasCollision) {
            continue;
        }
        
        const obstacle = {
            isBlack: true,
            isDestructible: false,
            width: width,
            height: height,
            relX: relX,
            relY: relY
        };
        
        gameState.centralRegionTemplate.obstacles.push(obstacle);
        placedCount++;
        obstacleGrid.addObstacle(tempObstacle);
    }
}

function createScaledObstacleFromTemplate(template, regionX, regionY, scaleFactor, templateIndex = -1) {
    // Clave determinista para sincronizar destrucción de bloques negros y zonas azules (mismo formato que ladrillos)
    const obstacleKey = templateIndex >= 0 ? `${regionX},${regionY}:${templateIndex}:0` : null;
    if (
        obstacleKey &&
        typeof gameState !== 'undefined' &&
        gameState &&
        gameState.destroyedBricks instanceof Set &&
        gameState.destroyedBricks.has(obstacleKey)
    ) {
        return null;
    }

    // Con canvas render activo, black/slow son estáticos (nunca cambian de estado visual)
    // y el canvas los dibuja directo. NO creamos su div en el DOM: esto elimina de verdad
    // esos nodos (memoria) y evita que acompañen al world-container al mover la cámara.
    const useCanvas = USE_CANVAS_RENDER && window.CANVAS_RENDER;
    const safeScale = Math.min(3.5, Math.max(0.4, Number.isFinite(Number(scaleFactor)) ? Number(scaleFactor) : 1.0));
    const maxObstacleDim = REGION_WIDTH * 0.52;
    const scaledWidth = Math.min(maxObstacleDim, Math.max(4, (Number(template.width) || 10) * safeScale));
    const scaledHeight = Math.min(maxObstacleDim, Math.max(4, (Number(template.height) || 10) * safeScale));
    
    const worldX = regionX * REGION_WIDTH + template.relX * REGION_WIDTH;
    const worldY = regionY * REGION_HEIGHT + template.relY * REGION_HEIGHT;
    
    const left = worldX - scaledWidth / 2;
    const top = worldY - scaledHeight / 2;
    
    let obstacle = null;
    if (!useCanvas) {
        obstacle = document.createElement('div');
        obstacle.className = 'obstacle';
        
        if (template.isBlack) {
            obstacle.classList.add('black');
        } else if (template.isSlow) {
            obstacle.classList.add('slow');
        }
        
        obstacle.style.cssText = `width:${scaledWidth}px;height:${scaledHeight}px;left:${left}px;top:${top}px`;
        
        if (template.isBlack) {
            obstacle.style.zIndex = '7';
        } else if (template.isSlow) {
            obstacle.style.zIndex = '3';
        }
        
        worldContainer.appendChild(obstacle);
    }
    
    const obstacleObj = {
        element: obstacle,  // null con canvas activo
        brickKey: obstacleKey,
        x: worldX,
        y: worldY,
        width: scaledWidth,
        height: scaledHeight,
        isBlack: template.isBlack || false,
        isDestructible: false,
        isSlow: template.isSlow || false,
        left: left,
        top: top,
        right: left + scaledWidth,
        bottom: top + scaledHeight,
        overlapCount: 0,
        regionX: regionX,
        regionY: regionY
    };
    
    gameState.obstacles.push(obstacleObj);
    
    // Indexar en el spatial hash para que las colisiones espaciales lo detecten
    if (useCanvas) {
        // Con canvas, el objeto no tiene element; el canvas lo dibuja por datos
    }
    obstacleGrid.addObstacle(obstacleObj);
    
    return obstacleObj;
}

function getEnemyCollisionRadius(enemy) {
    if (enemy && enemy.type === 'violet') {
        if (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.getVioletBeastCollisionRadius) {
            return VIOLET_BEAST_LOGIC.getVioletBeastCollisionRadius(enemy);
        }
        return Number.isFinite(enemy.coreRadius) ? enemy.coreRadius : 40;
    }
    if (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.getBlueBeastCollisionRadius) {
        return BLUE_BEAST_LOGIC.getBlueBeastCollisionRadius(enemy);
    }
    if (!enemy) return 10;
    if (enemy.type === 'blue') return Number.isFinite(enemy.coreRadius) ? enemy.coreRadius : 24;
    return Number.isFinite(enemy.radius) ? enemy.radius : 10;
}

function getEnemyOuterRadius(enemy) {
    if (enemy && enemy.type === 'violet') {
        if (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.getVioletBeastOuterRadius) {
            return VIOLET_BEAST_LOGIC.getVioletBeastOuterRadius(enemy);
        }
        return Number.isFinite(enemy.outerRadius) ? enemy.outerRadius : (enemy.radius || 160);
    }
    if (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.getBlueBeastOuterRadius) {
        return BLUE_BEAST_LOGIC.getBlueBeastOuterRadius(enemy);
    }
    if (!enemy) return 10;
    if (enemy.type === 'blue') return Number.isFinite(enemy.outerRadius) ? enemy.outerRadius : (enemy.radius || 45);
    return Number.isFinite(enemy.radius) ? enemy.radius : 10;
}

let _hostDynamicEnemyCounter = 0;
const _hostDynamicEnemySession = Math.random().toString(36).slice(2, 6);
const _finalizedRemoteKillIds = new Set();

function createEnemy(type = 'orange', x = null, y = null, options = {}) {
    // Con canvas render el enemigo vivo NO crea div (el canvas lo dibuja por datos).
    // El cadaver DOM crea su propio div al morir (directedCorpseSystem.transformEnemyVisual).
    const useCanvasNow = (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER);
    const enemy = useCanvasNow ? null : document.createElement('div');
    if (enemy) enemy.className = 'enemy';
    const rng = options && typeof options.rng === 'function' ? options.rng : Math.random;
    
    let radius, hitsRequired, coreRadius = null;
    switch(type) {
        case 'orange':
            radius = 10;
            hitsRequired = 1;
            break;
        case 'fuchsia':
            if (enemy) enemy.classList.add('special');
            radius = 20;
            hitsRequired = 25;
            break;
        case 'blue':
            if (enemy) enemy.classList.add('blue');
            radius = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.outerRadius
                : 45;
            coreRadius = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.coreRadius
                : 24;
            hitsRequired = 65;
            break;
        case 'green':
            if (enemy) enemy.classList.add('green');
            radius = 80;
            hitsRequired = 100;
            break;
        case 'violet':
            if (enemy) enemy.classList.add('violet');
            radius = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC)
                ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.outerRadius
                : 160;
            coreRadius = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC)
                ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.coreRadius
                : 40;
            hitsRequired = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC)
                ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.hitsRequired
                : 50;
            break;
    }
    
    let enemyX, enemyY;
    
    if (x !== null && y !== null) {
        enemyX = x;
        enemyY = y;
    } else {
        const region = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
        let attempts = 0;
        const maxAttempts = 60;
        // Ensure enemy doesn't spawn on top of player or inside an active energy shield
        const activeShields = Array.isArray(gameState.baseEnergyShields) ? gameState.baseEnergyShields : [];
        do {
            enemyX = region.x * REGION_WIDTH + rng() * (REGION_WIDTH - 40) + 20;
            enemyY = region.y * REGION_HEIGHT + rng() * (REGION_HEIGHT - 40) + 20;
            attempts++;
            const distanceToPlayer = Math.sqrt((enemyX - gameState.playerX)**2 + (enemyY - gameState.playerY)**2);
            const insideShield = (typeof BASE_DEFENSE_LOGIC !== 'undefined' && activeShields.length > 0)
                ? BASE_DEFENSE_LOGIC.isPointProtectedByAnyShield(enemyX, enemyY, activeShields, radius + 14)
                : false;
            if (distanceToPlayer >= 160 && !insideShield) break;
        } while (attempts < maxAttempts);
        if (Math.hypot(enemyX - gameState.playerX, enemyY - gameState.playerY) < 160 ||
            ((typeof BASE_DEFENSE_LOGIC !== 'undefined' && activeShields.length > 0) &&
             BASE_DEFENSE_LOGIC.isPointProtectedByAnyShield(enemyX, enemyY, activeShields, radius + 14))) {
            const angle = rng() * Math.PI * 2;
            const spawnDist = activeShields.length > 0 ? 290 : 240;
            enemyX = gameState.playerX + Math.cos(angle) * spawnDist;
            enemyY = gameState.playerY + Math.sin(angle) * spawnDist;
        }
    }
    
    if (enemy) {
        enemy.style.cssText = `left:${enemyX - radius}px;top:${enemyY - radius}px`;
        worldContainer.appendChild(enemy);
    }
    
    let baseSpeed;
    switch(type) {
        case 'orange':
            baseSpeed = 2.5 * 1.25;
            break;
        case 'fuchsia':
            baseSpeed = 1.5 * 1.25;
            break;
        case 'blue':
            baseSpeed = 6.2;
            break;
        case 'green':
            baseSpeed = 0.4 * 1.25;
            break;
        case 'violet':
            baseSpeed = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC)
                ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.baseSpeed
                : 0.72;
            break;
    }
    
    const enemyId = (options && typeof options.id === 'string' && options.id)
        ? options.id
        : (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isInRoom && window.MULTIPLAYER_CLIENT.isInRoom()
            ? `dyn_${_hostDynamicEnemySession}_${++_hostDynamicEnemyCounter}_${type}`
            : `enemy_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
    const now = Date.now();
    
    const enemyObj = {
        id: enemyId,
        element: enemy,
        x: enemyX,
        y: enemyY,
        radius: radius,
        outerRadius: radius,
        coreRadius: coreRadius !== null ? coreRadius : radius,
        type: type,
        speedX: (rng() - 0.5) * baseSpeed,
        speedY: (rng() - 0.5) * baseSpeed,
        merging: false,
        hitsTaken: 0,
        hitsRequired: hitsRequired,
        prevX: enemyX,
        prevY: enemyY,
        slowZonesCount: 0,
        auraSlowContacts: 0,
        auraSlowUntil: 0,
        auraSlowed: false,
        auraRadii: null,
        absorbedByVioletId: null,
        active: false,
        regionX: Math.floor(enemyX / REGION_WIDTH),
        regionY: Math.floor(enemyY / REGION_HEIGHT),
        tentacleWavePhase: 0,
        tentacleSlowApplied: false,
        nextAcidSpitAt: type === 'blue' ? now + 1400 : 0,
        nextLungeAt: type === 'blue' ? now + 1800 : 0,
        lungeUntil: 0,
        nextContactDamageAt: 0
    };
    
    gameState.enemies.push(enemyObj);
    gameState.currentEnemyCount++;
    if (type === 'violet') {
        gameState.violetEnemiesCount = (gameState.violetEnemiesCount || 0) + 1;
    }
    
    if (type === 'green' || type === 'blue') {
        TENTACLE_SYSTEM.createTentaclesForGreenEnemy(enemyObj);
        enemyObj.tentacleWavePhase = rng() * Math.PI * 2;
        TENTACLE_SYSTEM.updateTentacles(enemyObj, 0);
    }
    
    return enemyObj;
}

function shouldCreateGreenEnemy() {
    let fuchsiaCount = gameState.enemies.filter(e => e.type === 'fuchsia').length;
    return fuchsiaCount >= 3 && gameState.greenEnemiesCount === 0;
}

function emitBeastSpawnFlash(colorHex, opts) {
    if (typeof CANVAS_RENDER !== 'undefined' && CANVAS_RENDER && typeof CANVAS_RENDER.triggerMapFlash === 'function') {
        CANVAS_RENDER.triggerMapFlash(colorHex, opts);
    }
}

function createGreenEnemy() {
    gameState.greenEnemiesCount++;
    emitBeastSpawnFlash('#00ff44', { durationMs: 950, peakAlpha: 0.34 });
    
    let greenEnemy = null;
    let attempts = 0;
    const maxAttempts = 200;
    const playerRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
    const neighborOffsets = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [1, 1], [-1, 1], [1, -1], [-1, -1]
    ];
    
    while (!greenEnemy && attempts < maxAttempts) {
        let targetRegionX = playerRegion.x;
        let targetRegionY = playerRegion.y;
        // After 50 tries inside current region, search surrounding loaded regions so Green Beast spawns safely away
        if (attempts >= 50) {
            const offset = neighborOffsets[attempts % neighborOffsets.length];
            targetRegionX = playerRegion.x + offset[0];
            targetRegionY = playerRegion.y + offset[1];
        }
        let posX = targetRegionX * REGION_WIDTH + Math.random() * (REGION_WIDTH - 160) + 80;
        let posY = targetRegionY * REGION_HEIGHT + Math.random() * (REGION_HEIGHT - 160) + 80;
        
        const distanceToPlayer = Math.sqrt((posX - gameState.playerX)**2 + (posY - gameState.playerY)**2);
        const minSpawnDist = gameState.blackTurboActive ? 520 : 260;
        if (distanceToPlayer < minSpawnDist) {
            attempts++;
            continue;
        }
        
        let positionValid = true;
        const radius = 80;
        const nearbyObs = (typeof obstacleGrid !== 'undefined' && obstacleGrid && obstacleGrid.getNearbyObstacles)
            ? obstacleGrid.getNearbyObstacles(posX, posY, radius + 36)
            : gameState.obstacles;
        for (let obstacle of nearbyObs) {
            if (obstacle && (obstacle.isBlack || obstacle.isDestructible)) {
                if (posX + radius >= obstacle.left && posX - radius <= obstacle.right && 
                    posY + radius >= obstacle.top && posY - radius <= obstacle.bottom) {
                    positionValid = false;
                    break;
                }
            }
        }
        
        if (positionValid) {
            greenEnemy = createEnemy('green', posX, posY);
            
            const explosionRadius = radius * 1.5;
            const affectedObstacles = [];
            
            for (let i = gameState.obstacles.length - 1; i >= 0; i--) {
                const obstacle = gameState.obstacles[i];
                if (!obstacle.isDestructible) continue;
                
                const dx = obstacle.x - posX;
                const dy = obstacle.y - posY;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance < explosionRadius + Math.max(obstacle.width, obstacle.height) / 2) {
                    affectedObstacles.push({
                        obstacle: obstacle,
                        index: i
                    });
                }
            }
            
            if (affectedObstacles.length > 0) {
                createGreenExplosion(posX, posY, radius);
                
                for (const affected of affectedObstacles) {
                    BRICK_SYSTEM.destroyBrick(affected.obstacle, affected.index);
                }
                
                gameState.score += affectedObstacles.length * 50;
                updateScoreDisplay();
            }
        }
        attempts++;
    }
    
    if (!greenEnemy) {
        const offset = neighborOffsets[Math.floor(Math.random() * neighborOffsets.length)];
        const posX = (playerRegion.x + offset[0]) * REGION_WIDTH + REGION_WIDTH / 2;
        const posY = (playerRegion.y + offset[1]) * REGION_HEIGHT + REGION_HEIGHT / 2;
        greenEnemy = createEnemy('green', posX, posY);
    }
}

function isBlueBeastUnlockedLocal() {
    if (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.hasUnlockedBlueBeasts) {
        return BLUE_BEAST_LOGIC.hasUnlockedBlueBeasts(gameState);
    }
    return Boolean(
        gameState.blueBeastsUnlocked ||
        gameState.bluePlayerActive ||
        Number(gameState.blueHits || 0) > 0 ||
        Number(gameState.colorCycleAnchorCount || 1) > 1 ||
        (Array.isArray(gameState.homeBases) && gameState.homeBases.length > 1)
    );
}

function shouldCreateBlueEnemy() {
    if (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.shouldSpawnBlueBeast) {
        return BLUE_BEAST_LOGIC.shouldSpawnBlueBeast(gameState);
    }
    return !gameState.blackTurboActive && isBlueBeastUnlockedLocal() && Number(gameState.blueEnemiesCount || 0) < 10;
}

function createBlueEnemy() {
    if (!isBlueBeastUnlockedLocal() || gameState.blackTurboActive) return null;
    const maxBlue = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
        ? (BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.maxCount || 10)
        : 10;
    if (Number(gameState.blueEnemiesCount || 0) >= maxBlue) return null;

    gameState.blueEnemiesCount = (gameState.blueEnemiesCount || 0) + 1;

    const now = Date.now();
    if (!gameState.lastBlueAlertAt || now - gameState.lastBlueAlertAt > 8000) {
        gameState.lastBlueAlertAt = now;
        emitBeastSpawnFlash('#00bfff', { durationMs: 950, peakAlpha: 0.34 });
    }

    let blueEnemy = null;
    let attempts = 0;
    const maxAttempts = 300;
    const playerRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
    const existingBlues = (gameState.enemies || []).filter(e => e && e.type === 'blue' && !e.deadClass);
    const regionPool = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.selectBlueBeastCandidateRegions)
        ? BLUE_BEAST_LOGIC.selectBlueBeastCandidateRegions(
            playerRegion.x,
            playerRegion.y,
            existingBlues,
            REGION_WIDTH,
            REGION_HEIGHT
        )
        : ((typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.getBlueBeastRegionPool)
            ? BLUE_BEAST_LOGIC.getBlueBeastRegionPool(playerRegion.x, playerRegion.y)
            : []);
    const radius = 45;
    const spawnCfg = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.spawn)
        ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.spawn
        : { minPlayerDist: 340, minBlueDist: 520, relaxedBlueDist: 400, fallbackBlueDist: 300 };

    while (!blueEnemy && attempts < maxAttempts) {
        // Priorizar las regiones más libres en los primeros intentos antes de permitir repetir región
        const candidateSlice = attempts < 140
            ? Math.max(1, Math.min(regionPool.length, 12))
            : regionPool.length;
        const chosenRegion = regionPool[Math.floor(Math.random() * candidateSlice)];
        if (!chosenRegion) {
            attempts++;
            continue;
        }
        if (typeof loadRegion === 'function') {
            loadRegion(chosenRegion.x, chosenRegion.y);
        }

        const posX = chosenRegion.x * REGION_WIDTH + Math.random() * (REGION_WIDTH - 140) + 70;
        const posY = chosenRegion.y * REGION_HEIGHT + Math.random() * (REGION_HEIGHT - 140) + 70;

        const minBlueDist = attempts < 180
            ? spawnCfg.minBlueDist
            : (attempts < 250 ? spawnCfg.relaxedBlueDist : spawnCfg.fallbackBlueDist);
        const minPlayerDist = attempts < 250 ? spawnCfg.minPlayerDist : 280;
        const separated = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.isBlueSpawnSeparated)
            ? BLUE_BEAST_LOGIC.isBlueSpawnSeparated(posX, posY, gameState.playerX, gameState.playerY, existingBlues, minPlayerDist, minBlueDist)
            : Math.hypot(posX - gameState.playerX, posY - gameState.playerY) >= minPlayerDist;

        if (!separated) {
            attempts++;
            continue;
        }

        let positionValid = true;
        const nearbyObs = (typeof obstacleGrid !== 'undefined' && obstacleGrid && obstacleGrid.getNearbyObstacles)
            ? obstacleGrid.getNearbyObstacles(posX, posY, radius + 40)
            : (gameState.obstacles || []);
        for (let o = 0; o < nearbyObs.length; o++) {
            const obstacle = nearbyObs[o];
            if (obstacle && (obstacle.isBlack || obstacle.isDestructible)) {
                if (posX + radius >= obstacle.left && posX - radius <= obstacle.right &&
                    posY + radius >= obstacle.top && posY - radius <= obstacle.bottom) {
                    positionValid = false;
                    break;
                }
            }
        }

        if (positionValid) {
            blueEnemy = createEnemy('blue', posX, posY);
            if (Math.hypot(posX - gameState.playerX, posY - gameState.playerY) <= 550) {
                createBlueExplosion(posX, posY, radius);
            }
        }
        attempts++;
    }

    if (!blueEnemy) {
        // Fallback: elegir la posición más alejada de otras bestiAzules en un anillo amplio
        let bestX = gameState.playerX + 420;
        let bestY = gameState.playerY;
        let bestMinDist = -1;
        for (let s = 0; s < 36; s++) {
            const angle = (s / 36) * Math.PI * 2 + Math.random() * 0.15;
            const dist = 420 + (s % 4) * 210 + Math.random() * 90;
            const cx = gameState.playerX + Math.cos(angle) * dist;
            const cy = gameState.playerY + Math.sin(angle) * dist;
            let nearest = Infinity;
            for (let j = 0; j < existingBlues.length; j++) {
                const other = existingBlues[j];
                if (!other || other.deadClass) continue;
                const d = Math.hypot(cx - other.x, cy - other.y);
                if (d < nearest) nearest = d;
            }
            if (nearest > bestMinDist) {
                bestMinDist = nearest;
                bestX = cx;
                bestY = cy;
            }
        }
        blueEnemy = createEnemy('blue', bestX, bestY);
        if (Math.hypot(bestX - gameState.playerX, bestY - gameState.playerY) <= 550) {
            createBlueExplosion(bestX, bestY, radius);
        }
    }

    if (typeof updateEnemyActivity === 'function') {
        updateEnemyActivity();
    } else if (blueEnemy) {
        blueEnemy.active = true;
    }

    return blueEnemy;
}

function ensureBlueEnemiesPack() {
    let guard = 0;
    while (shouldCreateBlueEnemy() && guard < 12) {
        if (!createBlueEnemy()) break;
        guard++;
    }
}

function createVioletEnemyInRegion(regionX, regionY, rngFn = Math.random, fixedEnemyId = null) {
    if (
        fixedEnemyId &&
        window.MULTIPLAYER_CLIENT &&
        typeof window.MULTIPLAYER_CLIENT.hasKilledEnemy === 'function' &&
        window.MULTIPLAYER_CLIENT.hasKilledEnemy(fixedEnemyId)
    ) {
        return null;
    }
    if (typeof VIOLET_BEAST_LOGIC === 'undefined' || !VIOLET_BEAST_LOGIC.shouldSpawnVioletBeast(regionX, regionY, gameState)) {
        return null;
    }
    const rng = typeof rngFn === 'function' ? rngFn : Math.random;
    const coreR = VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.coreRadius || 40;
    let posX = regionX * REGION_WIDTH + REGION_WIDTH * 0.5;
    let posY = regionY * REGION_HEIGHT + REGION_HEIGHT * 0.5;
    let found = false;

    for (let attempt = 0; attempt < 80; attempt++) {
        const tx = regionX * REGION_WIDTH + rng() * (REGION_WIDTH - 160) + 80;
        const ty = regionY * REGION_HEIGHT + rng() * (REGION_HEIGHT - 160) + 80;
        if (Math.hypot(tx - gameState.playerX, ty - gameState.playerY) < 250) {
            continue;
        }
        const nearbyObs = (typeof obstacleGrid !== 'undefined' && obstacleGrid && obstacleGrid.getNearbyObstacles)
            ? obstacleGrid.getNearbyObstacles(tx, ty, coreR + 24)
            : (gameState.obstacles || []);
        let blocked = false;
        for (let i = 0; i < nearbyObs.length; i++) {
            const obs = nearbyObs[i];
            if (!obs || (!obs.isBlack && !obs.isDestructible && !obs.isBrick)) continue;
            if (tx + coreR >= obs.left && tx - coreR <= obs.right &&
                ty + coreR >= obs.top && ty - coreR <= obs.bottom) {
                blocked = true;
                break;
            }
        }
        if (!blocked) {
            posX = tx;
            posY = ty;
            found = true;
            break;
        }
    }

    if (!found && Math.hypot(posX - gameState.playerX, posY - gameState.playerY) < 220) {
        return null;
    }

    const violet = createEnemy('violet', posX, posY, { id: fixedEnemyId, rng });
    if (typeof updateEnemyActivity === 'function') {
        updateEnemyActivity();
    }
    return violet;
}

function ensureVioletEnemiesInFrontier() {
    if (typeof VIOLET_BEAST_LOGIC === 'undefined' || typeof regionState === 'undefined') return;
    const playerRegion = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
    const playerRegionDist = Math.abs(playerRegion.x) + Math.abs(playerRegion.y);
    if (playerRegionDist < 3) return;

    const maxViolet = VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.maxCount || 4;
    if (Number(gameState.violetEnemiesCount || 0) >= maxViolet) return;

    const candidates = [];
    for (const [, regionData] of regionState.loadedRegions) {
        if (!VIOLET_BEAST_LOGIC.isVioletSpawnRegion(regionData.x, regionData.y)) continue;
        const alreadyHas = (gameState.enemies || []).some(
            e => e && e.type === 'violet' && !e.deadClass &&
                Math.floor(e.x / REGION_WIDTH) === regionData.x &&
                Math.floor(e.y / REGION_HEIGHT) === regionData.y
        );
        if (alreadyHas) continue;
        const dx = Math.abs(regionData.x - playerRegion.x);
        const dy = Math.abs(regionData.y - playerRegion.y);
        candidates.push({ x: regionData.x, y: regionData.y, dist: dx + dy });
    }

    candidates.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < candidates.length; i++) {
        if (Number(gameState.violetEnemiesCount || 0) >= maxViolet) break;
        createVioletEnemyInRegion(candidates[i].x, candidates[i].y);
    }
}

const SPECIAL_EVENT_WAVE_MAX_RADIUS = 150;
const SPECIAL_EVENT_WAVE_DURATION_MS = 360;
// Dano del frente: el doble exacto de la onda de la bazooka (areaDamage 11
// -> 22). Se deriva del dato de la bazooka y no de un numero suelto para que la
// relacion no se desincronice si alguien reequilibra la bazooka. La onda del
// evento atraviesa paredes y barre 150px, asi que tiene que pegar mas fuerte
// que una sola explosion de 60px de radio.
const SPECIAL_EVENT_WAVE_DAMAGE = (typeof WEAPON_SYSTEM !== 'undefined' && WEAPON_SYSTEM && WEAPON_SYSTEM.BAZOOKA && Number.isFinite(WEAPON_SYSTEM.BAZOOKA.areaDamage))
    ? WEAPON_SYSTEM.BAZOOKA.areaDamage * 2
    : 22;
let specialEventWaveActive = false;
let specialEventWavePending = false;
// Token de propiedad de la onda: cada frente incrementa el contador, asi un
// paso de una onda vieja que llega tarde solo puede limpiar SUS banderas. Si
// una onda nueva ya arranco en la partida reiniciada, esas banderas son suyas.
let specialEventWaveToken = 0;

function resetSpecialEventState() {
    specialEventWaveActive = false;
    specialEventWavePending = false;
    specialEventWaveToken++;
}

// Distancia desde el centro del frente hasta el rectangulo del obstaculo. Se usa
// la caja real y no center + halfSize (como hace la bazooka) para que un muro
// largo que asoma dentro del frente cuente como alcanzado.
function getObstacleReachDistance(x, y, obstacle) {
    const collisionSystem = window.CollisionSystem;
    let bounds = null;
    if (collisionSystem && typeof collisionSystem.getObstacleBounds === 'function') {
        bounds = collisionSystem.getObstacleBounds(obstacle);
    }
    if (!bounds) {
        const halfWidth = (obstacle.width || 8) / 2;
        const halfHeight = (obstacle.height || 8) / 2;
        bounds = {
            left: obstacle.x - halfWidth,
            right: obstacle.x + halfWidth,
            top: obstacle.y - halfHeight,
            bottom: obstacle.y + halfHeight,
        };
    }

    const nearestX = Math.max(bounds.left, Math.min(x, bounds.right));
    const nearestY = Math.max(bounds.top, Math.min(y, bounds.bottom));
    return Math.hypot(x - nearestX, y - nearestY);
}

function applySpecialEventWaveDamage(x, y) {
    // Un reinicio (tecla R) reemplaza gameState por completo. Guardar la
    // referencia permite detectar el cambio y abandonar los pasos viejos.
    const waveState = gameState;
    const waveToken = ++specialEventWaveToken;
    specialEventWaveActive = true;
    const hitEnemies = new Set();
    const hitObstacles = new Set();
    const steps = 6;
    const stepDuration = SPECIAL_EVENT_WAVE_DURATION_MS / steps;

    for (let step = 1; step <= steps; step++) {
        setTimeout(() => {
            // Un reinicio (tecla R) reemplaza gameState por completo: los pasos
            // pendientes de la onda anterior no deben tocar la partida nueva.
            if (gameState !== waveState) {
                // La partida se reinicio: la onda vieja ya no tiene sentido y
                // no debe tocar la partida nueva. Solo libera las banderas si
                // todavia le pertenecen; si otra onda ya arranco en la partida
                // nueva, esas banderas son suyas y pisarlas dejaria dos
                // eventos concurrentes con naranjas trabadas.
                if (waveToken === specialEventWaveToken) {
                    specialEventWaveActive = false;
                    specialEventWavePending = false;
                }
                return;
            }

            try {
                const frontRadius = SPECIAL_EVENT_WAVE_MAX_RADIUS * (step / steps);

                for (let i = gameState.enemies.length - 1; i >= 0; i--) {
                    const enemy = gameState.enemies[i];
                    if (enemy.merging === true || hitEnemies.has(enemy)) continue;
                    // Enemigos sin posicion finita son artefactos de spawn fuera
                    // de pantalla: quedan fuera del alcance de la onda.
                    if (!Number.isFinite(enemy.x) || !Number.isFinite(enemy.y)) continue;

                    const distance = Math.hypot(enemy.x - x, enemy.y - y);
                    const hitRadius = getEnemyCollisionRadius(enemy);
                    if (distance <= frontRadius + hitRadius) {
                        hitEnemies.add(enemy);
                        const impactAngle = Math.atan2(enemy.y - y, enemy.x - x);
                        WEAPON_SYSTEM.createAreaDamageEffect(enemy.x, enemy.y);

                        if (handleEnemyHit(enemy, SPECIAL_EVENT_WAVE_DAMAGE, impactAngle, {
                            fromSpecialEventWave: true,
                            triggerSpecialEvent: false
                        })) {
                            gameState.enemies.splice(i, 1);
                            gameState.currentEnemyCount--;
                        }
                    } else if (enemy.type === 'blue' && distance <= frontRadius + getEnemyOuterRadius(enemy)) {
                        enemy.auraSlowUntil = Math.max(enemy.auraSlowUntil || 0, Date.now() + 550);
                    }
                }
                // La honda tambien derriba muros de ladrillo, igual que la
                // explosion de la bazooka: el evento no queda solo en damagear enemigos.
                // Cada muro recibe un solo golpe por onda porque el frente pasa una vez
                // por lugar, asi que un ladrillo con vida alta aguanta la pasada.
                for (let i = gameState.obstacles.length - 1; i >= 0; i--) {
                    const obstacle = gameState.obstacles[i];
                    if (!obstacle || obstacle.isDestructible !== true) continue;
                    if (hitObstacles.has(obstacle)) continue;
                    // Sin vida no hay nada que damagear: un destructible sin health es
                    // un artefacto de spawn, no un ladrillo.
                    if (!Number.isFinite(obstacle.health)) continue;
                
                    if (getObstacleReachDistance(x, y, obstacle) > frontRadius) continue;
                
                    hitObstacles.add(obstacle);
                    obstacle.health -= SPECIAL_EVENT_WAVE_DAMAGE;
                    const damageLevel = BRICK_SYSTEM.BRICK_HEALTH - obstacle.health;
                    BRICK_SYSTEM.createBrickImpactEffect(obstacle.x, obstacle.y, damageLevel);
                    BRICK_SYSTEM.applyDamageVisual(obstacle.element, damageLevel);
                
                    if (obstacle.health <= 0) {
                        BRICK_SYSTEM.destroyBrick(obstacle, i);
                    } else if (typeof BRICK_SYSTEM.syncBrickDamage === 'function') {
                        BRICK_SYSTEM.syncBrickDamage(obstacle, obstacle.x, obstacle.y);
                    }
                }
            } finally {
                // El cierre va en finally: si createAreaDamageEffect o
                // handleEnemyHit lanzan, la bandera debe liberarse igual o el
                // evento especial quedaria deshabilitado en toda la sesion.
                if (step === steps) {
                    specialEventWaveActive = false;
                    const pending = specialEventWavePending;
                    specialEventWavePending = false;
                    if (pending) startSpecialEvent();
                }
            }
        }, stepDuration * step);
    }
}

function formatSpecialEventPoint(point) {
    const x = Math.round(point.x * 10) / 10;
    const y = Math.round(point.y * 10) / 10;
    return `${x} ${y}`;
}
    
function serializeSpecialEventPath(points) {
    const [start, ...segments] = points;
    return `M ${formatSpecialEventPoint(start)} ${segments
        .map(point => `L ${formatSpecialEventPoint(point)}`)
        .join(' ')}`;
}
    
function generateSpecialEventBolts(random = Math.random) {
    const fullTurn = Math.PI * 2;
    const trunkCount = 6 + Math.floor(random() * 4);
    const baseAngle = random() * fullTurn;
    const sectorAngle = fullTurn / trunkCount;
    const primaryPoints = [];
    const secondaryPoints = [];
    const trunks = [];

    for (let trunkIndex = 0; trunkIndex < trunkCount; trunkIndex++) {
        const segmentCount = 10 + Math.floor(random() * 5);
        const trunkLength = 128 + random() * 22;
        const segmentLength = trunkLength / segmentCount;
        let angle = baseAngle + trunkIndex * sectorAngle
            + (random() - 0.5) * sectorAngle * 0.35;
        const points = [{ x: 0, y: 0 }];

        for (let segmentIndex = 0; segmentIndex < segmentCount; segmentIndex++) {
            if (segmentIndex > 0) {
                angle += (random() - 0.5) * 0.6;
                if (random() < 0.35) {
                    angle += (random() < 0.5 ? -1 : 1) *
                        (0.5 + random() * 0.5);
                }
            }

            const previous = points[points.length - 1];
            const stepLength = segmentLength * (0.7 + random() * 0.6);
            points.push({
                x: previous.x + Math.cos(angle) * stepLength,
                y: previous.y + Math.sin(angle) * stepLength
            });
        }

        primaryPoints.push(points);
        trunks.push(points);
    }

    trunks.forEach(trunk => {
        const latestOriginIndex = Math.max(
            4,
            Math.floor((trunk.length - 1) * 0.55)
        );
        const firstOriginIndex = 3 + Math.floor(
            random() * Math.max(1, latestOriginIndex - 3)
        );
        const originIndexes = [...new Set([firstOriginIndex, latestOriginIndex])];

        originIndexes.forEach(originIndex => {
            const origin = trunk[originIndex];
            const previous = trunk[Math.max(0, originIndex - 1)];
            const next = trunk[Math.min(trunk.length - 1, originIndex + 1)];
            const trunkDirection = Math.atan2(
                next.y - previous.y,
                next.x - previous.x
            );
            const side = random() < 0.5 ? -1 : 1;
            const divergence = 0.5 + random() * 0.8;
            const branchSegmentCount = 2 + Math.floor(random() * 4);
            const branchPoints = [origin];
            let branchAngle = trunkDirection + side * divergence;

            for (let segmentIndex = 0; segmentIndex < branchSegmentCount; segmentIndex++) {
                if (segmentIndex > 0) {
                    branchAngle += (random() - 0.5) * 0.55;
                }

                const branchPoint = branchPoints[branchPoints.length - 1];
                const stepLength = 7 + random() * 5;
                branchPoints.push({
                    x: branchPoint.x + Math.cos(branchAngle) * stepLength,
                    y: branchPoint.y + Math.sin(branchAngle) * stepLength
                });
            }

            secondaryPoints.push(branchPoints);

            // Segundo nivel: la rama vuelve a bifurcarse para que el conjunto
            // lea como arbol ramificado y no como una estrella de radios.
            if (random() < 0.65) {
                const subOriginIndex = 1 + Math.floor(
                    random() * Math.max(1, branchPoints.length - 2)
                );
                const subOrigin = branchPoints[subOriginIndex];
                const subPrevious = branchPoints[Math.max(0, subOriginIndex - 1)];
                const subNext = branchPoints[Math.min(branchPoints.length - 1, subOriginIndex + 1)];
                const branchDirection = Math.atan2(
                    subNext.y - subPrevious.y,
                    subNext.x - subPrevious.x
                );
                const subSide = random() < 0.5 ? -1 : 1;
                let subAngle = branchDirection + subSide * (0.45 + random() * 0.675);
                const subSegmentCount = 1 + Math.floor(random() * 3);
                const subPoints = [subOrigin];

                for (let subIndex = 0; subIndex < subSegmentCount; subIndex++) {
                    if (subIndex > 0) {
                        subAngle += (random() - 0.5) * 0.55;
                    }

                    const subPreviousPoint = subPoints[subPoints.length - 1];
                    const subStepLength = 5 + random() * 4;
                    subPoints.push({
                        x: subPreviousPoint.x + Math.cos(subAngle) * subStepLength,
                        y: subPreviousPoint.y + Math.sin(subAngle) * subStepLength
                    });
                }

                secondaryPoints.push(subPoints);
            }
        });
    });

    const allPoints = [...primaryPoints, ...secondaryPoints];
    const maxAbs = allPoints.reduce((max, points) => {
        for (const point of points) {
            max = Math.max(max, Math.abs(point.x), Math.abs(point.y));
        }
        return max;
    }, 0);
    const coordinateLimit = 150;

    if (maxAbs > coordinateLimit) {
        const scale = coordinateLimit / maxAbs;
        const scaledPoints = new Set();
        for (const points of allPoints) {
            for (const point of points) {
                if (scaledPoints.has(point)) continue;
                scaledPoints.add(point);
                point.x *= scale;
                point.y *= scale;
            }
        }
    }

    return {
        primary: primaryPoints.map(serializeSpecialEventPath),
        secondary: secondaryPoints.map(serializeSpecialEventPath),
    };
}

function createSpecialEventExplosion(x, y) {
    const lightning = document.createElement('div');
    lightning.className = 'special-event-lightning';
    lightning.setAttribute('aria-hidden', 'true');
    lightning.style.left = `${x}px`;
    lightning.style.top = `${y}px`;

    const generatedBolts = generateSpecialEventBolts(Math.random);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '-160 -160 320 320');
    svg.setAttribute('class', 'special-event-lightning-svg');
    svg.setAttribute('focusable', 'false');
    svg.innerHTML = `
        <circle class="special-event-lightning-halo" cx="0" cy="0" r="72"></circle>
        <circle class="special-event-lightning-ring" cx="0" cy="0" r="48"></circle>
        <circle class="special-event-lightning-core" cx="0" cy="0" r="22"></circle>
        <g class="special-event-bolts" transform="scale(0.42)">
        </g>
    `;

    const boltGroup = svg.querySelector('.special-event-bolts');
    for (const pathData of generatedBolts.primary) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'special-event-bolt');
        path.setAttribute('d', pathData);
        boltGroup.appendChild(path);
    }

    for (const pathData of generatedBolts.secondary) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'special-event-bolt secondary');
        path.setAttribute('d', pathData);
        boltGroup.appendChild(path);
    }

    lightning.appendChild(svg);
    worldContainer.appendChild(lightning);
    gameContainer.classList.add('screen-shake');

    setTimeout(() => {
        lightning.remove();
        // Dos descargas pueden solaparse (por ejemplo, dos pulsaciones de T).
        // Cada timer quita su nodo, pero la clase de screen-shake solo se
        // retira cuando ya no queda ninguna descarga viva.
        if (!worldContainer.querySelector('.special-event-lightning')) {
            gameContainer.classList.remove('screen-shake');
        }
    }, 950);

    applySpecialEventWaveDamage(x, y);
}

function startSpecialEvent() {
    // Un evento ya activo no debe iniciar otra cadena de merge: los
    // proyectiles que ya estaban en vuelo pueden seguir durante la
    // animación y volverían a activar este bloque.
    if (gameState.isSpecialEvent || gameState.mergingEnemies || gameState.blackTurboActive) return;
    // La onda de un evento que acaba de terminar no puede encadenar otro evento
    // en medio, pero el hito de 25 impactos tampoco puede perderse: queda
    // pendiente y se dispara en cuanto termina la onda.
    if (specialEventWaveActive) {
        specialEventWavePending = true;
        return;
    }

    gameState.isSpecialEvent = true;
    gameState.mergingEnemies = true;
    gameState.fuchsiaEnemiesCount++;
    
    gameState.enemies.forEach(enemy => {
        if (enemy.type === 'orange' && enemy.active) {
            if (enemy.element) enemy.element.classList.add('merging');
            enemy.merging = true;
            enemy.absorbedByVioletId = null;
        }
    });
    
    setTimeout(mergeEnemiesToCenter, 500);
}

function mergeEnemiesToCenter() {
    // Un reinicio o un evento cancelado puede dejar un callback viejo en
    // la cola. No debe resucitar la animación después de finalizada.
    if (!gameState.mergingEnemies) return;

    const mergeSpeed = 3;
    const enemiesToRemove = [];
    const activeEnemies = getActiveEnemies();

    for (const enemy of activeEnemies) {
        if (enemy.type !== 'orange' || !enemy.merging) continue;

        const dx = gameState.playerX - enemy.x;
        const dy = gameState.playerY - enemy.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > 30) {
            enemy.x += (dx / distance) * mergeSpeed;
            enemy.y += (dy / distance) * mergeSpeed;
            if (enemy.element) {
                enemy.element.style.left = `${enemy.x - enemy.radius}px`;
                enemy.element.style.top = `${enemy.y - enemy.radius}px`;
            }
        } else {
            // Marcarlo antes de quitarlo evita que una referencia vieja
            // vuelva a considerarlo parte de la fusión.
            enemy.merging = false;
            enemiesToRemove.push(enemy);
        }
    }

    for (const enemy of enemiesToRemove) {
        const index = gameState.enemies.indexOf(enemy);
        if (index === -1) continue;

        const removedEnemy = gameState.enemies[index];
        if (removedEnemy.element) removedEnemy.element.remove();
        gameState.enemies.splice(index, 1);
        gameState.currentEnemyCount = Math.max(0, gameState.currentEnemyCount - 1);
    }

    // Consultar el estado actual, no el snapshot activeEnemies: los
    // enemigos eliminados ya no deben mantener viva la animación para
    // siempre. Este era el origen del bloqueo del evento especial.
    const stillMerging = gameState.enemies.some(
        enemy => enemy.type === 'orange' && enemy.merging
    );

    if (!stillMerging) {
        finishSpecialEvent();
    } else {
        requestAnimationFrame(mergeEnemiesToCenter);
    }
}

function finishSpecialEvent() {
    gameState.isSpecialEvent = false;
    gameState.mergingEnemies = false;
    
    let existingFuchsiaCount = gameState.enemies.filter(e => e.type === 'fuchsia').length;
    let fuchsiaToCreate = gameState.fuchsiaEnemiesCount - existingFuchsiaCount;
    
    for (let i = 0; i < fuchsiaToCreate; i++) {
        let fuchsiaEnemy = null;
        let attempts = 0;
        
        while (!fuchsiaEnemy && attempts < 80) {
            const region = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
            let posX = region.x * REGION_WIDTH + Math.random() * (REGION_WIDTH - 40) + 20;
            let posY = region.y * REGION_HEIGHT + Math.random() * (REGION_HEIGHT - 40) + 20;
            const radius = 20;
            
            let positionValid = true;
            for (let obstacle of gameState.obstacles) {
                if (obstacle.isBlack || obstacle.isDestructible) {
                    if (posX + radius >= obstacle.left && posX - radius <= obstacle.right && 
                        posY + radius >= obstacle.top && posY - radius <= obstacle.bottom) {
                        positionValid = false;
                        break;
                    }
                }
            }
            
            if (positionValid) {
                fuchsiaEnemy = createEnemy('fuchsia', posX, posY);
            }
            attempts++;
        }
        
        if (!fuchsiaEnemy) {
            const region = getRegionFromWorldCoords(gameState.playerX, gameState.playerY);
            let posX = region.x * REGION_WIDTH + Math.random() * (REGION_WIDTH - 40) + 20;
            let posY = region.y * REGION_HEIGHT + Math.random() * (REGION_HEIGHT - 40) + 20;
            fuchsiaEnemy = createEnemy('fuchsia', posX, posY);
        }
    }
    
    gameState.orangeEnemiesToCreate = 2;
    for (let i = 0; i < gameState.orangeEnemiesToCreate; i++) {
        createEnemy('orange');
    }
    
    if (shouldCreateGreenEnemy()) {
        createGreenEnemy();
    }

    // El relámpago marca la culminación de la fusión, no su inicio.
    createSpecialEventExplosion(gameState.playerX, gameState.playerY);
}

function detectBorderCollisions() {
    // En mundo infinito, no hay bordes del mundo
}

function getEnemySpeedFactor(enemy, now) {
    if (enemy && enemy.type === 'violet') {
        const slowZones = Number(enemy.slowZonesCount || 0);
        if (slowZones <= 0) return 1;
        return slowZones === 1 ? 0.80 : 0.70;
    }
    if (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.computeBlueBeastSpeedFactor) {
        return BLUE_BEAST_LOGIC.computeBlueBeastSpeedFactor(enemy, now);
    }
    if (enemy && enemy.slowZonesCount > 0) {
        return Math.pow(0.5, Math.min(3, enemy.slowZonesCount));
    }
    return 1;
}

function separateBlueEnemyCores(activeEnemies) {
    if (typeof BLUE_BEAST_LOGIC === 'undefined' || !BLUE_BEAST_LOGIC.resolveBlueBeastCoreSeparation) return;
    const blueEnemies = [];
    for (let i = 0; i < activeEnemies.length; i++) {
        const e = activeEnemies[i];
        if (e && e.type === 'blue' && !e.deadClass) blueEnemies.push(e);
    }
    if (blueEnemies.length >= 2) {
        BLUE_BEAST_LOGIC.resolveBlueBeastCoreSeparation(blueEnemies);
    }
}

function detectEnemyCollisions() {
    const activeEnemies = getActiveEnemies();
    const now = Date.now();
    
    activeEnemies.forEach(enemy => {
        enemy.prevX = enemy.x;
        enemy.prevY = enemy.y;
    });
    
    activeEnemies.forEach(enemy => {
        if (!gameState.mergingEnemies) {
            if (enemy.absorbedByVioletId) {
                const host = gameState.enemies.find(v => v && v.id === enemy.absorbedByVioletId && !v.deadClass);
                if (host && typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.computeAbsorbedTargetStep) {
                    const step = VIOLET_BEAST_LOGIC.computeAbsorbedTargetStep(host, enemy, host.auraRadii, 1);
                    enemy.x = step.x;
                    enemy.y = step.y;
                    return;
                }
                enemy.absorbedByVioletId = null;
            }
            const speedFactor = getEnemySpeedFactor(enemy, now);
            enemy.x += enemy.speedX * speedFactor;
            enemy.y += enemy.speedY * speedFactor;
        }
    });

    if (!gameState.mergingEnemies) {
        separateBlueEnemyCores(activeEnemies);
    }
}

function detectObstacleCollisions() {
    const activeEnemies = getActiveEnemies();

    for (const enemy of activeEnemies) {
        const prevX = Number.isFinite(enemy.prevX) ? enemy.prevX : enemy.x;
        const prevY = Number.isFinite(enemy.prevY) ? enemy.prevY : enemy.y;
        const radius = getEnemyCollisionRadius(enemy);
        const result = sweepEntityAgainstObstacles(
            prevX,
            prevY,
            enemy.x,
            enemy.y,
            radius
        );

        if (result.collision) {
            if (enemy.type === 'violet') {
                const targetX = enemy.x;
                const targetY = enemy.y;
                const slideX = sweepEntityAgainstObstacles(prevX, prevY, targetX, prevY, radius);
                const slideY = sweepEntityAgainstObstacles(prevX, prevY, prevX, targetY, radius);
                const dxMove = Math.abs(targetX - prevX);
                const dyMove = Math.abs(targetY - prevY);
                if (!slideX.collision && (!slideY.collision ? dxMove >= dyMove : true)) {
                    enemy.x = targetX;
                    enemy.y = prevY;
                } else if (!slideY.collision) {
                    enemy.x = prevX;
                    enemy.y = targetY;
                } else {
                    enemy.x = result.x;
                    enemy.y = result.y;
                }
            } else {
                enemy.x = result.x;
                enemy.y = result.y;
            }
        }
    }
}

// ========== SPATIAL HASH COLLISION SYSTEM ==========
// Sistema paralelo para colisiones O(n) usando spatial hash grid
// Se activa con gameState.useSpatialHash = true
// NOTA: Original detectEnemyCollisions() NO hace enemy-enemy collision,
// solo mueve enemigos. Este sistema replica ese comportamiento exacto.

function detectEnemyCollisions_Spatial() {
    // Rebuild grid cada frame
    SPATIAL_HASH.clear();
    const activeEnemies = getActiveEnemies();
    const now = Date.now();
    
    // Insert all alive enemies into grid
    for (let i = 0; i < activeEnemies.length; i++) {
        const enemy = activeEnemies[i];
        SPATIAL_HASH.insert(i, enemy.x, enemy.y);
        enemy.prevX = enemy.x;
        enemy.prevY = enemy.y;
    }
    
    // Move enemies (with blue inner-core separation for bestiAzul & violet drag for absorbed beasts)
    for (let i = 0; i < activeEnemies.length; i++) {
        const enemy = activeEnemies[i];
        if (gameState.mergingEnemies) continue;

        if (enemy.absorbedByVioletId) {
            const host = gameState.enemies.find(v => v && v.id === enemy.absorbedByVioletId && !v.deadClass);
            if (host && typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.computeAbsorbedTargetStep) {
                const step = VIOLET_BEAST_LOGIC.computeAbsorbedTargetStep(host, enemy, host.auraRadii, 1);
                enemy.x = step.x;
                enemy.y = step.y;
                continue;
            }
            enemy.absorbedByVioletId = null;
        }
        
        const speedFactor = getEnemySpeedFactor(enemy, now);
        
        enemy.x += enemy.speedX * speedFactor;
        enemy.y += enemy.speedY * speedFactor;
    }

    if (!gameState.mergingEnemies) {
        separateBlueEnemyCores(activeEnemies);
    }
}

// Validation helper: run both systems and compare
function validateSpatialHashRegression() {
    if (!window.SPATIAL_HASH) return { error: 'SPATIAL_HASH not loaded' };
    
    const mismatches = [];
    const testFrames = 50;
    
    // Save original state
    const originalUseSpatialHash = gameState.useSpatialHash;
    
    for (let frame = 0; frame < testFrames; frame++) {
        // Backup enemy positions
        const activeEnemies = getActiveEnemies();
        const backup = activeEnemies.map(e => ({ x: e.x, y: e.y, speedX: e.speedX, speedY: e.speedY }));
        
        // Run OLD system
        gameState.useSpatialHash = false;
        detectEnemyCollisions();
        const oldPositions = activeEnemies.map(e => ({ x: e.x, y: e.y }));
        
        // Restore
        for (let i = 0; i < activeEnemies.length; i++) {
            activeEnemies[i].x = backup[i].x;
            activeEnemies[i].y = backup[i].y;
            activeEnemies[i].speedX = backup[i].speedX;
            activeEnemies[i].speedY = backup[i].speedY;
        }
        
        // Run NEW system
        gameState.useSpatialHash = true;
        detectEnemyCollisions_Spatial();
        const newPositions = activeEnemies.map(e => ({ x: e.x, y: e.y }));
        
        // Compare
        for (let i = 0; i < activeEnemies.length; i++) {
            const dx = oldPositions[i].x - newPositions[i].x;
            const dy = oldPositions[i].y - newPositions[i].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 0.5) { // Tolerancia 0.5px
                mismatches.push({ frame, enemyIndex: i, dist, old: oldPositions[i], new: newPositions[i] });
            }
        }
        
        // Step simulation forward
        stepSimulationFrame();
    }
    
    // Restore flag
    gameState.useSpatialHash = originalUseSpatialHash;
    
    return { 
        passed: mismatches.length === 0, 
        mismatches,
        totalFrames: testFrames
    };
}

function stepSimulationFrame() {
    // Minimal step to advance game state for validation
    if (gameState.gameActive && !gameState.mergingEnemies) {
        updateProjectiles();
        updateEnemies(1/60);
    }
}

const _slowNearbyScratch = [];
const _slowZonesScratch = [];
const _seenSlowZonesScratch = new Set();
const _entityObsNearbyScratch = [];
const _entityObsSeenScratch = new Set();

function detectSlowZones() {
    gameState.playerSlowZonesCount = 0;
    
    // Recolectar las slow-zones cercanas al player UNA sola vez por frame.
    // Los enemigos están cerca del jugador, así que reutilizamos el mismo array
    // para todos en vez de crear un getNearbyObstacles por enemigo (evita ~200 arrays/frame).
    const nearbyObstacles = obstacleGrid.getNearbyObstacles(gameState.playerX, gameState.playerY, 400, _slowNearbyScratch);
    _slowZonesScratch.length = 0;
    _seenSlowZonesScratch.clear();
    for (let i = 0; i < nearbyObstacles.length; i++) {
        const obstacle = nearbyObstacles[i];
        if (obstacle && obstacle.isSlow && !_seenSlowZonesScratch.has(obstacle)) {
            _seenSlowZonesScratch.add(obstacle);
            _slowZonesScratch.push(obstacle);
        }
    }
    const slowZones = _slowZonesScratch;
    
    const isBluePlayer = Boolean(
        gameState.bluePlayerActive ||
        (player && player.classList.contains('blue-player'))
    );

    // Jugador (si ya es triángulo azul tras el Turbo Negro, las zonas azules no lo afectan)
    if (!isBluePlayer) {
        for (let i = 0; i < slowZones.length; i++) {
            const obstacle = slowZones[i];
            if (gameState.playerX >= obstacle.left && gameState.playerX <= obstacle.right && 
                gameState.playerY >= obstacle.top && gameState.playerY <= obstacle.bottom) {
                gameState.playerSlowZonesCount++;
            }
        }
    }
    
    // Cap: el CSS solo define slowed (≥1) y slowed2 (≥3). Más de 3 no tiene sentido visual
    // ni de gameplay: 0.5^3 = 12.5% velocidad mínima. Evita acumulación excesiva en zonas
    // con muchos solapados (antes llegaba a 6 = 1.56% velocidad = "no se mueve").
    if (gameState.playerSlowZonesCount > 3) gameState.playerSlowZonesCount = 3;
    
    const nextSlowTier = gameState.playerSlowZonesCount >= 3 ? 2 : (gameState.playerSlowZonesCount >= 1 ? 1 : 0);
    if (window._lastPlayerSlowTier !== nextSlowTier) {
        window._lastPlayerSlowTier = nextSlowTier;
        player.classList.remove('slowed', 'slowed2');
        if (nextSlowTier === 2) {
            player.classList.add('slowed2');
        } else if (nextSlowTier === 1) {
            player.classList.add('slowed');
        }
    }
    
    const activeEnemies = getActiveEnemies();
    const now = Date.now();
    const overlapFn = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.circleOverlapsRect)
        ? BLUE_BEAST_LOGIC.circleOverlapsRect
        : null;
    
    for (let eIdx = 0; eIdx < activeEnemies.length; eIdx++) {
        const enemy = activeEnemies[eIdx];
        enemy.slowZonesCount = 0;
        enemy.auraSlowContacts = 0;
        enemy.auraSlowed = false;

        if (enemy.type === 'blue') {
            const outerR = getEnemyOuterRadius(enemy);
            const nearbyBlueObs = obstacleGrid.getNearbyObstacles(enemy.x, enemy.y, outerR + 12, _entityObsNearbyScratch);
            _entityObsSeenScratch.clear();
            for (let i = 0; i < nearbyBlueObs.length; i++) {
                const obstacle = nearbyBlueObs[i];
                if (!obstacle || _entityObsSeenScratch.has(obstacle)) continue;
                _entityObsSeenScratch.add(obstacle);
                const overlaps = overlapFn
                    ? overlapFn(enemy.x, enemy.y, outerR, obstacle)
                    : (enemy.x + outerR >= obstacle.left && enemy.x - outerR <= obstacle.right &&
                       enemy.y + outerR >= obstacle.top && enemy.y - outerR <= obstacle.bottom);
                if (!overlaps) continue;
                if (obstacle.isSlow) {
                    enemy.slowZonesCount++;
                } else if (obstacle.isBlack || obstacle.isDestructible) {
                    enemy.auraSlowContacts++;
                }
            }

            // Contacto del círculo celeste exterior contra el jugador u otros enemigos ralentiza a la bestiAzul
            const playerDistSq = (gameState.playerX - enemy.x) ** 2 + (gameState.playerY - enemy.y) ** 2;
            const playerAuraDist = outerR + 12;
            if (playerDistSq < playerAuraDist * playerAuraDist) {
                enemy.auraSlowContacts++;
            }

            for (let k = 0; k < activeEnemies.length; k++) {
                const other = activeEnemies[k];
                if (!other || other === enemy || other.deadClass) continue;
                const otherR = getEnemyCollisionRadius(other);
                const touchR = outerR + otherR;
                const dx = other.x - enemy.x;
                const dy = other.y - enemy.y;
                if (dx * dx + dy * dy < touchR * touchR) {
                    enemy.auraSlowContacts++;
                    break;
                }
            }

            enemy.auraSlowed = (enemy.slowZonesCount > 0) ||
                (enemy.auraSlowContacts > 0) ||
                ((enemy.auraSlowUntil || 0) > now);
        } else if (enemy.type === 'violet') {
            // La aureola violeta atraviesa zonas azules (no las rodea como muro) y se ralentiza al tocarlas
            const outerR = getEnemyOuterRadius(enemy);
            const nearbyVioletObs = obstacleGrid.getNearbyObstacles(enemy.x, enemy.y, outerR + 12, _entityObsNearbyScratch);
            _entityObsSeenScratch.clear();
            const hasAuraTest = typeof VIOLET_BEAST_LOGIC !== 'undefined' &&
                VIOLET_BEAST_LOGIC.isPointInsideAdaptiveAura &&
                Array.isArray(enemy.auraRadii);
            for (let i = 0; i < nearbyVioletObs.length; i++) {
                const obstacle = nearbyVioletObs[i];
                if (!obstacle || !obstacle.isSlow || _entityObsSeenScratch.has(obstacle)) continue;
                _entityObsSeenScratch.add(obstacle);
                const closestX = Math.max(obstacle.left, Math.min(enemy.x, obstacle.right));
                const closestY = Math.max(obstacle.top, Math.min(enemy.y, obstacle.bottom));
                const touchesAura = hasAuraTest
                    ? VIOLET_BEAST_LOGIC.isPointInsideAdaptiveAura(closestX, closestY, enemy.x, enemy.y, enemy.auraRadii, outerR, 0)
                    : (overlapFn
                        ? overlapFn(enemy.x, enemy.y, outerR, obstacle)
                        : (enemy.x + outerR >= obstacle.left && enemy.x - outerR <= obstacle.right &&
                           enemy.y + outerR >= obstacle.top && enemy.y - outerR <= obstacle.bottom));
                if (touchesAura) {
                    enemy.slowZonesCount++;
                }
            }
            enemy.auraSlowed = enemy.slowZonesCount > 0;
        } else {
            // Chequear contra las slow-zones ya recolectadas (sin crear arrays por enemigo)
            for (let obstacle of slowZones) {
                if (enemy.x >= obstacle.left && enemy.x <= obstacle.right && 
                    enemy.y >= obstacle.top && enemy.y <= obstacle.bottom) {
                    enemy.slowZonesCount++;
                }
            }
        }
        
        if (enemy.element) {
            enemy.element.classList.remove('slowed', 'slowed2');
            if (enemy.slowZonesCount >= 3) {
                enemy.element.classList.add('slowed2');
            } else if (enemy.slowZonesCount >= 1) {
                enemy.element.classList.add('slowed');
            }
        }
    }
}

function detectAndApplyRubbleEffect() {
    const now = Date.now();
    
    if (now - gameState.lastRubbleCheck < 50) {
        return;
    }
    
    gameState.lastRubbleCheck = now;
    
    const isOnRubble = RUBBLE_SYSTEM.checkPlayerOnRubble(gameState.playerX, gameState.playerY);
    gameState.isOnRubble = isOnRubble;
    
    if (gameState.turboActive) {
        gameState.rubbleDeviationX = 0;
        gameState.rubbleDeviationY = 0;
        return;
    }
    
    if (isOnRubble) {
        // SONIDO: Pasos sobre escombros
        if ((gameState.keys['w'] || gameState.keys['s'] || gameState.keys['a'] || gameState.keys['d']) && 
            window.SOUND_SYSTEM && Date.now() - gameState.lastDebrisSound > 400) {
            SOUND_SYSTEM.play('debris_step', 0.3, 0.8 + Math.random() * 0.4);
            gameState.lastDebrisSound = Date.now();
        }

        const deviation = RUBBLE_SYSTEM.applyUnstableEffect(gameState.playerX, gameState.playerY, gameState.playerSpeed);
        gameState.rubbleDeviationX = deviation.x;
        gameState.rubbleDeviationY = deviation.y;
        gameState.rubbleEffectActive = true;
    } else {
        if (gameState.rubbleEffectActive) {
            gameState.rubbleDeviationX *= 0.8;
            gameState.rubbleDeviationY *= 0.8;
            
            if (Math.abs(gameState.rubbleDeviationX) < 0.01 && Math.abs(gameState.rubbleDeviationY) < 0.01) {
                gameState.rubbleDeviationX = 0;
                gameState.rubbleDeviationY = 0;
                gameState.rubbleEffectActive = false;
            }
        }
    }
}

function detectAndApplyCorpseEffect() {
    const isInCorpse = DIRECTED_CORPSE_SYSTEM.checkPlayerInCorpse(gameState.playerX, gameState.playerY);
    gameState.isInCorpse = isInCorpse;
    
    if (isInCorpse) {
        if (!player.classList.contains('pestilent')) {
            player.classList.add('pestilent');
        }
    } else {
        if (player.classList.contains('pestilent') && !gameState.isOnRubble) {
            player.classList.remove('pestilent');
        }
    }
}

function tryDestroyObstacle(obstacle, index, forceDestroy = false) {
    if (index === -1) index = gameState.obstacles.indexOf(obstacle);
    if (index === -1) return;
    
    // Si NO es Turbo Negro (ni limpieza forzada de desacople) y NO es destructible, no hacemos nada
    if (!forceDestroy && !gameState.blackTurboActive && !obstacle.isDestructible) return;
    
    // Verificamos si en ese índice realmente está ese objeto
    if (index !== -1 && gameState.obstacles[index] !== obstacle) {
        index = gameState.obstacles.indexOf(obstacle);
    }
    
    if (index === -1) return; // Ya no existe
    
    // Si tiene salud, bajamos a cero
    if (obstacle.health !== undefined) obstacle.health = 0;
    
    if (typeof BRICK_SYSTEM !== 'undefined') {
        BRICK_SYSTEM.createBrickImpactEffect(obstacle.x, obstacle.y, 999);
        BRICK_SYSTEM.destroyBrick(obstacle, index);
    } else {
        // Fallback si no hay BRICK_SYSTEM
        if (obstacle.element && obstacle.element.parentNode) {
            obstacle.element.remove();
        }
        gameState.obstacles.splice(index, 1);
        if (typeof obstacleGrid !== 'undefined' && obstacleGrid.removeObstacle) {
            obstacleGrid.removeObstacle(obstacle);
        }
    }
}

function destroyAllObstaclesAlongSegment(prevX, prevY, x, y, radius, forceDestroy = true) {
    const candidates = getSweptObstacles(prevX, prevY, x, y, radius);
    const collisionSystem = (typeof window !== 'undefined' && window.CollisionSystem) || (typeof CollisionSystem !== 'undefined' ? CollisionSystem : null);
    let hitObstacles = [];
    if (collisionSystem && typeof collisionSystem.collectObstaclesHitAlongSegment === 'function') {
        hitObstacles = collisionSystem.collectObstaclesHitAlongSegment(prevX, prevY, x, y, radius, candidates);
    } else {
        const res = sweepEntityAgainstObstacles(prevX, prevY, x, y, radius);
        if (res && res.collision && res.obstacle) hitObstacles = [res.obstacle];
    }
    for (let i = 0; i < hitObstacles.length; i++) {
        tryDestroyObstacle(hitObstacles[i], -1, forceDestroy);
    }
    return hitObstacles.length;
}

function detectPlayerObstacleCollision(
    prevX = gameState.playerPrevX ?? gameState.playerX,
    prevY = gameState.playerPrevY ?? gameState.playerY
) {
    // Keep the actual frame origin. Overwriting this after movement makes the
    // resolution vector zero and was the source of persistent penetration.
    gameState.playerPrevX = prevX;
    gameState.playerPrevY = prevY;

    // T3: Destrucción total de obstáculos durante el Turbo Negro (sin detener ni rebotar)
    if (gameState.blackTurboActive) {
        const exoRadius = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC.collisionRadius) || 15;
        destroyAllObstaclesAlongSegment(prevX, prevY, gameState.playerX, gameState.playerY, exoRadius);
        return;
    }

    const result = sweepEntityAgainstObstacles(
        prevX,
        prevY,
        gameState.playerX,
        gameState.playerY,
        PLAYER_COLLISION_RADIUS
    );

    if (!result.collision) return;

    gameState.playerX = result.x;
    gameState.playerY = result.y;

    if (gameState.turboActive) {
        createCollisionEffect(gameState.playerX, gameState.playerY);
        gameState.turboRunning = false;
        gameState.turboActive = false;
        gameState.turboMode = false;
        player.classList.remove('turbo-active');
        if (window.SOUND_SYSTEM) {
            console.log("Stopping turbo_on due to collision");
            SOUND_SYSTEM.stop('turbo_on');
        }
    }
}

// Colision por SEGMENTO (slab method): chequea el trayecto del proyectil entre
// su posicion previa y la actual contra el rectangulo del obstaculo.
// Antes solo se chequeaba el punto final -> el proyectil avanzaba 16-50px por
// frame y las paredes miden 2-4px, asi que las atravesaba (tunneling).
// Devuelve el tiempo de entrada t (0..1) o -1 si el segmento no cruza el rect.
function segmentRectEnterTime(prevX, prevY, x, y, left, top, right, bottom) {
    let tEnter = 0;
    let tExit = 1;
    const dx = x - prevX;
    const dy = y - prevY;
    
    if (dx === 0) {
        if (prevX < left || prevX > right) return -1;
    } else {
        let t1 = (left - prevX) / dx;
        let t2 = (right - prevX) / dx;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tEnter) tEnter = t1;
        if (t2 < tExit) tExit = t2;
        if (tEnter > tExit) return -1;
    }
    
    if (dy === 0) {
        if (prevY < top || prevY > bottom) return -1;
    } else {
        let t1 = (top - prevY) / dy;
        let t2 = (bottom - prevY) / dy;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tEnter) tEnter = t1;
        if (t2 < tExit) tExit = t2;
        if (tEnter > tExit) return -1;
    }
    
    if (tExit < 0 || tEnter > 1) return -1;
    return Math.max(0, Math.min(tEnter, 1));
}

const _projObsScratch = [];
const _projObsSeen = new Set();
const _projBrickHits = [];

function detectProjectileObstacleCollision(projectile, prevX, prevY) {
    // Devuelve: -1 sin impacto | 0 impacto destructible (daño aplicado) | 1 impacto indestructible (bloquea)
    const endX = projectile.x;
    const endY = projectile.y;
    const midX = (prevX + endX) * 0.5;
    const midY = (prevY + endY) * 0.5;
    const halfLen = Math.hypot(endX - prevX, endY - prevY) * 0.5;

    const useGrid = typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.getNearbyObstacles === 'function';
    const candidates = useGrid
        ? obstacleGrid.getNearbyObstacles(midX, midY, halfLen + 24, _projObsScratch)
        : (gameState.obstacles || []);

    _projObsSeen.clear();
    _projBrickHits.length = 0;

    let earliestBlackT = Infinity;
    let blackHit = null;

    for (let i = 0; i < candidates.length; i++) {
        const obstacle = candidates[i];
        if (!obstacle) continue;
        if (useGrid) {
            if (_projObsSeen.has(obstacle)) continue;
            _projObsSeen.add(obstacle);
        }

        const isBrick = Boolean(obstacle.isBrick);
        const isBlockingBlack = Boolean(obstacle.isBlack && !obstacle.isDestructible);
        if (!isBrick && !isBlockingBlack) continue;

        const tEnter = segmentRectEnterTime(
            prevX, prevY, endX, endY,
            obstacle.left, obstacle.top, obstacle.right, obstacle.bottom
        );
        if (tEnter < 0) continue;

        if (isBlockingBlack) {
            if (tEnter < earliestBlackT) {
                earliestBlackT = tEnter;
                blackHit = obstacle;
            }
        } else if (isBrick) {
            _projBrickHits.push({ obstacle, tEnter });
        }
    }

    if (_projBrickHits.length > 1) {
        _projBrickHits.sort((a, b) => a.tEnter - b.tEnter);
    }

    let hitDestructible = false;
    const segDx = endX - prevX;
    const segDy = endY - prevY;

    for (let i = 0; i < _projBrickHits.length; i++) {
        const hit = _projBrickHits[i];
        if (blackHit !== null && hit.tEnter > earliestBlackT) break;

        const obstacle = hit.obstacle;
        const hitX = prevX + segDx * hit.tEnter;
        const hitY = prevY + segDy * hit.tEnter;

        obstacle.health -= projectile.damage;
        BRICK_SYSTEM.createBrickImpactEffect(hitX, hitY, BRICK_SYSTEM.BRICK_HEALTH - obstacle.health);
        BRICK_SYSTEM.applyDamageVisual(obstacle.element, BRICK_SYSTEM.BRICK_HEALTH - obstacle.health);

        if (obstacle.health <= 0) {
            BRICK_SYSTEM.destroyBrick(obstacle, -1);
        } else if (typeof BRICK_SYSTEM.syncBrickDamage === 'function') {
            BRICK_SYSTEM.syncBrickDamage(obstacle, hitX, hitY);
        }

        hitDestructible = true;

        if (!projectile.penetrating) {
            return 0;
        }
        projectile.damage -= projectile.penetrationLoss;
        if (projectile.damage <= 0) {
            return 0;
        }
    }

    if (blackHit !== null) {
        const hitX = prevX + segDx * earliestBlackT;
        const hitY = prevY + segDy * earliestBlackT;
        createCollisionEffect(hitX, hitY);
        return 1;
    }

    return hitDestructible ? 0 : -1;
}

function spawnShipExhaustMotes(nowMs, effectiveLookAngle, shipState) {
    if (typeof USE_CANVAS_RENDER === 'undefined' || !USE_CANVAS_RENDER || !window.CANVAS_RENDER) return;
    if (nowMs - (shipState.lastTrailSpawnAt || 0) < 28) return;

    const rear = shipState.rearTrail || 0;
    const left = shipState.leftTrail || 0;
    const right = shipState.rightTrail || 0;
    if (rear <= 0.26 && left <= 0.2 && right <= 0.2) return;
    shipState.lastTrailSpawnAt = nowMs;

    const palette = typeof CANVAS_RENDER._getShipThrusterPalette === 'function'
        ? CANVAS_RENDER._getShipThrusterPalette()
        : { outer: '#e94560', mid: '#ff6b81', core: '#ffd6dc' };
    const px = gameState.playerX + (gameState.playerVisualOffsetX || 0);
    const py = gameState.playerY + (gameState.playerVisualOffsetY || 0);
    const rotRad = (Number.isFinite(gameState.playerRotation) ? gameState.playerRotation : 0) * (Math.PI / 180);
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    const emitJetMote = (localX, localY, localDirAng, strength) => {
        const wx = px + localX * cosR - localY * sinR;
        const wy = py + localX * sinR + localY * cosR;
        const worldAng = rotRad + localDirAng + (Math.random() - 0.5) * 0.28;
        const speed = 26 + strength * 42 + Math.random() * 14;
        CANVAS_RENDER.spawnParticle({
            x: wx,
            y: wy,
            vx: Math.cos(worldAng) * speed,
            vy: Math.sin(worldAng) * speed,
            life: 0.16 + strength * 0.12,
            size: 1.0 + strength * 1.15,
            color: Math.random() < 0.45 ? palette.mid : palette.outer,
            shape: 'circle',
            alphaDecay: 0.65,
        });
    };

    if (rear > 0.26) {
        emitJetMote(0, 8.5, Math.PI / 2, rear);
    }
    if (left > 0.2) {
        const leftRev = shipState.leftReverseBlend || 0;
        emitJetMote(-4.6 + leftRev * 1.4, 1.4 - leftRev * 2.6, Math.PI - 0.28 + leftRev * 1.0, left);
    }
    if (right > 0.2) {
        const rightRev = shipState.rightReverseBlend || 0;
        emitJetMote(4.6 - rightRev * 1.4, 1.4 - rightRev * 2.6, 0.28 - rightRev * 1.0, right);
    }
}

function updateShipAudioState(isMoving) {
    if (!window.SOUND_SYSTEM) return;
    const mode = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && typeof SHIP_EFFECTS_LOGIC.resolveShipAudioMode === 'function')
        ? SHIP_EFFECTS_LOGIC.resolveShipAudioMode({
            gameStarted: gameState.gameStarted,
            gameActive: gameState.gameActive,
            isPaused: gameState.isPaused,
            mergingEnemies: gameState.mergingEnemies,
            isMoving,
            turboActive: gameState.turboActive,
            blackTurboActive: gameState.blackTurboActive,
        })
        : (gameState.gameStarted && gameState.gameActive && !gameState.isPaused ? (isMoving ? 'move' : 'idle') : 'none');

    if (mode === 'idle') {
        if (SOUND_SYSTEM.activeSounds && SOUND_SYSTEM.activeSounds['ship_move']) {
            SOUND_SYSTEM.stop('ship_move');
        }
        if (SOUND_SYSTEM.context && SOUND_SYSTEM.context.state === 'suspended') {
            if (typeof SOUND_SYSTEM.ensureContextRunning === 'function') {
                SOUND_SYSTEM.ensureContextRunning();
            }
            return;
        }
        if (
            SOUND_SYSTEM.buffers &&
            SOUND_SYSTEM.buffers['ship_idle'] &&
            (!SOUND_SYSTEM.activeSounds || !SOUND_SYSTEM.activeSounds['ship_idle'])
        ) {
            const vol = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC.SHIP_EFFECTS_SPEC)
                ? SHIP_EFFECTS_LOGIC.SHIP_EFFECTS_SPEC.idleAudioVolume
                : 0.725;
            SOUND_SYSTEM.play('ship_idle', vol, 1.0, true, false);
        }
    } else if (mode === 'move') {
        if (SOUND_SYSTEM.activeSounds && SOUND_SYSTEM.activeSounds['ship_idle']) {
            SOUND_SYSTEM.stop('ship_idle');
        }
        if (SOUND_SYSTEM.context && SOUND_SYSTEM.context.state === 'suspended') {
            if (typeof SOUND_SYSTEM.ensureContextRunning === 'function') {
                SOUND_SYSTEM.ensureContextRunning();
            }
            return;
        }
        if (
            SOUND_SYSTEM.buffers &&
            SOUND_SYSTEM.buffers['ship_move'] &&
            (!SOUND_SYSTEM.activeSounds || !SOUND_SYSTEM.activeSounds['ship_move'])
        ) {
            const vol = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC.SHIP_EFFECTS_SPEC)
                ? SHIP_EFFECTS_LOGIC.SHIP_EFFECTS_SPEC.moveAudioVolume
                : 1.09;
            SOUND_SYSTEM.play('ship_move', vol, 1.0, true, false);
        }
    } else {
        if (SOUND_SYSTEM.activeSounds && SOUND_SYSTEM.activeSounds['ship_idle']) {
            SOUND_SYSTEM.stop('ship_idle');
        }
        if (SOUND_SYSTEM.activeSounds && SOUND_SYSTEM.activeSounds['ship_move']) {
            SOUND_SYSTEM.stop('ship_move');
        }
    }
    if (typeof SOUND_SYSTEM.updateAmbientDucking === 'function') {
        SOUND_SYSTEM.updateAmbientDucking();
    }
}

function updatePlayerPosition(deltaTime = 0.016) {
    if (!gameState.gameActive || gameState.mergingEnemies) {
        updateShipAudioState(false);
        return;
    }

    if (!Number.isFinite(gameState.playerSpeed) || gameState.playerSpeed <= 0) {
        gameState.playerSpeed = 3.75;
    }

    const dt = Number.isFinite(deltaTime) ? Math.min(0.05, Math.max(0.001, deltaTime)) : 0.016;
    const movementStartX = Number.isFinite(gameState.playerX) ? gameState.playerX : 900;
    const movementStartY = Number.isFinite(gameState.playerY) ? gameState.playerY : 900;
    gameState.playerX = movementStartX;
    gameState.playerY = movementStartY;
    
    detectSlowZones();
    let currentSpeed = gameState.playerSpeed;
    
    detectAndApplyRubbleEffect();
    detectAndApplyCorpseEffect();
    
    const mouseWorldX = gameState.mouseX + gameState.cameraX;
    const mouseWorldY = gameState.mouseY + gameState.cameraY;
    const lookAngle = Math.atan2(mouseWorldY - gameState.playerY, mouseWorldX - gameState.playerX);
    
    gameState.playerRotation = lookAngle * (180 / Math.PI) + 90;
    
    // T5: Multiplicador de velocidad para Turbo Negro y blindaje para no detenerse en vuelo
    if (gameState.blackTurboActive) {
        currentSpeed *= 3.0;
        gameState.turboRunning = true;
        gameState.turboActive = true;
        gameState.turboMode = true;
        if (!Number.isFinite(gameState.turboAngle)) {
            gameState.turboAngle = lookAngle;
        }
    }

    let inputMoveX = 0;
    let inputMoveY = 0;
    let slipActive = false;

    if (gameState.turboActive) {
        currentSpeed *= 6;
        player.classList.add('turbo-active');
        
        const steps = 4;
        const stepSpeed = currentSpeed / steps;
        const exoRadius = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC.collisionRadius) || 15;
        const collisionSystem = (typeof window !== 'undefined' && window.CollisionSystem) || (typeof CollisionSystem !== 'undefined' ? CollisionSystem : null);

        let arrivedAtFortress = false;
        for (let i = 0; i < steps; i++) {
            const stepStartX = gameState.playerX;
            const stepStartY = gameState.playerY;

            if (gameState.blackTurboActive && gameState.blackTurboTarget && Number.isFinite(gameState.blackTurboTarget.x) && Number.isFinite(gameState.blackTurboTarget.y)) {
                const target = gameState.blackTurboTarget;
                const tdx = target.x - stepStartX;
                const tdy = target.y - stepStartY;
                const tdist = Math.hypot(tdx, tdy);
                if (tdist <= Math.max(10, stepSpeed)) {
                    const snapAngle = Number.isFinite(target.angle) ? target.angle : gameState.turboAngle;
                    destroyAllObstaclesAlongSegment(stepStartX, stepStartY, target.x, target.y, exoRadius);
                    gameState.playerX = target.x;
                    gameState.playerY = target.y;
                    gameState.turboAngle = snapAngle;
                    gameState.playerRotation = snapAngle * (180 / Math.PI) + 90;
                    arrivedAtFortress = true;
                    finishBlackTurbo({
                        isFortressFollower: true,
                        exactX: target.x,
                        exactY: target.y,
                        exactAngle: snapAngle,
                    });
                    break;
                }
                const desiredAngle = Math.atan2(tdy, tdx);
                if (tdist <= 180) {
                    gameState.turboAngle = desiredAngle;
                } else {
                    let diff = desiredAngle - gameState.turboAngle;
                    while (diff > Math.PI) diff -= Math.PI * 2;
                    while (diff < -Math.PI) diff += Math.PI * 2;
                    const maxTurn = 0.08;
                    gameState.turboAngle += Math.max(-maxTurn, Math.min(maxTurn, diff));
                }
            }

            const newX = stepStartX + Math.cos(gameState.turboAngle) * stepSpeed;
            const newY = stepStartY + Math.sin(gameState.turboAngle) * stepSpeed;

            if (gameState.blackTurboActive) {
                destroyAllObstaclesAlongSegment(stepStartX, stepStartY, newX, newY, exoRadius);
                gameState.playerX = newX;
                gameState.playerY = newY;

                // Barrido continuo contra TODOS los enemigos vivos en la trayectoria (sin saltar regiones ni detenerse)
                if (Array.isArray(gameState.enemies) && gameState.enemies.length > 0) {
                    const hitList = [];
                    for (let k = 0; k < gameState.enemies.length; k++) {
                        const enemy = gameState.enemies[k];
                        if (!enemy || enemy.deadClass) continue;
                        const hitRad = getEnemyCollisionRadius(enemy);
                        const hit = collisionSystem && typeof collisionSystem.segmentHitsCircle === 'function'
                            ? collisionSystem.segmentHitsCircle(stepStartX, stepStartY, gameState.playerX, gameState.playerY, enemy.x, enemy.y, exoRadius + hitRad)
                            : (Math.hypot(enemy.x - gameState.playerX, enemy.y - gameState.playerY) < exoRadius + hitRad);
                        if (hit) {
                            hitList.push(enemy);
                        }
                    }
                    for (let h = 0; h < hitList.length; h++) {
                        const enemy = hitList[h];
                        if (!enemy || enemy.deadClass) continue;
                        if (handleEnemyHit(enemy, 999, gameState.turboAngle)) {
                            const curIdx = gameState.enemies.indexOf(enemy);
                            if (curIdx !== -1) {
                                gameState.enemies.splice(curIdx, 1);
                            }
                            gameState.currentEnemyCount = Math.max(0, gameState.currentEnemyCount - 1);
                        }
                    }
                }
            } else {
                const collisionCheck = checkPlayerCollisionAtPosition(
                    newX,
                    newY,
                    stepStartX,
                    stepStartY
                );

                if (collisionCheck.collided) {
                    gameState.playerX = collisionCheck.safeX;
                    gameState.playerY = collisionCheck.safeY;

                    createCollisionEffect(gameState.playerX, gameState.playerY);

                    gameState.turboRunning = false;
                    gameState.turboActive = false;
                    gameState.turboMode = false;
                    player.classList.remove('turbo-active');
                    if (window.SOUND_SYSTEM) {
                        SOUND_SYSTEM.stop('turbo_on');
                    }

                    break;
                } else {
                    gameState.playerX = newX;
                    gameState.playerY = newY;
                }
            }
        }
        
        if (!arrivedAtFortress) {
            gameState.playerRotation = gameState.turboAngle * (180 / Math.PI) + 90;
        }
        
    } else {
        player.classList.remove('turbo-active');
        
        let moveX = 0;
        let moveY = 0;
        
        if (gameState.keys['w'] || gameState.keys['W']) {
            moveY -= 1;
        }
        if (gameState.keys['s'] || gameState.keys['S']) {
            moveY += 1;
        }
        if (gameState.keys['a'] || gameState.keys['A']) {
            moveX -= 1;
        }
        if (gameState.keys['d'] || gameState.keys['D']) {
            moveX += 1;
        }
        inputMoveX = moveX;
        inputMoveY = moveY;

        const hasVioletLogic = typeof VIOLET_BEAST_LOGIC !== 'undefined';
        const onVioletStain = Boolean(gameState.hasVioletStains) && hasVioletLogic && VIOLET_BEAST_LOGIC.isPlayerOnVioletStain
            ? VIOLET_BEAST_LOGIC.isPlayerOnVioletStain(gameState.playerX, gameState.playerY, gameState.stains, PLAYER_COLLISION_RADIUS)
            : false;
        gameState.isOnVioletStain = onVioletStain;
        
        let normalizedMoveX = 0;
        let normalizedMoveY = 0;
        if (moveX !== 0 || moveY !== 0) {
            const moveMagnitude = Math.sqrt(moveX * moveX + moveY * moveY);
            normalizedMoveX = moveX / moveMagnitude;
            normalizedMoveY = moveY / moveMagnitude;
            const moveAngle = Math.atan2(normalizedMoveY, normalizedMoveX);
            currentSpeed = calculateDirectionalSpeed(moveAngle, lookAngle);
        }

        const isBluePlayer = Boolean(
            gameState.bluePlayerActive ||
            (player && player.classList.contains('blue-player'))
        );
        if (!isBluePlayer && gameState.playerSlowZonesCount > 0) {
            currentSpeed *= Math.pow(0.5, gameState.playerSlowZonesCount);
        }
        if (gameState.isInVioletAura) {
            const violetSlow = hasVioletLogic && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC
                ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.auraSlowFactor
                : 0.58;
            currentSpeed *= violetSlow;
        }

        const slipInput = !gameState.blackTurboActive && hasVioletLogic && VIOLET_BEAST_LOGIC.computeVioletSlipStep
            ? VIOLET_BEAST_LOGIC.computeVioletSlipStep(
                normalizedMoveX,
                normalizedMoveY,
                currentSpeed,
                gameState.violetSlipState,
                onVioletStain,
                1
            )
            : { vx: 0, vy: 0, phase: 0, active: false };
        gameState.violetSlipState = slipInput;
        slipActive = Boolean(slipInput && slipInput.active);

        if (slipInput.active) {
            gameState.playerX += slipInput.vx;
            gameState.playerY += slipInput.vy;
            if (onVioletStain && Math.random() < 0.35 && typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                const skidAng = Math.atan2(slipInput.vy, slipInput.vx) + Math.PI + (Math.random() - 0.5) * 0.9;
                CANVAS_RENDER.spawnParticle({
                    x: gameState.playerX,
                    y: gameState.playerY,
                    vx: Math.cos(skidAng) * (18 + Math.random() * 24),
                    vy: Math.sin(skidAng) * (18 + Math.random() * 24),
                    life: 0.28,
                    size: 2.2 + Math.random() * 1.8,
                    color: Math.random() < 0.5 ? '#51196b' : '#310a42'
                });
            }
        } else if (moveX !== 0 || moveY !== 0) {
            gameState.playerX += normalizedMoveX * currentSpeed;
            gameState.playerY += normalizedMoveY * currentSpeed;
        }

        if (gameState.rubbleEffectActive) {
            const rubbleScale = (moveX !== 0 || moveY !== 0) ? 1.0 : 0.5;
            gameState.playerX += gameState.rubbleDeviationX * rubbleScale;
            gameState.playerY += gameState.rubbleDeviationY * rubbleScale;
        }
    }
    
    detectPlayerObstacleCollision(movementStartX, movementStartY);

    // --- Animación y recolección de munición al pasar por encima ---
    const ammoPickups = gameState.ammoPickups || [];
    const ahora = Date.now();
    for (let i = ammoPickups.length - 1; i >= 0; i--) {
        const pickup = ammoPickups[i];
        if (!pickup) continue;

        // Animar desde origen (muerte del enemigo) hasta destino (~30px)
        if (pickup.progress < 1) {
            const transcurrido = ahora - (pickup.animStartTime || ahora);
            pickup.progress = Math.min(1, transcurrido / 400);
            pickup.x = pickup.startX + (pickup.targetX - pickup.startX) * pickup.progress;
            pickup.y = pickup.startY + (pickup.targetY - pickup.startY) * pickup.progress;
            if (pickup.element) {
                pickup.element.style.left = pickup.x + 'px';
                pickup.element.style.top = pickup.y + 'px';
            }
        }

        // Recolección al pasar por encima del cargador (radio exacto)
        const dx = gameState.playerX - pickup.x;
        const dy = gameState.playerY - pickup.y;
        if (Math.hypot(dx, dy) < 24) {
            if (
                window.MULTIPLAYER_CLIENT &&
                typeof window.MULTIPLAYER_CLIENT.isInRoom === 'function' &&
                window.MULTIPLAYER_CLIENT.isInRoom() &&
                pickup.id
            ) {
                if (!pickup.pendingCollect) {
                    pickup.pendingCollect = true;
                    window.MULTIPLAYER_CLIENT.sendPickupCollect(pickup.id);
                }
            } else {
                // SONIDO: Recoger munición
                if (window.SOUND_SYSTEM) {
                    SOUND_SYSTEM.play('ammo_pickup', 0.6, 1.0);
                }

                for (const [weaponType, amount] of Object.entries(pickup.ammo || {})) {
                    if (window.WEAPON_SYSTEM && window.WEAPON_SYSTEM.addAmmo) {
                        window.WEAPON_SYSTEM.addAmmo(weaponType, amount);
                    }
                }
                if (pickup.element && pickup.element.parentNode) {
                    pickup.element.remove();
                }
                ammoPickups.splice(i, 1);
            }
        }
    }

    updateCamera();

    const nowMs = Date.now();
    const isMovingShip = Boolean(gameState.turboActive || inputMoveX !== 0 || inputMoveY !== 0 || slipActive);
    const effectiveLookAngle = gameState.turboActive ? gameState.turboAngle : lookAngle;

    if (!gameState.shipVisualState) {
        gameState.shipVisualState = {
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
        };
    }
    const shipState = gameState.shipVisualState;
    shipState.isMoving = isMovingShip;
    shipState.isIdle = !isMovingShip;

    const targetIdleBlend = (!isMovingShip && !gameState.blackTurboActive && !gameState.isOnRubble) ? 1 : 0;
    const blendSpeed = targetIdleBlend > shipState.idleBlend ? 4.2 : 8.5;
    shipState.idleBlend += (targetIdleBlend - shipState.idleBlend) * Math.min(1, dt * blendSpeed);

    const targetTrails = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && typeof SHIP_EFFECTS_LOGIC.computeDirectionalTrails === 'function')
        ? SHIP_EFFECTS_LOGIC.computeDirectionalTrails(inputMoveX, inputMoveY, effectiveLookAngle, {
            turboActive: gameState.turboActive,
            blackTurboActive: gameState.blackTurboActive
        })
        : { rear: isMovingShip ? 0.8 : 0, left: 0, right: 0, leftReverseBlend: 0, rightReverseBlend: 0, isReversing: false };

    const trailLerp = 1 - Math.exp(-16 * dt);
    shipState.rearTrail += (targetTrails.rear - shipState.rearTrail) * trailLerp;
    shipState.leftTrail += (targetTrails.left - shipState.leftTrail) * trailLerp;
    shipState.rightTrail += (targetTrails.right - shipState.rightTrail) * trailLerp;
    shipState.leftReverseBlend = targetTrails.leftReverseBlend;
    shipState.rightReverseBlend = targetTrails.rightReverseBlend;
    shipState.isReversing = targetTrails.isReversing;

    const hover = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && typeof SHIP_EFFECTS_LOGIC.computeIdleHoverOffset === 'function')
        ? SHIP_EFFECTS_LOGIC.computeIdleHoverOffset(nowMs, shipState.idleBlend, !gameState.isOnRubble && !gameState.blackTurboActive && !gameState.turboActive)
        : { x: 0, y: 0 };
    gameState.playerVisualOffsetX = hover.x;
    gameState.playerVisualOffsetY = hover.y;

    spawnShipExhaustMotes(nowMs, effectiveLookAngle, shipState);
    updateShipAudioState(isMovingShip);

    const playerScreenX = gameState.playerX - gameState.cameraX;
    const playerScreenY = gameState.playerY - gameState.cameraY;

    let borderColor = '#e94560';
    let filterStyle = 'drop-shadow(0 0 6px rgba(233,69,96,0.8))';

    if (gameState.blackTurboActive) {
        borderColor = '#000000';
        filterStyle = 'drop-shadow(0 0 15px rgba(0,0,0,1))';
    } else if (gameState.turboActive) {
        borderColor = '#ffcc00';
        filterStyle = 'drop-shadow(0 0 15px rgba(255,204,0,0.9))';
    } else if (gameState.bluePlayerActive) {
        borderColor = '#16213e';
        filterStyle = 'drop-shadow(0 0 10px rgba(22,33,62,0.8))';
    } else if (gameState.isOnRubble) {
        borderColor = '#888888';
        filterStyle = 'drop-shadow(0 0 8px rgba(136,136,136,0.7))';
    } else if (gameState.isInVioletAura || gameState.isOnVioletStain) {
        borderColor = '#c77dff';
        filterStyle = 'drop-shadow(0 0 10px rgba(157,78,221,0.9))';
    } else if (gameState.isInCorpse) {
        borderColor = '#ff6b9d';
        filterStyle = 'drop-shadow(0 0 10px rgba(255,107,157,0.9))';
    } else if (shipState.idleBlend > 0.01 && typeof SHIP_EFFECTS_LOGIC !== 'undefined' && typeof SHIP_EFFECTS_LOGIC.computeIdleRedGlow === 'function') {
        const glow = SHIP_EFFECTS_LOGIC.computeIdleRedGlow(nowMs, shipState.idleBlend);
        filterStyle = glow.outerShadowAlpha > 0.01
            ? `drop-shadow(0 0 ${glow.shadowBlurPx.toFixed(2)}px rgba(233,69,96,${glow.shadowAlpha.toFixed(3)})) drop-shadow(0 0 ${glow.outerShadowBlurPx.toFixed(2)}px rgba(233,69,96,${glow.outerShadowAlpha.toFixed(3)}))`
            : `drop-shadow(0 0 ${glow.shadowBlurPx.toFixed(2)}px rgba(233,69,96,${glow.shadowAlpha.toFixed(3)}))`;
    }

    const hoverTx = hover.x.toFixed(2);
    const hoverTy = hover.y.toFixed(2);
    const transformStyle = `translate(calc(-50% + ${hoverTx}px), calc(-50% + ${hoverTy}px)) rotate(${gameState.playerRotation}deg)`;
    const finalStyle = `left:${playerScreenX}px;top:${playerScreenY}px;--player-rotation:${gameState.playerRotation}deg;border-bottom-color:${borderColor};filter:${filterStyle};transform:${transformStyle}`;

    const useCanvasShip = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER && typeof CANVAS_RENDER.drawPlayerShip === 'function';
    if (useCanvasShip) {
        if (!player.classList.contains('canvas-ship')) {
            player.classList.add('canvas-ship');
        }
    } else if (player.classList.contains('canvas-ship')) {
        player.classList.remove('canvas-ship');
    }

    if (window._lastPlayerCss !== finalStyle) {
        window._lastPlayerCss = finalStyle;
        player.style.cssText = finalStyle;
    }
    
    if (gameState.isOnRubble) {
        if (!player.classList.contains('unstable')) {
            player.classList.add('unstable');
        }
    } else {
        if (player.classList.contains('unstable')) {
            player.classList.remove('unstable');
        }
    }
}

// Daño/muerte común para cualquier fuente: proyectil directo u onda expansiva.
// Replica exactamente el comportamiento por tipo que tenía el loop de
// proyectiles. Devuelve true si el enemigo murió (el llamador hace el splice).
function estaEnBloqueNegro(x, y) {
    const cercanos = obstacleGrid.getNearbyObstacles(x, y, 24);
    for (let i = 0; i < cercanos.length; i++) {
        if (cercanos[i].isBlack) return true;
    }
    return false;
}

function buscarPosicionLibre(x, y, distanciaMin, distanciaMax, pasosAngulo) {
    for (let dist = distanciaMin; dist <= distanciaMax; dist += 10) {
        for (let ang = 0; ang < Math.PI * 2; ang += pasosAngulo) {
            const tx = x + Math.cos(ang) * dist;
            const ty = y + Math.sin(ang) * dist;
            if (!estaEnBloqueNegro(tx, ty)) return { x: tx, y: ty };
        }
    }
    return null;
}

let _pickupSeq = 0;

function spawnAmmoPickup(x, y, ammo, color, options = {}) {
    if (!gameState.ammoPickups) gameState.ammoPickups = [];

    const pickupId = (options && typeof options.id === 'string' && options.id)
        ? options.id
        : `pk_${Date.now().toString(36)}_${++_pickupSeq}`;
    if (gameState.ammoPickups.some((p) => p && p.id === pickupId)) {
        return null;
    }

    const startX = x;
    const startY = y;
    const pickupColor = color || '#ffff00';

    let finalX = Number.isFinite(options.targetX) ? options.targetX : (startX + 30);
    let finalY = Number.isFinite(options.targetY) ? options.targetY : (startY + 30);
    if (!Number.isFinite(options.targetX) || !Number.isFinite(options.targetY)) {
        const libre = buscarPosicionLibre(startX, startY, 20, 120, Math.PI / 12);
        if (libre) {
            finalX = libre.x;
            finalY = libre.y;
        }
    }

    const el = document.createElement('div');
    el.className = 'ammo-pickup';
    el.style.position = 'absolute';
    el.style.left = startX + 'px';
    el.style.top = startY + 'px';
    el.style.width = '8px';
    el.style.height = '8px';
    el.style.borderRadius = '50%';
    el.style.background = pickupColor;
    el.style.boxShadow = `0 0 8px ${pickupColor}, 0 0 16px ${pickupColor}`;
    el.style.zIndex = '10';
    el.style.pointerEvents = 'none';
    const world = document.getElementById('world-container');
    if (world) world.appendChild(el);

    const pickup = {
        id: pickupId,
        element: el,
        x: startX,
        y: startY,
        startX: startX,
        startY: startY,
        targetX: finalX,
        targetY: finalY,
        progress: 0,
        animStartTime: Date.now(),
        ammo: ammo,
        pendingCollect: false,
    };
    gameState.ammoPickups.push(pickup);

    if (
        !options.fromRemote &&
        window.MULTIPLAYER_CLIENT &&
        typeof window.MULTIPLAYER_CLIENT.isHost === 'function' &&
        window.MULTIPLAYER_CLIENT.isHost()
    ) {
        window.MULTIPLAYER_CLIENT.sendPickupSpawn({
            id: pickupId,
            startX,
            startY,
            targetX: finalX,
            targetY: finalY,
            color: pickupColor,
            ammo,
        });
    }

    return pickup;
}

function finalizeEnemyDeathEffects(enemy, impactAngle, runHostSpawns = true, allowSpecialEvent = true) {
    if (!enemy) return;
    if (enemy.id) {
        if (_finalizedRemoteKillIds.has(enemy.id)) return;
        _finalizedRemoteKillIds.add(enemy.id);
    }

    if (enemy.type === 'orange') {
        if (allowSpecialEvent) {
            gameState.hits++;
        }
        createOrganicOrangeExplosion(enemy.x, enemy.y, enemy.radius);
        if (typeof DIRECTED_CORPSE_SYSTEM !== 'undefined' && DIRECTED_CORPSE_SYSTEM && typeof DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse === 'function') {
            DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse(enemy, Number.isFinite(impactAngle) ? impactAngle : 0, {
                variant: 'orange',
                silentSound: true,
                skipStaticStains: true,
                skipDamage: true,
                duration: 11000
            });
        }
        if (enemy.element) enemy.element.remove();
        gameState.score += 100;
        updateScoreDisplay();

        if (runHostSpawns) {
            gameState.orangeEnemiesToCreate++;
            let currentOrangeCount = gameState.enemies.filter(e => e.type === 'orange').length;
            let enemiesToCreate = gameState.orangeEnemiesToCreate - currentOrangeCount;
            for (let k = 0; k < enemiesToCreate; k++) {
                createEnemy('orange');
            }
            if (allowSpecialEvent && !gameState.blackTurboActive && gameState.hits % 25 === 0 && gameState.hits > 0) {
                startSpecialEvent();
            }
            if (shouldCreateGreenEnemy()) {
                createGreenEnemy();
            }
            spawnAmmoPickup(enemy.x, enemy.y, { rifle: WEAPON_SYSTEM.RIFLE.cooldownShots, shotgun: WEAPON_SYSTEM.SHOTGUN.cooldownShots }, '#ffff00');
        }
        return;
    }

    if (enemy.type === 'fuchsia') {
        DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse(enemy, impactAngle);
        gameState.score += 500;
        updateScoreDisplay();
        gameState.specialHits++;
        if (runHostSpawns) {
            gameState.fuchsiaEnemiesCount++;
            for (let k = 0; k < 2; k++) {
                createEnemy('fuchsia');
            }
            if (allowSpecialEvent && !gameState.blackTurboActive && gameState.hits % 25 === 0 && gameState.hits > 0) {
                startSpecialEvent();
            }
            if (shouldCreateGreenEnemy()) {
                createGreenEnemy();
            }
            spawnAmmoPickup(enemy.x, enemy.y, { machinegun: WEAPON_SYSTEM.MACHINEGUN.cooldownShots, sniper: WEAPON_SYSTEM.SNIPER.cooldownShots }, '#ff00ff');
        }
        return;
    }

    if (enemy.type === 'green') {
        TENTACLE_SYSTEM.removeAllTentaclesForEnemy(enemy.id);
        DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse(enemy, impactAngle);
        gameState.score += 2000;
        updateScoreDisplay();
        gameState.greenHits++;
        gameState.greenEnemiesCount = Math.max(0, (gameState.greenEnemiesCount || 1) - 1);
        if (runHostSpawns) {
            gameState.fuchsiaEnemiesCount++;
            for (let k = 0; k < 2; k++) {
                createEnemy('fuchsia');
            }
            if (shouldCreateGreenEnemy()) {
                createGreenEnemy();
            }
            if (allowSpecialEvent && !gameState.blackTurboActive && gameState.hits % 25 === 0 && gameState.hits > 0) {
                startSpecialEvent();
            }
            spawnAmmoPickup(enemy.x, enemy.y, { bazooka: WEAPON_SYSTEM.BAZOOKA.cooldownShots, minigun: WEAPON_SYSTEM.MINIGUN.cooldownShots }, '#00ff00');
        }
        return;
    }

    if (enemy.type === 'blue') {
        TENTACLE_SYSTEM.removeAllTentaclesForEnemy(enemy.id);
        DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse(enemy, impactAngle);
        gameState.score += 1500;
        updateScoreDisplay();
        gameState.blueHits = (gameState.blueHits || 0) + 1;
        gameState.blueEnemiesCount = Math.max(0, (gameState.blueEnemiesCount || 0) - 1);
        if (runHostSpawns) {
            ensureBlueEnemiesPack();
            spawnAmmoPickup(
                enemy.x,
                enemy.y,
                {
                    sniper: WEAPON_SYSTEM.SNIPER.cooldownShots,
                    bazooka: WEAPON_SYSTEM.BAZOOKA.cooldownShots,
                    minigun: WEAPON_SYSTEM.MINIGUN.cooldownShots
                },
                '#1e90ff'
            );
        }
        return;
    }

    if (enemy.type === 'violet') {
        if (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.releaseAbsorbedBeastsForViolet) {
            VIOLET_BEAST_LOGIC.releaseAbsorbedBeastsForViolet(enemy.id, gameState.enemies, enemy.x, enemy.y, 3.6);
        }
        const outerR = getEnemyOuterRadius(enemy);
        createVioletDeathExplosion(enemy.x, enemy.y, outerR, impactAngle);
        spawnPermanentVioletStains(enemy.x, enemy.y, outerR);
        if (typeof DIRECTED_CORPSE_SYSTEM !== 'undefined' && DIRECTED_CORPSE_SYSTEM && typeof DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse === 'function') {
            DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse(enemy, Number.isFinite(impactAngle) ? impactAngle : 0, {
                variant: 'violet',
                silentSound: true,
                skipStaticStains: true,
                damagePerTick: (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC)
                    ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.poisonDamage
                    : 1,
                duration: 24000
            });
        }
        if (enemy.element) enemy.element.remove();
        const scoreBonus = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC)
            ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.scoreValue
            : 1200;
        gameState.score += scoreBonus;
        updateScoreDisplay();
        gameState.violetHits = (gameState.violetHits || 0) + 1;
        gameState.violetEnemiesCount = Math.max(0, (gameState.violetEnemiesCount || 0) - 1);
        if (runHostSpawns) {
            spawnAmmoPickup(
                enemy.x,
                enemy.y,
                {
                    shotgun: WEAPON_SYSTEM.SHOTGUN.cooldownShots,
                    bazooka: WEAPON_SYSTEM.BAZOOKA.cooldownShots,
                    minigun: WEAPON_SYSTEM.MINIGUN.cooldownShots
                },
                '#c77dff'
            );
        }
        return;
    }

    if (enemy.type === 'mini-worm') {
        if (enemy.element) enemy.element.remove();
        const miniScore = (typeof DUNE_WORM_LOGIC !== 'undefined' && DUNE_WORM_LOGIC.DUNE_WORM_SPEC)
            ? DUNE_WORM_LOGIC.DUNE_WORM_SPEC.miniWorm.score
            : 35;
        gameState.score += miniScore;
        updateScoreDisplay();
        if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
            for (let p = 0; p < 7; p++) {
                const ang = Math.random() * Math.PI * 2;
                const spd = 45 + Math.random() * 85;
                CANVAS_RENDER.spawnParticle({
                    x: enemy.x,
                    y: enemy.y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    life: 0.35 + Math.random() * 0.25,
                    size: 1.8 + Math.random() * 2.2,
                    color: p % 2 === 0 ? '#2f8a88' : '#a8e4dc',
                    gravity: 10,
                    drag: 0.85,
                    shape: 'droplet',
                    alphaDecay: 0.9,
                });
            }
        }
    }
}

function handleEnemyHit(enemy, amount, impactAngle, options = null) {
    if (!enemy || enemy.deadClass) return false;
    const allowSpecialEvent = !(options && options.triggerSpecialEvent === false);
    // SONIDO: Rugido de dolor al recibir impacto
    if (window.SOUND_SYSTEM) {
        SOUND_SYSTEM.play('beast_pain', 0.4, 0.9 + Math.random() * 0.3);
    }

    const inCoop = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isInRoom && window.MULTIPLAYER_CLIENT.isInRoom());
    const isCoopHost = Boolean(!inCoop || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isHost && window.MULTIPLAYER_CLIENT.isHost()));

    // Guest en sala Co-op: feedback optimista inmediato de impacto y muerte mientras el servidor valida
    if (inCoop && !isCoopHost) {
        const requiredHits = enemy.type === 'orange'
            ? 1
            : (enemy.type === 'fuchsia'
                ? 25
                : (enemy.type === 'green'
                    ? 100
                    : (enemy.type === 'blue'
                        ? 65
                        : (enemy.hitsRequired || 50))));
        enemy.hitsTaken = (enemy.hitsTaken || 0) + amount;
        const predictedKilled = enemy.hitsTaken >= requiredHits;
        if (predictedKilled) {
            enemy.deadClass = true;
            finalizeEnemyDeathEffects(enemy, impactAngle, false, allowSpecialEvent);
            window.MULTIPLAYER_CLIENT.markEnemyKilledLocally(enemy.id);
        }
        window.MULTIPLAYER_CLIENT.sendEnemyHit(enemy.id, amount, impactAngle, enemy, false, predictedKilled);
        return predictedKilled;
    }

    let died = false;
    if (enemy.type === 'orange') {
        enemy.hitsTaken += amount;
        died = true;
        finalizeEnemyDeathEffects(enemy, impactAngle, true, allowSpecialEvent);
    } else if (enemy.type === 'fuchsia') {
        enemy.hitsTaken += amount;
        if (allowSpecialEvent) gameState.hits += amount;
        if (enemy.hitsTaken >= 25) {
            died = true;
            finalizeEnemyDeathEffects(enemy, impactAngle, true, allowSpecialEvent);
        }
    } else if (enemy.type === 'green') {
        enemy.hitsTaken += amount;
        if (allowSpecialEvent) gameState.hits += amount;
        if (enemy.hitsTaken >= 100) {
            died = true;
            finalizeEnemyDeathEffects(enemy, impactAngle, true, allowSpecialEvent);
        }
    } else if (enemy.type === 'blue') {
        enemy.hitsTaken += amount;
        if (allowSpecialEvent) gameState.hits += amount;
        if (enemy.hitsTaken >= 65) {
            died = true;
            finalizeEnemyDeathEffects(enemy, impactAngle, true, allowSpecialEvent);
        }
    } else if (enemy.type === 'violet') {
        enemy.hitsTaken += amount;
        if (allowSpecialEvent) gameState.hits += amount;
        const requiredHits = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC)
            ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.hitsRequired
            : 50;
        if (enemy.hitsTaken >= requiredHits) {
            died = true;
            finalizeEnemyDeathEffects(enemy, impactAngle, true, allowSpecialEvent);
        }
    } else if (enemy.type === 'mini-worm') {
        enemy.hitsTaken += amount;
        died = true;
        finalizeEnemyDeathEffects(enemy, impactAngle, true, allowSpecialEvent);
    } else {
        enemy.hitsTaken += amount;
    }

    if (inCoop && isCoopHost) {
        if (died) {
            window.MULTIPLAYER_CLIENT.markEnemyKilledLocally(enemy.id);
        }
        window.MULTIPLAYER_CLIENT.sendEnemyHit(enemy.id, amount, impactAngle, enemy, died, died, !allowSpecialEvent);
    }

    return died;
}

function updateProjectiles() {
    for (let i = gameState.projectiles.length - 1; i >= 0; i--) {
        const projectile = gameState.projectiles[i];
        
        // Posicion previa del frame: la colision con obstaculos se chequea por
        // SEGMENTO (previo -> actual) para que los proyectiles rapidos no
        // atraviesen las paredes finas (16-50px/frame vs grosores de 2-4px).
        const prevX = projectile.x;
        const prevY = projectile.y;

        if (projectile.isRemote) {
            projectile.x += projectile.speedX;
            projectile.y += projectile.speedY;
            projectile.distanceTraveled += Math.hypot(projectile.speedX, projectile.speedY);
            let remoteHitWall = false;
            if (typeof obstacleGrid !== 'undefined' && typeof isSolidObstacle === 'function') {
                const midX = (prevX + projectile.x) * 0.5;
                const midY = (prevY + projectile.y) * 0.5;
                const segRad = Math.hypot(projectile.x - prevX, projectile.y - prevY) * 0.5 + 16;
                const nearObs = obstacleGrid.getNearbyObstacles(midX, midY, segRad);
                for (let o = 0; o < nearObs.length; o++) {
                    const obs = nearObs[o];
                    if (!isSolidObstacle(obs)) continue;
                    if (typeof segmentRectEnterTime === 'function') {
                        const t = segmentRectEnterTime(prevX, prevY, projectile.x, projectile.y, obs.left, obs.top, obs.right, obs.bottom);
                        if (t >= 0 && t <= 1) {
                            remoteHitWall = true;
                            break;
                        }
                    }
                }
            }
            if (remoteHitWall || projectile.distanceTraveled >= projectile.maxDistance) {
                if (projectile.weaponType === 'bazooka' && typeof WEAPON_SYSTEM.createBazookaExplosion === 'function') {
                    WEAPON_SYSTEM.createBazookaExplosion(projectile.x, projectile.y, projectile.explosionRadius || 60);
                }
                WEAPON_SYSTEM.removeProjectile(projectile);
                gameState.projectiles.splice(i, 1);
            }
            continue;
        }

        const shouldRemove = WEAPON_SYSTEM.updateProjectile(projectile);
        
        if (shouldRemove) {
            if (projectile.weaponType === "bazooka") {
                WEAPON_SYSTEM.applyBazookaAreaDamage(
                    projectile.x, 
                    projectile.y, 
                    projectile.explosionRadius || 60, 
                    projectile.areaDamage || 11,
                    {
                        triggerSpecialEvent: !projectile.fromBaseDefense,
                        fromBaseDefense: Boolean(projectile.fromBaseDefense)
                    }
                );
            }
            WEAPON_SYSTEM.removeProjectile(projectile);
            gameState.projectiles.splice(i, 1);
            continue;
        }
        
        const obstacleHit = detectProjectileObstacleCollision(projectile, prevX, prevY);
        if (obstacleHit !== -1) {
            if (projectile.penetrating && obstacleHit === 0) {
                // Sniper: la bala atraviesa el obstaculo.
                // La perdida de energia ya se aplico POR CADA pared dentro de
                // detectProjectileObstacleCollision; aqui solo verificamos si
                // agoto su dano en el paso y la retiramos.
                if (projectile.damage <= 0) {
                    WEAPON_SYSTEM.removeProjectile(projectile);
                    gameState.projectiles.splice(i, 1);
                    continue;
                }
            } else {
                // Impacto bloqueante (pared negra) o municion normal
                if (projectile.weaponType === "bazooka") {
                    WEAPON_SYSTEM.applyBazookaAreaDamage(
                        projectile.x, 
                        projectile.y, 
                        projectile.explosionRadius || 60, 
                        projectile.areaDamage || 11,
                        {
                            triggerSpecialEvent: !projectile.fromBaseDefense,
                            fromBaseDefense: Boolean(projectile.fromBaseDefense)
                        }
                    );
                }
                WEAPON_SYSTEM.removeProjectile(projectile);
                gameState.projectiles.splice(i, 1);
                continue;
            }
        }
        
        if (projectile.weaponType === "bazooka" && projectile.distanceTraveled >= projectile.maxDistance) {
            WEAPON_SYSTEM.applyBazookaAreaDamage(
                projectile.x,
                projectile.y,
                projectile.explosionRadius,
                projectile.areaDamage,
                {
                    triggerSpecialEvent: !projectile.fromBaseDefense,
                    fromBaseDefense: Boolean(projectile.fromBaseDefense)
                }
            );
            WEAPON_SYSTEM.removeProjectile(projectile);
            gameState.projectiles.splice(i, 1);
            continue;
        }
        
        for (let j = gameState.enemies.length - 1; j >= 0; j--) {
            const enemy = gameState.enemies[j];
            if (!enemy || enemy.deadClass) continue;
            // La bala penetrante no vuelve a golpear al mismo enemigo
            if (projectile.hitEnemies && projectile.hitEnemies.has(enemy)) continue;
            const bulletPad = projectile.weaponType === "shotgun" ? 1.5 : 0.5;
            const coreR = getEnemyCollisionRadius(enemy);
            const collisionDistance = bulletPad + coreR;
            const collisionDistSq = collisionDistance * collisionDistance;
            
            let impactado = false;
            let distSqToPath = Infinity;
            if (projectile.penetrating) {
                // Balas penetrantes: detección swept (segmento-círculo). El sniper
                // avanza 50px/frame y el chequeo punto-final le hace saltarse
                // enemigos pequeños entre frames (tunneling de enemigos)
                const segDx = projectile.x - prevX;
                const segDy = projectile.y - prevY;
                const len2 = segDx * segDx + segDy * segDy;
                let pr = len2 > 0 ? ((enemy.x - prevX) * segDx + (enemy.y - prevY) * segDy) / len2 : 0;
                pr = Math.max(0, Math.min(1, pr));
                const closerX = prevX + segDx * pr;
                const closerY = prevY + segDy * pr;
                const sdx = enemy.x - closerX;
                const sdy = enemy.y - closerY;
                distSqToPath = sdx * sdx + sdy * sdy;
                impactado = distSqToPath < collisionDistSq;
            } else {
                const dx = projectile.x - enemy.x;
                const dy = projectile.y - enemy.y;
                distSqToPath = dx * dx + dy * dy;
                impactado = distSqToPath < collisionDistSq;
            }
            
            if (impactado) {
                const impactAngle = Math.atan2(projectile.speedY, projectile.speedX);
                const enemyDied = handleEnemyHit(enemy, projectile.damage, impactAngle, {
                    fromBaseDefense: Boolean(projectile.fromBaseDefense),
                    triggerSpecialEvent: !projectile.fromBaseDefense
                });
                if (enemyDied) {
                    gameState.enemies.splice(j, 1);
                    gameState.currentEnemyCount--;
                }
                if (projectile.penetrating) {
                    // Sniper: sigue atravesando; pierde energia con cada enemigo
                    projectile.hitEnemies.add(enemy);
                    projectile.damage -= projectile.penetrationLoss;
                    if (projectile.damage <= 0) {
                        WEAPON_SYSTEM.removeProjectile(projectile);
                        gameState.projectiles.splice(i, 1);
                        break;
                    }
                } else {
                    WEAPON_SYSTEM.removeProjectile(projectile);
                    gameState.projectiles.splice(i, 1);
                    break;
                }
            } else if (enemy.type === 'blue') {
                // El círculo celeste exterior no detiene balas: solo ralentiza a la bestiAzul al rozar
                const outerDist = bulletPad + getEnemyOuterRadius(enemy);
                if (distSqToPath < outerDist * outerDist) {
                    if (!projectile.auraGrazed) projectile.auraGrazed = new Set();
                    if (!projectile.auraGrazed.has(enemy)) {
                        projectile.auraGrazed.add(enemy);
                        const auraMs = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                            ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.auraGrazeDurationMs
                            : 550;
                        enemy.auraSlowUntil = Math.max(enemy.auraSlowUntil || 0, Date.now() + auraMs);
                        enemy.auraSlowed = true;
                    }
                }
            }
        }

        // Check projectile hits against emerged giant Dune sandworms
        if (Array.isArray(gameState.duneWorms) && gameState.duneWorms.length > 0 && typeof DUNE_WORM_LOGIC !== 'undefined') {
            const nowHit = Date.now();
            let wormConsumedBullet = false;
            for (let wIdx = 0; wIdx < gameState.duneWorms.length; wIdx++) {
                const worm = gameState.duneWorms[wIdx];
                if (!worm || worm.forcedRetreatAt) continue;
                const chain = DUNE_WORM_LOGIC.computeWormSegmentChain(worm, nowHit);
                if (chain.state.emergence < 0.25 || !chain.segments.length) continue;
                for (let sIdx = chain.segments.length - 1; sIdx >= 0; sIdx -= 2) {
                    const seg = chain.segments[sIdx];
                    const hitR = seg.radius + 3;
                    const dxW = projectile.x - seg.x;
                    const dyW = projectile.y - seg.y;
                    if (dxW * dxW + dyW * dyW <= hitR * hitR) {
                        worm.hitsTaken = (worm.hitsTaken || 0) + (projectile.damage || 1);
                        if (window.SOUND_SYSTEM) {
                            SOUND_SYSTEM.play('beast_pain', 0.35, 0.55 + Math.random() * 0.15);
                        }
                        if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                            for (let k = 0; k < 4; k++) {
                                const ang = Math.random() * Math.PI * 2;
                                CANVAS_RENDER.spawnParticle({
                                    x: projectile.x,
                                    y: projectile.y,
                                    vx: Math.cos(ang) * (55 + Math.random() * 75),
                                    vy: Math.sin(ang) * (55 + Math.random() * 75),
                                    life: 0.26 + Math.random() * 0.16,
                                    size: 2.2,
                                    color: k % 2 === 0 ? '#e6d8be' : '#8b7152',
                                    drag: 0.85,
                                    shape: 'droplet',
                                });
                            }
                        }
                        const retreatThreshold = DUNE_WORM_LOGIC.DUNE_WORM_SPEC.retreatHitsThreshold;
                        if (worm.hitsTaken >= retreatThreshold) {
                            worm.forcedRetreatAt = nowHit;
                            worm.forcedRetreatEmergence = chain.state.emergence;
                            gameState.score += DUNE_WORM_LOGIC.DUNE_WORM_SPEC.retreatScoreBonus;
                            updateScoreDisplay();
                        }
                        wormConsumedBullet = true;
                        break;
                    }
                }
                if (wormConsumedBullet) break;
            }
            if (wormConsumedBullet) {
                WEAPON_SYSTEM.removeProjectile(projectile);
                gameState.projectiles.splice(i, 1);
                continue;
            }
        }
    }
}

function getNearestSquadPlayerTarget(worldX, worldY) {
    let bestX = gameState.playerX;
    let bestY = gameState.playerY;
    let bestVx = gameState.playerX - (gameState.playerPrevX ?? gameState.playerX);
    let bestVy = gameState.playerY - (gameState.playerPrevY ?? gameState.playerY);
    let bestDistSq = (gameState.playerLives > 0 && gameState.gameActive)
        ? ((bestX - worldX) * (bestX - worldX) + (bestY - worldY) * (bestY - worldY))
        : Infinity;

    if (
        window.MULTIPLAYER_CLIENT &&
        typeof window.MULTIPLAYER_CLIENT.isInRoom === 'function' &&
        window.MULTIPLAYER_CLIENT.isInRoom() &&
        typeof window.MULTIPLAYER_CLIENT.getRemotePlayersSnapshot === 'function'
    ) {
        const mates = window.MULTIPLAYER_CLIENT.getRemotePlayersSnapshot();
        for (let i = 0; i < mates.length; i++) {
            const m = mates[i];
            if (!m || !Number.isFinite(m.x) || !Number.isFinite(m.y) || (m.hp !== undefined && m.hp <= 0)) continue;
            const dx = m.x - worldX;
            const dy = m.y - worldY;
            const dSq = dx * dx + dy * dy;
            if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestX = m.x;
                bestY = m.y;
                bestVx = Number.isFinite(m.vx) ? m.vx : 0;
                bestVy = Number.isFinite(m.vy) ? m.vy : 0;
            }
        }
    }

    return {
        x: bestX,
        y: bestY,
        vx: bestVx,
        vy: bestVy,
    };
}

function updateEnemyAI(enemy, deltaTime) {
    // Si está en estado de merge (naranjas unidas), no aplicar IA: deja que el
    // sistema de merging siga moviéndola hacia el jugador.
    if (enemy.merging) return;
    if (enemy.absorbedByVioletId) {
        const host = gameState.enemies.find(v => v && v.id === enemy.absorbedByVioletId && !v.deadClass);
        if (host) return;
        enemy.absorbedByVioletId = null;
    }

    const target = getNearestSquadPlayerTarget(enemy.x, enemy.y);
    const px = target.x;
    const py = target.y;
    const dx = px - enemy.x;
    const dy = py - enemy.y;
    const distance = Math.hypot(dx, dy);

    switch (enemy.type) {
        case 'orange':
            // Evasiva: huye del jugador cuando está cerca, vaga lentamente si no.
            if (distance < 250 && distance > 0) {
                const fleeX = enemy.x - px;
                const fleeY = enemy.y - py;
                const fleeDist = Math.hypot(fleeX, fleeY) || 1;
                enemy.speedX = (fleeX / fleeDist) * 6.0;
                enemy.speedY = (fleeY / fleeDist) * 6.0;
            } else {
                enemy.speedX *= 0.95;
                enemy.speedY *= 0.95;
                if (Math.random() < 0.03) {
                    enemy.speedX += (Math.random() - 0.5) * 3;
                    enemy.speedY += (Math.random() - 0.5) * 3;
                }
                const cap = 2.0;
                const cur = Math.hypot(enemy.speedX, enemy.speedY);
                if (cur > cap) {
                    enemy.speedX = (enemy.speedX / cur) * cap;
                    enemy.speedY = (enemy.speedY / cur) * cap;
                }
            }
            break;

        case 'fuchsia':
            // Patrullaje caótico: cambios bruscos de dirección, velocidad variable y giros erráticos.
            if (!enemy.aiPatrolX || !enemy.aiPatrolY) {
                enemy.aiPatrolX = enemy.x + (Math.random() - 0.5) * 300;
                enemy.aiPatrolY = enemy.y + (Math.random() - 0.5) * 300;
                enemy.aiPatrolTimer = 0;
                enemy.aiPatrolSpeed = 1.0 + Math.random() * 2.5;
            }
            enemy.aiPatrolTimer += deltaTime * 60;

            // Cada ~60-120 frames elige un nuevo punto aleatorio cercano (caótico)
            const cambioCada = 60 + Math.random() * 60;
            if (enemy.aiPatrolTimer >= cambioCada) {
                enemy.aiPatrolX = enemy.x + (Math.random() - 0.5) * 300;
                enemy.aiPatrolY = enemy.y + (Math.random() - 0.5) * 300;
                enemy.aiPatrolTimer = 0;
                enemy.aiPatrolSpeed = 0.5 + Math.random() * 3.0;
            }

            const pdx = enemy.aiPatrolX - enemy.x;
            const pdy = enemy.aiPatrolY - enemy.y;
            const pdist = Math.hypot(pdx, pdy);

            // Ruido aleatorio constante para hacer el movimiento tembloroso
            const ruido = (Math.random() - 0.5) * 1.5;

            if (pdist < 20) {
                enemy.aiPatrolX = enemy.x + (Math.random() - 0.5) * 300;
                enemy.aiPatrolY = enemy.y + (Math.random() - 0.5) * 300;
                enemy.aiPatrolTimer = 0;
            } else {
                enemy.speedX = (pdx / pdist) * enemy.aiPatrolSpeed + ruido;
                enemy.speedY = (pdy / pdist) * enemy.aiPatrolSpeed + ruido;
            }
            break;

        case 'blue': {
            // Más agresiva que la bestia verde: persecución predictiva rápida + embestidas + escupitajo ácido
            const now = Date.now();
            const playerVx = target.vx;
            const playerVy = target.vy;
            if (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.computeBlueBeastVelocity) {
                const vel = BLUE_BEAST_LOGIC.computeBlueBeastVelocity(enemy, px, py, playerVx, playerVy, now);
                enemy.speedX = vel.vx;
                enemy.speedY = vel.vy;
                enemy.nextLungeAt = vel.nextLungeAt;
                enemy.lungeUntil = vel.lungeUntil;
            } else if (distance > 0) {
                enemy.speedX = (dx / distance) * 6.2;
                enemy.speedY = (dy / distance) * 6.2;
            }

            const acidCfg = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.acid
                : { spitRange: 540, spitCooldownMinMs: 2000, spitCooldownMaxMs: 2800 };
            const blueCoreR = getEnemyCollisionRadius(enemy);
            if (
                gameState.gameActive &&
                !gameState.blackTurboActive &&
                !enemy.deadClass &&
                distance <= acidCfg.spitRange &&
                distance > blueCoreR + 10 &&
                now >= (enemy.nextAcidSpitAt || 0)
            ) {
                const volley = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.createAcidSpitVolley)
                    ? BLUE_BEAST_LOGIC.createAcidSpitVolley(enemy.x, enemy.y, blueCoreR * 1.15, px + playerVx * 4, py + playerVy * 4, now)
                    : [];
                if (volley.length > 0) {
                    if (!Array.isArray(gameState.acidSpits)) gameState.acidSpits = [];
                    gameState.acidSpits.push(...volley);
                    if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.sendAcidVolley === 'function') {
                        window.MULTIPLAYER_CLIENT.sendAcidVolley(volley);
                    }
                    if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                        const baseAng = Math.atan2(py - enemy.y, px - enemy.x);
                        for (let p = 0; p < 7; p++) {
                            const spreadAng = baseAng + (Math.random() < 0.3
                                ? (Math.random() - 0.5) * Math.PI * 1.4
                                : (Math.random() + Math.random() - 1) * 1.05);
                            const spd = 22 + Math.random() * 68;
                            CANVAS_RENDER.spawnParticle({
                                x: enemy.x + Math.cos(baseAng) * blueCoreR * (0.85 + Math.random() * 0.35),
                                y: enemy.y + Math.sin(baseAng) * blueCoreR * (0.85 + Math.random() * 0.35),
                                vx: Math.cos(spreadAng) * spd,
                                vy: Math.sin(spreadAng) * spd,
                                life: 0.28 + Math.random() * 0.14,
                                size: 1.7 + Math.random() * 1.4,
                                drag: 1.9,
                                shape: 'droplet',
                                color: '#b7ff00'
                            });
                        }
                    }
                }
                enemy.nextAcidSpitAt = now + acidCfg.spitCooldownMinMs + Math.random() * (acidCfg.spitCooldownMaxMs - acidCfg.spitCooldownMinMs);
            }
            break;
        }

        case 'green':
            // Agresiva: persecución acentuada hacia el jugador.
            if (distance > 0) {
                enemy.speedX = (dx / distance) * 5.0;
                enemy.speedY = (dy / distance) * 5.0;
                enemy.speedX *= 1.0;
                enemy.speedY *= 1.0;
            }
            break;

        case 'violet': {
            if (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.computeVioletBeastVelocity) {
                const vel = VIOLET_BEAST_LOGIC.computeVioletBeastVelocity(enemy, px, py);
                enemy.speedX = vel.vx;
                enemy.speedY = vel.vy;
            } else if (distance > 0) {
                enemy.speedX = (dx / distance) * 0.72;
                enemy.speedY = (dy / distance) * 0.72;
            }
            break;
        }

        case 'mini-worm': {
            if (typeof DUNE_WORM_LOGIC !== 'undefined' && DUNE_WORM_LOGIC.stepMiniWorm) {
                const vel = DUNE_WORM_LOGIC.stepMiniWorm(enemy, px, py, Date.now(), gameState.enemies);
                enemy.speedX = vel.vx;
                enemy.speedY = vel.vy;
            } else if (distance > 0) {
                enemy.speedX = (dx / distance) * 4.85;
                enemy.speedY = (dy / distance) * 4.85;
            }
            break;
        }
    }
}

function createVioletDeathExplosion(x, y, radius = 160, impactAngle = 0) {
    if (window.SOUND_SYSTEM) {
        SOUND_SYSTEM.play('organic_explosion', 0.85, 0.72 + Math.random() * 0.16);
    }
    if (gameContainer) {
        gameContainer.classList.add('screen-shake');
        setTimeout(() => gameContainer.classList.remove('screen-shake'), 420);
    }
    if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
        const particles = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.createVioletExplosionParticles)
            ? VIOLET_BEAST_LOGIC.createVioletExplosionParticles(x, y, radius, impactAngle)
            : [];
        for (let i = 0; i < particles.length; i++) {
            CANVAS_RENDER.spawnParticle(particles[i]);
        }
    }
}

function spawnPermanentVioletStains(x, y, radius = 160) {
    if (!window.gameState || !Array.isArray(gameState.stains)) return;
    const stainsList = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.createVioletDeathStains)
        ? VIOLET_BEAST_LOGIC.createVioletDeathStains(x, y, radius)
        : [];
    const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
    const immediateList = useCanvas ? stainsList.slice(0, 50) : stainsList;
    const now = Date.now();
    if (immediateList.length > 0) gameState.hasVioletStains = true;
    for (let i = 0; i < immediateList.length; i++) {
        const s = immediateList[i];
        gameState.stains.push({
            element: null,
            type: 'violet',
            x: s.x,
            y: s.y,
            size: s.size,
            color: s.color,
            opacity: s.opacity,
            shape: s.shape,
            createdAt: now
        });
    }
}

function showVioletPoisonIndicator(x, y, damage) {
    if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
        for (let i = 0; i < 6; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 20 + Math.random() * 40;
            CANVAS_RENDER.spawnParticle({
                x, y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0.36,
                size: 2.2 + Math.random() * 1.5,
                drag: 2.2,
                shape: 'droplet',
                color: '#c77dff'
            });
        }
    }
    if (!worldContainer) return;
    const indicator = document.createElement('div');
    indicator.className = 'directed-damage-indicator';
    indicator.textContent = `-${damage}`;
    indicator.style.cssText = `left:${x}px;top:${y - 18}px;color:#d08eff;`;
    worldContainer.appendChild(indicator);
    setTimeout(() => {
        if (indicator.parentNode) indicator.remove();
    }, 850);
}

const _violetAuraObsScratch = [];

function updateVioletAuraAndEffects(activeEnemies) {
    if (typeof VIOLET_BEAST_LOGIC === 'undefined') {
        gameState.isInVioletAura = false;
        return;
    }
    const now = Date.now();
    let playerInsideAny = false;
    const rayCount = VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.rayCount || 48;

    for (let i = 0; i < activeEnemies.length; i++) {
        const violet = activeEnemies[i];
        if (!violet || violet.type !== 'violet' || violet.deadClass) continue;

        const outerR = getEnemyOuterRadius(violet);
        const coreR = getEnemyCollisionRadius(violet);
        const nearbyObs = (typeof obstacleGrid !== 'undefined' && obstacleGrid && obstacleGrid.getNearbyObstacles)
            ? obstacleGrid.getNearbyObstacles(violet.x, violet.y, outerR + 36, _violetAuraObsScratch)
            : (gameState.obstacles || []);

        const poly = VIOLET_BEAST_LOGIC.computeAdaptiveAuraPolygon(
            violet.x,
            violet.y,
            outerR,
            coreR,
            nearbyObs,
            rayCount
        );
        if (VIOLET_BEAST_LOGIC.blendAdaptiveAuraRadii) {
            if (!Array.isArray(violet._auraOutScratch)) violet._auraOutScratch = [];
            violet.auraRadii = VIOLET_BEAST_LOGIC.blendAdaptiveAuraRadii(
                violet.auraRadii,
                poly.radii,
                coreR,
                1,
                violet._auraOutScratch
            );
        } else {
            violet.auraRadii = poly.radii;
        }

        // Contar bestias actualmente absorbidas por esta Violeta y absorber nuevas dentro del aura adaptada
        let absorbedCount = 0;
        for (let k = 0; k < activeEnemies.length; k++) {
            const other = activeEnemies[k];
            if (other && other.absorbedByVioletId === violet.id && !other.deadClass && !other.merging) {
                absorbedCount++;
            }
        }

        if (!gameState.mergingEnemies && absorbedCount < (VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.maxAbsorbed || 8)) {
            for (let k = 0; k < activeEnemies.length; k++) {
                const candidate = activeEnemies[k];
                if (!candidate || candidate.absorbedByVioletId) continue;
                if (VIOLET_BEAST_LOGIC.canVioletAbsorbEnemy(violet, candidate, violet.auraRadii, absorbedCount)) {
                    candidate.absorbedByVioletId = violet.id;
                    candidate.absorbedAngle = Math.atan2(candidate.y - violet.y, candidate.x - violet.x);
                    candidate.absorbedDist = Math.max(
                        coreR + (candidate.radius || 10) + 6,
                        Math.min(outerR * 0.72, Math.hypot(candidate.x - violet.x, candidate.y - violet.y))
                    );
                    absorbedCount++;
                    if (absorbedCount >= (VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.maxAbsorbed || 8)) break;
                }
            }
        }

        if (!playerInsideAny && VIOLET_BEAST_LOGIC.isPointInsideAdaptiveAura(
            gameState.playerX,
            gameState.playerY,
            violet.x,
            violet.y,
            violet.auraRadii,
            outerR,
            8
        )) {
            playerInsideAny = true;
        }
    }

    const shieldProtected = isPlayerProtectedByEnergyShield();
    gameState.isInVioletAura = shieldProtected ? false : playerInsideAny;

    const invulnerable = Boolean(
        shieldProtected ||
        gameState.blackTurboActive ||
        (gameState.spawnInvulnerableUntil && now < gameState.spawnInvulnerableUntil)
    );
    const poisonInterval = VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.poisonTickMs || 500;
    const poisonDmg = VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC.poisonDamage || 1;

    if (playerInsideAny && !invulnerable && gameState.gameActive && gameState.playerLives > 0 &&
        now - (gameState.lastVioletPoisonAt || 0) >= poisonInterval) {
        gameState.lastVioletPoisonAt = now;
        gameState.playerLives -= poisonDmg;
        gameState.pestilenceDamageReceived = (gameState.pestilenceDamageReceived || 0) + poisonDmg;
        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('player_damage', 0.3, 0.88 + Math.random() * 0.16);
        }
        updateHealthBar();
        showVioletPoisonIndicator(gameState.playerX, gameState.playerY, poisonDmg);
        if (gameState.playerLives <= 0) {
            endGame();
        }
    }
}

function createAcidImpactEffect(x, y, size = 12) {
    if (typeof USE_CANVAS_RENDER === 'undefined' || !USE_CANVAS_RENDER || !window.CANVAS_RENDER) {
        return;
    }
    const colors = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.ACID_ORGANIC_COLORS)
        ? BLUE_BEAST_LOGIC.ACID_ORGANIC_COLORS
        : ['#8cff00', '#a8ff00', '#6ee600', '#c8ff4d', '#4dcc00', '#e1ff80', '#39b800'];

    // Explosión de partículas circulares (sin líneas sólidas), estilo muerte de bestia verde en menor escala
    const burstCount = 30;
    for (let i = 0; i < burstCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 16 + Math.random() * 88;
        const isSoftGlow = i % 6 === 0;
        CANVAS_RENDER.spawnParticle({
            x: x + (Math.random() - 0.5) * 6,
            y: y + (Math.random() - 0.5) * 6,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 0.38 + Math.random() * 0.45,
            size: isSoftGlow ? (size * 0.35 + Math.random() * 2) : (1.5 + Math.random() * 2.8),
            color: colors[i % colors.length],
            gravity: 16 + Math.random() * 14,
            drag: 1.8,
            shape: isSoftGlow ? 'glow' : 'droplet',
            alphaDecay: isSoftGlow ? 0.45 : 0.9
        });
    }
}

function spawnPermanentAcidStains(x, y, radius) {
    if (!window.gameState || !Array.isArray(gameState.stains)) return;
    const stainsList = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.createPermanentAcidStains)
        ? BLUE_BEAST_LOGIC.createPermanentAcidStains(x, y, radius)
        : [];
    const now = Date.now();
    const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
    const container = (!useCanvas && typeof document !== 'undefined') ? document.getElementById('world-container') : null;

    // Mantener un límite sano de manchas de ácido permanentes para no desplazar cadáveres/naranjas en saveRules
    let acidCount = 0;
    for (let i = 0; i < gameState.stains.length; i++) {
        if (gameState.stains[i] && gameState.stains[i].type === 'acid') acidCount++;
    }
    let excess = acidCount + stainsList.length - 650;
    if (excess > 0) {
        for (let i = 0; i < gameState.stains.length && excess > 0; i++) {
            if (gameState.stains[i] && gameState.stains[i].type === 'acid') {
                const old = gameState.stains[i];
                if (old.element && old.element.parentNode) old.element.remove();
                gameState.stains.splice(i, 1);
                i--;
                excess--;
            }
        }
    }

    for (let i = 0; i < stainsList.length; i++) {
        const s = stainsList[i];
        let el = null;
        if (container) {
            el = document.createElement('div');
            el.className = 'static-organic-stain';
            el.style.cssText = `left:${s.x}px;top:${s.y}px;width:${s.size}px;height:${s.size}px;background-color:${s.color};opacity:${s.opacity};border-radius:50%;position:absolute;pointer-events:none;z-index:3;filter:blur(0.5px);`;
            container.appendChild(el);
        }
        gameState.stains.push({
            element: el,
            type: 'acid',
            x: s.x,
            y: s.y,
            size: s.size,
            color: s.color,
            opacity: s.opacity,
            createdAt: now
        });
    }
}

function corrodeDestructibleObstacles(x, y, splashRadius) {
    if (!Array.isArray(gameState.obstacles) || gameState.obstacles.length === 0) return 0;
    const radius = Number.isFinite(splashRadius) ? splashRadius : 18;
    const radiusSq = radius * radius;
    const candidates = (typeof obstacleGrid !== 'undefined' && obstacleGrid && obstacleGrid.getNearbyObstacles)
        ? obstacleGrid.getNearbyObstacles(x, y, radius + 36)
        : gameState.obstacles;

    const unique = [];
    const seen = new Set();
    for (let i = 0; i < candidates.length; i++) {
        const obs = candidates[i];
        if (!obs || seen.has(obs)) continue;
        seen.add(obs);
        if (!obs.isBrick && !obs.isDestructible) continue;
        const closestX = Math.max(obs.left, Math.min(x, obs.right));
        const closestY = Math.max(obs.top, Math.min(y, obs.bottom));
        const dx = x - closestX;
        const dy = y - closestY;
        if (dx * dx + dy * dy <= radiusSq) {
            unique.push(obs);
        }
    }

    let destroyedCount = 0;
    for (let i = 0; i < unique.length; i++) {
        const obs = unique[i];
        const obsIdx = gameState.obstacles.indexOf(obs);
        if (obsIdx === -1) continue;
        obs.health = 0;
        if (typeof BRICK_SYSTEM !== 'undefined') {
            BRICK_SYSTEM.createBrickImpactEffect(obs.x, obs.y, BRICK_SYSTEM.BRICK_HEALTH);
            BRICK_SYSTEM.destroyBrick(obs, obsIdx);
        } else {
            if (obs.element && obs.element.parentNode) {
                obs.element.remove();
            }
            gameState.obstacles.splice(obsIdx, 1);
            if (typeof obstacleGrid !== 'undefined' && obstacleGrid.removeObstacle) {
                obstacleGrid.removeObstacle(obs);
            }
        }
        destroyedCount++;
    }
    return destroyedCount;
}

function showAcidDamageIndicator(x, y, damage) {
    if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
        for (let i = 0; i < 6; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 25 + Math.random() * 45;
            CANVAS_RENDER.spawnParticle({
                x, y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0.38,
                size: 2 + Math.random() * 1.5,
                drag: 2.2,
                shape: 'droplet',
                color: '#a8ff00'
            });
        }
    }
    const indicator = document.createElement('div');
    indicator.className = 'directed-damage-indicator';
    indicator.textContent = `-${damage}`;
    indicator.style.cssText = `left:${x}px;top:${y - 18}px;color:#b7ff00;`;
    worldContainer.appendChild(indicator);
    setTimeout(() => {
        if (indicator.parentNode) indicator.remove();
    }, 900);
}

function spawnAcidPool(x, y, corrosionRadius) {
    if (!Array.isArray(gameState.acidPools)) gameState.acidPools = [];
    if (typeof BASE_DEFENSE_LOGIC !== 'undefined' && Array.isArray(gameState.baseEnergyShields) && gameState.baseEnergyShields.length > 0) {
        if (BASE_DEFENSE_LOGIC.isPointProtectedByAnyShield(x, y, gameState.baseEnergyShields, 14)) {
            return;
        }
    }
    const acidCfg = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
        ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.acid
        : { poolDurationMs: 3200, poolRadius: 22, wallCorrosionRadius: 20 };
    const radius = acidCfg.poolRadius || 22;
    const now = Date.now();
    const shape = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.createAcidPoolShape)
        ? BLUE_BEAST_LOGIC.createAcidPoolShape(radius)
        : null;

    createAcidImpactEffect(x, y, 12);
    spawnPermanentAcidStains(x, y, radius);
    corrodeDestructibleObstacles(x, y, Number.isFinite(corrosionRadius) ? corrosionRadius : (acidCfg.wallCorrosionRadius || 20));

    gameState.acidPools.push({
        x,
        y,
        radius,
        duration: acidCfg.poolDurationMs || 3200,
        expiresAt: now + (acidCfg.poolDurationMs || 3200),
        nextTickAt: now + 220,
        nextWallCheckAt: now + 200,
        nextWaveAt: now + 180,
        shape
    });
    if (gameState.acidPools.length > 36) {
        gameState.acidPools.shift();
    }
}

function updateAcidSpits(deltaTime) {
    const now = Date.now();
    const frameScale = Math.min(Math.max((deltaTime || 0.016) * 60, 0.2), 2.5);
    const invulnerable = Boolean(
        isPlayerProtectedByEnergyShield() ||
        gameState.blackTurboActive ||
        (gameState.spawnInvulnerableUntil && now < gameState.spawnInvulnerableUntil)
    );
    const acidCfg = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
        ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.acid
        : { poolTickMs: 550, poolDamage: 2, wallCorrosionRadius: 20 };

    if (Array.isArray(gameState.acidSpits) && gameState.acidSpits.length > 0) {
        for (let i = gameState.acidSpits.length - 1; i >= 0; i--) {
            const spit = gameState.acidSpits[i];
            spit.prevX = spit.x;
            spit.prevY = spit.y;
            const stepX = spit.vx * frameScale;
            const stepY = spit.vy * frameScale;
            spit.x += stepX;
            spit.y += stepY;
            spit.traveled += Math.hypot(stepX, stepY);

            // Disperse acid spit upon touching any active protective energy shield (nothing penetrates!)
            if (typeof BASE_DEFENSE_LOGIC !== 'undefined' && Array.isArray(gameState.baseEnergyShields) && gameState.baseEnergyShields.length > 0) {
                let blockedByShield = false;
                for (let s = 0; s < gameState.baseEnergyShields.length; s++) {
                    const shield = gameState.baseEnergyShields[s];
                    if (shield && shield.elapsedMs < shield.durationMs && BASE_DEFENSE_LOGIC.isPointInsideEnergyShield(spit.x, spit.y, shield, spit.radius || 5)) {
                        const dxS = spit.x - shield.x;
                        const dyS = spit.y - shield.y;
                        const lenS = Math.hypot(dxS, dyS) || 1;
                        addEnergyShieldRipple(shield, shield.x + (dxS / lenS) * shield.radius, shield.y + (dyS / lenS) * shield.radius);
                        if (spit.element && spit.element.parentNode) spit.element.remove();
                        gameState.acidSpits.splice(i, 1);
                        blockedByShield = true;
                        break;
                    }
                }
                if (blockedByShield) continue;
            }

            let hitObstacle = null;
            let bestT = 2;
            const midX = (spit.prevX + spit.x) * 0.5;
            const midY = (spit.prevY + spit.y) * 0.5;
            const searchR = Math.hypot(stepX, stepY) * 0.5 + (spit.radius || 5) + 45;
            const nearbyObstacles = (typeof obstacleGrid !== 'undefined' && obstacleGrid && obstacleGrid.getNearbyObstacles)
                ? obstacleGrid.getNearbyObstacles(midX, midY, searchR)
                : (gameState.obstacles || []);
            const pad = Math.max(3, (spit.radius || 5) * 0.75);

            for (let o = 0; o < nearbyObstacles.length; o++) {
                const obs = nearbyObstacles[o];
                if (!obs || (!obs.isBlack && !obs.isDestructible && !obs.isBrick)) continue;
                const t = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.segmentHitsRect)
                    ? BLUE_BEAST_LOGIC.segmentHitsRect(spit.prevX, spit.prevY, spit.x, spit.y, obs, pad)
                    : segmentRectEnterTime(spit.prevX, spit.prevY, spit.x, spit.y, obs.left - pad, obs.top - pad, obs.right + pad, obs.bottom + pad);
                if (t >= 0 && t < bestT) {
                    bestT = t;
                    hitObstacle = obs;
                }
            }

            if (hitObstacle) {
                const hitX = spit.prevX + (spit.x - spit.prevX) * bestT;
                const hitY = spit.prevY + (spit.y - spit.prevY) * bestT;
                if (hitObstacle.isBrick || hitObstacle.isDestructible) {
                    const hitIdx = gameState.obstacles.indexOf(hitObstacle);
                    if (hitIdx !== -1) {
                        hitObstacle.health = 0;
                        if (typeof BRICK_SYSTEM !== 'undefined') {
                            BRICK_SYSTEM.createBrickImpactEffect(hitObstacle.x, hitObstacle.y, BRICK_SYSTEM.BRICK_HEALTH);
                            BRICK_SYSTEM.destroyBrick(hitObstacle, hitIdx);
                        } else {
                            if (hitObstacle.element && hitObstacle.element.parentNode) {
                                hitObstacle.element.remove();
                            }
                            gameState.obstacles.splice(hitIdx, 1);
                            if (typeof obstacleGrid !== 'undefined' && obstacleGrid.removeObstacle) {
                                obstacleGrid.removeObstacle(hitObstacle);
                            }
                        }
                    }
                }
                spawnAcidPool(hitX, hitY, acidCfg.wallCorrosionRadius || 20);
                gameState.acidSpits.splice(i, 1);
                continue;
            }

            if (!invulnerable && gameState.gameActive && gameState.playerLives > 0) {
                const hitDist = 10 + (spit.radius || 5);
                const dx = gameState.playerX - spit.x;
                const dy = gameState.playerY - spit.y;
                if (dx * dx + dy * dy < hitDist * hitDist) {
                    const dmg = spit.damage || 3;
                    gameState.playerLives -= dmg;
                    if (window.SOUND_SYSTEM) {
                        SOUND_SYSTEM.play('player_damage', 0.45, 0.95 + Math.random() * 0.2);
                    }
                    updateHealthBar();
                    showAcidDamageIndicator(gameState.playerX, gameState.playerY, dmg);
                    spawnAcidPool(spit.x, spit.y, acidCfg.wallCorrosionRadius || 20);
                    gameState.acidSpits.splice(i, 1);
                    if (gameState.playerLives <= 0) {
                        endGame();
                        return;
                    }
                    continue;
                }
            }

            if (spit.traveled >= (spit.maxDist || 420)) {
                spawnAcidPool(spit.x, spit.y, acidCfg.wallCorrosionRadius || 20);
                gameState.acidSpits.splice(i, 1);
            }
        }
    }

    if (Array.isArray(gameState.acidPools) && gameState.acidPools.length > 0) {
        for (let i = gameState.acidPools.length - 1; i >= 0; i--) {
            const pool = gameState.acidPools[i];
            if (now >= pool.expiresAt) {
                gameState.acidPools.splice(i, 1);
                continue;
            }
            if (now >= (pool.nextWallCheckAt || 0)) {
                pool.nextWallCheckAt = now + 220;
                corrodeDestructibleObstacles(pool.x, pool.y, (pool.radius || 22) * 0.95);
            }
            if (now >= (pool.nextWaveAt || 0)) {
                pool.nextWaveAt = now + 210;
                if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                    const colors = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.ACID_ORGANIC_COLORS)
                        ? BLUE_BEAST_LOGIC.ACID_ORGANIC_COLORS
                        : ['#8cff00', '#a8ff00', '#6ee600', '#c8ff4d'];
                    for (let w = 0; w < 4; w++) {
                        const ang = Math.random() * Math.PI * 2;
                        const spd = 12 + Math.random() * 34;
                        CANVAS_RENDER.spawnParticle({
                            x: pool.x + (Math.random() - 0.5) * (pool.radius || 22) * 0.7,
                            y: pool.y + (Math.random() - 0.5) * (pool.radius || 22) * 0.7,
                            vx: Math.cos(ang) * spd,
                            vy: Math.sin(ang) * spd,
                            life: 0.32 + Math.random() * 0.28,
                            size: 1.2 + Math.random() * 2.0,
                            color: colors[w % colors.length],
                            gravity: 10,
                            shape: 'circle',
                            alphaDecay: 0.8
                        });
                    }
                }
            }
            if (!invulnerable && gameState.gameActive && gameState.playerLives > 0 && now >= pool.nextTickAt) {
                const dx = gameState.playerX - pool.x;
                const dy = gameState.playerY - pool.y;
                const hitR = (pool.radius || 22) + 8;
                if (dx * dx + dy * dy < hitR * hitR) {
                    const dmg = acidCfg.poolDamage || 2;
                    gameState.playerLives -= dmg;
                    pool.nextTickAt = now + (acidCfg.poolTickMs || 550);
                    if (window.SOUND_SYSTEM) {
                        SOUND_SYSTEM.play('player_damage', 0.35, 1.0 + Math.random() * 0.15);
                    }
                    updateHealthBar();
                    showAcidDamageIndicator(gameState.playerX, gameState.playerY, dmg);
                    if (gameState.playerLives <= 0) {
                        endGame();
                        return;
                    }
                }
            }
        }
    }
}

const ENEMY_SYNC_MAX_SAMPLES = 14;
const ENEMY_SYNC_TELEPORT_SQ = 180 * 180;
const ENEMY_SYNC_EXTRAPOLATE_MS = 120;

const _enemySyncTimeline = {
    emaMs: 50,
    jitterMs: 18,
    smoothDelayMs: 102,
    lastPacketTime: null,
    lastRenderTime: null,
    lastEvalNowMs: null,
};

function resetEnemySyncTimeline() {
    _enemySyncTimeline.emaMs = 50;
    _enemySyncTimeline.jitterMs = 18;
    _enemySyncTimeline.smoothDelayMs = 102;
    _enemySyncTimeline.lastPacketTime = null;
    _enemySyncTimeline.lastRenderTime = null;
    _enemySyncTimeline.lastEvalNowMs = null;
    _finalizedRemoteKillIds.clear();
}

function recordEnemySyncPacket(sampleTimeMs) {
    if (!Number.isFinite(sampleTimeMs)) return;
    const prev = _enemySyncTimeline.lastPacketTime;
    if (prev !== null) {
        const dt = sampleTimeMs - prev;
        if (dt > 8 && dt < 320) {
            _enemySyncTimeline.emaMs = _enemySyncTimeline.emaMs * 0.85 + dt * 0.15;
            _enemySyncTimeline.jitterMs = _enemySyncTimeline.jitterMs * 0.85 + Math.abs(dt - _enemySyncTimeline.emaMs) * 0.15;
        }
    }
    _enemySyncTimeline.lastPacketTime = prev !== null && sampleTimeMs < prev ? prev : sampleTimeMs;
}

function pushEnemySyncSample(enemy, x, y, vx, vy, sampleTimeMs) {
    if (!enemy || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const t = Number.isFinite(sampleTimeMs) ? sampleTimeMs : performance.now();
    const safeVx = Number.isFinite(vx) ? vx : 0;
    const safeVy = Number.isFinite(vy) ? vy : 0;

    if (!Array.isArray(enemy._syncSamples)) {
        enemy._syncSamples = [];
    }
    const samples = enemy._syncSamples;
    const prev = samples.length > 0 ? samples[samples.length - 1] : null;
    if (prev) {
        const dx = x - prev.x;
        const dy = y - prev.y;
        if (dx * dx + dy * dy > ENEMY_SYNC_TELEPORT_SQ) {
            samples.length = 0;
            enemy.x = x;
            enemy.y = y;
            enemy.prevX = x;
            enemy.prevY = y;
            samples.push({ t, x, y, vx: safeVx, vy: safeVy });
            enemy._syncTargetX = x;
            enemy._syncTargetY = y;
            enemy._syncUpdatedAt = t;
            return;
        }
        const safeT = t > prev.t ? t : (prev.t + 1);
        samples.push({ t: safeT, x, y, vx: safeVx, vy: safeVy });
    } else {
        samples.push({ t, x, y, vx: safeVx, vy: safeVy });
    }

    if (samples.length > ENEMY_SYNC_MAX_SAMPLES) {
        samples.splice(0, samples.length - ENEMY_SYNC_MAX_SAMPLES);
    }
    enemy._syncTargetX = x;
    enemy._syncTargetY = y;
    enemy._syncUpdatedAt = samples[samples.length - 1].t;
}

function stepSyncedRemoteEnemies() {
    const nowMs = performance.now();
    const targetDelayMs = Math.max(68, Math.min(220, _enemySyncTimeline.emaMs * 1.45 + _enemySyncTimeline.jitterMs * 1.65));
    const dtEval = _enemySyncTimeline.lastEvalNowMs !== null ? Math.max(0, Math.min(100, nowMs - _enemySyncTimeline.lastEvalNowMs)) : 16;
    const maxUp = Math.max(0.5, dtEval * 0.08);
    const maxDown = Math.max(0.3, dtEval * 0.045);
    if (targetDelayMs > _enemySyncTimeline.smoothDelayMs) {
        _enemySyncTimeline.smoothDelayMs = Math.min(targetDelayMs, _enemySyncTimeline.smoothDelayMs + maxUp);
    } else {
        _enemySyncTimeline.smoothDelayMs = Math.max(targetDelayMs, _enemySyncTimeline.smoothDelayMs - maxDown);
    }
    _enemySyncTimeline.lastEvalNowMs = nowMs;

    let renderTime = nowMs - _enemySyncTimeline.smoothDelayMs;
    if (_enemySyncTimeline.lastRenderTime !== null && Math.abs(renderTime - _enemySyncTimeline.lastRenderTime) < 1000) {
        renderTime = Math.max(_enemySyncTimeline.lastRenderTime, renderTime);
    }
    _enemySyncTimeline.lastRenderTime = renderTime;

    const list = gameState.enemies || [];
    for (let i = 0; i < list.length; i++) {
        const enemy = list[i];
        if (!enemy || enemy.deadClass) continue;
        enemy.prevX = enemy.x;
        enemy.prevY = enemy.y;

        const samples = enemy._syncSamples;
        if (Array.isArray(samples) && samples.length > 0) {
            const newest = samples[samples.length - 1];
            const oldest = samples[0];

            if (samples.length === 1 || renderTime <= oldest.t) {
                enemy.x = oldest.x;
                enemy.y = oldest.y;
            } else if (renderTime >= newest.t) {
                const vx = Number.isFinite(newest.vx) ? newest.vx : (Number.isFinite(enemy.speedX) ? enemy.speedX : 0);
                const vy = Number.isFinite(newest.vy) ? newest.vy : (Number.isFinite(enemy.speedY) ? enemy.speedY : 0);
                if (Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5) {
                    enemy.x = newest.x;
                    enemy.y = newest.y;
                } else {
                    const aheadMs = Math.min(ENEMY_SYNC_EXTRAPOLATE_MS, Math.max(0, renderTime - newest.t));
                    const aheadSec = aheadMs / 1000;
                    const normAhead = aheadMs / ENEMY_SYNC_EXTRAPOLATE_MS;
                    const damping = Math.max(0.15, 1 - normAhead * normAhead * 0.85);
                    enemy.x = newest.x + vx * aheadSec * damping;
                    enemy.y = newest.y + vy * aheadSec * damping;
                }
            } else {
                let s0 = oldest;
                let s1 = newest;
                for (let k = samples.length - 1; k >= 1; k--) {
                    if (samples[k - 1].t <= renderTime) {
                        s0 = samples[k - 1];
                        s1 = samples[k];
                        break;
                    }
                }
                const span = Math.max(1, s1.t - s0.t);
                const alpha = Math.max(0, Math.min(1, (renderTime - s0.t) / span));
                enemy.x = s0.x + (s1.x - s0.x) * alpha;
                enemy.y = s0.y + (s1.y - s0.y) * alpha;
            }
        } else if (Number.isFinite(enemy._syncTargetX) && Number.isFinite(enemy._syncTargetY)) {
            enemy.x = enemy._syncTargetX;
            enemy.y = enemy._syncTargetY;
        }

        enemy.regionX = Math.floor(enemy.x / REGION_WIDTH);
        enemy.regionY = Math.floor(enemy.y / REGION_HEIGHT);
    }
}

function updateEnemies(deltaTime) {
    if (gameState.mergingEnemies) return;

    const inCoop = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isInRoom && window.MULTIPLAYER_CLIENT.isInRoom());
    const isCoopHost = Boolean(!inCoop || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isHost && window.MULTIPLAYER_CLIENT.isHost()));

    if (inCoop && !isCoopHost) {
        stepSyncedRemoteEnemies();
    }

    const activeEnemies = getActiveEnemies();

    if (isCoopHost) {
        // Actualizar IA de cada enemigo antes de mover
        for (let i = 0; i < activeEnemies.length; i++) {
            updateEnemyAI(activeEnemies[i], deltaTime);
        }

        if (gameState.useSpatialHash) {
            detectEnemyCollisions_Spatial();
        } else {
            detectEnemyCollisions();
        }

        detectObstacleCollisions();
        detectBorderCollisions();
        enforceEnergyShieldsOnEnemies(activeEnemies);

        for (let i = 0; i < activeEnemies.length; i++) {
            const e = activeEnemies[i];
            if (!e) continue;
            e._realVx = Number.isFinite(e.prevX) ? (e.x - e.prevX) : 0;
            e._realVy = Number.isFinite(e.prevY) ? (e.y - e.prevY) : 0;
        }
    }

    updateVioletAuraAndEffects(activeEnemies);
    if (!gameState.gameActive) return;

    for (let i = 0; i < activeEnemies.length; i++) {
        const enemy = activeEnemies[i];

        if (enemy.element && !enemy.element.classList.contains('dead-fuxia') && !enemy.element.classList.contains('dead-green') && !enemy.element.classList.contains('dead-blue')) {
            if (!(USE_CANVAS_RENDER && window.CANVAS_RENDER)) {
                if (gameState.useRenderBatching && window.RENDER_BATCH) {
                    RENDER_BATCH.add(() => {
                        if (enemy.element) enemy.element.style.cssText = `left:${enemy.x - enemy.radius}px;top:${enemy.y - enemy.radius}px`;
                    });
                } else {
                    enemy.element.style.cssText = `left:${enemy.x - enemy.radius}px;top:${enemy.y - enemy.radius}px`;
                }
            }
        }

        if ((enemy.type === 'green' || enemy.type === 'blue') && enemy.active) {
            TENTACLE_SYSTEM.updateTentacles(enemy, deltaTime);
        }

        if (isPlayerProtectedByEnergyShield() || gameState.blackTurboActive || (gameState.spawnInvulnerableUntil && Date.now() < gameState.spawnInvulnerableUntil)) {
            continue;
        }

        if (enemy.deadClass) continue;

        const dx = gameState.playerX - enemy.x;
        const dy = gameState.playerY - enemy.y;
        const collisionDistance = 12 + getEnemyCollisionRadius(enemy);

        if (dx * dx + dy * dy < collisionDistance * collisionDistance) {
            if (enemy.type === 'violet') {
                const now = Date.now();
                if (now >= (enemy.nextContactDamageAt || 0)) {
                    const spec = typeof VIOLET_BEAST_LOGIC !== 'undefined' && VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC
                        ? VIOLET_BEAST_LOGIC.VIOLET_BEAST_SPEC
                        : { contactDamage: MAX_LIVES / 10, contactCooldownMs: 700 };
                    const coreDmg = (typeof VIOLET_BEAST_LOGIC !== 'undefined' && typeof VIOLET_BEAST_LOGIC.computeVioletCoreContactDamage === 'function')
                        ? VIOLET_BEAST_LOGIC.computeVioletCoreContactDamage(MAX_LIVES)
                        : (MAX_LIVES / 10);
                    enemy.nextContactDamageAt = now + (spec.contactCooldownMs || 700);
                    gameState.playerLives -= coreDmg;
                    if (gameState.playerLives <= 0.001) {
                        gameState.playerLives = 0;
                    }
                    if (window.SOUND_SYSTEM) {
                        SOUND_SYSTEM.play('player_damage', 0.55, 0.8 + Math.random() * 0.15);
                    }
                    updateHealthBar();
                    if (player) {
                        player.style.opacity = '0.5';
                        setTimeout(() => {
                            if (gameState.gameActive) player.style.opacity = '1';
                        }, 220);
                    }
                    const dist = Math.hypot(dx, dy) || 1;
                    const kbX = gameState.playerX + (dx / dist) * 28;
                    const kbY = gameState.playerY + (dy / dist) * 28;
                    if (typeof checkPlayerCollisionAtPosition === 'function') {
                        const safeCheck = checkPlayerCollisionAtPosition(kbX, kbY, gameState.playerX, gameState.playerY);
                        gameState.playerX = safeCheck.collided ? safeCheck.safeX : kbX;
                        gameState.playerY = safeCheck.collided ? safeCheck.safeY : kbY;
                    }
                    if (gameState.playerLives <= 0) {
                        endGame();
                    }
                }
                break;
            }

            if (enemy.type === 'blue') {
                const now = Date.now();
                if (now >= (enemy.nextContactDamageAt || 0)) {
                    const contactDmg = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                        ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.contactDamage
                        : 15;
                    const cooldown = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
                        ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.contactCooldownMs
                        : 700;
                    enemy.nextContactDamageAt = now + cooldown;
                    gameState.playerLives -= contactDmg;
                    if (window.SOUND_SYSTEM) {
                        SOUND_SYSTEM.play('player_damage', 0.65, 0.85 + Math.random() * 0.2);
                    }
                    updateHealthBar();
                    if (typeof player !== 'undefined' && player) {
                        player.style.opacity = '0.5';
                        setTimeout(() => {
                            if (gameState.gameActive) player.style.opacity = '1';
                        }, 220);
                    }

                    const dist = Math.hypot(dx, dy) || 1;
                    const kbX = gameState.playerX + (dx / dist) * 26;
                    const kbY = gameState.playerY + (dy / dist) * 26;
                    if (typeof checkPlayerCollisionAtPosition === 'function') {
                        const safeCheck = checkPlayerCollisionAtPosition(kbX, kbY, gameState.playerX, gameState.playerY);
                        gameState.playerX = safeCheck.collided ? safeCheck.safeX : kbX;
                        gameState.playerY = safeCheck.collided ? safeCheck.safeY : kbY;
                    }
                    if (gameState.playerLives <= 0) {
                        endGame();
                    }
                }
                break;
            }

            if (enemy.type === 'green') {
                if (isCoopHost) {
                    TENTACLE_SYSTEM.removeAllTentaclesForEnemy(enemy.id);
                }
                gameState.playerLives = 0;
            } else if (enemy.type === 'orange') {
                gameState.playerLives = Math.max(0, gameState.playerLives - 3);
                if (window.SOUND_SYSTEM) {
                    SOUND_SYSTEM.play('player_damage', 0.55, 0.9 + Math.random() * 0.2);
                }
            } else if (enemy.type === 'fuchsia') {
                gameState.playerLives = Math.max(0, gameState.playerLives - 7);
                if (window.SOUND_SYSTEM) {
                    SOUND_SYSTEM.play('player_damage', 0.6, 0.9 + Math.random() * 0.2);
                }
            } else if (enemy.type === 'mini-worm') {
                const miniDmg = (typeof DUNE_WORM_LOGIC !== 'undefined' && DUNE_WORM_LOGIC.DUNE_WORM_SPEC)
                    ? DUNE_WORM_LOGIC.DUNE_WORM_SPEC.miniWorm.contactDamage
                    : 2;
                gameState.playerLives = Math.max(0, gameState.playerLives - miniDmg);
                if (window.SOUND_SYSTEM) {
                    if (typeof SOUND_SYSTEM.playMiniWormBite === 'function') {
                        SOUND_SYSTEM.playMiniWormBite();
                    } else {
                        SOUND_SYSTEM.play('player_damage', 0.35, 1.45);
                    }
                }
            } else {
                gameState.playerLives = Math.max(0, gameState.playerLives - 1);
            }
            updateHealthBar();

            if (typeof player !== 'undefined' && player) {
                player.style.opacity = '0.5';
                setTimeout(() => {
                    if (gameState.gameActive) player.style.opacity = '1';
                }, 200);
            }

            if (!enemy.deadClass) {
                const impactAngle = Math.atan2(enemy.y - gameState.playerY, enemy.x - gameState.playerX);

                if (inCoop && !isCoopHost) {
                    enemy.deadClass = true;
                    finalizeEnemyDeathEffects(enemy, Number.isFinite(impactAngle) ? impactAngle : 0, false);
                    const gIdx = gameState.enemies.indexOf(enemy);
                    if (gIdx !== -1) {
                        gameState.enemies.splice(gIdx, 1);
                    }
                    gameState.currentEnemyCount = Math.max(0, gameState.enemies.length);
                    window.MULTIPLAYER_CLIENT.markEnemyKilledLocally(enemy.id);
                    window.MULTIPLAYER_CLIENT.sendEnemyHit(enemy.id, 999, Number.isFinite(impactAngle) ? impactAngle : 0, enemy, false, true);
                } else {
                    if (enemy.type === 'green') {
                        TENTACLE_SYSTEM.removeAllTentaclesForEnemy(enemy.id);
                    }

                    let convertedToCorpse = false;
                    if (enemy.type === 'orange') {
                        if (typeof createOrganicOrangeExplosion === 'function') {
                            createOrganicOrangeExplosion(enemy.x, enemy.y, enemy.radius);
                        }
                        if (typeof DIRECTED_CORPSE_SYSTEM !== 'undefined' && DIRECTED_CORPSE_SYSTEM && typeof DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse === 'function') {
                            DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse(enemy, Number.isFinite(impactAngle) ? impactAngle : 0, {
                                variant: 'orange',
                                silentSound: true,
                                skipStaticStains: true,
                                skipDamage: true,
                                duration: 11000
                            });
                            convertedToCorpse = true;
                        }
                    } else if (enemy.type === 'fuchsia') {
                        if (typeof DIRECTED_CORPSE_SYSTEM !== 'undefined' && DIRECTED_CORPSE_SYSTEM && typeof DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse === 'function') {
                            DIRECTED_CORPSE_SYSTEM.transformEnemyToCorpse(enemy, impactAngle);
                            convertedToCorpse = true;
                        }
                    }

                    if (!convertedToCorpse && enemy.element) enemy.element.remove();
                    const globalIndex = gameState.enemies.indexOf(enemy);
                    if (globalIndex !== -1) {
                        gameState.enemies.splice(globalIndex, 1);
                    }
                    gameState.currentEnemyCount--;

                    if (inCoop && isCoopHost) {
                        window.MULTIPLAYER_CLIENT.markEnemyKilledLocally(enemy.id);
                        window.MULTIPLAYER_CLIENT.sendEnemyHit(enemy.id, 999, Number.isFinite(impactAngle) ? impactAngle : 0, enemy, true, true);
                    }

                    if (enemy.type === 'green') {
                        gameState.greenEnemiesCount--;
                    }

                    if (enemy.type === 'fuchsia') {
                        if (typeof createEnemy === 'function') createEnemy('fuchsia');
                    } else if (enemy.type === 'orange') {
                        let currentOrangeCount = gameState.enemies.filter(e => e.type === 'orange').length;
                        if (currentOrangeCount < gameState.orangeEnemiesToCreate * 3) {
                            if (typeof createEnemy === 'function') createEnemy('orange');
                        }
                    } else if (enemy.type === 'green') {
                        if (gameState.playerLives > 0 && typeof shouldCreateGreenEnemy === 'function' && shouldCreateGreenEnemy()) {
                            if (typeof createGreenEnemy === 'function') createGreenEnemy();
                        }
                    }
                }
            }

            if (gameState.playerLives <= 0) {
                endGame();
            }
            break;
        }
    }

    if (inCoop && isCoopHost && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.maybeSendEnemiesSync === 'function') {
        window.MULTIPLAYER_CLIENT.maybeSendEnemiesSync(gameState.enemies, performance.now());
    }
}

function shoot() {
    if (!gameState.gameActive || gameState.mergingEnemies || !gameState.canShoot) return;
    
    const weapon = WEAPON_SYSTEM.getCurrentWeapon();
    const mouseWorldX = gameState.mouseX + gameState.cameraX;
    const mouseWorldY = gameState.mouseY + gameState.cameraY;
    
    const projectiles = WEAPON_SYSTEM.shoot(
        gameState.playerX, gameState.playerY, 
        mouseWorldX, mouseWorldY
    );
    
    gameState.projectiles.push(...projectiles);
    
    if (COOLDOWN_SYSTEM.incrementShots(weapon.type)) {
        // El enfriamiento se activó automáticamente
    }
    
    if (weapon.type === 'minigun') {
        WEAPON_SYSTEM.updateAmmoDisplay();
    }
}

const SHIP_DESTRUCTION_DURATION_MS = 8000;
let _gameOverRevealTimer = null;
const _shipExplosionTimers = new Set();

function clearPendingShipDestruction() {
    if (_gameOverRevealTimer !== null) {
        clearTimeout(_gameOverRevealTimer);
        _gameOverRevealTimer = null;
    }
    _shipExplosionTimers.forEach((tid) => clearTimeout(tid));
    _shipExplosionTimers.clear();
    if (typeof gameState !== 'undefined' && gameState) {
        gameState._gameOverPending = false;
    }
    if (typeof gameContainer !== 'undefined' && gameContainer && gameContainer.classList) {
        gameContainer.classList.remove('screen-shake');
    }
}

function endGame() {
    if (gameState._gameOverPending || (!gameState.gameActive && document.body && document.body.dataset && document.body.dataset.state === 'gameover')) {
        return;
    }
    const deathX = Number.isFinite(gameState.playerX) ? gameState.playerX : 900;
    const deathY = Number.isFinite(gameState.playerY) ? gameState.playerY : 900;
    const deathRot = Number.isFinite(gameState.playerRotation) ? gameState.playerRotation : 0;
    const deathBlue = Boolean(gameState.bluePlayerActive);
    const deathBlack = Boolean(gameState.blackTurboActive);
    const deathTurbo = Boolean(gameState.turboActive);

    gameState._gameOverPending = true;
    gameState.gameActive = false;
    gameState.playerLives = 0;
    if (gameState.blackTurboTimer) {
        clearTimeout(gameState.blackTurboTimer);
        gameState.blackTurboTimer = null;
    }
    // Clear Black Turbo & Turbo flags BEFORE sending final Game Over snapshot so other players never see a stuck turbo
    gameState.blackTurboActive = false;
    gameState.blackTurboRemainingMs = 0;
    gameState.blackTurboTotalMs = 0;
    gameState.turboActive = false;
    gameState.turboRunning = false;
    gameState.turboRequested = false;
    gameState.turboMode = false;
    gameState.activeExoBatchId = null;
    gameState.blackTurboTarget = null;
    gameState.detachedExoShip = null;
    if (typeof window !== 'undefined') {
        window._pendingExoClaimId = null;
        if (window._pendingExoClaimTimer) {
            clearTimeout(window._pendingExoClaimTimer);
            window._pendingExoClaimTimer = null;
        }
    }
    if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.maybeSendPlayerState === 'function') {
        window.MULTIPLAYER_CLIENT.maybeSendPlayerState(gameState, performance.now(), true);
    }
    gameState.keys = {};
    if (typeof WEAPON_SYSTEM !== 'undefined' && WEAPON_SYSTEM) {
        WEAPON_SYSTEM.isMouseDown = false;
        if (typeof WEAPON_SYSTEM.stopMachinegun === 'function') WEAPON_SYSTEM.stopMachinegun();
        if (typeof WEAPON_SYSTEM.stopMinigun === 'function') WEAPON_SYSTEM.stopMinigun();
    }
    gameState.bluePlayerActive = false;
    gameState.preBlackTurboBlueActive = false;
    gameState.blueBeastsUnlocked = false;
    gameState.blackTurboCount = 0;
    gameState.duneWorms = [];
    gameState.duneWormNextSpawnAt = 0;
    if (typeof _duneWormOverlapCooldowns !== 'undefined' && _duneWormOverlapCooldowns && typeof _duneWormOverlapCooldowns.clear === 'function') {
        _duneWormOverlapCooldowns.clear();
    }
    gameState.blueEnemiesCount = 0;
    gameState.lastBlueAlertAt = 0;
    gameState.violetEnemiesCount = 0;
    gameState.isInVioletAura = false;
    gameState.isOnVioletStain = false;
    gameState.violetSlipState = { vx: 0, vy: 0, phase: 0, active: false };
    gameState.acidSpits = [];
    gameState.acidPools = [];
    gameState.baseShockwaves = [];
    gameState.baseEnergyShields = [];
    const basesOnEnd = getAllActiveHomeBases();
    for (let i = 0; i < basesOnEnd.length; i++) {
        basesOnEnd[i].recharging = false;
        basesOnEnd[i].soundActive = false;
    }
    if (player) {
        player.classList.remove('black-turbo', 'blue-player', 'turbo-active');
        player.style.opacity = '0';
    }
    
    if (typeof cleanupExitTriangle === 'function') {
        cleanupExitTriangle();
    }
    
    // SONIDO: Detener bucles en curso al morir para no bloquear voces y reproducir explosión + game_over
    if (window.SOUND_SYSTEM) {
        SOUND_SYSTEM.stopAll && SOUND_SYSTEM.stopAll();
        if (!(typeof SOUND_SYSTEM.stopAll === 'function')) {
            SOUND_SYSTEM.stop('low_health_warn');
            SOUND_SYSTEM.stop('turbo_on');
            SOUND_SYSTEM.stop('shot_machinegun');
            SOUND_SYSTEM.stop('shot_minigun');
            SOUND_SYSTEM.stop('spawn_start');
            SOUND_SYSTEM.stop('energy_recharge');
            SOUND_SYSTEM.stop('ship_idle');
            SOUND_SYSTEM.stop('ship_move');
        }
    }
    gameState.lowHealthSoundActive = false;

    if (typeof createShipDestructionEffect === 'function') {
        createShipDestructionEffect(deathX, deathY, deathRot, {
            bluePlayerActive: deathBlue,
            blackTurboActive: deathBlack,
            turboActive: deathTurbo,
            isLocal: true,
        });
    }
    
    if (finalScoreElement) finalScoreElement.textContent = `Puntuación: ${formatScore(gameState.score)}`;
    if (document.getElementById('hits-final')) document.getElementById('hits-final').textContent = `Impactos: ${gameState.hits}`;
    if (document.getElementById('walls-destroyed')) document.getElementById('walls-destroyed').textContent = `Ladrillos destruidos: ${gameState.wallsDestroyed}`;
    if (document.getElementById('special-count')) document.getElementById('special-count').textContent = `Círculos fucsia eliminados: ${gameState.specialHits}`;
    if (document.getElementById('green-count')) document.getElementById('green-count').textContent = `Círculos verdes eliminados: ${gameState.greenHits}`;
    if (document.getElementById('pestilence-damage')) document.getElementById('pestilence-damage').textContent = `Daño por pestilencia recibido: ${gameState.pestilenceDamageReceived || 0}`;
    if (document.getElementById('splash-damage')) document.getElementById('splash-damage').textContent = `Daño por salpicadura recibido: ${DIRECTED_CORPSE_SYSTEM.splashDamageTotal || 0}`;
    if (document.getElementById('tentacle-damage')) document.getElementById('tentacle-damage').textContent = `Daño por tentáculos recibido: ${TENTACLE_SYSTEM.tentacleDamageTotal || 0}`;
    if (document.getElementById('tentacles-destroyed')) document.getElementById('tentacles-destroyed').textContent = `Tentáculos destruidos: ${TENTACLE_SYSTEM.tentaclesDestroyed || 0}`;
    if (document.getElementById('rifle-shots')) document.getElementById('rifle-shots').textContent = `Disparos de rifle: ${WEAPON_SYSTEM.rifleShots}`;
    if (document.getElementById('shotgun-shots')) document.getElementById('shotgun-shots').textContent = `Disparos de escopeta: ${WEAPON_SYSTEM.shotgunShots}`;
    if (document.getElementById('machinegun-shots')) document.getElementById('machinegun-shots').textContent = `Disparos de ametralladora: ${WEAPON_SYSTEM.machinegunShots}`;
    if (document.getElementById('minigun-shots')) document.getElementById('minigun-shots').textContent = `Disparos de minigun: ${WEAPON_SYSTEM.minigunShots}`;
    if (document.getElementById('max-level')) document.getElementById('max-level').textContent = `Nivel máximo alcanzado: ${gameState.maxLevelReached}`;
    
    if (gameOverMessage) {
        if (gameState.score < 1000) {
            gameOverMessage.textContent = "¡Sigue practicando!";
        } else if (gameState.score < 3000) {
            gameOverMessage.textContent = "¡Buen trabajo!";
        } else if (gameState.score < 6000) {
            gameOverMessage.textContent = "¡Excelente!";
        } else if (gameState.score < 10000) {
            gameOverMessage.textContent = "¡Increíble! ¡Eres un experto!";
        } else {
            gameOverMessage.textContent = "¡Leyenda! ¡Nivel maestro alcanzado!";
        }
    }
    
    if (gameOverScreen) gameOverScreen.style.display = 'none';
    if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.state = 'dying';
    }
    if (_gameOverRevealTimer !== null) {
        clearTimeout(_gameOverRevealTimer);
    }
    _gameOverRevealTimer = setTimeout(() => {
        _gameOverRevealTimer = null;
        if (!gameState._gameOverPending) return;
        gameState._gameOverPending = false;
        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('game_over', 0.6, 1.0);
        }
        if (gameOverScreen) gameOverScreen.style.display = 'block';
        if (typeof document !== 'undefined' && document.body && document.body.dataset) {
            document.body.dataset.state = 'gameover';
        }
        if (window.TRIANGUL0_PERSISTENCE && window.TRIANGUL0_PERSISTENCE.onGameOver) {
            window.TRIANGUL0_PERSISTENCE.onGameOver();
        }
    }, SHIP_DESTRUCTION_DURATION_MS);
}

function toggleMinimap() {
    gameState.minimapVisible = !gameState.minimapVisible;
    if (minimap) minimap.style.display = gameState.minimapVisible ? 'block' : 'none';
    if (gameState.minimapVisible) {
        // SONIDO: Abrir minimapa
        if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('click_menu', 0.5, 1.0);
        
        // Forzar reconstrucción al volver a mostrarlo (por si cambió de región mientras estaba oculto)
        minimapRegionCache = null;
        updateMinimapCached();
    }
}

function updateWorldColorBasedOnLevel() {
    const uniqueRegionsExplored = gameState.exploredRegions instanceof Set ? gameState.exploredRegions.size : 1;
    const maxLevel = (typeof COLOR_SYSTEM !== 'undefined' && Number.isFinite(COLOR_SYSTEM.MAX_LEVEL)) ? COLOR_SYSTEM.MAX_LEVEL : 32;
    const cumulativeLevel = Math.min(maxLevel, Math.max(0, uniqueRegionsExplored - 1));
    gameState.currentLevel = Math.max(Number(gameState.currentLevel || 0), cumulativeLevel);
    if (gameState.currentLevel > (gameState.maxLevelReached || 0)) {
        gameState.maxLevelReached = gameState.currentLevel;
    }

    const cycleInfo = (typeof COLOR_SYSTEM !== 'undefined' && typeof COLOR_SYSTEM.getCycleProgress === 'function')
        ? COLOR_SYSTEM.getCycleProgress(gameState)
        : {
            direction: 'to-red',
            stepsExplored: cumulativeLevel,
            floorColor: (typeof COLOR_SYSTEM !== 'undefined' && typeof COLOR_SYSTEM.getColorForLevel === 'function')
                ? COLOR_SYSTEM.getColorForLevel(cumulativeLevel)
                : { r: 22, g: 33, b: 62 },
        };

    if (typeof document !== 'undefined' && document.body && document.body.dataset) {
        document.body.dataset.exploredCount = String(uniqueRegionsExplored);
        document.body.dataset.level = String(gameState.currentLevel);
        document.body.dataset.colorCycleDirection = cycleInfo.direction;
        document.body.dataset.colorCycleLevel = String(cycleInfo.stepsExplored);
    }

    const prevCycleLevel = Number.isFinite(gameState.colorCycleLevel)
        ? gameState.colorCycleLevel
        : Number(gameState.previousLevel || 0);
    const shouldRefresh = cycleInfo.stepsExplored !== prevCycleLevel || Boolean(gameState._forceWorldColorRefresh);

    if (shouldRefresh) {
        gameState.previousLevel = gameState.currentLevel;
        gameState.previousColorCycleLevel = prevCycleLevel;
        gameState.colorCycleLevel = cycleInfo.stepsExplored;
        gameState._forceWorldColorRefresh = false;

        if (typeof COLOR_SYSTEM !== 'undefined' && typeof COLOR_SYSTEM.updateVisualProgress === 'function') {
            COLOR_SYSTEM.updateVisualProgress(gameState);
        }

        if (cycleInfo.stepsExplored > prevCycleLevel) {
            // SONIDO: Nivel de exploración alcanzado
            if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('level_up', 0.6, 1.0);
            if (typeof COLOR_SYSTEM !== 'undefined' && typeof COLOR_SYSTEM.applyColorTransition === 'function') {
                COLOR_SYSTEM.applyColorTransition(cycleInfo.floorColor);
            }
        }
        updateGameContainerColor(cycleInfo.floorColor);
        updateExistingRegionBackgrounds();
    }
}

function updateGameContainerColor(targetColor) {
    if (
        typeof gameContainer === 'undefined' ||
        !gameContainer ||
        !targetColor ||
        typeof COLOR_SYSTEM === 'undefined' ||
        !COLOR_SYSTEM ||
        typeof COLOR_SYSTEM.rgbToString !== 'function'
    ) return;
    const colorString = COLOR_SYSTEM.rgbToString(targetColor);
    gameContainer.style.backgroundColor = colorString;
    gameContainer.style.boxShadow = `0 0 40px rgba(${targetColor.r}, ${targetColor.g}, ${targetColor.b}, 0.3)`;
}

function updateExistingRegionBackgrounds() {
    if (
        !gameState ||
        !Array.isArray(gameState.regionBackgrounds) ||
        typeof COLOR_SYSTEM === 'undefined' ||
        !COLOR_SYSTEM ||
        typeof COLOR_SYSTEM.rgbToString !== 'function'
    ) return;
    const targetColor = (typeof COLOR_SYSTEM.getFloorColorForState === 'function')
        ? COLOR_SYSTEM.getFloorColorForState(gameState)
        : COLOR_SYSTEM.getColorForLevel(gameState.currentLevel);
    const colorString = COLOR_SYSTEM.rgbToString(targetColor);
    
    gameState.regionBackgrounds.forEach(bg => {
        if (bg && bg.element && typeof worldContainer !== 'undefined' && worldContainer && worldContainer.contains(bg.element)) {
            bg.element.style.backgroundColor = colorString;
        }
    });
}

function findSafeStartPosition(targetX = 900, targetY = 900) {
    const startX = Number.isFinite(targetX) ? targetX : 900;
    const startY = Number.isFinite(targetY) ? targetY : 900;
    const regionX = Math.floor(startX / REGION_WIDTH);
    const regionY = Math.floor(startY / REGION_HEIGHT);
    
    let attempts = 0;
    const maxAttempts = 100;
    
    while (attempts < maxAttempts) {
        const worldX = attempts === 0 ? startX : regionX * REGION_WIDTH + Math.random() * (REGION_WIDTH - 100) + 50;
        const worldY = attempts === 0 ? startY : regionY * REGION_HEIGHT + Math.random() * (REGION_HEIGHT - 100) + 50;
        
        const playerRadius = 12;
        let positionValid = true;
        
        for (let obstacle of gameState.obstacles) {
            if (obstacle.isBlack) {
                if (worldX + playerRadius >= obstacle.left && 
                    worldX - playerRadius <= obstacle.right && 
                    worldY + playerRadius >= obstacle.top && 
                    worldY - playerRadius <= obstacle.bottom) {
                    positionValid = false;
                    break;
                }
            }
        }
        
        for (let obstacle of gameState.obstacles) {
            if (obstacle.isBrick) {
                if (worldX + playerRadius >= obstacle.left && 
                    worldX - playerRadius <= obstacle.right && 
                    worldY + playerRadius >= obstacle.top && 
                    worldY - playerRadius <= obstacle.bottom) {
                    positionValid = false;
                    break;
                }
            }
        }
        
        for (let enemy of gameState.enemies) {
            const dx = worldX - enemy.x;
            const dy = worldY - enemy.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < playerRadius + enemy.radius + 50) {
                positionValid = false;
                break;
            }
        }
        
        if (positionValid) {
            return { x: worldX, y: worldY };
        }
        
        attempts++;
    }
    
    return { x: startX, y: startY };
}

function getLoadedRegionWorldBounds() {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let regionsFound = false;
    if (typeof regionState !== 'undefined' && regionState && regionState.loadedRegions) {
        for (const key of regionState.loadedRegions.keys()) {
            const [rx, ry] = key.split(',').map(Number);
            if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue;
            regionsFound = true;
            const rMinX = rx * REGION_WIDTH, rMaxX = (rx + 1) * REGION_WIDTH;
            const rMinY = ry * REGION_HEIGHT, rMaxY = (ry + 1) * REGION_HEIGHT;
            if (rMinX < minX) minX = rMinX;
            if (rMaxX > maxX) maxX = rMaxX;
            if (rMinY < minY) minY = rMinY;
            if (rMaxY > maxY) maxY = rMaxY;
        }
    }
    return regionsFound ? { minX, maxX, minY, maxY } : null;
}

const _isoNearbyScratch = [];

function detectIsolation() {
    const loadedBounds = getLoadedRegionWorldBounds();
    if (!loadedBounds) return;
    const { minX, maxX, minY, maxY } = loadedBounds;
    const startX = gameState.playerX;
    const startY = gameState.playerY;

    const step = 40; // Resolución de área de región (~2.6 regiones si visited < 600)
    const queue = [[startX, startY]];
    const visited = new Set();
    visited.add(`${Math.round(startX / step)},${Math.round(startY / step)}`);

    const exoLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
    const pathPad = typeof PLAYER_COLLISION_RADIUS === 'number' ? PLAYER_COLLISION_RADIUS : 8;
    const hasGrid = typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.getNearbyObstacles === 'function';

    let isIsolated = true;
    let maxClearDist = -1;
    let bestClearPoint = null;
    let maxFallbackDist = -1;
    let bestFallbackPoint = { x: startX, y: startY };

    let count = 0;
    const MAX_STEPS = 5000;

    while (queue.length > 0 && count < MAX_STEPS) {
        count++;
        const [currX, currY] = queue.shift();
        const dirs = [[0, step], [0, -step], [step, 0], [-step, 0]];

        for (const [dx, dy] of dirs) {
            const nextX = currX + dx;
            const nextY = currY + dy;

            if (nextX < minX || nextX > maxX || nextY < minY || nextY > maxY) {
                isIsolated = false;
                break;
            }

            const key = `${Math.round(nextX / step)},${Math.round(nextY / step)}`;
            if (visited.has(key)) continue;

            // Verificar tanto el nodo destino como el segmento entero (impide atravesar bloques negros delgados)
            let blocked = hasGrid ? obstacleGrid.isBlocked(nextX, nextY) : false;
            let nearbyObs = gameState.obstacles || [];
            if (!blocked && exoLogic && typeof exoLogic.isSegmentClearForExoPath === 'function') {
                if (hasGrid) {
                    const midX = (currX + nextX) * 0.5;
                    const midY = (currY + nextY) * 0.5;
                    nearbyObs = obstacleGrid.getNearbyObstacles(midX, midY, step * 0.5 + pathPad + 16, _isoNearbyScratch);
                }
                if (!exoLogic.isSegmentClearForExoPath(currX, currY, nextX, nextY, nearbyObs, pathPad, {
                    includeBlack: true,
                    includeDestructible: false,
                })) {
                    blocked = true;
                }
            }

            if (!blocked) {
                visited.add(key);
                queue.push([nextX, nextY]);

                const distSq = (nextX - startX) ** 2 + (nextY - startY) ** 2;
                const clearRadius = exoLogic && exoLogic.EXO_SPAWN_SPEC ? exoLogic.EXO_SPAWN_SPEC.exoClearancePx : 16;
                const clearOfBlack = !exoLogic || exoLogic.isPointClearForExoShip(nextX, nextY, nearbyObs, clearRadius, {
                    includeBlack: true,
                    includeDestructible: false,
                });
                const clearOfAllSolid = clearOfBlack && (!exoLogic || exoLogic.isPointClearForExoShip(nextX, nextY, nearbyObs, clearRadius, {
                    includeBlack: true,
                    includeDestructible: true,
                    includeSlow: true,
                }));

                if (clearOfAllSolid && distSq > maxClearDist) {
                    maxClearDist = distSq;
                    bestClearPoint = { x: nextX, y: nextY };
                } else if (clearOfBlack && distSq > maxFallbackDist) {
                    maxFallbackDist = distSq;
                    bestFallbackPoint = { x: nextX, y: nextY };
                }
            }
        }
        if (!isIsolated) break;
    }

    // Solo disparamos si está aislado Y el espacio es realmente pequeño
    // (Menos de 600 nodos a 40px es aproximadamente 1 región de área)
    if (isIsolated && queue.length === 0 && visited.size < 600) {
        const chosenTarget = bestClearPoint || bestFallbackPoint;
        console.log("-> ¡AISLAMIENTO CRÍTICO DETECTADO! (Área:", visited.size, "nodos). Lanzando triángulo.");
        triggerBubbleEvent(chosenTarget);
    }
}

function ensureNeighborRegionsLoadedForExo(worldX, worldY) {
    if (typeof loadRegion !== 'function' || typeof getRegionFromWorldCoords !== 'function') return;
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return;
    const px = Number.isFinite(gameState.playerX) ? gameState.playerX : worldX;
    const py = Number.isFinite(gameState.playerY) ? gameState.playerY : worldY;
    const playerReg = getRegionFromWorldCoords(px, py);
    const targetReg = getRegionFromWorldCoords(worldX, worldY);
    const unloadDist = typeof REGION_UNLOAD_DISTANCE === 'number' ? REGION_UNLOAD_DISTANCE : 4;
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const rx = targetReg.x + dx;
            const ry = targetReg.y + dy;
            if (Math.abs(rx - playerReg.x) <= unloadDist && Math.abs(ry - playerReg.y) <= unloadDist) {
                loadRegion(rx, ry);
            }
        }
    }
}

function resolveAccessibleExoPosition(targetPoint) {
    const px = Number.isFinite(gameState.playerX) ? gameState.playerX : 0;
    const py = Number.isFinite(gameState.playerY) ? gameState.playerY : 0;
    const desired = targetPoint && Number.isFinite(targetPoint.x) && Number.isFinite(targetPoint.y)
        ? targetPoint
        : { x: px, y: py };

    // Garantizar que las regiones vecinas al punto candidato estén cargadas antes de resolver
    // para capturar bloques negros gigantes que sobresalen desde bordes de región en escalas altas
    ensureNeighborRegionsLoadedForExo(desired.x, desired.y);

    const obstacles = Array.isArray(gameState.obstacles) ? gameState.obstacles : [];
    const loadedBounds = getLoadedRegionWorldBounds();
    const exoLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;

    if (exoLogic && typeof exoLogic.findAccessibleExoSpawnPoint === 'function') {
        const spec = exoLogic.EXO_SPAWN_SPEC || {};
        return exoLogic.findAccessibleExoSpawnPoint({
            playerX: px,
            playerY: py,
            targetPoint: desired,
            obstacles,
            bounds: loadedBounds,
            clearance: Number.isFinite(spec.exoClearancePx) ? spec.exoClearancePx : 16,
            minBlackClearance: Number.isFinite(spec.minBlackClearancePx) ? spec.minBlackClearancePx : 14,
            playerRadius: typeof PLAYER_COLLISION_RADIUS === 'number' ? PLAYER_COLLISION_RADIUS : 8,
            stepPx: 20,
            maxNodes: Number.isFinite(spec.maxSearchNodes) ? spec.maxSearchNodes : 15000,
        });
    }

    return desired;
}

function getActiveExitTriangles() {
    if (typeof gameState === 'undefined' || !gameState) return [];
    if (Array.isArray(gameState.exitTriangles) && gameState.exitTriangles.length > 0) {
        return gameState.exitTriangles;
    }
    if (gameState.exitTriangle && Number.isFinite(gameState.exitTriangle.x) && Number.isFinite(gameState.exitTriangle.y)) {
        return [gameState.exitTriangle];
    }
    return [];
}

function syncNearestExitTrianglePointer() {
    if (typeof gameState === 'undefined' || !gameState) return null;
    const list = Array.isArray(gameState.exitTriangles) ? gameState.exitTriangles : [];
    if (list.length === 0) {
        gameState.exitTriangle = null;
        return null;
    }
    const px = Number.isFinite(gameState.playerX) ? gameState.playerX : 0;
    const py = Number.isFinite(gameState.playerY) ? gameState.playerY : 0;
    let nearest = list[0];
    let nearestDistSq = (nearest.x - px) ** 2 + (nearest.y - py) ** 2;
    for (let i = 1; i < list.length; i++) {
        const cur = list[i];
        if (!cur || !Number.isFinite(cur.x) || !Number.isFinite(cur.y)) continue;
        const dSq = (cur.x - px) ** 2 + (cur.y - py) ** 2;
        if (dSq < nearestDistSq) {
            nearest = cur;
            nearestDistSq = dSq;
        }
    }
    gameState.exitTriangle = nearest;
    return nearest;
}

function stopExoRadarSound() {
    const soundObj = (typeof window !== 'undefined' && window._exoRadarSound) ? window._exoRadarSound : null;
    if (soundObj && soundObj.source && typeof window !== 'undefined' && window.SOUND_SYSTEM) {
        try { SOUND_SYSTEM.stopSource(soundObj.source); } catch (_) {}
    }
    if (typeof window !== 'undefined') {
        window._exoRadarSound = null;
    }
}

function ensureExoRadarSound() {
    if (typeof window === 'undefined' || !window.SOUND_SYSTEM) return null;
    if (!window._exoRadarSound || !window._exoRadarSound.source) {
        try {
            window._exoRadarSound = SOUND_SYSTEM.play('spawn_start', 1.0, 1.5, true, false);
        } catch (_) {
            window._exoRadarSound = null;
        }
    }
    return window._exoRadarSound;
}

function createExitTriangleEntity(raw) {
    const launchAngle = Number.isFinite(raw.angle) ? raw.angle : 0;
    const entity = {
        id: raw.id || `exo_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        batchId: raw.batchId || null,
        slotIndex: Number.isFinite(Number(raw.slotIndex)) ? Number(raw.slotIndex) : null,
        x: raw.x,
        y: raw.y,
        width: 24,
        height: 24,
        isExit: true,
        type: 'exitTriangle',
        color: '#000000',
        radius: 12,
        angle: launchAngle,
        element: null,
        sound: null,
    };

    if (typeof document !== 'undefined' && typeof worldContainer !== 'undefined' && worldContainer && typeof worldContainer.appendChild === 'function') {
        const element = document.createElement('div');
        element.className = 'exit-triangle-spawned';
        const cssRotDeg = ((launchAngle + Math.PI * 0.5) * (180 / Math.PI)).toFixed(2);
        element.style.cssText = `
            position: absolute;
            width: 0;
            height: 0;
            border-left: 12px solid transparent;
            border-right: 12px solid transparent;
            border-bottom: 24px solid black;
            left: ${entity.x - 12}px;
            top: ${entity.y - 12}px;
            transform: rotate(${cssRotDeg}deg);
            z-index: 5000;
            filter: drop-shadow(0 0 20px rgba(0,0,0,0.8));
            animation: triangle-pulse 2s infinite alternate;
        `;
        if (typeof CANVAS_RENDER !== 'undefined' && CANVAS_RENDER && CANVAS_RENDER.canvas) {
            element.style.display = 'none';
        }
        worldContainer.appendChild(element);
        entity.element = element;
    }

    return entity;
}

function refreshExoMinimap() {
    if (typeof minimapLastUpdate === 'number') {
        minimapLastUpdate = 0;
    }
    if (typeof updateMinimapCached === 'function') {
        updateMinimapCached();
    }
}

function removeExitTriangleById(shipId) {
    if (typeof gameState === 'undefined' || !gameState) return false;
    const list = Array.isArray(gameState.exitTriangles) ? gameState.exitTriangles : [];
    const idx = list.findIndex((s) => s && s.id === shipId);
    let removed = null;
    if (idx !== -1) {
        removed = list.splice(idx, 1)[0];
    } else if (gameState.exitTriangle && (!shipId || gameState.exitTriangle.id === shipId)) {
        removed = gameState.exitTriangle;
    }
    if (!removed) return false;
    if (removed.sound && removed.sound.source && typeof window !== 'undefined' && window.SOUND_SYSTEM) {
        try { SOUND_SYSTEM.stopSource(removed.sound.source); } catch (_) {}
    }
    if (removed.element) {
        try { removed.element.remove(); } catch (_) {}
    }
    syncNearestExitTrianglePointer();
    if (getActiveExitTriangles().length === 0) {
        stopExoRadarSound();
    }
    refreshExoMinimap();
    return true;
}

function applySyncedExitTriangles(rawList, options = null) {
    if (typeof gameState === 'undefined' || !gameState) return;
    const incoming = Array.isArray(rawList)
        ? rawList.filter((item) => item && Number.isFinite(Number(item.x)) && Number.isFinite(Number(item.y)))
        : [];
    const existingList = Array.isArray(gameState.exitTriangles) ? gameState.exitTriangles : [];
    const existingById = new Map();
    for (let i = 0; i < existingList.length; i++) {
        if (existingList[i] && existingList[i].id) {
            existingById.set(existingList[i].id, existingList[i]);
        }
    }

    const nextIds = new Set();
    const nextList = [];
    for (let i = 0; i < incoming.length; i++) {
        const raw = incoming[i];
        const id = raw.id || `exo_sync_${i}`;
        nextIds.add(id);
        const reused = existingById.get(id);
        if (reused) {
            reused.x = Number(raw.x);
            reused.y = Number(raw.y);
            reused.angle = Number.isFinite(Number(raw.angle)) ? Number(raw.angle) : reused.angle;
            if (raw.batchId) reused.batchId = raw.batchId;
            if (Number.isFinite(Number(raw.slotIndex))) reused.slotIndex = Number(raw.slotIndex);
            if (reused.element && reused.element.style) {
                reused.element.style.left = `${reused.x - 12}px`;
                reused.element.style.top = `${reused.y - 12}px`;
            }
            nextList.push(reused);
        } else {
            nextList.push(createExitTriangleEntity({
                id,
                batchId: raw.batchId || null,
                slotIndex: Number.isFinite(Number(raw.slotIndex)) ? Number(raw.slotIndex) : null,
                x: Number(raw.x),
                y: Number(raw.y),
                angle: Number.isFinite(Number(raw.angle)) ? Number(raw.angle) : 0,
            }));
        }
    }

    // Remove stale DOM elements not present in authoritative list
    for (const [oldId, oldEntity] of existingById.entries()) {
        if (!nextIds.has(oldId)) {
            if (oldEntity.element) {
                try { oldEntity.element.remove(); } catch (_) {}
            }
        }
    }
    if (gameState.exitTriangle && gameState.exitTriangle.element && !nextList.includes(gameState.exitTriangle)) {
        try { gameState.exitTriangle.element.remove(); } catch (_) {}
    }

    gameState.exitTriangles = nextList;
    syncNearestExitTrianglePointer();

    if (nextList.length > 0) {
        const radarSound = ensureExoRadarSound();
        for (let i = 0; i < nextList.length; i++) {
            nextList[i].sound = radarSound;
        }
        if (options && options.isSpawnEvent && nextList.length > 1) {
            emitWorldAnnouncement(`ESCUADRÓN EXO ×${nextList.length}`, nextList[0].x, nextList[0].y - 34, '#7dd3fc');
        }
    } else {
        stopExoRadarSound();
    }
    refreshExoMinimap();
}

function handleRemoteExitTriangleClaimed(msg) {
    if (!msg || typeof msg !== 'object') return;
    const shipId = msg.id;
    const localPlayerId = (typeof window !== 'undefined' && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getLocalPlayerId === 'function')
        ? window.MULTIPLAYER_CLIENT.getLocalPlayerId()
        : (typeof gameState !== 'undefined' && gameState ? gameState.localPlayerId : null);

    if (Array.isArray(msg.exitTriangles)) {
        applySyncedExitTriangles(msg.exitTriangles);
    } else if (shipId) {
        removeExitTriangleById(shipId);
    }

    const isPendingForThis = typeof window !== 'undefined' && window._pendingExoClaimId && window._pendingExoClaimId === shipId;
    if (isPendingForThis) {
        window._pendingExoClaimId = null;
        if (window._pendingExoClaimTimer) {
            clearTimeout(window._pendingExoClaimTimer);
            window._pendingExoClaimTimer = null;
        }
    }

    if (Array.isArray(msg.activeBlackTurbos) && typeof gameState !== 'undefined' && gameState) {
        gameState.remoteBlackTurbos = msg.activeBlackTurbos.slice();
    }

    if (msg.claimerId && localPlayerId && msg.claimerId === localPlayerId) {
        if (typeof gameState !== 'undefined' && gameState && !gameState.blackTurboActive && typeof startBlackTurbo === 'function') {
            startBlackTurbo(
                Number.isFinite(Number(msg.angle)) ? Number(msg.angle) : undefined,
                {
                    batchId: msg.batchId || null,
                    fortressTarget: msg.fortressTarget || null,
                }
            );
        }
    } else if (msg.claimerId && typeof emitWorldAnnouncement === 'function' && typeof gameState !== 'undefined' && gameState) {
        const who = (msg.claimerName || 'PILOTO').toString().toUpperCase().slice(0, 14);
        emitWorldAnnouncement(
            `${who} · TURBO NEGRO`,
            gameState.playerX,
            gameState.playerY - 40,
            msg.claimerColor || '#7dd3fc'
        );
    }
}

function handleRemoteExoUpdated(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (Array.isArray(msg.exitTriangles)) {
        applySyncedExitTriangles(msg.exitTriangles);
    }
    if (typeof gameState !== 'undefined' && gameState) {
        gameState.remoteBlackTurbos = Array.isArray(msg.activeBlackTurbos)
            ? msg.activeBlackTurbos.slice()
            : [];
    }
    const localPlayerId = (typeof window !== 'undefined' && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getLocalPlayerId === 'function')
        ? window.MULTIPLAYER_CLIENT.getLocalPlayerId()
        : (typeof gameState !== 'undefined' && gameState ? gameState.localPlayerId : null);
    if (
        msg.cancelledPlayerId &&
        msg.cancelledPlayerId !== localPlayerId &&
        (msg.reason === 'player_died' || msg.reason === 'player_left' || msg.reason === 'player_disconnected') &&
        typeof emitWorldAnnouncement === 'function' &&
        typeof gameState !== 'undefined' &&
        gameState
    ) {
        emitWorldAnnouncement('TURBO NEGRO PERDIDO', gameState.playerX, gameState.playerY - 40, '#fca5a5');
    }
}

function handleRemoteExoAnchored(msg) {
    if (!msg || typeof msg !== 'object' || !msg.batchId) return;
    if (typeof gameState === 'undefined' || !gameState || !gameState.blackTurboActive) return;
    if (!gameState.activeExoBatchId || gameState.activeExoBatchId !== msg.batchId) return;
    const localPlayerId = (typeof window !== 'undefined' && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.getLocalPlayerId === 'function')
        ? window.MULTIPLAYER_CLIENT.getLocalPlayerId()
        : gameState.localPlayerId;
    if (!localPlayerId || msg.leaderId === localPlayerId) return;
    const assigned = msg.assignedByPlayerId && typeof msg.assignedByPlayerId === 'object' ? msg.assignedByPlayerId : {};
    const slotIdx = assigned[localPlayerId];
    const slots = Array.isArray(msg.slots) ? msg.slots : [];
    const slot = slots.find((s) => s && s.slotIndex === slotIdx) || slots[slots.length - 1];
    if (!slot || !Number.isFinite(Number(slot.x)) || !Number.isFinite(Number(slot.y))) return;

    gameState.blackTurboTarget = {
        batchId: msg.batchId,
        slotIndex: Number.isFinite(Number(slot.slotIndex)) ? Number(slot.slotIndex) : 1,
        x: Number(slot.x),
        y: Number(slot.y),
        angle: Number.isFinite(Number(slot.angle)) ? Number(slot.angle) : (Number.isFinite(Number(msg.angle)) ? Number(msg.angle) : gameState.turboAngle),
        anchorX: Number.isFinite(Number(msg.anchorX)) ? Number(msg.anchorX) : Number(slot.x),
        anchorY: Number.isFinite(Number(msg.anchorY)) ? Number(msg.anchorY) : Number(slot.y),
    };
    if (typeof emitWorldAnnouncement === 'function') {
        emitWorldAnnouncement('ALINEANDO EN FORTALEZA', gameState.playerX, gameState.playerY - 36, '#7dd3fc');
    }
}

function applySyncedExoAnchors(anchors) {
    if (!Array.isArray(anchors) || anchors.length === 0) return;
    for (let i = 0; i < anchors.length; i++) {
        handleRemoteExoAnchored(anchors[i]);
    }
}

function ensureActiveExitTriangleAccessible() {
    if (typeof gameState === 'undefined' || !gameState) return;
    const list = getActiveExitTriangles();
    if (list.length === 0) return;
    if (ensureActiveExitTriangleAccessible._running) return;
    ensureActiveExitTriangleAccessible._running = true;
    try {
        const exoLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
        if (!exoLogic || typeof exoLogic.isPointClearForExoShip !== 'function') return;

        const isCoopConnected = Boolean(
            typeof window !== 'undefined' &&
            window.MULTIPLAYER_CLIENT &&
            typeof window.MULTIPLAYER_CLIENT.isConnected === 'function' &&
            window.MULTIPLAYER_CLIENT.isConnected()
        );
        const obstacles = Array.isArray(gameState.obstacles) ? gameState.obstacles : [];
        const spec = exoLogic.EXO_SPAWN_SPEC || {};
        const minClear = Number.isFinite(spec.minBlackClearancePx) ? spec.minBlackClearancePx : 14;
        const pad = typeof PLAYER_COLLISION_RADIUS === 'number' ? PLAYER_COLLISION_RADIUS : 8;
        let changed = false;

        for (let i = list.length - 1; i >= 0; i--) {
            const et = list[i];
            if (!et || !Number.isFinite(et.x) || !Number.isFinite(et.y)) continue;

            ensureNeighborRegionsLoadedForExo(et.x, et.y);

            const clearOfBlack = exoLogic.isPointClearForExoShip(et.x, et.y, obstacles, minClear, {
                includeBlack: true,
                includeDestructible: false,
            });
            const reachable = typeof exoLogic.isExoPointReachableFromPlayer !== 'function' || exoLogic.isExoPointReachableFromPlayer({
                playerX: gameState.playerX,
                playerY: gameState.playerY,
                targetX: et.x,
                targetY: et.y,
                obstacles,
                bounds: getLoadedRegionWorldBounds(),
                clearance: minClear,
                playerRadius: pad,
                stepPx: 20,
                maxNodes: Number.isFinite(spec.maxSearchNodes) ? spec.maxSearchNodes : 15000,
            });
            if (clearOfBlack && reachable) continue;

            const relocated = resolveAccessibleExoPosition({ x: et.x, y: et.y });
            if (!relocated) {
                if (!isCoopConnected) {
                    if (list.length <= 1) {
                        cleanupExitTriangle();
                    } else {
                        removeExitTriangleById(et.id);
                    }
                    changed = true;
                }
                continue;
            }

            // En co-op mantenemos sincronía de formación y solo reubicamos si choca contra un bloque negro directo
            if (isCoopConnected && clearOfBlack) continue;

            et.x = relocated.x;
            et.y = relocated.y;
            if (et.element && et.element.style) {
                et.element.style.left = `${et.x - 12}px`;
                et.element.style.top = `${et.y - 12}px`;
            }
            changed = true;
        }

        if (changed) {
            syncNearestExitTrianglePointer();
            refreshExoMinimap();
        }
    } finally {
        ensureActiveExitTriangleAccessible._running = false;
    }
}

function cleanupExitTriangle() {
    if (typeof gameState === 'undefined' || !gameState) return;
    if (typeof window !== 'undefined') {
        window._pendingExoClaimId = null;
        if (window._pendingExoClaimTimer) {
            clearTimeout(window._pendingExoClaimTimer);
            window._pendingExoClaimTimer = null;
        }
    }
    const list = Array.isArray(gameState.exitTriangles) ? gameState.exitTriangles : [];
    for (let i = 0; i < list.length; i++) {
        const et = list[i];
        if (!et) continue;
        if (et.sound && et.sound.source && typeof window !== 'undefined' && window.SOUND_SYSTEM) {
            try { SOUND_SYSTEM.stopSource(et.sound.source); } catch (_) {}
        }
        if (et.element) {
            try { et.element.remove(); } catch (_) {}
        }
    }
    if (gameState.exitTriangle) {
        const legacy = gameState.exitTriangle;
        if (legacy.sound && legacy.sound.source && typeof window !== 'undefined' && window.SOUND_SYSTEM) {
            try { SOUND_SYSTEM.stopSource(legacy.sound.source); } catch (_) {}
        }
        if (legacy.element) {
            try { legacy.element.remove(); } catch (_) {}
        }
    }
    gameState.exitTriangles = [];
    gameState.exitTriangle = null;
    stopExoRadarSound();
    refreshExoMinimap();
}

function triggerBubbleEvent(targetPoint) {
    if (!gameState.gameStarted || !gameState.gameActive) return;
    if (gameState.blackTurboActive) return;
    if (getActiveExitTriangles().length > 0 || gameState.exitTriangle) return;

    // Verificación estricta de accesibilidad: solo coloca la exonave en una celda
    // libre de bloques negros y alcanzable desde la nave del jugador.
    let finalTarget = resolveAccessibleExoPosition(targetPoint);
    if (!finalTarget) {
        console.warn("triggerBubbleEvent: sin posición libre alcanzable para la exonave; abortando spawn.");
        return;
    }

    // Reconfirmar tras haber precargado regiones vecinas al destino
    ensureNeighborRegionsLoadedForExo(finalTarget.x, finalTarget.y);
    const exoLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
    const spec = exoLogic && exoLogic.EXO_SPAWN_SPEC ? exoLogic.EXO_SPAWN_SPEC : null;
    const minClear = spec && Number.isFinite(spec.minBlackClearancePx) ? spec.minBlackClearancePx : 14;
    if (
        exoLogic &&
        typeof exoLogic.isPointClearForExoShip === 'function' &&
        !exoLogic.isPointClearForExoShip(finalTarget.x, finalTarget.y, gameState.obstacles || [], minClear, {
            includeBlack: true,
            includeDestructible: false,
        })
    ) {
        finalTarget = resolveAccessibleExoPosition(finalTarget);
        if (!finalTarget) {
            console.warn("triggerBubbleEvent: posición obstruida por región vecina; abortando spawn.");
            return;
        }
    }

    const launchAngle = (targetPoint && Number.isFinite(targetPoint.angle))
        ? targetPoint.angle
        : (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && typeof SHIP_EFFECTS_LOGIC.pickExoShipLaunchAngle === 'function'
            ? SHIP_EFFECTS_LOGIC.pickExoShipLaunchAngle()
            : (Math.random() * Math.PI * 2 - Math.PI));

    // Co-op sincronizado: delegar spawn al servidor autoritativo (N exonaves = jugadores en sala, sin duplicación)
    if (
        typeof window !== 'undefined' &&
        window.MULTIPLAYER_CLIENT &&
        typeof window.MULTIPLAYER_CLIENT.isConnected === 'function' &&
        window.MULTIPLAYER_CLIENT.isConnected() &&
        typeof window.MULTIPLAYER_CLIENT.sendExoSpawn === 'function'
    ) {
        window.MULTIPLAYER_CLIENT.sendExoSpawn({
            x: finalTarget.x,
            y: finalTarget.y,
            angle: launchAngle,
        });
        return;
    }

    const exitTriangle = createExitTriangleEntity({
        id: `exo_solo_${Date.now()}`,
        x: finalTarget.x,
        y: finalTarget.y,
        angle: launchAngle,
    });
    gameState.exitTriangles = [exitTriangle];
    gameState.exitTriangle = exitTriangle;

    refreshExoMinimap();

    // T4: Sonido tipo radar (loop + volumen variable)
    const radarSound = ensureExoRadarSound();
    if (radarSound) {
        exitTriangle.sound = radarSound;
    }
}

if (typeof window !== 'undefined') {
    window.getActiveExitTriangles = getActiveExitTriangles;
    window.syncNearestExitTrianglePointer = syncNearestExitTrianglePointer;
    window.applySyncedExitTriangles = applySyncedExitTriangles;
    window.removeExitTriangleById = removeExitTriangleById;
    window.handleRemoteExitTriangleClaimed = handleRemoteExitTriangleClaimed;
    window.handleRemoteExoAnchored = handleRemoteExoAnchored;
    window.applySyncedExoAnchors = applySyncedExoAnchors;
}

function emitWorldAnnouncement(text, worldX, worldY, color = '#7dd3fc') {
    if (typeof document === 'undefined' || typeof worldContainer === 'undefined' || !worldContainer || typeof worldContainer.appendChild !== 'function') {
        return;
    }
    if (window._activeExoAnnouncement && typeof window._activeExoAnnouncement.remove === 'function') {
        try { window._activeExoAnnouncement.remove(); } catch (_) {}
        window._activeExoAnnouncement = null;
    }
    const el = document.createElement('div');
    el.className = 'exo-base-announcement';
    el.textContent = text;
    if (el.style) {
        el.style.color = color;
        el.style.borderColor = color;
        el.style.textShadow = `0 0 8px ${color}`;
        el.style.left = `${worldX}px`;
        el.style.top = `${worldY - 36}px`;
        el.style.opacity = '1';
    }
    window._activeExoAnnouncement = el;
    worldContainer.appendChild(el);
    setTimeout(() => {
        if (el.style) {
            el.style.opacity = '0';
            el.style.transform = 'translate(-50%, -120%)';
        }
        setTimeout(() => {
            try { if (typeof el.remove === 'function') el.remove(); } catch (_) {}
            if (window._activeExoAnnouncement === el) window._activeExoAnnouncement = null;
        }, 850);
    }, 2000);
}

function finalizeTransformedExoBase(anchorX, anchorY, options = {}) {
    if (!gameState) return null;
    const fromRemote = Boolean(options && options.fromRemote);
    const x = Number.isFinite(anchorX) ? anchorX : gameState.playerX;
    const y = Number.isFinite(anchorY) ? anchorY : gameState.playerY;

    // Onda expansiva de 300 px tras Turbo Negro: despeja ladrillos, ácido, bestias (farmeo normal) y gusanos;
    // respeta estrictamente bloques negros y zonas azules.
    triggerBaseDeploymentShockwave(x, y, { fromRemote });

    const existing = getAllActiveHomeBases();
    const resolvedDefenseLevel = (options && Number.isFinite(Number(options.defenseLevel)))
        ? Math.max(0, Math.min(999, Math.floor(Number(options.defenseLevel))))
        : Math.max(0, Math.floor(Number(gameState.blackTurboCount || 0)));
    let newBase = null;
    if (typeof HOME_BASE_LOGIC !== 'undefined' && typeof HOME_BASE_LOGIC.createTransformedBaseRecord === 'function') {
        newBase = HOME_BASE_LOGIC.createTransformedBaseRecord(x, y, existing, resolvedDefenseLevel);
    } else {
        const dup = existing.some((b) => ((b.x - x) ** 2 + (b.y - y) ** 2) < 144);
        if (!dup) {
            newBase = {
                x: Math.round(x * 100) / 100,
                y: Math.round(y * 100) / 100,
                radius: 9,
                recharging: false,
                soundActive: false,
                lastSparkAt: 0,
                isExoBase: true,
                defenseLevel: resolvedDefenseLevel,
                deployedAt: Date.now()
            };
        }
    }
    if (!newBase) return null;

    if (!Array.isArray(gameState.homeBases)) {
        gameState.homeBases = gameState.homeBase ? [gameState.homeBase] : [];
    }
    gameState.homeBases.push(newBase);

    if (!fromRemote && window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.sendBaseCreated === 'function') {
        const scalesObj = (typeof regionState !== 'undefined' && regionState && regionState.regionScales instanceof Map)
            ? Object.fromEntries(regionState.regionScales)
            : undefined;
        window.MULTIPLAYER_CLIENT.sendBaseCreated({
            x: newBase.x,
            y: newBase.y,
            defenseLevel: newBase.defenseLevel || 0,
            colorCycleDirection: gameState.colorCycleDirection,
            colorCycleAnchorCount: gameState.colorCycleAnchorCount,
            entropyState: getCurrentEntropyStatePayload(),
            regionScales: scalesObj,
        });
    }

    if (window.SOUND_SYSTEM) {
        SOUND_SYSTEM.play('spawn_start', fromRemote ? 0.45 : 0.78, 1.0);
    }
    if (typeof COLOR_SYSTEM !== 'undefined' && COLOR_SYSTEM && typeof COLOR_SYSTEM.getColorForLevel === 'function') {
        COLOR_SYSTEM.applyColorTransition(COLOR_SYSTEM.getColorForLevel(gameState.currentLevel || 0));
    }
    if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER && typeof CANVAS_RENDER.spawnParticle === 'function') {
        const ringColors = ['#ffffff', '#bae6fd', '#ff1e38'];
        for (let i = 0; i < 18; i++) {
            const ang = (i / 18) * Math.PI * 2;
            const spd = 22 + (i % 3) * 14;
            CANVAS_RENDER.spawnParticle({
                x: newBase.x + Math.cos(ang) * 5,
                y: newBase.y + Math.sin(ang) * 5,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0.55 + (i % 3) * 0.12,
                size: 1.8 + (i % 2) * 0.8,
                color: ringColors[i % ringColors.length],
                shape: 'circle',
                alphaDecay: 0.9,
            });
        }
    }

    const defenseLabel = (newBase.defenseLevel > 0 && typeof BASE_DEFENSE_LOGIC !== 'undefined' && typeof BASE_DEFENSE_LOGIC.getDefenseTierLabel === 'function')
        ? ` · ${BASE_DEFENSE_LOGIC.getDefenseTierLabel(newBase.defenseLevel)}`
        : '';
    emitWorldAnnouncement((fromRemote ? '¡NUEVA BASE ALIADA!' : '¡NUEVA BASE ACTIVA!') + defenseLabel, newBase.x, newBase.y, '#e0f2fe');
    minimapRegionCache = null;
    if (typeof updateMinimapCached === 'function') {
        updateMinimapCached();
    }
    if (typeof window !== 'undefined' && window.TRIANGUL0_PERSISTENCE && typeof window.TRIANGUL0_PERSISTENCE.onProgressChange === 'function') {
        window.TRIANGUL0_PERSISTENCE.onProgressChange();
    }
    return newBase;
}

const _recentShipWreckBursts = new Map();

function addPermanentShipWreckStain(rawWreck) {
    if (!window.gameState || !rawWreck || !Number.isFinite(rawWreck.x) || !Number.isFinite(rawWreck.y)) {
        return null;
    }
    if (!Array.isArray(gameState.stains)) {
        gameState.stains = [];
    }
    const rx = Math.round(Number(rawWreck.x) * 10) / 10;
    const ry = Math.round(Number(rawWreck.y) * 10) / 10;
    const rotDeg = Number.isFinite(rawWreck.rot) ? rawWreck.rot : 0;
    const shape = typeof rawWreck.shape === 'number' && Number.isFinite(rawWreck.shape)
        ? Math.max(0, Math.min(1, rawWreck.shape))
        : Number(((((rotDeg % 360) + 360) % 360) / 360).toFixed(2));
    const color = typeof rawWreck.color === 'string' && rawWreck.color
        ? rawWreck.color
        : (rawWreck.blackTurboActive
            ? '#181a24'
            : (rawWreck.bluePlayerActive ? '#1f4280' : (rawWreck.turboActive ? '#d99600' : '#e94560')));
    const size = typeof rawWreck.size === 'number' && Number.isFinite(rawWreck.size)
        ? rawWreck.size
        : (rawWreck.blackTurboActive ? 1.2 : 1);
    const opacity = typeof rawWreck.opacity === 'number' && Number.isFinite(rawWreck.opacity)
        ? rawWreck.opacity
        : 0.92;
    const grayValue = Number.isFinite(rawWreck.grayValue)
        ? rawWreck.grayValue
        : (Math.abs(Math.round(rx * 13 + ry * 7)) % 256);

    const existingDup = gameState.stains.some((s) =>
        s &&
        s.type === 'ship-wreck' &&
        Math.abs(s.x - rx) <= 4 &&
        Math.abs(s.y - ry) <= 4
    );
    if (existingDup) return null;

    const entry = {
        type: 'ship-wreck',
        x: rx,
        y: ry,
        color,
        size,
        opacity,
        shape,
        grayValue,
        createdAt: Date.now(),
    };
    gameState.stains.push(entry);
    return entry;
}

function createShipDestructionEffect(x, y, rotDeg = 0, opts = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const isBlack = Boolean(opts.blackTurboActive);
    const isBlue = Boolean(opts.bluePlayerActive);
    const isTurbo = Boolean(opts.turboActive);
    const primaryColor = isBlack
        ? '#4f46e5'
        : (isBlue ? '#1e90ff' : (isTurbo ? '#ffcc00' : '#e94560'));
    const electricCore = '#7dd3fc';
    const armorDark = '#1e2430';

    const playBlastSound = (gainScale = 1, pitchBase = 0.68) => {
        if (!window.SOUND_SYSTEM) return;
        let vol = (opts.isLocal ? 0.68 : 0.48) * gainScale;
        if (!opts.isLocal && window.gameState) {
            const dist = Math.hypot(x - (gameState.playerX || 0), y - (gameState.playerY || 0));
            if (dist > 1100) vol = 0;
            else vol = Math.max(0.06, 0.48 * gainScale * (1 - dist / 1100));
        }
        if (vol > 0.01) {
            SOUND_SYSTEM.play('tentacle_explosion', vol, pitchBase + Math.random() * 0.16);
        }
    };

    const triggerShake = (durationMs = 520) => {
        if (!opts.isLocal || typeof gameContainer === 'undefined' || !gameContainer || !gameContainer.classList) return;
        gameContainer.classList.remove('screen-shake');
        void gameContainer.offsetWidth;
        gameContainer.classList.add('screen-shake');
        const tid = setTimeout(() => {
            _shipExplosionTimers.delete(tid);
            if (gameContainer && gameContainer.classList) {
                gameContainer.classList.remove('screen-shake');
            }
        }, durationMs);
        _shipExplosionTimers.add(tid);
    };

    const flameTones = ['hot', 'amber', 'deep', 'ember'];
    const flameOuterPalette = [
        'rgba(255, 88, 12, 0.86)',
        'rgba(234, 62, 16, 0.84)',
        'rgba(255, 118, 18, 0.88)',
        'rgba(198, 36, 22, 0.80)',
    ];
    const flameCorePalette = [
        'rgba(255, 224, 96, 0.90)',
        'rgba(255, 196, 60, 0.88)',
        'rgba(255, 240, 148, 0.92)',
    ];
    const wispPalette = [
        'rgba(255, 126, 24, 0.78)',
        'rgba(255, 82, 16, 0.72)',
        'rgba(255, 186, 52, 0.80)',
        'rgba(205, 42, 24, 0.68)',
    ];

    const pickUniqueVariant = (usedSet) => {
        for (let attempt = 0; attempt < 6; attempt++) {
            const v = Math.floor(Math.random() * 12);
            if (!usedSet.has(v)) {
                usedSet.add(v);
                return v;
            }
        }
        return Math.floor(Math.random() * 12);
    };

    const spawnShortCircuitPop = (cx, cy, popScale = 1, arcCount = 2) => {
        if (typeof USE_CANVAS_RENDER === 'undefined' || !USE_CANVAS_RENDER || !window.CANVAS_RENDER || typeof CANVAS_RENDER.spawnParticle !== 'function') {
            return;
        }
        for (let i = 0; i < arcCount; i++) {
            const offsetAng = Math.random() * Math.PI * 2;
            const offsetDist = (3 + Math.random() * 18) * Math.min(1.25, popScale);
            const sx = cx + Math.cos(offsetAng) * offsetDist;
            const sy = cy + Math.sin(offsetAng) * offsetDist;
            const arcAng = Math.random() * Math.PI * 2;
            const reach = Math.min(22, 7 + Math.random() * 12 * Math.min(1.1, popScale));
            const ex = sx + Math.cos(arcAng) * reach;
            const ey = sy + Math.sin(arcAng) * reach;
            const vida = 0.07 + Math.random() * 0.09;

            if (typeof RAYO !== 'undefined' && RAYO && typeof RAYO.crearBolt === 'function') {
                const microBolt = RAYO.crearBolt(sx, sy, ex, ey, {
                    VIDA: vida,
                    ESPESOR: 0.38 + Math.random() * 0.22,
                    DESVIACION: 1.5 + Math.random() * 1.1,
                    SEGMENTOS: 3,
                    MAX_RAMAS: i % 3 === 0 ? 1 : 0,
                    COLOR_NUCLEO: i % 2 === 0 ? electricCore : '#bae6fd',
                });
                CANVAS_RENDER.spawnParticle(microBolt);
            } else {
                const mx = (sx + ex) * 0.5 + (Math.random() - 0.5) * 4;
                const my = (sy + ey) * 0.5 + (Math.random() - 0.5) * 4;
                CANVAS_RENDER.spawnParticle({
                    shape: 'bolt',
                    x: sx,
                    y: sy,
                    points: [
                        { x: sx, y: sy },
                        { x: mx, y: my },
                        { x: ex, y: ey },
                    ],
                    branches: [],
                    strokeWidth: 0.48,
                    flicker: true,
                    color: electricCore,
                    life: vida,
                    size: 0.48,
                });
            }

            // Destello difuso diminuto en el punto del cortocircuito (sin contorno sólido)
            CANVAS_RENDER.spawnParticle({
                shape: 'short-spark',
                x: sx,
                y: sy,
                life: vida * 1.3,
                size: 4.5 + Math.random() * 5.2,
                color: i % 2 === 0 ? 'rgba(125, 211, 252, 0.72)' : 'rgba(224, 242, 254, 0.78)',
                alphaDecay: 0.9,
            });
        }
    };

    const spawnBlastWave = (cx, cy, waveScale = 1, intensity = {}) => {
        if (typeof USE_CANVAS_RENDER === 'undefined' || !USE_CANVAS_RENDER || !window.CANVAS_RENDER || typeof CANVAS_RENDER.spawnParticle !== 'function') {
            return;
        }
        const flameCount = intensity.flames !== undefined ? intensity.flames : Math.round(13 * waveScale);
        const wispCount = intensity.wisps !== undefined ? intensity.wisps : Math.round(18 * waveScale);
        const shortCount = intensity.shorts !== undefined ? intensity.shorts : 3;
        const smokeCount = intensity.smoke !== undefined ? intensity.smoke : Math.round(7 * waveScale);
        const lifeMult = intensity.lifeMult !== undefined ? intensity.lifeMult : 1;

        // 1) Humo difuso cálido y carbón flotante DEBAJO del fuego (más compacto alrededor del casco)
        for (let s = 0; s < smokeCount; s++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = (12 + Math.random() * 30) * waveScale;
            CANVAS_RENDER.spawnParticle({
                shape: 'smoke',
                x: cx + (Math.random() - 0.5) * 18 * waveScale,
                y: cy + (Math.random() - 0.5) * 18 * waveScale,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: (1.15 + Math.random() * 0.95) * lifeMult,
                size: (15 + Math.random() * 14) * Math.max(0.75, waveScale * 0.92),
                drag: 1.45,
                color: s % 3 === 0
                    ? 'rgba(26, 22, 26, 0.50)'
                    : (s % 3 === 1 ? 'rgba(66, 28, 14, 0.40)' : 'rgba(98, 42, 16, 0.28)'),
                alphaDecay: 0.84,
            });
        }

        // 2) Llamaradas caóticas completamente distintas entre sí (sin ráfagas agrupadas ni simetría)
        const usedVariants = new Set();
        for (let i = 0; i < flameCount; i++) {
            const ang = Math.random() * Math.PI * 2;
            const startDist = (Math.random() * 15) * waveScale;
            const speed = (10 + Math.random() * 48) * waveScale;
            const aspectRoll = Math.random();
            const isNarrowTongue = aspectRoll < 0.34;
            const isBroadBillow = aspectRoll > 0.72;
            const length = (isNarrowTongue
                ? (56 + Math.random() * 36)
                : (isBroadBillow ? (38 + Math.random() * 32) : (34 + Math.random() * 44))) * waveScale;
            const width = (isNarrowTongue
                ? (24 + Math.random() * 16)
                : (isBroadBillow ? (36 + Math.random() * 20) : (26 + Math.random() * 22))) * waveScale;
            const life = (0.58 + Math.random() * 0.76) * lifeMult;
            if (usedVariants.size >= 12) usedVariants.clear();
            const variant = pickUniqueVariant(usedVariants);
            const tone = flameTones[Math.floor(Math.random() * flameTones.length)];
            const flipY = Math.random() < 0.5;
            const wobbleSpeed = 4.6 + Math.random() * 7.8;

            CANVAS_RENDER.spawnParticle({
                shape: 'flame',
                x: cx + Math.cos(ang) * startDist + (Math.random() - 0.5) * 8 * waveScale,
                y: cy + Math.sin(ang) * startDist + (Math.random() - 0.5) * 8 * waveScale,
                vx: Math.cos(ang) * speed + (Math.random() - 0.5) * 14,
                vy: Math.sin(ang) * speed + (Math.random() - 0.5) * 14,
                angle: ang + (Math.random() - 0.5) * 0.65,
                curl: (Math.random() - 0.5) * 2.8,
                spread: (Math.random() - 0.5) * 1.4,
                wobbleSpeed,
                flameVariant: variant,
                flameTone: tone,
                flameFlipY: flipY,
                length,
                width,
                expandFrom: 0.28 + Math.random() * 0.24,
                expandTo: 0.92 + Math.random() * 0.42,
                drag: 1.5 + Math.random() * 0.9,
                color: flameOuterPalette[Math.floor(Math.random() * flameOuterPalette.length)],
                coreColor: flameCorePalette[Math.floor(Math.random() * flameCorePalette.length)],
                life,
                size: Math.max(14, width * 0.45),
                alphaDecay: 0.80 + Math.random() * 0.16,
            });
        }

        // 3) Bocanadas suaves de fuego caóticas (distinto tamaño, curvatura y tono)
        for (let w = 0; w < wispCount; w++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = (26 + Math.random() * 88) * waveScale;
            const curveSign = Math.random() < 0.5 ? -1 : 1;
            const perpAng = ang + curveSign * (Math.PI * (0.35 + Math.random() * 0.35));
            const curveMag = 16 + Math.random() * 38;
            CANVAS_RENDER.spawnParticle({
                shape: 'fire-wisp',
                x: cx + (Math.random() - 0.5) * 15 * waveScale,
                y: cy + (Math.random() - 0.5) * 15 * waveScale,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                curveAx: Math.cos(perpAng) * curveMag,
                curveAy: Math.sin(perpAng) * curveMag,
                angle: ang,
                flameVariant: Math.floor(Math.random() * 12),
                flameTone: flameTones[Math.floor(Math.random() * flameTones.length)],
                flameFlipY: Math.random() < 0.5,
                wobbleSpeed: 5.2 + Math.random() * 7.0,
                length: (12 + Math.random() * 15) * Math.max(0.75, waveScale * 0.88),
                width: (8 + Math.random() * 8) * Math.max(0.75, waveScale * 0.88),
                drag: 1.7 + Math.random() * 0.6,
                color: wispPalette[Math.floor(Math.random() * wispPalette.length)],
                coreColor: 'rgba(255, 244, 180, 0.92)',
                life: (0.48 + Math.random() * 0.58) * lifeMult,
                size: 5 + Math.random() * 3.5,
                alphaDecay: 0.86 + Math.random() * 0.1,
            });
        }

        // 4) Lenguas secundarias incandescentes en el núcleo turbulento (cada una única)
        const innerCount = Math.max(4, Math.round(flameCount * 0.42));
        for (let k = 0; k < innerCount; k++) {
            const ang = Math.random() * Math.PI * 2;
            const dist = Math.random() * 12 * waveScale;
            CANVAS_RENDER.spawnParticle({
                shape: 'flame',
                x: cx + Math.cos(ang) * dist,
                y: cy + Math.sin(ang) * dist,
                vx: Math.cos(ang) * (8 + Math.random() * 20) * waveScale,
                vy: Math.sin(ang) * (8 + Math.random() * 20) * waveScale,
                angle: ang + (Math.random() - 0.5) * 0.7,
                curl: (Math.random() - 0.5) * 3.0,
                spread: (Math.random() - 0.5) * 1.5,
                wobbleSpeed: 6.0 + Math.random() * 8.5,
                flameVariant: Math.floor(Math.random() * 12),
                flameTone: Math.random() < 0.65 ? 'hot' : 'amber',
                flameFlipY: Math.random() < 0.5,
                length: (28 + Math.random() * 34) * waveScale,
                width: (22 + Math.random() * 18) * waveScale,
                expandFrom: 0.34 + Math.random() * 0.2,
                expandTo: 0.96 + Math.random() * 0.34,
                drag: 2.0 + Math.random() * 0.5,
                color: 'rgba(255, 138, 22, 0.85)',
                coreColor: 'rgba(255, 250, 200, 0.95)',
                life: (0.42 + Math.random() * 0.34) * lifeMult,
                size: 13 * waveScale,
                alphaDecay: 0.92,
            });
        }

        // 5) Rayitos diminutos tipo cortocircuito localizados ENCIMA alrededor del casco
        spawnShortCircuitPop(cx, cy, waveScale, shortCount);
    };

    // Secuencia escalonada e irregular de ~8 segundos: más compacta y caótica
    playBlastSound(1.0, 0.66);
    triggerShake(440);
    spawnBlastWave(x, y, 0.96, { flames: 17, wisps: 24, shorts: 4, smoke: 8, lifeMult: 1.05 });

    const cascadeWaves = [
        { delay: 430, scale: 0.76, offset: 15, sound: 0.68, pitch: 0.80, shake: false, opts: { flames: 12, wisps: 18, shorts: 3, smoke: 6, lifeMult: 0.96 } },
        { delay: 980, scale: 0.88, offset: 20, sound: 0.80, pitch: 0.64, shake: false, opts: { flames: 15, wisps: 22, shorts: 3, smoke: 6, lifeMult: 1.02 } },
        { delay: 1690, scale: 0.94, offset: 22, sound: 0.88, pitch: 0.74, shake: true, opts: { flames: 16, wisps: 23, shorts: 4, smoke: 7, lifeMult: 1.02 } },
        { delay: 2470, scale: 0.80, offset: 16, sound: 0.72, pitch: 0.86, shake: false, opts: { flames: 13, wisps: 18, shorts: 3, smoke: 6, lifeMult: 0.98 } },
        { delay: 3320, scale: 1.08, offset: 9, sound: 1.0, pitch: 0.58, shake: true, opts: { flames: 20, wisps: 28, shorts: 5, smoke: 9, lifeMult: 1.12 } },
        { delay: 4280, scale: 0.84, offset: 18, sound: 0.70, pitch: 0.76, shake: false, opts: { flames: 14, wisps: 19, shorts: 3, smoke: 7, lifeMult: 0.98 } },
        { delay: 5160, scale: 0.72, offset: 14, sound: 0.58, pitch: 0.68, shake: true, opts: { flames: 11, wisps: 15, shorts: 3, smoke: 5, lifeMult: 0.90 } },
        { delay: 5980, scale: 0.58, offset: 11, sound: 0.42, pitch: 0.84, shake: false, opts: { flames: 8, wisps: 12, shorts: 3, smoke: 5, lifeMult: 0.80 } },
        { delay: 6760, scale: 0.44, offset: 8, sound: 0.28, pitch: 0.94, shake: false, opts: { flames: 5, wisps: 8, shorts: 2, smoke: 4, lifeMult: 0.68 } },
    ];

    for (let w = 0; w < cascadeWaves.length; w++) {
        const wave = cascadeWaves[w];
        const tid = setTimeout(() => {
            _shipExplosionTimers.delete(tid);
            const ang = Math.random() * Math.PI * 2;
            const dist = Math.random() * wave.offset;
            const wx = x + Math.cos(ang) * dist;
            const wy = y + Math.sin(ang) * dist;
            if (wave.sound > 0) playBlastSound(wave.sound, wave.pitch);
            if (wave.shake) triggerShake(340);
            spawnBlastWave(wx, wy, wave.scale, wave.opts);
        }, wave.delay);
        _shipExplosionTimers.add(tid);
    }

    // Chisporroteos intermedios de cortocircuito eléctrico (pequeños y rápidos) durante los 8s
    const shortCircuitDelays = [220, 740, 1390, 2140, 2960, 3860, 4760, 5610, 6410, 7190];
    for (let sc = 0; sc < shortCircuitDelays.length; sc++) {
        const delay = shortCircuitDelays[sc];
        const tid = setTimeout(() => {
            _shipExplosionTimers.delete(tid);
            spawnShortCircuitPop(x, y, 0.85, 2 + (sc % 2));
        }, delay);
        _shipExplosionTimers.add(tid);
    }

    return addPermanentShipWreckStain({
        x,
        y,
        rot: rotDeg,
        bluePlayerActive: isBlue,
        blackTurboActive: isBlack,
        turboActive: isTurbo,
        color: opts.color,
        shape: opts.shape,
        size: opts.size,
        opacity: opts.opacity,
        grayValue: opts.grayValue,
    });
}

function applyRemoteShipWreck(wreck) {
    if (!wreck) return null;
    return addPermanentShipWreckStain(wreck);
}

function onRemotePlayerDestroyed(msg) {
    if (!msg || !Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return null;
    const pid = typeof msg.playerId === 'string' && msg.playerId ? msg.playerId : 'remote';
    if (typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.remoteBlackTurbos)) {
        gameState.remoteBlackTurbos = gameState.remoteBlackTurbos.filter((t) => t && t.playerId !== pid);
    }
    const now = Date.now();
    const prev = _recentShipWreckBursts.get(pid);
    if (prev && now - prev.at < 700 && Math.abs(prev.x - msg.x) <= 24 && Math.abs(prev.y - msg.y) <= 24) {
        return addPermanentShipWreckStain(msg);
    }
    _recentShipWreckBursts.set(pid, { at: now, x: msg.x, y: msg.y });

    return createShipDestructionEffect(msg.x, msg.y, Number.isFinite(msg.rot) ? msg.rot : 0, {
        bluePlayerActive: Boolean(msg.bluePlayerActive),
        blackTurboActive: Boolean(msg.blackTurboActive),
        turboActive: Boolean(msg.turboActive),
        color: msg.color,
        shape: msg.shape,
        size: msg.size,
        opacity: msg.opacity,
        grayValue: msg.grayValue,
        isLocal: false,
    });
}

function applyRemoteBrickDamaged(msg) {
    if (!msg || !msg.brickKey || typeof gameState === 'undefined' || !gameState) return;
    if (gameState.destroyedBricks instanceof Set && gameState.destroyedBricks.has(msg.brickKey)) {
        return;
    }
    const nextHealth = Number(msg.health);
    if (!Number.isFinite(nextHealth) || nextHealth <= 0) return;

    if (!(gameState.damagedBricks instanceof Map)) {
        gameState.damagedBricks = new Map();
    }
    const prevStored = gameState.damagedBricks.get(msg.brickKey);
    const mergedHealth = prevStored !== undefined ? Math.min(prevStored, nextHealth) : nextHealth;
    gameState.damagedBricks.set(msg.brickKey, mergedHealth);

    let matchedBrick = null;
    if (Array.isArray(gameState.obstacles)) {
        for (let i = 0; i < gameState.obstacles.length; i++) {
            const o = gameState.obstacles[i];
            if (!o || !o.isBrick || o.brickKey !== msg.brickKey) continue;
            o.health = Math.min(Number.isFinite(o.health) ? o.health : mergedHealth, mergedHealth);
            if (o.damageLevel !== undefined) delete o.damageLevel;
            if (!matchedBrick) matchedBrick = o;
            if (typeof BRICK_SYSTEM !== 'undefined' && typeof BRICK_SYSTEM.applyDamageVisual === 'function') {
                const dmgLevel = BRICK_SYSTEM.BRICK_HEALTH - o.health;
                BRICK_SYSTEM.applyDamageVisual(o.element, dmgLevel);
            }
        }
    }
    if (!msg.silentFx && typeof BRICK_SYSTEM !== 'undefined' && typeof BRICK_SYSTEM.createBrickImpactEffect === 'function') {
        const fxX = Number.isFinite(msg.hitX) ? msg.hitX : (matchedBrick ? matchedBrick.x : null);
        const fxY = Number.isFinite(msg.hitY) ? msg.hitY : (matchedBrick ? matchedBrick.y : null);
        if (Number.isFinite(fxX) && Number.isFinite(fxY)) {
            const dmgLevel = BRICK_SYSTEM.BRICK_HEALTH - (matchedBrick ? matchedBrick.health : mergedHealth);
            BRICK_SYSTEM.createBrickImpactEffect(fxX, fxY, dmgLevel, { fromRemote: true });
        }
    }
}

function applyRemoteBrickDestroyed(brickKey) {
    if (!brickKey || typeof gameState === 'undefined' || !gameState) return;
    if (gameState.damagedBricks instanceof Map) {
        gameState.damagedBricks.delete(brickKey);
    }
    if (gameState.destroyedBricks instanceof Set && gameState.destroyedBricks.has(brickKey)) {
        return;
    }
    if (gameState.destroyedBricks instanceof Set) {
        gameState.destroyedBricks.add(brickKey);
    }
    if (gameState.restoredRubbleBricks instanceof Set) {
        gameState.restoredRubbleBricks.add(brickKey);
    }
    if (Array.isArray(gameState.obstacles)) {
        const targetObstacle = gameState.obstacles.find((o) => o && o.brickKey === brickKey);
        if (targetObstacle && typeof BRICK_SYSTEM !== 'undefined' && typeof BRICK_SYSTEM.destroyBrick === 'function') {
            gameState.destroyedBricks.delete(brickKey);
            BRICK_SYSTEM.destroyBrick(targetObstacle, -1, { fromRemote: true, silentScore: true });
        }
    }
}

function getCurrentEntropyStatePayload() {
    if (typeof gameState === 'undefined' || !gameState) return null;
    return {
        decompressionMode: Boolean(gameState.decompressionMode),
        decompressionOrigin: gameState.decompressionOrigin && Number.isFinite(Number(gameState.decompressionOrigin.x)) && Number.isFinite(Number(gameState.decompressionOrigin.y))
            ? { x: Number(gameState.decompressionOrigin.x), y: Number(gameState.decompressionOrigin.y) }
            : null,
        contractionOrigin: gameState.contractionOrigin && Number.isFinite(Number(gameState.contractionOrigin.x)) && Number.isFinite(Number(gameState.contractionOrigin.y))
            ? { x: Number(gameState.contractionOrigin.x), y: Number(gameState.contractionOrigin.y) }
            : null,
        contractionBaseScale: Number.isFinite(Number(gameState.contractionBaseScale))
            ? Number(gameState.contractionBaseScale)
            : 1.0,
        contractionRadiusOffset: Number.isFinite(Number(gameState.contractionRadiusOffset))
            ? Math.max(0, Math.floor(Number(gameState.contractionRadiusOffset)))
            : 2,
    };
}

function applyRemoteRegionScales(scalesObj) {
    if (!scalesObj || typeof scalesObj !== 'object') return 0;
    if (typeof regionState === 'undefined' || !regionState || !(regionState.regionScales instanceof Map)) return 0;
    let changedCount = 0;
    const regionsToReload = [];
    Object.entries(scalesObj).forEach(([regionKey, rawVal]) => {
        if (!/^-?\d+,-?\d+$/.test(regionKey)) return;
        const parsed = Number(rawVal);
        if (!Number.isFinite(parsed)) return;
        const clamped = Math.min(1000, Math.max(0.4, parsed));
        const prev = regionState.regionScales.get(regionKey);
        if (prev !== undefined && Math.abs(prev - clamped) <= 0.001) return;
        regionState.regionScales.set(regionKey, clamped);
        changedCount += 1;
        if (regionState.loadedRegions instanceof Map && regionState.loadedRegions.has(regionKey)) {
            const parts = regionKey.split(',');
            const rx = Number(parts[0]);
            const ry = Number(parts[1]);
            if (Number.isFinite(rx) && Number.isFinite(ry)) {
                regionsToReload.push([rx, ry]);
            }
        }
    });
    if (regionsToReload.length > 0 && typeof window.reloadRegionObstacles === 'function') {
        regionsToReload.forEach(([rx, ry]) => window.reloadRegionObstacles(rx, ry));
        if (typeof minimapRegionCache !== 'undefined') minimapRegionCache = null;
        if (typeof updateMinimapCached === 'function') updateMinimapCached();
    }
    return changedCount;
}

function applyRemoteEntropyUpdated(entropyState, scalesObj) {
    if (scalesObj && typeof scalesObj === 'object') {
        applyRemoteRegionScales(scalesObj);
    }
    if (!entropyState || typeof entropyState !== 'object' || typeof gameState === 'undefined' || !gameState) return;
    gameState.decompressionMode = Boolean(entropyState.decompressionMode);
    gameState.decompressionOrigin = entropyState.decompressionOrigin && Number.isFinite(Number(entropyState.decompressionOrigin.x)) && Number.isFinite(Number(entropyState.decompressionOrigin.y))
        ? { x: Number(entropyState.decompressionOrigin.x), y: Number(entropyState.decompressionOrigin.y) }
        : null;
    gameState.contractionOrigin = entropyState.contractionOrigin && Number.isFinite(Number(entropyState.contractionOrigin.x)) && Number.isFinite(Number(entropyState.contractionOrigin.y))
        ? { x: Number(entropyState.contractionOrigin.x), y: Number(entropyState.contractionOrigin.y) }
        : null;
    if (Number.isFinite(Number(entropyState.contractionBaseScale))) {
        gameState.contractionBaseScale = Math.min(1000, Math.max(0.4, Number(entropyState.contractionBaseScale)));
    }
    if (Number.isFinite(Number(entropyState.contractionRadiusOffset))) {
        gameState.contractionRadiusOffset = Math.max(0, Math.floor(Number(entropyState.contractionRadiusOffset)));
    }
}

if (typeof window !== 'undefined') {
    window.applyRemoteRegionScales = applyRemoteRegionScales;
    window.applyRemoteEntropyUpdated = applyRemoteEntropyUpdated;
    window.getCurrentEntropyStatePayload = getCurrentEntropyStatePayload;
}

function applyRemoteBaseCreated(payload) {
    if (!payload || !Number.isFinite(payload.x) || !Number.isFinite(payload.y) || !window.gameState) return;
    if (payload.colorCycleDirection === 'to-blue' || payload.colorCycleDirection === 'to-red') {
        gameState.colorCycleDirection = payload.colorCycleDirection;
    }
    if (Number.isFinite(Number(payload.colorCycleAnchorCount))) {
        gameState.colorCycleAnchorCount = Math.max(gameState.colorCycleAnchorCount || 1, Number(payload.colorCycleAnchorCount));
    }
    if (payload.regionScales || payload.entropyState) {
        applyRemoteEntropyUpdated(payload.entropyState, payload.regionScales);
    }
    finalizeTransformedExoBase(payload.x, payload.y, {
        fromRemote: true,
        defenseLevel: payload.defenseLevel,
    });
    // Ensure global floor color flips on all squadmates when a base is formed
    gameState._forceWorldColorRefresh = true;
    if (typeof COLOR_SYSTEM !== 'undefined' && COLOR_SYSTEM) {
        if (typeof COLOR_SYSTEM.updateVisualProgress === 'function') {
            COLOR_SYSTEM.updateVisualProgress(gameState);
        }
        const cycleFloor = typeof COLOR_SYSTEM.getFloorColorForState === 'function'
            ? COLOR_SYSTEM.getFloorColorForState(gameState)
            : COLOR_SYSTEM.getColorForLevel(gameState.currentLevel || 0);
        if (typeof updateGameContainerColor === 'function') {
            updateGameContainerColor(cycleFloor);
        }
        if (typeof updateExistingRegionBackgrounds === 'function') {
            updateExistingRegionBackgrounds();
        }
        if (typeof COLOR_SYSTEM.applyColorTransition === 'function') {
            COLOR_SYSTEM.applyColorTransition(cycleFloor);
        }
    }
}

function syncRemoteEnemiesFromServer(serverEnemies, sampleTimeMs) {
    if (!window.gameState || !Array.isArray(serverEnemies)) return;
    if (!Array.isArray(gameState.enemies)) gameState.enemies = [];

    const nowMs = Number.isFinite(sampleTimeMs) ? sampleTimeMs : performance.now();
    recordEnemySyncPacket(nowMs);
    const existingById = new Map();
    for (let i = 0; i < gameState.enemies.length; i++) {
        const e = gameState.enemies[i];
        if (e && e.id) existingById.set(e.id, e);
    }

    const nextList = [];
    const seenIds = new Set();
    let greenCount = 0;
    let blueCount = 0;
    let violetCount = 0;
    let fuchsiaCount = 0;

    for (let i = 0; i < serverEnemies.length; i++) {
        const snap = serverEnemies[i];
        if (!snap || !snap.id || !snap.type) continue;
        if (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.hasKilledEnemy && window.MULTIPLAYER_CLIENT.hasKilledEnemy(snap.id)) {
            continue;
        }
        seenIds.add(snap.id);
        let enemy = existingById.get(snap.id);
        if (!enemy) {
            enemy = createEnemy(snap.type, snap.x, snap.y, { id: snap.id });
            pushEnemySyncSample(enemy, snap.x, snap.y, snap.vx || 0, snap.vy || 0, nowMs);
            enemy.speedX = snap.vx || 0;
            enemy.speedY = snap.vy || 0;
            enemy.hitsTaken = snap.hitsTaken || 0;
            if (snap.hitsRequired) enemy.hitsRequired = snap.hitsRequired;
            enemy.active = snap.active !== undefined ? Boolean(snap.active) : true;
            enemy.auraSlowed = Boolean(snap.auraSlowed);
            enemy.absorbedByVioletId = snap.absorbedByVioletId || null;
        } else {
            pushEnemySyncSample(enemy, snap.x, snap.y, snap.vx || 0, snap.vy || 0, nowMs);
            enemy.speedX = snap.vx || 0;
            enemy.speedY = snap.vy || 0;
            enemy.hitsTaken = Math.max(enemy.hitsTaken || 0, snap.hitsTaken || 0);
            if (snap.hitsRequired) enemy.hitsRequired = snap.hitsRequired;
            enemy.auraSlowed = Boolean(snap.auraSlowed);
            enemy.absorbedByVioletId = snap.absorbedByVioletId || null;
            enemy.active = snap.active !== undefined ? Boolean(snap.active) : true;
        }

        if (enemy.type === 'green') greenCount++;
        else if (enemy.type === 'blue') blueCount++;
        else if (enemy.type === 'violet') violetCount++;
        else if (enemy.type === 'fuchsia') fuchsiaCount++;

        nextList.push(enemy);
    }

    for (const [id, oldEnemy] of existingById.entries()) {
        if (!seenIds.has(id) && !oldEnemy.deadClass) {
            if ((oldEnemy.type === 'green' || oldEnemy.type === 'blue') && typeof TENTACLE_SYSTEM !== 'undefined') {
                TENTACLE_SYSTEM.removeAllTentaclesForEnemy(oldEnemy.id);
            }
            if (oldEnemy.element && oldEnemy.element.parentNode) {
                oldEnemy.element.remove();
            }
        }
    }

    gameState.enemies = nextList;
    gameState.currentEnemyCount = nextList.length;
    gameState.greenEnemiesCount = greenCount;
    gameState.blueEnemiesCount = blueCount;
    gameState.violetEnemiesCount = violetCount;
    gameState.fuchsiaEnemiesCount = fuchsiaCount;
}

function applyRemoteEnemiesDelta(deltaEnemies, removedIds, sampleTimeMs) {
    if (!window.gameState) return;
    if (!Array.isArray(gameState.enemies)) gameState.enemies = [];

    const nowMs = Number.isFinite(sampleTimeMs) ? sampleTimeMs : performance.now();
    recordEnemySyncPacket(nowMs);
    const byId = new Map();
    for (let i = 0; i < gameState.enemies.length; i++) {
        const e = gameState.enemies[i];
        if (e && e.id) byId.set(e.id, e);
    }

    let listChanged = false;
    if (Array.isArray(removedIds) && removedIds.length > 0) {
        const remSet = new Set(removedIds);
        gameState.enemies = gameState.enemies.filter((e) => {
            if (!e || !remSet.has(e.id)) return true;
            listChanged = true;
            byId.delete(e.id);
            if ((e.type === 'green' || e.type === 'blue') && typeof TENTACLE_SYSTEM !== 'undefined') {
                TENTACLE_SYSTEM.removeAllTentaclesForEnemy(e.id);
            }
            if (e.element && e.element.parentNode) {
                e.element.remove();
            }
            return false;
        });
    }

    if (Array.isArray(deltaEnemies)) {
        for (let i = 0; i < deltaEnemies.length; i++) {
            const snap = deltaEnemies[i];
            if (!snap || !snap.id || !snap.type) continue;
            if (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.hasKilledEnemy && window.MULTIPLAYER_CLIENT.hasKilledEnemy(snap.id)) {
                continue;
            }
            let enemy = byId.get(snap.id);
            if (!enemy) {
                enemy = createEnemy(snap.type, snap.x, snap.y, { id: snap.id });
                pushEnemySyncSample(enemy, snap.x, snap.y, snap.vx || 0, snap.vy || 0, nowMs);
                enemy.speedX = snap.vx || 0;
                enemy.speedY = snap.vy || 0;
                enemy.hitsTaken = snap.hitsTaken || 0;
                if (snap.hitsRequired) enemy.hitsRequired = snap.hitsRequired;
                enemy.active = snap.active !== undefined ? Boolean(snap.active) : true;
                enemy.auraSlowed = Boolean(snap.auraSlowed);
                enemy.absorbedByVioletId = snap.absorbedByVioletId || null;
                byId.set(snap.id, enemy);
                listChanged = true;
            } else {
                pushEnemySyncSample(enemy, snap.x, snap.y, snap.vx || 0, snap.vy || 0, nowMs);
                enemy.speedX = snap.vx || 0;
                enemy.speedY = snap.vy || 0;
                enemy.hitsTaken = Math.max(enemy.hitsTaken || 0, snap.hitsTaken || 0);
                if (snap.hitsRequired) enemy.hitsRequired = snap.hitsRequired;
                enemy.auraSlowed = Boolean(snap.auraSlowed);
                enemy.absorbedByVioletId = snap.absorbedByVioletId || null;
                enemy.active = snap.active !== undefined ? Boolean(snap.active) : true;
            }
        }
    }

    if (listChanged) {
        let greenCount = 0;
        let blueCount = 0;
        let violetCount = 0;
        let fuchsiaCount = 0;
        for (let i = 0; i < gameState.enemies.length; i++) {
            const e = gameState.enemies[i];
            if (!e) continue;
            if (e.type === 'green') greenCount++;
            else if (e.type === 'blue') blueCount++;
            else if (e.type === 'violet') violetCount++;
            else if (e.type === 'fuchsia') fuchsiaCount++;
        }
        gameState.currentEnemyCount = gameState.enemies.length;
        gameState.greenEnemiesCount = greenCount;
        gameState.blueEnemiesCount = blueCount;
        gameState.violetEnemiesCount = violetCount;
        gameState.fuchsiaEnemiesCount = fuchsiaCount;
    }
}

function applyRemoteEnemyDamaged(msg) {
    if (!window.gameState || !Array.isArray(gameState.enemies) || !msg || !msg.enemyId) return;
    const enemy = gameState.enemies.find((e) => e && e.id === msg.enemyId);
    if (!enemy || enemy.deadClass) return;
    if (Number.isFinite(msg.hitsTaken)) {
        enemy.hitsTaken = Math.max(enemy.hitsTaken || 0, Number(msg.hitsTaken));
    }
}

function buildFallbackKilledEnemy(msg) {
    const type = msg && typeof msg.enemyType === 'string' ? msg.enemyType : '';
    const x = Number(msg && msg.x);
    const y = Number(msg && msg.y);
    if (!type || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const radii = type === 'orange'
        ? { radius: 10, coreRadius: 10, outerRadius: 10 }
        : type === 'fuchsia'
            ? { radius: 20, coreRadius: 20, outerRadius: 20 }
            : type === 'blue'
                ? { radius: 45, coreRadius: 24, outerRadius: 45 }
                : type === 'green'
                    ? { radius: 80, coreRadius: 80, outerRadius: 80 }
                    : type === 'violet'
                        ? { radius: 160, coreRadius: 40, outerRadius: 160 }
                        : null;
    if (!radii) return null;
    return {
        id: msg.enemyId,
        type,
        x,
        y,
        radius: radii.radius,
        coreRadius: radii.coreRadius,
        outerRadius: radii.outerRadius,
        element: null,
        deadClass: true,
    };
}

function applyRemoteEnemyKilled(msg) {
    if (!window.gameState || !Array.isArray(gameState.enemies) || !msg || !msg.enemyId) return;
    const idx = gameState.enemies.findIndex((e) => e && e.id === msg.enemyId);
    let enemy = null;
    if (idx !== -1) {
        enemy = gameState.enemies[idx];
        enemy.deadClass = true;
        gameState.enemies.splice(idx, 1);
        gameState.currentEnemyCount = Math.max(0, gameState.enemies.length);
    }

    if (_finalizedRemoteKillIds.has(msg.enemyId)) {
        return;
    }

    if (!enemy) {
        enemy = buildFallbackKilledEnemy(msg);
        if (!enemy) return;
    }

    const isHost = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isHost && window.MULTIPLAYER_CLIENT.isHost());
    const localId = window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.getLocalPlayerId ? window.MULTIPLAYER_CLIENT.getLocalPlayerId() : null;
    const runHostSpawns = isHost && msg.killerId !== localId;
    const allowSpecialEvent = Boolean(localId && msg.killerId === localId && !msg.fromNonPlayer);

    finalizeEnemyDeathEffects(enemy, Number.isFinite(msg.impactAngle) ? msg.impactAngle : 0, runHostSpawns, allowSpecialEvent);
}

function applyRemoteAcidVolley(volley) {
    if (!window.gameState || !Array.isArray(volley) || volley.length === 0) return;
    if (!Array.isArray(gameState.acidSpits)) gameState.acidSpits = [];
    for (let i = 0; i < volley.length; i++) {
        const v = volley[i];
        if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
        gameState.acidSpits.push({
            x: v.x,
            y: v.y,
            vx: v.vx,
            vy: v.vy,
            life: v.life || 1.2,
            maxLife: v.life || 1.2,
            radius: v.radius || 5,
            damage: v.damage || 6,
        });
    }
}

function applyRemotePickupSpawned(msg) {
    if (!window.gameState || !msg || !msg.id) return;
    spawnAmmoPickup(msg.startX, msg.startY, msg.ammo, msg.color, {
        id: msg.id,
        targetX: msg.targetX,
        targetY: msg.targetY,
        fromRemote: true,
    });
}

function applyRemotePickupCollected(msg) {
    if (!window.gameState || !Array.isArray(gameState.ammoPickups) || !msg || !msg.pickupId) return;
    const idx = gameState.ammoPickups.findIndex((p) => p && p.id === msg.pickupId);
    const pickup = idx !== -1 ? gameState.ammoPickups[idx] : null;
    const localId = window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.getLocalPlayerId ? window.MULTIPLAYER_CLIENT.getLocalPlayerId() : null;

    if (localId && msg.collectorId === localId) {
        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('ammo_pickup', 0.6, 1.0);
        }
        const ammo = (pickup && pickup.ammo) || msg.ammo || {};
        for (const [weaponType, amount] of Object.entries(ammo)) {
            if (window.WEAPON_SYSTEM && window.WEAPON_SYSTEM.addAmmo) {
                window.WEAPON_SYSTEM.addAmmo(weaponType, amount);
            }
        }
    }

    if (pickup) {
        if (pickup.element && pickup.element.parentNode) {
            pickup.element.remove();
        }
        gameState.ammoPickups.splice(idx, 1);
    }
}

function applyRemoteCorpseList(corpses) {
    if (!Array.isArray(corpses) || corpses.length === 0) return 0;
    if (typeof DIRECTED_CORPSE_SYSTEM === 'undefined' || !DIRECTED_CORPSE_SYSTEM) return 0;
    if (!Array.isArray(DIRECTED_CORPSE_SYSTEM.permanentCorpses)) {
        DIRECTED_CORPSE_SYSTEM.permanentCorpses = [];
    }
    const maxCount = Number.isFinite(DIRECTED_CORPSE_SYSTEM.MAX_PERMANENT_CORPSES)
        ? DIRECTED_CORPSE_SYSTEM.MAX_PERMANENT_CORPSES
        : 250;
    const existingIds = new Set();
    for (let i = 0; i < DIRECTED_CORPSE_SYSTEM.permanentCorpses.length; i++) {
        const pc = DIRECTED_CORPSE_SYSTEM.permanentCorpses[i];
        if (pc && pc.id) existingIds.add(pc.id);
    }
    if (Array.isArray(DIRECTED_CORPSE_SYSTEM.activeCorpses)) {
        for (let i = 0; i < DIRECTED_CORPSE_SYSTEM.activeCorpses.length; i++) {
            const ac = DIRECTED_CORPSE_SYSTEM.activeCorpses[i];
            if (ac && ac.id) existingIds.add(ac.id);
        }
    }
    let added = 0;
    for (let i = 0; i < corpses.length; i++) {
        const c = corpses[i];
        if (!c || !c.enemyType || c.enemyType === 'mini-worm') continue;
        const x = Number(c.x);
        const y = Number(c.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (c.id && existingIds.has(c.id)) continue;
        const nearActive = Array.isArray(DIRECTED_CORPSE_SYSTEM.activeCorpses) && DIRECTED_CORPSE_SYSTEM.activeCorpses.some(
            (ac) => ac && Math.abs(ac.x - x) <= 6 && Math.abs(ac.y - y) <= 6 && ac.variant === c.enemyType
        );
        if (nearActive) continue;
        const nearPerm = DIRECTED_CORPSE_SYSTEM.permanentCorpses.some(
            (pc) => pc && Math.abs(pc.x - x) <= 6 && Math.abs(pc.y - y) <= 6 && pc.variant === c.enemyType
        );
        if (nearPerm) continue;
        const isGreen = c.enemyType === 'green';
        const isBlue = c.enemyType === 'blue';
        const isViolet = c.enemyType === 'violet';
        const isOrange = c.enemyType === 'orange';
        const radius = isGreen
            ? (DIRECTED_CORPSE_SYSTEM.GREEN_CORPSE_RADIUS || 80)
            : (isViolet
                ? (DIRECTED_CORPSE_SYSTEM.VIOLET_CORPSE_RADIUS || 160)
                : (isBlue
                    ? (DIRECTED_CORPSE_SYSTEM.BLUE_CORPSE_RADIUS || 45)
                    : (isOrange
                        ? (DIRECTED_CORPSE_SYSTEM.ORANGE_CORPSE_RADIUS || 10)
                        : (DIRECTED_CORPSE_SYSTEM.CORPSE_RADIUS || 20))));
        if (DIRECTED_CORPSE_SYSTEM.permanentCorpses.length >= maxCount) {
            DIRECTED_CORPSE_SYSTEM.permanentCorpses.shift();
        }
        DIRECTED_CORPSE_SYSTEM.permanentCorpses.push({
            id: c.id || undefined,
            x,
            y,
            radius,
            impactAngle: Number.isFinite(Number(c.impactAngle)) ? Number(c.impactAngle) : 0,
            variant: c.enemyType,
            visualVariant: 0,
            isGreen,
            isBlue,
            isViolet,
            isOrange,
            isPermanent: true,
        });
        if (c.id) existingIds.add(c.id);
        added++;
    }
    return added;
}

if (typeof window !== 'undefined') {
    window.SHIP_DESTRUCTION_DURATION_MS = SHIP_DESTRUCTION_DURATION_MS;
    window.clearPendingShipDestruction = clearPendingShipDestruction;
    window.applyRemoteBrickDamaged = applyRemoteBrickDamaged;
    window.applyRemoteBrickDestroyed = applyRemoteBrickDestroyed;
    window.onRemotePlayerDestroyed = onRemotePlayerDestroyed;
    window.applyRemoteShipWreck = applyRemoteShipWreck;
    window.applyRemoteBaseCreated = applyRemoteBaseCreated;
    window.syncRemoteEnemiesFromServer = syncRemoteEnemiesFromServer;
    window.applyRemoteEnemiesDelta = applyRemoteEnemiesDelta;
    window.resetEnemySyncTimeline = resetEnemySyncTimeline;
    window.applyRemoteEnemyDamaged = applyRemoteEnemyDamaged;
    window.applyRemoteEnemyKilled = applyRemoteEnemyKilled;
    window.applyRemoteCorpseList = applyRemoteCorpseList;
    window.applyRemoteAcidVolley = applyRemoteAcidVolley;
    window.applyRemotePickupSpawned = applyRemotePickupSpawned;
    window.applyRemotePickupCollected = applyRemotePickupCollected;
    window.handleRemoteExoUpdated = handleRemoteExoUpdated;
    window.pulseNearestBaseTurretVisual = pulseNearestBaseTurretVisual;
    window.updateScoreDisplay = updateScoreDisplay;
    window.updateHealthBar = updateHealthBar;
    window.updateTurboBar = updateTurboBar;
}

function updateDetachedExoShip(deltaTime) {
    if (!gameState || !gameState.detachedExoShip || !gameState.gameActive) return;
    const detached = gameState.detachedExoShip;
    detached._managedByLoop = true;

    const lastX = Number.isFinite(detached.x) ? detached.x : gameState.playerX;
    const lastY = Number.isFinite(detached.y) ? detached.y : gameState.playerY;

    const shipLogic = typeof SHIP_EFFECTS_LOGIC !== 'undefined' ? SHIP_EFFECTS_LOGIC : null;
    let updated = null;
    if (shipLogic && typeof shipLogic.stepDetachedExoShipState === 'function') {
        updated = shipLogic.stepDetachedExoShipState(detached, deltaTime);
    } else {
        const dt = Number.isFinite(deltaTime) ? Math.min(0.1, Math.max(0, deltaTime)) : 0;
        detached.life = (detached.life || 0) - dt;
        const drag = Math.exp(-4.6 * dt);
        detached.vx = (detached.vx || 0) * drag;
        detached.vy = (detached.vy || 0) * drag;
        detached.x = lastX + detached.vx * dt;
        detached.y = lastY + detached.vy * dt;
        updated = detached.life > 0 ? detached : null;
    }

    if (updated) {
        if (
            !updated.shockwaveEmitted &&
            (updated.baseReveal || 0) > 0.25 &&
            typeof USE_CANVAS_RENDER !== 'undefined' &&
            USE_CANVAS_RENDER &&
            window.CANVAS_RENDER &&
            typeof CANVAS_RENDER.spawnParticle === 'function'
        ) {
            updated.shockwaveEmitted = true;
            for (let i = 0; i < 10; i++) {
                const ang = (i / 10) * Math.PI * 2;
                CANVAS_RENDER.spawnParticle({
                    x: updated.x + Math.cos(ang) * 8,
                    y: updated.y + Math.sin(ang) * 8,
                    vx: Math.cos(ang) * 28,
                    vy: Math.sin(ang) * 28,
                    life: 0.45,
                    size: 1.6,
                    color: i % 2 === 0 ? '#7dd3fc' : '#ffffff',
                    shape: 'circle',
                    alphaDecay: 0.88,
                });
            }
        }
        return;
    }

    const finalX = Number.isFinite(detached.x) ? detached.x : lastX;
    const finalY = Number.isFinite(detached.y) ? detached.y : lastY;
    gameState.detachedExoShip = null;
    finalizeTransformedExoBase(finalX, finalY);
}

function getBlackTurboSoundDurationMs() {
    if (window.SOUND_SYSTEM && typeof SOUND_SYSTEM.getDurationMs === 'function') {
        const dur = SOUND_SYSTEM.getDurationMs('turbo_on');
        if (Number.isFinite(dur) && dur > 0) return dur;
    }
    const specDur = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC.blackTurboDurationMs) || 86136;
    return specDur;
}

function finishBlackTurbo(options = null) {
    if (!gameState) return;
    if (gameState.blackTurboTimer) {
        clearTimeout(gameState.blackTurboTimer);
        gameState.blackTurboTimer = null;
    }
    const wasBlackTurbo = Boolean(gameState.blackTurboActive);
    const activeBatchId = gameState.activeExoBatchId || null;
    const wasFollower = Boolean(options && options.isFortressFollower);
    gameState.blackTurboRemainingMs = 0;
    gameState.blackTurboTotalMs = 0;
    gameState.blackTurboActive = false;
    gameState.activeExoBatchId = null;
    gameState.blackTurboTarget = null;

    if (!wasBlackTurbo) return;

    // Invertir el ciclo cromático global del suelo y barra de exploración (Azul <-> Rojo)
    let nextColorCycleDir = null;
    if (typeof COLOR_SYSTEM !== 'undefined' && COLOR_SYSTEM && typeof COLOR_SYSTEM.advanceCycleOnBlackTurboFinish === 'function') {
        const nextCycle = COLOR_SYSTEM.advanceCycleOnBlackTurboFinish(gameState);
        nextColorCycleDir = nextCycle.colorCycleDirection;
        gameState.colorCycleDirection = nextCycle.colorCycleDirection;
        gameState.colorCycleAnchorCount = nextCycle.colorCycleAnchorCount;
        gameState.colorCycleStartRgb = nextCycle.colorCycleStartRgb;
        gameState.colorCycleLevel = 0;
        gameState.previousColorCycleLevel = 0;
        gameState._forceWorldColorRefresh = true;
    }

    // Alternar color de nave al terminar cada Turbo Negro:
    // 1er Turbo Negro (piso va rojo->azul) => Nave Azul;
    // 2do Turbo Negro (piso vuelve azul->rojo) => Nave Roja (#e94560 inicial), y así sucesivamente.
    const shipReleaseState = (
        typeof SHIP_EFFECTS_LOGIC !== 'undefined' &&
        SHIP_EFFECTS_LOGIC &&
        typeof SHIP_EFFECTS_LOGIC.resolvePostBlackTurboShipState === 'function'
    )
        ? SHIP_EFFECTS_LOGIC.resolvePostBlackTurboShipState({
            nextColorCycleDirection: nextColorCycleDir,
            preBlackTurboBlueActive: gameState.preBlackTurboBlueActive,
        })
        : {
            bluePlayerActive: (nextColorCycleDir === 'to-blue' || nextColorCycleDir === 'to-red')
                ? (nextColorCycleDir === 'to-blue')
                : !Boolean(gameState.preBlackTurboBlueActive),
            shipColorHex: '#16213e',
        };
    const nextBlueActive = Boolean(shipReleaseState.bluePlayerActive);
    gameState.bluePlayerActive = nextBlueActive;
    gameState.blueBeastsUnlocked = true;
    gameState.blackTurboCount = Math.max(0, Math.floor(Number(gameState.blackTurboCount || 0))) + 1;
    gameState.preBlackTurboBlueActive = false;

    gameState.turboRequested = false;
    gameState.turboRunning = false;
    gameState.turboActive = false;
    gameState.turboMode = false;
    gameState.turboCurrent = Number.isFinite(gameState.turboMax) ? gameState.turboMax : 12.0;
    if (typeof updateTurboBar === 'function') updateTurboBar();

    if (window.SOUND_SYSTEM) {
        SOUND_SYSTEM.stop('turbo_on');
        if (window.currentTurboSound) {
            if (typeof SOUND_SYSTEM.stopSource === 'function') {
                SOUND_SYSTEM.stopSource(window.currentTurboSound.source);
            } else {
                try { window.currentTurboSound.source.stop(); } catch (e) {}
            }
            window.currentTurboSound = null;
        }
    }

    if (typeof TENTACLE_SYSTEM !== 'undefined' && TENTACLE_SYSTEM && typeof TENTACLE_SYSTEM.releaseAllPlayerGrabs === 'function') {
        TENTACLE_SYSTEM.releaseAllPlayerGrabs();
    }

    const invulnMs = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC && SHIP_EFFECTS_LOGIC.EXO_BOOSTER_SPEC.postReleaseInvulnMs) || 1500;
    gameState.spawnInvulnerableUntil = Math.max(gameState.spawnInvulnerableUntil || 0, Date.now() + invulnMs);

    const hasExactAnchor = Boolean(wasFollower && options && Number.isFinite(options.exactX) && Number.isFinite(options.exactY));
    const releaseAngle = (wasFollower && options && Number.isFinite(options.exactAngle))
        ? options.exactAngle
        : (Number.isFinite(gameState.turboAngle)
            ? gameState.turboAngle
            : ((Number.isFinite(gameState.playerRotation) ? gameState.playerRotation - 90 : -90) * (Math.PI / 180)));
    const detachAnchorX = hasExactAnchor ? options.exactX : gameState.playerX;
    const detachAnchorY = hasExactAnchor ? options.exactY : gameState.playerY;

    // Limpiar cualquier obstáculo alrededor del punto de desacople y donde la exonave se transformará en base
    const aheadX = detachAnchorX + Math.cos(releaseAngle) * 10;
    const aheadY = detachAnchorY + Math.sin(releaseAngle) * 10;
    const backX = detachAnchorX - Math.cos(releaseAngle) * 24;
    const backY = detachAnchorY - Math.sin(releaseAngle) * 24;
    destroyAllObstaclesAlongSegment(backX, backY, aheadX, aheadY, 24, true);

    const detachedState = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && typeof SHIP_EFFECTS_LOGIC.createDetachedExoShipState === 'function')
        ? SHIP_EFFECTS_LOGIC.createDetachedExoShipState(detachAnchorX, detachAnchorY, releaseAngle)
        : {
            x: detachAnchorX - Math.cos(releaseAngle) * 6,
            y: detachAnchorY - Math.sin(releaseAngle) * 6,
            angle: releaseAngle,
            targetAngle: -Math.PI * 0.5,
            vx: -Math.cos(releaseAngle) * 85,
            vy: -Math.sin(releaseAngle) * 85,
            rotVel: 0.45,
            elapsed: 0,
            duration: 1.8,
            progress: 0,
            phase: 'braking',
            podSpread: 0,
            baseReveal: 0,
            beaconReveal: 0,
            shockwaveEmitted: false,
            life: 1.8,
            maxLife: 1.8
        };

    if (hasExactAnchor) {
        // Las naves que llegan al slot de la fortaleza se posan exactas sin deriva trasera
        detachedState.x = detachAnchorX;
        detachedState.y = detachAnchorY;
        detachedState.angle = releaseAngle;
        detachedState.vx = 0;
        detachedState.vy = 0;
        detachedState.rotVel = 0;
    } else if (
        activeBatchId &&
        typeof window !== 'undefined' &&
        window.MULTIPLAYER_CLIENT &&
        typeof window.MULTIPLAYER_CLIENT.isConnected === 'function' &&
        window.MULTIPLAYER_CLIENT.isConnected() &&
        typeof window.MULTIPLAYER_CLIENT.sendExoAnchor === 'function'
    ) {
        // Primera exonave del escuadrón en terminar: fija el ancla de la fortaleza en el servidor
        window.MULTIPLAYER_CLIENT.sendExoAnchor({
            batchId: activeBatchId,
            x: detachedState.x,
            y: detachedState.y,
            angle: releaseAngle,
        });
    }

    gameState.detachedExoShip = detachedState;

    // Separación física inmediata de la nave hacia adelante al liberarse
    const releaseCheck = checkPlayerCollisionAtPosition(aheadX, aheadY, detachAnchorX, detachAnchorY);
    gameState.playerX = releaseCheck.collided ? releaseCheck.safeX : aheadX;
    gameState.playerY = releaseCheck.collided ? releaseCheck.safeY : aheadY;
    gameState.playerPrevX = gameState.playerX;
    gameState.playerPrevY = gameState.playerY;

    const playerEl = typeof document !== 'undefined' ? document.getElementById('player') : null;
    if (playerEl) {
        playerEl.classList.remove('black-turbo', 'turbo-active');
        if (nextBlueActive) {
            playerEl.style.borderBottomColor = '#16213e';
            playerEl.classList.add('blue-player');
        } else {
            playerEl.style.borderBottomColor = '#e94560';
            playerEl.classList.remove('blue-player');
        }
    }

    // Invertir entropía nuevamente a modo contractivo para futuras regiones nuevas (sin alterar regiones ya selladas)
    const landingRegionX = Math.floor(gameState.playerX / (typeof REGION_WIDTH === 'number' ? REGION_WIDTH : 600));
    const landingRegionY = Math.floor(gameState.playerY / (typeof REGION_HEIGHT === 'number' ? REGION_HEIGHT : 600));
    const landingRegionKey = `${landingRegionX},${landingRegionY}`;
    const existingLandingScale = (typeof regionState !== 'undefined' && regionState && regionState.regionScales && typeof regionState.regionScales.get === 'function')
        ? regionState.regionScales.get(landingRegionKey)
        : undefined;
    if (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && typeof SHIP_EFFECTS_LOGIC.createContractiveReversionState === 'function') {
        const revertedEntropy = SHIP_EFFECTS_LOGIC.createContractiveReversionState({
            playerX: gameState.playerX,
            playerY: gameState.playerY,
            decompressionMode: gameState.decompressionMode,
            decompressionOrigin: gameState.decompressionOrigin || null,
            contractionOrigin: gameState.contractionOrigin || null,
            contractionBaseScale: gameState.contractionBaseScale,
            contractionRadiusOffset: gameState.contractionRadiusOffset,
            existingSealedScale: existingLandingScale,
            regionSize: typeof REGION_WIDTH === 'number' ? REGION_WIDTH : 600,
            loadRadius: typeof LOAD_RADIUS === 'number' ? LOAD_RADIUS : 2,
        });
        gameState.decompressionMode = revertedEntropy.decompressionMode;
        gameState.decompressionOrigin = revertedEntropy.decompressionOrigin;
        gameState.contractionOrigin = revertedEntropy.contractionOrigin;
        gameState.contractionBaseScale = revertedEntropy.contractionBaseScale;
        gameState.contractionRadiusOffset = revertedEntropy.contractionRadiusOffset;
    } else {
        gameState.decompressionMode = false;
        gameState.decompressionOrigin = null;
        gameState.contractionOrigin = { x: gameState.playerX, y: gameState.playerY };
        gameState.contractionBaseScale = Number.isFinite(existingLandingScale) ? existingLandingScale : 1.0;
        gameState.contractionRadiusOffset = 2;
    }
    if (
        typeof window !== 'undefined' &&
        window.MULTIPLAYER_CLIENT &&
        typeof window.MULTIPLAYER_CLIENT.sendEntropyState === 'function'
    ) {
        const scalesObj = (typeof regionState !== 'undefined' && regionState && regionState.regionScales instanceof Map)
            ? Object.fromEntries(regionState.regionScales)
            : undefined;
        window.MULTIPLAYER_CLIENT.sendEntropyState(getCurrentEntropyStatePayload(), scalesObj);
    }

    // Sensación completa de comienzo de nivel al abrirse el nuevo sector y desplegar la base
    if (window.SOUND_SYSTEM) {
        SOUND_SYSTEM.play('level_up', 0.65, 1.0);
    }
    if (typeof updateWorldColorBasedOnLevel === 'function') {
        updateWorldColorBasedOnLevel();
    }
    if (typeof COLOR_SYSTEM !== 'undefined' && COLOR_SYSTEM) {
        if (typeof COLOR_SYSTEM.updateVisualProgress === 'function') {
            COLOR_SYSTEM.updateVisualProgress(gameState);
        }
        const cycleFloor = typeof COLOR_SYSTEM.getFloorColorForState === 'function'
            ? COLOR_SYSTEM.getFloorColorForState(gameState)
            : COLOR_SYSTEM.getColorForLevel(gameState.currentLevel || 0);
        if (typeof updateGameContainerColor === 'function') {
            updateGameContainerColor(cycleFloor);
        }
        if (typeof updateExistingRegionBackgrounds === 'function') {
            updateExistingRegionBackgrounds();
        }
        if (typeof COLOR_SYSTEM.applyColorTransition === 'function') {
            COLOR_SYSTEM.applyColorTransition(cycleFloor);
        }
    }
    emitWorldAnnouncement(
        '¡NUEVO SECTOR! · DESPLEGANDO BASE',
        gameState.playerX,
        gameState.playerY,
        nextBlueActive ? '#93c5fd' : '#fda4af'
    );

    if (typeof ensureBlueEnemiesPack === 'function') {
        ensureBlueEnemiesPack();
    }
    if (typeof updateDynamicLoading === 'function') {
        updateDynamicLoading();
    }
    if (typeof ensureVioletEnemiesInFrontier === 'function') {
        ensureVioletEnemiesInFrontier();
    }
    // At the 3rd completed Black Turbo, unlock Dune Sandworms with a desaturated ochre map pulse
    if (
        typeof DUNE_WORM_LOGIC !== 'undefined' &&
        DUNE_WORM_LOGIC.isDuneWormUnlocked(gameState) &&
        Number(gameState.blackTurboCount || 0) === DUNE_WORM_LOGIC.DUNE_WORM_SPEC.unlockBlackTurbos
    ) {
        emitBeastSpawnFlash('#2fa8a0', { durationMs: 1100, peakAlpha: 0.36 });
        gameState.duneWormNextSpawnAt = Date.now() + 2600;
    }
}

const _duneWormOverlapCooldowns = new Map();

function spawnMiniWormFromSandworm(originX, originY, targetX, targetY, fanIndex, fanCount) {
    if (!gameState || typeof DUNE_WORM_LOGIC === 'undefined') return null;
    const spec = DUNE_WORM_LOGIC.DUNE_WORM_SPEC.miniWorm;
    const activeCount = gameState.enemies.filter((e) => e && e.type === 'mini-worm' && !e.deadClass).length;
    if (activeCount >= spec.maxActiveCount) return null;

    const mini = DUNE_WORM_LOGIC.createMiniWorm(
        originX,
        originY,
        targetX,
        targetY,
        `mw_${Date.now()}_${Math.floor(Math.random() * 100000)}`,
        Math.random,
        Date.now(),
        { fanIndex, fanCount }
    );
    mini.regionX = Math.floor(mini.x / REGION_WIDTH);
    mini.regionY = Math.floor(mini.y / REGION_HEIGHT);
    mini.element = null;
    gameState.enemies.push(mini);
    gameState.currentEnemyCount = gameState.enemies.length;
    return mini;
}

function updateDuneWorms(_deltaTime) {
    if (!gameState || !gameState.gameActive || gameState.blackTurboActive) return;
    if (typeof DUNE_WORM_LOGIC === 'undefined' || !DUNE_WORM_LOGIC) return;

    const now = Date.now();

    // Expire old mini-worms so they don't linger infinitely offscreen
    for (let i = gameState.enemies.length - 1; i >= 0; i--) {
        const e = gameState.enemies[i];
        if (e && e.type === 'mini-worm' && e.expiresAt && now >= e.expiresAt) {
            if (e.element) e.element.remove();
            gameState.enemies.splice(i, 1);
            gameState.currentEnemyCount = Math.max(0, gameState.enemies.length);
        }
    }

    if (!DUNE_WORM_LOGIC.isDuneWormUnlocked(gameState)) return;

    if (!Array.isArray(gameState.duneWorms)) {
        gameState.duneWorms = [];
    }

    const inCoop = Boolean(window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isInRoom && window.MULTIPLAYER_CLIENT.isInRoom());
    const isCoopHost = Boolean(!inCoop || (window.MULTIPLAYER_CLIENT && window.MULTIPLAYER_CLIENT.isHost && window.MULTIPLAYER_CLIENT.isHost()));
    if (inCoop && !isCoopHost) return;

    const spec = DUNE_WORM_LOGIC.DUNE_WORM_SPEC;

    // 1. Try spawning a Dune sandworm inside an overlapping blue slow zone near the player
    if (
        gameState.duneWorms.length < spec.maxActiveWorms &&
        now >= (gameState.duneWormNextSpawnAt || 0)
    ) {
        const overlaps = DUNE_WORM_LOGIC.computeSlowZoneOverlaps(
            gameState.obstacles,
            gameState.playerX,
            gameState.playerY,
            spec.searchRadius,
            spec.minOverlapDim
        );
        const chosen = DUNE_WORM_LOGIC.pickWormSpawnOverlap(
            overlaps,
            gameState.duneWorms,
            _duneWormOverlapCooldowns,
            now
        );
        if (chosen) {
            const worm = DUNE_WORM_LOGIC.createDuneWorm(
                chosen,
                gameState.playerX,
                gameState.playerY,
                `worm_${now}_${Math.floor(Math.random() * 10000)}`,
                now
            );
            gameState.duneWorms.push(worm);
            _duneWormOverlapCooldowns.set(chosen.key, now + spec.overlapCooldownMs);
            gameState.duneWormNextSpawnAt =
                now + spec.spawnIntervalMinMs + Math.random() * (spec.spawnIntervalMaxMs - spec.spawnIntervalMinMs);
            if (window.SOUND_SYSTEM && typeof SOUND_SYSTEM.playWormRumble === 'function') {
                SOUND_SYSTEM.playWormRumble(spec.timings.telegraphMs / 1000);
            }
        } else {
            // Re-check quickly when player enters a region with overlapping blue zones
            gameState.duneWormNextSpawnAt = now + 1200;
        }
    }

    // 2. Step active Dune sandworms (slam effects, spitting mini-worms, 3/4 energy hit)
    const invulnerable = Boolean(gameState.spawnInvulnerableUntil && now < gameState.spawnInvulnerableUntil);

    for (let i = gameState.duneWorms.length - 1; i >= 0; i--) {
        const worm = gameState.duneWorms[i];
        if (!worm) {
            gameState.duneWorms.splice(i, 1);
            continue;
        }
        const chain = DUNE_WORM_LOGIC.computeWormSegmentChain(worm, now);
        const st = chain.state;

        if (st.phase === 'done') {
            gameState.duneWorms.splice(i, 1);
            continue;
        }

        // Slamming the edge of the overlapping blue zone triggers shockwave + spits aggressive mini-worms
        if (st.phase === 'slam' && !worm.hasSlammed) {
            worm.hasSlammed = true;
            const head = chain.head || { x: worm.pitX, y: worm.pitY, angle: worm.angle };
            if (window.SOUND_SYSTEM && typeof SOUND_SYSTEM.playWormSlam === 'function') {
                SOUND_SYSTEM.playWormSlam();
            }
            if (gameContainer) {
                gameContainer.classList.add('screen-shake');
                setTimeout(() => gameContainer.classList.remove('screen-shake'), 380);
            }
            if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                for (let k = 0; k < 22; k++) {
                    const ang = Math.random() * Math.PI * 2;
                    const spd = 65 + Math.random() * 145;
                    CANVAS_RENDER.spawnParticle({
                        x: head.x + (Math.random() - 0.5) * worm.radius * 0.6,
                        y: head.y + (Math.random() - 0.5) * worm.radius * 0.6,
                        vx: Math.cos(ang) * spd,
                        vy: Math.sin(ang) * spd,
                        life: 0.55 + Math.random() * 0.45,
                        size: 2.8 + Math.random() * 4.5,
                        color: k % 3 === 0 ? '#7fd6ff' : (k % 2 === 0 ? '#4ec2b4' : '#1b5a60'),
                        gravity: 16,
                        drag: 0.65,
                        shape: 'droplet',
                        alphaDecay: 0.85,
                    });
                }
            }

            if (!worm.hasSpit) {
                worm.hasSpit = true;
                if (window.SOUND_SYSTEM && typeof SOUND_SYSTEM.playWormSpit === 'function') {
                    SOUND_SYSTEM.playWormSpit();
                }
                const miniSpec = spec.miniWorm;
                const count =
                    miniSpec.minCountPerSpit +
                    Math.floor(Math.random() * (miniSpec.maxCountPerSpit - miniSpec.minCountPerSpit + 1));
                for (let m = 0; m < count; m++) {
                    spawnMiniWormFromSandworm(head.x, head.y, gameState.playerX, gameState.playerY, m, count);
                }
            }
        }

        // Force Dune sandworms away if any segment reaches an active energy shield
        if (!worm.forcedRetreatAt && st.emergence >= 0.25 && Array.isArray(gameState.baseEnergyShields) && gameState.baseEnergyShields.length > 0 && typeof BASE_DEFENSE_LOGIC !== 'undefined') {
            let hitShield = null;
            let hitPt = null;
            for (let sIdx = chain.segments.length - 1; sIdx >= 0 && !hitShield; sIdx--) {
                const seg = chain.segments[sIdx];
                if (!seg) continue;
                for (let shIdx = 0; shIdx < gameState.baseEnergyShields.length; shIdx++) {
                    const shield = gameState.baseEnergyShields[shIdx];
                    if (shield && shield.elapsedMs < shield.durationMs && BASE_DEFENSE_LOGIC.isPointInsideEnergyShield(seg.x, seg.y, shield, seg.radius || 28)) {
                        hitShield = shield;
                        const dxW = seg.x - shield.x;
                        const dyW = seg.y - shield.y;
                        const lenW = Math.hypot(dxW, dyW) || 1;
                        hitPt = { x: shield.x + (dxW / lenW) * shield.radius, y: shield.y + (dyW / lenW) * shield.radius };
                        break;
                    }
                }
            }
            if (hitShield) {
                worm.forcedRetreatAt = now;
                worm.forcedRetreatEmergence = st.emergence;
                if (hitPt) addEnergyShieldRipple(hitShield, hitPt.x, hitPt.y);
            }
        }

        // Massive anterior-half body / maw impact deals 3/4 of the player's energy bar
        if (!worm.hasHitPlayer && !invulnerable && !isPlayerProtectedByEnergyShield() && st.emergence >= 0.4 && chain.segments.length > 0) {
            const checkStart = Math.max(0, Math.floor(chain.segments.length * 0.45));
            for (let sIdx = chain.segments.length - 1; sIdx >= checkStart; sIdx--) {
                const seg = chain.segments[sIdx];
                const dx = gameState.playerX - seg.x;
                const dy = gameState.playerY - seg.y;
                const hitR = seg.radius * 0.92 + 12;
                if (dx * dx + dy * dy <= hitR * hitR) {
                    worm.hasHitPlayer = true;
                    const dmg = DUNE_WORM_LOGIC.computeDuneWormDamage(MAX_LIVES);
                    gameState.playerLives = Math.max(0, gameState.playerLives - dmg);
                    gameState.spawnInvulnerableUntil = Math.max(
                        gameState.spawnInvulnerableUntil || 0,
                        now + spec.playerInvulnAfterHitMs
                    );
                    if (window.SOUND_SYSTEM) {
                        if (typeof SOUND_SYSTEM.playWormSlam === 'function') {
                            SOUND_SYSTEM.playWormSlam();
                        }
                        SOUND_SYSTEM.play('player_damage', 0.85, 0.72);
                    }
                    if (gameContainer) {
                        gameContainer.classList.add('screen-shake');
                        setTimeout(() => gameContainer.classList.remove('screen-shake'), 480);
                    }
                    updateHealthBar();
                    if (typeof player !== 'undefined' && player) {
                        player.style.opacity = '0.35';
                        setTimeout(() => {
                            if (gameState.gameActive) player.style.opacity = '1';
                        }, 320);
                    }
                    const dist = Math.hypot(dx, dy) || 1;
                    const kbX = gameState.playerX + (dx / dist) * 58;
                    const kbY = gameState.playerY + (dy / dist) * 58;
                    if (typeof checkPlayerCollisionAtPosition === 'function') {
                        const safeCheck = checkPlayerCollisionAtPosition(kbX, kbY, gameState.playerX, gameState.playerY);
                        gameState.playerX = safeCheck.collided ? safeCheck.safeX : kbX;
                        gameState.playerY = safeCheck.collided ? safeCheck.safeY : kbY;
                    }
                    if (gameState.playerLives <= 0) {
                        endGame();
                        return;
                    }
                    break;
                }
            }
        }
    }
}

let _restartingBlackTurboSound = false;

function shouldKeepBlackTurboFlyingForFortress() {
    if (typeof gameState === 'undefined' || !gameState || !gameState.blackTurboActive) return false;
    const target = gameState.blackTurboTarget;
    if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return false;
    return Math.hypot(target.x - gameState.playerX, target.y - gameState.playerY) > 10;
}

function restartBlackTurboSoundLoop() {
    if (_restartingBlackTurboSound) return;
    if (typeof gameState === 'undefined' || !gameState || !gameState.blackTurboActive) return;
    _restartingBlackTurboSound = true;
    try {
        const durationMs = getBlackTurboSoundDurationMs();
        gameState.blackTurboTotalMs = durationMs;
        gameState.blackTurboRemainingMs = durationMs;
        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.stop('turbo_on');
            if (window.currentTurboSound) {
                if (typeof SOUND_SYSTEM.stopSource === 'function') {
                    SOUND_SYSTEM.stopSource(window.currentTurboSound.source);
                } else {
                    try { window.currentTurboSound.source.stop(); } catch (_) {}
                }
                window.currentTurboSound = null;
            }
        }
        if (!gameState.isPaused && gameState.gameActive) {
            playBlackTurboSoundSynced(0);
        }
    } finally {
        _restartingBlackTurboSound = false;
    }
}

function playBlackTurboSoundSynced(offsetSec = 0) {
    if (!window.SOUND_SYSTEM) return;
    const onEnded = () => {
        if (typeof gameState !== 'undefined' && gameState && gameState.blackTurboActive && !gameState.isPaused && gameState.gameActive) {
            if (shouldKeepBlackTurboFlyingForFortress()) {
                restartBlackTurboSoundLoop();
            } else {
                finishBlackTurbo();
            }
        }
    };
    window.currentTurboSound = SOUND_SYSTEM.play('turbo_on', 0.5, 1.0, false, true, {
        offsetSec,
        onEnded
    });
    if (!window.currentTurboSound && SOUND_SYSTEM.loadingPromises && SOUND_SYSTEM.loadingPromises['turbo_on']) {
        const loading = SOUND_SYSTEM.loadingPromises['turbo_on'];
        if (loading && typeof loading.then === 'function') {
            loading.then((buf) => {
                if (!buf || !gameState || !gameState.blackTurboActive) return;
                const actualTotalMs = Number.isFinite(buf.duration) && buf.duration > 0 ? Math.round(buf.duration * 1000) : gameState.blackTurboTotalMs;
                const prevTotalMs = Number.isFinite(gameState.blackTurboTotalMs) && gameState.blackTurboTotalMs > 0 ? gameState.blackTurboTotalMs : actualTotalMs;
                const elapsedMs = Math.max(0, prevTotalMs - (gameState.blackTurboRemainingMs || 0));
                gameState.blackTurboTotalMs = actualTotalMs;
                gameState.blackTurboRemainingMs = Math.max(0, actualTotalMs - elapsedMs);
                if (gameState.blackTurboRemainingMs <= 0) {
                    if (shouldKeepBlackTurboFlyingForFortress()) {
                        restartBlackTurboSoundLoop();
                    } else {
                        finishBlackTurbo();
                    }
                    return;
                }
                if (!gameState.isPaused && (!SOUND_SYSTEM.activeSounds || !SOUND_SYSTEM.activeSounds['turbo_on'])) {
                    window.currentTurboSound = SOUND_SYSTEM.play('turbo_on', 0.5, 1.0, false, true, {
                        offsetSec: elapsedMs / 1000,
                        onEnded
                    });
                }
            });
        }
    }
}

function startBlackTurbo(launchAngle, options = null) {
    if (gameState.blackTurboActive) return;

    if (typeof TENTACLE_SYSTEM !== 'undefined' && TENTACLE_SYSTEM && typeof TENTACLE_SYSTEM.releaseAllPlayerGrabs === 'function') {
        TENTACLE_SYSTEM.releaseAllPlayerGrabs();
    }
    if (!Number.isFinite(gameState.playerSpeed) || gameState.playerSpeed <= 0) {
        gameState.playerSpeed = 3.75;
    }

    const durationMs = getBlackTurboSoundDurationMs();
    gameState.preBlackTurboBlueActive = Boolean(gameState.bluePlayerActive);
    gameState.blackTurboActive = true;
    gameState.bluePlayerActive = false;
    gameState.blackTurboTotalMs = durationMs;
    gameState.blackTurboRemainingMs = durationMs;
    gameState.activeExoBatchId = (options && options.batchId) ? String(options.batchId) : null;
    gameState.blackTurboTarget = (
        options &&
        options.fortressTarget &&
        Number.isFinite(Number(options.fortressTarget.x)) &&
        Number.isFinite(Number(options.fortressTarget.y))
    )
        ? {
            batchId: options.fortressTarget.batchId || gameState.activeExoBatchId,
            slotIndex: Number.isFinite(Number(options.fortressTarget.slotIndex)) ? Number(options.fortressTarget.slotIndex) : 1,
            x: Number(options.fortressTarget.x),
            y: Number(options.fortressTarget.y),
            angle: Number.isFinite(Number(options.fortressTarget.angle)) ? Number(options.fortressTarget.angle) : launchAngle,
            anchorX: Number.isFinite(Number(options.fortressTarget.anchorX)) ? Number(options.fortressTarget.anchorX) : Number(options.fortressTarget.x),
            anchorY: Number.isFinite(Number(options.fortressTarget.anchorY)) ? Number(options.fortressTarget.anchorY) : Number(options.fortressTarget.y),
        }
        : null;
    gameState.detachedExoShip = null;
    gameState.decompressionMode = true; // T6: Iniciar entropía inversa al activar Turbo Negro
    gameState.decompressionOrigin = { x: gameState.playerX, y: gameState.playerY };
    if (
        typeof window !== 'undefined' &&
        window.MULTIPLAYER_CLIENT &&
        typeof window.MULTIPLAYER_CLIENT.sendEntropyState === 'function'
    ) {
        const scalesObj = (typeof regionState !== 'undefined' && regionState && regionState.regionScales instanceof Map)
            ? Object.fromEntries(regionState.regionScales)
            : undefined;
        window.MULTIPLAYER_CLIENT.sendEntropyState(getCurrentEntropyStatePayload(), scalesObj);
    }
    
    // T6: Disparo AUTOMÁTICO del Turbo en la dirección que apunta la exonave (o hacia el slot de fortaleza si ya se ancló)
    gameState.turboRequested = true;
    gameState.turboRunning = true;
    gameState.turboActive = true;
    gameState.turboMode = true;
    gameState.lastTurboUpdate = Date.now();
    if (Number.isFinite(gameState.turboMax)) {
        gameState.turboCurrent = gameState.turboMax;
        if (typeof updateTurboBar === 'function') updateTurboBar();
    }

    const exoAngle = Number.isFinite(launchAngle)
        ? launchAngle
        : (gameState.exitTriangle && Number.isFinite(gameState.exitTriangle.angle) ? gameState.exitTriangle.angle : null);
    const mouseWorldX = gameState.mouseX + gameState.cameraX;
    const mouseWorldY = gameState.mouseY + gameState.cameraY;
    if (gameState.blackTurboTarget) {
        gameState.turboAngle = Math.atan2(
            gameState.blackTurboTarget.y - gameState.playerY,
            gameState.blackTurboTarget.x - gameState.playerX
        );
    } else {
        gameState.turboAngle = (typeof SHIP_EFFECTS_LOGIC !== 'undefined' && SHIP_EFFECTS_LOGIC && typeof SHIP_EFFECTS_LOGIC.resolveBlackTurboLaunchAngle === 'function')
            ? SHIP_EFFECTS_LOGIC.resolveBlackTurboLaunchAngle({
                exoAngle,
                playerX: gameState.playerX,
                playerY: gameState.playerY,
                mouseWorldX,
                mouseWorldY,
            })
            : (exoAngle !== null ? exoAngle : Math.atan2(mouseWorldY - gameState.playerY, mouseWorldX - gameState.playerX));
    }
    gameState.playerRotation = gameState.turboAngle * (180 / Math.PI) + 90;
    
    // SONIDO: Turbo Negro (dura exactamente lo que dura el audio asignado)
    playBlackTurboSoundSynced(0);

    const playerEl = typeof document !== 'undefined' ? document.getElementById('player') : null;
    if (playerEl) {
        playerEl.style.borderBottomColor = '#000000';
        playerEl.classList.remove('blue-player');
        playerEl.classList.add('black-turbo');
    }

    if (gameState.blackTurboTimer) {
        clearTimeout(gameState.blackTurboTimer);
        gameState.blackTurboTimer = null;
    }

    if (typeof updateDynamicLoading === 'function') {
        updateDynamicLoading();
    }
}
