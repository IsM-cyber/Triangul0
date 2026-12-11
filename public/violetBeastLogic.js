(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.VIOLET_BEAST_LOGIC = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function () {
    const VIOLET_BEAST_SPEC = Object.freeze({
        outerRadius: 160,       // Double green beast (80 * 2) -> 3/4 outer aura
        coreRadius: 40,         // 1/4 solid center (40 / 160 = 0.25)
        hitsRequired: 50,       // Double fuchsia beast (25 * 2)
        maxCount: 4,            // Maximum 4 Violet beasts
        spawnMinRegionDist: 4,  // Manhattan distance 4..5
        spawnMaxRegionDist: 5,
        baseSpeed: 0.72,        // Slowest beast in the game
        contactDamage: 9.9,     // 1/10 of total health bar (99 / 10)
        contactCooldownMs: 700,
        auraSlowFactor: 0.58,   // Slows player inside adapted aura
        poisonDamage: 1,        // Half of fuchsia corpse splash damage (2 / 2 = 1)
        poisonTickMs: 500,      // Matches DIRECTED_CORPSE_SYSTEM.DAMAGE_INTERVAL
        rayCount: 72,
        maxAbsorbed: 8,
        stainCount: 420,
        stainSpreadRadius: 305,
        slipDecay: 0.965,
        slipTraction: 0.11,
        slipChaosForce: 2.15,
        slipSpeedBoost: 1.75,
        slipMaxSpeed: 7.8,
        scoreValue: 1200,
    });

    const VIOLET_ORGANIC_COLORS = Object.freeze([
        '#7b2cbf',
        '#9d4edd',
        '#5a189a',
        '#c77dff',
        '#6a0dad',
        '#b5179e',
        '#3c096c',
        '#e0aaff',
    ]);

    // Darker, muddier palette for permanent grime stains (visceral dirty splatter)
    const VIOLET_GRIME_COLORS = Object.freeze([
        '#160224',
        '#1f0633',
        '#240046',
        '#2b0938',
        '#310a42',
        '#3c096c',
        '#361134',
        '#421052',
        '#29132e',
        '#4a154b',
        '#51196b',
        '#1b0c24',
    ]);

    function isVioletSpawnRegion(regionX, regionY) {
        if (!Number.isFinite(regionX) || !Number.isFinite(regionY)) return false;
        const dist = Math.abs(Math.round(regionX)) + Math.abs(Math.round(regionY));
        return dist >= VIOLET_BEAST_SPEC.spawnMinRegionDist &&
            dist <= VIOLET_BEAST_SPEC.spawnMaxRegionDist;
    }

    function shouldSpawnVioletBeast(regionX, regionY, state) {
        if (!state) return false;
        if (!isVioletSpawnRegion(regionX, regionY)) return false;
        const alive = Number(state.violetEnemiesCount || 0);
        const killed = Number(state.violetHits || 0);
        return (alive + killed) < VIOLET_BEAST_SPEC.maxCount;
    }

    function getVioletBeastCollisionRadius(enemy) {
        if (!enemy) return 10;
        if (enemy.type === 'violet') {
            return Number.isFinite(enemy.coreRadius) ? enemy.coreRadius : VIOLET_BEAST_SPEC.coreRadius;
        }
        if (enemy.type === 'blue') {
            return Number.isFinite(enemy.coreRadius) ? enemy.coreRadius : 24;
        }
        return Number.isFinite(enemy.radius) ? enemy.radius : 10;
    }

    function computeVioletCoreContactDamage(maxLives) {
        const total = Number.isFinite(maxLives) && maxLives > 0 ? maxLives : 99;
        return total / 10;
    }

    function getVioletBeastOuterRadius(enemy) {
        if (!enemy) return 10;
        if (enemy.type === 'violet') {
            return Number.isFinite(enemy.outerRadius)
                ? enemy.outerRadius
                : (Number.isFinite(enemy.radius) ? enemy.radius : VIOLET_BEAST_SPEC.outerRadius);
        }
        if (enemy.type === 'blue') {
            return Number.isFinite(enemy.outerRadius) ? enemy.outerRadius : (enemy.radius || 45);
        }
        return Number.isFinite(enemy.radius) ? enemy.radius : 10;
    }

    function isAuraBlockingObstacle(obs) {
        return Boolean(obs && (obs.isBlack || obs.isDestructible || obs.isBrick));
    }

    function getRectBounds(rect) {
        if (!rect) return null;
        const left = Number.isFinite(rect.left) ? rect.left : (rect.x - (rect.width || 0) * 0.5);
        const right = Number.isFinite(rect.right) ? rect.right : (rect.x + (rect.width || 0) * 0.5);
        const top = Number.isFinite(rect.top) ? rect.top : (rect.y - (rect.height || 0) * 0.5);
        const bottom = Number.isFinite(rect.bottom) ? rect.bottom : (rect.y + (rect.height || 0) * 0.5);
        if (![left, right, top, bottom].every(Number.isFinite)) return null;
        return { left, right, top, bottom };
    }

    function rayRectHitDistance(cx, cy, cosA, sinA, maxDist, bounds) {
        const dx = cosA * maxDist;
        const dy = sinA * maxDist;
        let tEnter = 0;
        let tExit = 1;

        if (dx === 0) {
            if (cx < bounds.left || cx > bounds.right) return maxDist;
        } else {
            let t1 = (bounds.left - cx) / dx;
            let t2 = (bounds.right - cx) / dx;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tEnter) tEnter = t1;
            if (t2 < tExit) tExit = t2;
            if (tEnter > tExit) return maxDist;
        }

        if (dy === 0) {
            if (cy < bounds.top || cy > bounds.bottom) return maxDist;
        } else {
            let t1 = (bounds.top - cy) / dy;
            let t2 = (bounds.bottom - cy) / dy;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tEnter) tEnter = t1;
            if (t2 < tExit) tExit = t2;
            if (tEnter > tExit) return maxDist;
        }

        if (tExit < 0 || tEnter > 1) return maxDist;
        return Math.max(0, Math.min(1, tEnter)) * maxDist;
    }

    const _auraRelevant = [];
    const _auraRayA = [];
    const _auraRayB = [];
    const _blendScratch = [];

    function computeAdaptiveAuraPolygon(cx, cy, outerRadius, coreRadius, obstacles, rayCount) {
        const R = Number.isFinite(outerRadius) && outerRadius > 0 ? outerRadius : VIOLET_BEAST_SPEC.outerRadius;
        const C = Number.isFinite(coreRadius) && coreRadius >= 0 ? coreRadius : VIOLET_BEAST_SPEC.coreRadius;
        const count = Number.isFinite(rayCount) && rayCount >= 12 ? Math.round(rayCount) : VIOLET_BEAST_SPEC.rayCount;
        const minRay = Math.min(R, Math.max(C * 0.85, 16));

        _auraRelevant.length = 0;
        if (Array.isArray(obstacles)) {
            const pad = R + 8;
            for (let i = 0; i < obstacles.length; i++) {
                const obs = obstacles[i];
                if (!isAuraBlockingObstacle(obs)) continue;
                const b = getRectBounds(obs);
                if (!b) continue;
                if (b.right < cx - pad || b.left > cx + pad || b.bottom < cy - pad || b.top > cy + pad) {
                    continue;
                }
                // If the beast's center is already inside a passable obstacle (such as a blue slow zone),
                // do not clamp all rays to zero or the entire outer aura will vanish.
                if (cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom) {
                    continue;
                }
                _auraRelevant.push(b);
            }
        }

        _auraRayA.length = count;
        _auraRayB.length = count;
        const angleStep = (Math.PI * 2) / count;

        for (let i = 0; i < count; i++) {
            const angle = i * angleStep;
            const cosA = Math.cos(angle);
            const sinA = Math.sin(angle);
            let minDist = R;

            for (let j = 0; j < _auraRelevant.length; j++) {
                const hitDist = rayRectHitDistance(cx, cy, cosA, sinA, R, _auraRelevant[j]);
                if (hitDist < minDist) {
                    minDist = hitDist;
                }
            }

            _auraRayA[i] = Math.max(minRay, Math.min(R, minDist));
        }

        // Three light inward-only angular smoothing passes so corners and narrow slits
        // form soft rounded fluid tongues without ever poking inside obstacles.
        let src = _auraRayA;
        let dst = _auraRayB;
        for (let pass = 0; pass < 3; pass++) {
            for (let i = 0; i < count; i++) {
                const prev = src[(i - 1 + count) % count];
                const curr = src[i];
                const next = src[(i + 1) % count];
                const avg = (prev + curr * 2 + next) * 0.25;
                dst[i] = Math.max(minRay, Math.min(curr, avg));
            }
            const tmp = src;
            src = dst;
            dst = tmp;
        }

        const outRadii = new Array(count);
        for (let i = 0; i < count; i++) outRadii[i] = src[i];

        return {
            radii: outRadii,
            rayCount: count,
            angleStep,
        };
    }

    // Viscous fluid temporal filter: compresses instantly against approaching walls so
    // it never clips through obstacles, while seeping gradually through cracks/slits.
    function blendAdaptiveAuraRadii(prevRadii, targetRadii, coreRadius, dtScale, outRadii) {
        if (!Array.isArray(targetRadii) || targetRadii.length === 0) return targetRadii;
        const count = targetRadii.length;
        if (!Array.isArray(prevRadii) || prevRadii.length !== count) {
            if (Array.isArray(outRadii)) {
                outRadii.length = count;
                for (let i = 0; i < count; i++) outRadii[i] = targetRadii[i];
                return outRadii;
            }
            return targetRadii.slice();
        }
        const scale = Number.isFinite(dtScale) && dtScale > 0 ? Math.min(2.5, dtScale) : 1;
        const minRay = Math.max((Number.isFinite(coreRadius) ? coreRadius : 40) * 0.85, 16);
        const expandRate = 0.14 * scale;
        const maxExpandStep = 7.5 * scale;
        _blendScratch.length = count;

        for (let i = 0; i < count; i++) {
            const target = targetRadii[i];
            const prev = prevRadii[i];
            if (target <= prev) {
                // Compress fast enough to respect solid boundaries immediately
                const shrink = prev + (target - prev) * 0.55;
                _blendScratch[i] = Math.max(minRay, Math.min(target, shrink));
            } else {
                // Seep outward like viscous fluid through a gap/crack
                const step = Math.min(maxExpandStep, Math.max(1.1 * scale, (target - prev) * expandRate));
                _blendScratch[i] = Math.min(target, prev + step);
            }
        }

        // Light angular meniscus smoothing while strictly respecting obstacle target ceiling
        const out = Array.isArray(outRadii) ? outRadii : new Array(count);
        out.length = count;
        for (let i = 0; i < count; i++) {
            const p = _blendScratch[(i - 1 + count) % count];
            const c = _blendScratch[i];
            const n = _blendScratch[(i + 1) % count];
            const avg = (p + c * 2 + n) * 0.25;
            out[i] = Math.max(minRay, Math.min(targetRadii[i], avg));
        }
        return out;
    }

    function getAdaptedAuraRadiusAtAngle(radii, angle, fallbackRadius) {
        if (!Array.isArray(radii) || radii.length === 0) {
            return Number.isFinite(fallbackRadius) ? fallbackRadius : VIOLET_BEAST_SPEC.outerRadius;
        }
        const count = radii.length;
        const twoPi = Math.PI * 2;
        let norm = angle % twoPi;
        if (norm < 0) norm += twoPi;
        const exactIdx = (norm / twoPi) * count;
        const i0 = Math.floor(exactIdx) % count;
        const i1 = (i0 + 1) % count;
        const t = exactIdx - Math.floor(exactIdx);
        return radii[i0] * (1 - t) + radii[i1] * t;
    }

    function isPointInsideAdaptiveAura(px, py, cx, cy, radii, outerRadius, pad) {
        if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(cx) || !Number.isFinite(cy)) {
            return false;
        }
        const maxR = Number.isFinite(outerRadius) ? outerRadius : VIOLET_BEAST_SPEC.outerRadius;
        const extra = Number.isFinite(pad) ? pad : 0;
        const dx = px - cx;
        const dy = py - cy;
        const distSq = dx * dx + dy * dy;
        const upper = maxR + extra;
        if (distSq > upper * upper) return false;
        const dist = Math.sqrt(distSq);
        if (dist < 0.0001) return true;
        const localR = getAdaptedAuraRadiusAtAngle(radii, Math.atan2(dy, dx), maxR);
        return dist <= localR + extra;
    }

    function computeVioletBeastVelocity(enemy, playerX, playerY) {
        if (!enemy || !Number.isFinite(playerX) || !Number.isFinite(playerY)) {
            return { vx: 0, vy: 0 };
        }
        const dx = playerX - enemy.x;
        const dy = playerY - enemy.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.0001) {
            return { vx: 0, vy: 0 };
        }
        const speed = VIOLET_BEAST_SPEC.baseSpeed;
        return {
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed,
        };
    }

    function canVioletAbsorbEnemy(violet, target, radii, currentlyAbsorbedCount) {
        if (!violet || !target || target === violet) return false;
        if (violet.type !== 'violet' || violet.deadClass) return false;
        if (target.deadClass || target.merging) return false;
        if (target.type !== 'orange' && target.type !== 'fuchsia') return false;
        if (target.absorbedByVioletId && target.absorbedByVioletId !== violet.id) return false;
        if (!target.absorbedByVioletId && (currentlyAbsorbedCount || 0) >= VIOLET_BEAST_SPEC.maxAbsorbed) {
            return false;
        }
        return isPointInsideAdaptiveAura(
            target.x,
            target.y,
            violet.x,
            violet.y,
            radii,
            getVioletBeastOuterRadius(violet),
            -4
        );
    }

    function computeAbsorbedTargetStep(violet, target, radii, dtScale, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const coreR = getVioletBeastCollisionRadius(violet);
        const outerR = getVioletBeastOuterRadius(violet);
        const targetR = Number.isFinite(target.radius) ? target.radius : 10;

        if (!Number.isFinite(target.absorbedAngle)) {
            target.absorbedAngle = Math.atan2(target.y - violet.y, target.x - violet.x);
        }
        if (!Number.isFinite(target.absorbedDist)) {
            const curDist = Math.hypot(target.x - violet.x, target.y - violet.y);
            target.absorbedDist = Math.max(coreR + targetR + 6, Math.min(outerR * 0.72, curDist));
        }
        if (!Number.isFinite(target.absorbedOrbitSpeed)) {
            target.absorbedOrbitSpeed = (rand() < 0.5 ? -1 : 1) * (0.018 + rand() * 0.018);
        }

        const scale = Number.isFinite(dtScale) ? dtScale : 1;
        target.absorbedAngle += target.absorbedOrbitSpeed * scale;

        const localAuraR = getAdaptedAuraRadiusAtAngle(radii, target.absorbedAngle, outerR);
        const minOrbit = coreR + targetR + 4;
        const maxOrbit = Math.max(minOrbit, localAuraR - targetR - 5);
        const clampedDist = Math.max(minOrbit, Math.min(target.absorbedDist, maxOrbit));

        const desiredX = violet.x + Math.cos(target.absorbedAngle) * clampedDist;
        const desiredY = violet.y + Math.sin(target.absorbedAngle) * clampedDist;

        return {
            x: target.x + (desiredX - target.x) * Math.min(1, 0.28 * scale),
            y: target.y + (desiredY - target.y) * Math.min(1, 0.28 * scale),
        };
    }

    function releaseAbsorbedBeastsForViolet(violetId, enemies, originX, originY, scatterSpeed) {
        if (!violetId || !Array.isArray(enemies)) return 0;
        const speed = Number.isFinite(scatterSpeed) ? scatterSpeed : 3.2;
        let released = 0;

        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (!e || e.absorbedByVioletId !== violetId) continue;
            e.absorbedByVioletId = null;
            const ang = Math.atan2(e.y - originY, e.x - originX);
            e.speedX = Math.cos(ang) * speed;
            e.speedY = Math.sin(ang) * speed;
            released++;
        }

        return released;
    }

    function createVioletDeathStains(cx, cy, outerRadius, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const R = Number.isFinite(outerRadius) && outerRadius > 0 ? outerRadius : VIOLET_BEAST_SPEC.outerRadius;
        const spread = R * (VIOLET_BEAST_SPEC.stainSpreadRadius / VIOLET_BEAST_SPEC.outerRadius);
        const count = VIOLET_BEAST_SPEC.stainCount;
        const stains = [];

        for (let i = 0; i < count; i++) {
            const angle = rand() * Math.PI * 2;
            const radialFactor = i < 75
                ? rand() * 0.30
                : Math.pow(rand(), 0.88) * (i % 13 === 0 ? 1.04 : 0.98);
            const dist = radialFactor * spread;
            let size;
            if (i < 125) {
                // Fine dirty specks filling gaps
                size = 2.0 + rand() * 1.8;
            } else if (i < 335) {
                // Dense small irregular splatters
                size = 3.6 + rand() * 2.8;
            } else {
                // Thick dark grime puddles
                size = 6.2 + rand() * 2.8;
            }
            stains.push({
                type: 'violet',
                x: cx + Math.cos(angle) * dist,
                y: cy + Math.sin(angle) * dist,
                size: Number(size.toFixed(2)),
                color: VIOLET_GRIME_COLORS[Math.floor(rand() * VIOLET_GRIME_COLORS.length)],
                opacity: Number((0.46 + rand() * 0.38).toFixed(2)),
                shape: Number(rand().toFixed(2)),
            });
        }

        return stains;
    }

    function createVioletExplosionParticles(cx, cy, outerRadius, impactAngle, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const R = Number.isFinite(outerRadius) && outerRadius > 0 ? outerRadius : VIOLET_BEAST_SPEC.outerRadius;
        const baseAngle = Number.isFinite(impactAngle) ? impactAngle : 0;
        const particles = [];

        // Expanding shockwaves scaled to the 160px beast
        particles.push(
            { x: cx, y: cy, vx: 0, vy: 0, life: 0.65, size: R * 0.62, color: '#9d4edd', shape: 'shockwave', alphaDecay: 0.9 },
            { x: cx, y: cy, vx: 0, vy: 0, life: 0.85, size: R * 0.85, color: '#c77dff', shape: 'shockwave', alphaDecay: 0.7 }
        );

        // Organic heavy viscous splatter globs (360deg + chaotic 2.5D ballistic splash arcs)
        const globCount = 86;
        for (let i = 0; i < globCount; i++) {
            const bias = i % 3 === 0 ? (baseAngle + (rand() - 0.5) * 1.8) : rand() * Math.PI * 2;
            const speed = (58 + rand() * 145) * (R / 160);
            const isGlow = i % 7 === 0;
            const cosA = Math.cos(bias);
            const sinA = Math.sin(bias);
            const curveSign = (rand() - 0.5) * 2;
            const curveMag = isGlow ? 0 : (10 + rand() * 16);
            const z0 = isGlow ? 0 : (4 + rand() * 7);
            const vz = isGlow ? 0 : (46 + rand() * 110);
            const zGravity = isGlow ? 0 : (185 + rand() * 65);
            const dropSize = isGlow ? (12 + rand() * 14) : (3.6 + rand() * 5.2);
            const baseLife = 1.55 + rand() * 1.15;
            const landTimeEst = !isGlow && zGravity > 0
                ? (vz + Math.sqrt(vz * vz + 2 * z0 * zGravity)) / zGravity
                : 0;
            particles.push({
                x: cx + (rand() - 0.5) * (R * 0.35),
                y: cy + (rand() - 0.5) * (R * 0.35),
                z: z0,
                vx: cosA * speed,
                vy: sinA * speed,
                vz: vz,
                zGravity: zGravity,
                curveAx: -sinA * curveSign * curveMag,
                curveAy: cosA * curveSign * curveMag,
                life: isGlow ? baseLife : Math.max(baseLife, landTimeEst + 0.38),
                size: dropSize,
                color: VIOLET_ORGANIC_COLORS[i % VIOLET_ORGANIC_COLORS.length],
                gravity: 6 + rand() * 6,
                drag: isGlow ? 1.0 : 0.38,
                shape: isGlow ? 'glow' : 'droplet',
                alphaDecay: isGlow ? 0.45 : 0.92,
                stampStainType: isGlow ? null : 'violet',
                stampColor: isGlow ? null : VIOLET_GRIME_COLORS[i % VIOLET_GRIME_COLORS.length],
                stampSize: isGlow ? 0 : Number(Math.min(9.5, Math.max(2.6, dropSize * 1.08)).toFixed(2)),
                stampOpacity: isGlow ? 0 : Number((0.46 + rand() * 0.34).toFixed(2)),
            });
        }

        return particles;
    }

    function isPlayerOnVioletStain(px, py, stains, playerRadius) {
        if (!Array.isArray(stains) || stains.length === 0) return false;
        const pR = (Number.isFinite(playerRadius) ? playerRadius : 10) + 5;

        for (let i = 0; i < stains.length; i++) {
            const s = stains[i];
            if (!s || s.type !== 'violet') continue;
            const stainR = typeof s.size === 'number' && Number.isFinite(s.size) ? s.size : 6;
            const hitR = stainR + pR;
            const dx = px - s.x;
            if (dx > hitR || dx < -hitR) continue;
            const dy = py - s.y;
            if (dy > hitR || dy < -hitR) continue;
            if (dx * dx + dy * dy <= hitR * hitR) {
                return true;
            }
        }
        return false;
    }

    function computeVioletSlipStep(moveX, moveY, targetSpeed, slipState, onVioletStain, dtScale, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const scale = Number.isFinite(dtScale) ? dtScale : 1;
        const state = slipState || { vx: 0, vy: 0, phase: 0 };
        let vx = Number.isFinite(state.vx) ? state.vx : 0;
        let vy = Number.isFinite(state.vy) ? state.vy : 0;
        let phase = Number.isFinite(state.phase) ? state.phase : 0;

        const hasInput = Math.hypot(moveX, moveY) > 0.001;
        const boost = VIOLET_BEAST_SPEC.slipSpeedBoost;
        const desiredVx = hasInput ? moveX * targetSpeed * boost : 0;
        const desiredVy = hasInput ? moveY * targetSpeed * boost : 0;

        if (onVioletStain) {
            if (!state.active && hasInput && Math.hypot(vx, vy) < 0.01) {
                vx = moveX * targetSpeed * 1.15;
                vy = moveY * targetSpeed * 1.15;
            }
            phase += (0.35 + rand() * 0.30) * scale;
            const decay = Math.pow(VIOLET_BEAST_SPEC.slipDecay, scale);
            const traction = Math.min(0.35, VIOLET_BEAST_SPEC.slipTraction * scale);
            vx = vx * decay + desiredVx * traction;
            vy = vy * decay + desiredVy * traction;

            // Extra chaotic lateral skid + forward/unpredictable push on the violet grime
            const curSpeed = Math.hypot(vx, vy);
            if (hasInput || curSpeed > 0.2) {
                const baseAngle = hasInput ? Math.atan2(moveY, moveX) : Math.atan2(vy, vx);
                const skidAngle = baseAngle + (Math.PI * 0.5) + Math.sin(phase * 1.9) * 0.88 + (rand() - 0.5) * 1.1;
                const burst = (Math.sin(phase) * 0.72 + (rand() - 0.5) * 1.15) * VIOLET_BEAST_SPEC.slipChaosForce * scale;
                vx += Math.cos(skidAngle) * burst;
                vy += Math.sin(skidAngle) * burst;
            }

            const mag = Math.hypot(vx, vy);
            if (mag > VIOLET_BEAST_SPEC.slipMaxSpeed && mag > 0) {
                vx = (vx / mag) * VIOLET_BEAST_SPEC.slipMaxSpeed;
                vy = (vy / mag) * VIOLET_BEAST_SPEC.slipMaxSpeed;
            }

            return { vx, vy, phase, active: true };
        }

        // Off violet stains: return immediately to standard player controls when holding a direction,
        // or smoothly bleed leftover slide if coasting with no keys pressed.
        if (hasInput) {
            return { vx: 0, vy: 0, phase, active: false };
        }

        const offDecay = Math.pow(0.84, scale);
        vx *= offDecay;
        vy *= offDecay;
        if (Math.hypot(vx, vy) < 0.08) {
            vx = 0;
            vy = 0;
        }

        return {
            vx,
            vy,
            phase,
            active: Math.hypot(vx, vy) >= 0.08,
        };
    }

    return {
        VIOLET_BEAST_SPEC,
        VIOLET_ORGANIC_COLORS,
        VIOLET_GRIME_COLORS,
        isVioletSpawnRegion,
        shouldSpawnVioletBeast,
        getVioletBeastCollisionRadius,
        getVioletBeastOuterRadius,
        computeAdaptiveAuraPolygon,
        blendAdaptiveAuraRadii,
        getAdaptedAuraRadiusAtAngle,
        isPointInsideAdaptiveAura,
        computeVioletBeastVelocity,
        canVioletAbsorbEnemy,
        computeAbsorbedTargetStep,
        releaseAbsorbedBeastsForViolet,
        createVioletDeathStains,
        createVioletExplosionParticles,
        isPlayerOnVioletStain,
        computeVioletSlipStep,
        computeVioletCoreContactDamage,
    };
});
