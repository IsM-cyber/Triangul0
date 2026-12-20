// blueBeastLogic.js
// Pure logic and balance constants for bestiAzul, shared by browser engine and node:test.

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    } else {
        root.BLUE_BEAST_LOGIC = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const BLUE_BEAST_SPEC = {
        type: 'blue',
        radius: 45, // Outer celeste aura radius (between fuchsia 20 and green 80)
        outerRadius: 45, // Light cyan/celeste outer circle that slows the beast on contact with elements
        coreRadius: 24, // Solid inner core radius that collides against walls, player, bullets, and other cores
        auraSlowFactor: 0.52,
        auraMultiSlowFactor: 0.36,
        auraGrazeDurationMs: 550,
        hitsRequired: 65,
        score: 1500,
        baseSpeed: 6.2, // Faster than green beast (5.0)
        lungeSpeed: 8.2,
        lungeDurationMs: 420,
        lungeCooldownMs: 2800,
        contactDamage: 15,
        contactCooldownMs: 700,
        tentacles: {
            count: 6, // Green has 5
            segments: 11, // Green has 6
            length: 145, // Much longer than green (60)
            baseSize: 11,
            tipSize: 4,
            waveSpeed: 5.8, // Green has 4.5
            waveAmplitude: 18, // Green has 13
            followSpeed: 0.38, // Green has 0.32
            reactionDistance: 460, // Green has 300
            trackingRate: 0.085, // Green has 0.05
        },
        acid: {
            spitCooldownMinMs: 2000,
            spitCooldownMaxMs: 2800,
            spitRange: 560,
            maxDist: 480,
            centerSpeed: 11.2,
            sideSpeed: 10.4,
            centerRadius: 6,
            sideRadius: 4.5,
            centerDamage: 4,
            sideDamage: 3,
            spreadAngles: [-0.15, 0, 0.15],
            poolDurationMs: 3200,
            poolRadius: 22,
            poolTickMs: 550,
            poolDamage: 2,
            wallCorrosionRadius: 20,
        },
        spawn: {
            regionRadius: 2, // 5x5 = 25 loaded regions (3000x3000 px)
            minPlayerDist: 340,
            minBlueDist: 520,
            relaxedBlueDist: 400,
            fallbackBlueDist: 300,
        },
        maxCount: 10,
    };

    function hasUnlockedBlueBeasts(state) {
        if (!state) return false;
        return Boolean(
            state.blueBeastsUnlocked ||
            state.bluePlayerActive ||
            Number(state.blueHits || 0) > 0 ||
            Number(state.colorCycleAnchorCount || 1) > 1 ||
            (Array.isArray(state.homeBases) && state.homeBases.length > 1)
        );
    }

    function shouldSpawnBlueBeast(state) {
        if (!state || state.blackTurboActive) return false;
        return hasUnlockedBlueBeasts(state) && Number(state.blueEnemiesCount || 0) < BLUE_BEAST_SPEC.maxCount;
    }

    function getBlueBeastRegionPool(playerRegionX, playerRegionY, rng, radiusOverride) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const radius = Number.isInteger(radiusOverride) && radiusOverride >= 1
            ? radiusOverride
            : BLUE_BEAST_SPEC.spawn.regionRadius;
        const regions = [];
        for (let dx = -radius; dx <= radius; dx++) {
            for (let dy = -radius; dy <= radius; dy++) {
                regions.push({ x: playerRegionX + dx, y: playerRegionY + dy });
            }
        }
        for (let i = regions.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            const tmp = regions[i];
            regions[i] = regions[j];
            regions[j] = tmp;
        }
        return regions;
    }

    function selectBlueBeastCandidateRegions(playerRegionX, playerRegionY, existingBlues, regionWidth, regionHeight, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const rw = Number.isFinite(regionWidth) && regionWidth > 0 ? regionWidth : 600;
        const rh = Number.isFinite(regionHeight) && regionHeight > 0 ? regionHeight : 600;
        const pool = getBlueBeastRegionPool(playerRegionX, playerRegionY, rand);
        const counts = new Map();

        if (Array.isArray(existingBlues)) {
            for (let i = 0; i < existingBlues.length; i++) {
                const enemy = existingBlues[i];
                if (!enemy || enemy.deadClass) continue;
                const rx = Math.floor(enemy.x / rw);
                const ry = Math.floor(enemy.y / rh);
                const key = `${rx},${ry}`;
                counts.set(key, (counts.get(key) || 0) + 1);
            }
        }

        // Prioritize regions with 0 existing bestiAzul (and prefer outer rings over player's center cell)
        return pool.slice().sort((a, b) => {
            const countA = counts.get(`${a.x},${a.y}`) || 0;
            const countB = counts.get(`${b.x},${b.y}`) || 0;
            if (countA !== countB) return countA - countB;
            const centerA = (a.x === playerRegionX && a.y === playerRegionY) ? 1 : 0;
            const centerB = (b.x === playerRegionX && b.y === playerRegionY) ? 1 : 0;
            return centerA - centerB;
        });
    }

    function isBlueSpawnSeparated(
        posX,
        posY,
        playerX,
        playerY,
        existingBlues,
        minPlayerDist = BLUE_BEAST_SPEC.spawn.minPlayerDist,
        minBlueDist = BLUE_BEAST_SPEC.spawn.minBlueDist
    ) {
        if (Math.hypot(posX - playerX, posY - playerY) < minPlayerDist) {
            return false;
        }
        if (Array.isArray(existingBlues)) {
            const minSq = minBlueDist * minBlueDist;
            for (let i = 0; i < existingBlues.length; i++) {
                const other = existingBlues[i];
                if (!other || other.deadClass) continue;
                const dx = posX - other.x;
                const dy = posY - other.y;
                if (dx * dx + dy * dy < minSq) {
                    return false;
                }
            }
        }
        return true;
    }

    function getBlueBeastCollisionRadius(enemy) {
        if (!enemy) return 10;
        if (enemy.type === 'blue') {
            return Number.isFinite(enemy.coreRadius) ? enemy.coreRadius : BLUE_BEAST_SPEC.coreRadius;
        }
        return Number.isFinite(enemy.radius) ? enemy.radius : 10;
    }

    function getBlueBeastOuterRadius(enemy) {
        if (!enemy) return 10;
        if (enemy.type === 'blue') {
            return Number.isFinite(enemy.outerRadius)
                ? enemy.outerRadius
                : (Number.isFinite(enemy.radius) ? enemy.radius : BLUE_BEAST_SPEC.outerRadius);
        }
        return Number.isFinite(enemy.radius) ? enemy.radius : 10;
    }

    function circleOverlapsRect(cx, cy, radius, rect) {
        if (!rect || !Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(radius)) return false;
        const left = Number.isFinite(rect.left) ? rect.left : (rect.x - rect.width / 2);
        const right = Number.isFinite(rect.right) ? rect.right : (rect.x + rect.width / 2);
        const top = Number.isFinite(rect.top) ? rect.top : (rect.y - rect.height / 2);
        const bottom = Number.isFinite(rect.bottom) ? rect.bottom : (rect.y + rect.height / 2);
        if (![left, right, top, bottom].every(Number.isFinite)) return false;
        const closestX = Math.max(left, Math.min(cx, right));
        const closestY = Math.max(top, Math.min(cy, bottom));
        const dx = cx - closestX;
        const dy = cy - closestY;
        return dx * dx + dy * dy <= radius * radius;
    }

    function computeBlueBeastSpeedFactor(enemy, now) {
        if (!enemy) return 1;
        const slowZones = Number(enemy.slowZonesCount || 0);
        if (enemy.type === 'violet') {
            if (slowZones <= 0) return 1;
            return slowZones === 1 ? 0.80 : 0.70;
        }
        if (enemy.type !== 'blue') {
            return slowZones > 0 ? Math.pow(0.5, Math.min(3, slowZones)) : 1;
        }
        // bestiAzul slows down when its outer celeste aura touches blue slow zones (isSlow),
        // solid obstacles, bullets, player, or other beasts (capped at auraMultiSlowFactor).
        const currentTime = Number.isFinite(now) ? now : Date.now();
        const grazed = Number(enemy.auraSlowUntil || 0) > currentTime ? 1 : 0;
        const contacts = Number(enemy.auraSlowContacts || 0) + slowZones + grazed;
        if (contacts <= 0) return 1;
        if (contacts === 1) return BLUE_BEAST_SPEC.auraSlowFactor;
        return BLUE_BEAST_SPEC.auraMultiSlowFactor;
    }

    function resolveBlueBeastCoreSeparation(blueEnemies, minDistanceOverride) {
        if (!Array.isArray(blueEnemies) || blueEnemies.length < 2) return 0;
        let separatedPairs = 0;
        for (let i = 0; i < blueEnemies.length; i++) {
            const a = blueEnemies[i];
            if (!a || a.deadClass) continue;
            const rA = getBlueBeastCollisionRadius(a);
            for (let j = i + 1; j < blueEnemies.length; j++) {
                const b = blueEnemies[j];
                if (!b || b.deadClass) continue;
                const rB = getBlueBeastCollisionRadius(b);
                const minDist = Number.isFinite(minDistanceOverride) ? minDistanceOverride : (rA + rB);
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const distSq = dx * dx + dy * dy;
                if (distSq >= minDist * minDist) continue;
                const dist = Math.sqrt(distSq);
                let nx = 1;
                let ny = 0;
                if (dist > 0.0001) {
                    nx = dx / dist;
                    ny = dy / dist;
                } else {
                    const angle = (i * 1.7 + j * 2.3) % (Math.PI * 2);
                    nx = Math.cos(angle);
                    ny = Math.sin(angle);
                }
                const push = (minDist - dist) * 0.5;
                a.x -= nx * push;
                a.y -= ny * push;
                b.x += nx * push;
                b.y += ny * push;
                separatedPairs++;
            }
        }
        return separatedPairs;
    }

    function segmentHitsRect(x1, y1, x2, y2, rect, pad) {
        if (!rect) return -1;
        const p = Number.isFinite(pad) ? pad : 0;
        const left = rect.left - p;
        const right = rect.right + p;
        const top = rect.top - p;
        const bottom = rect.bottom + p;

        let tEnter = 0;
        let tExit = 1;
        const dx = x2 - x1;
        const dy = y2 - y1;

        if (dx === 0) {
            if (x1 < left || x1 > right) return -1;
        } else {
            let t1 = (left - x1) / dx;
            let t2 = (right - x1) / dx;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tEnter) tEnter = t1;
            if (t2 < tExit) tExit = t2;
            if (tEnter > tExit) return -1;
        }

        if (dy === 0) {
            if (y1 < top || y1 > bottom) return -1;
        } else {
            let t1 = (top - y1) / dy;
            let t2 = (bottom - y1) / dy;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tEnter) tEnter = t1;
            if (t2 < tExit) tExit = t2;
            if (tEnter > tExit) return -1;
        }

        if (tExit < 0 || tEnter > 1) return -1;
        return Math.max(0, Math.min(tEnter, 1));
    }

    function computeBlueBeastVelocity(enemy, playerX, playerY, playerVx, playerVy, now) {
        const dx = playerX - enemy.x;
        const dy = playerY - enemy.y;
        const distance = Math.hypot(dx, dy);

        if (distance <= 0) {
            return {
                vx: 0,
                vy: 0,
                isLunging: false,
                nextLungeAt: enemy.nextLungeAt || now,
                lungeUntil: enemy.lungeUntil || 0,
            };
        }

        const currentTime = Number.isFinite(now) ? now : Date.now();
        let nextLungeAt = Number.isFinite(enemy.nextLungeAt)
            ? enemy.nextLungeAt
            : currentTime + 1500;
        let lungeUntil = Number.isFinite(enemy.lungeUntil) ? enemy.lungeUntil : 0;

        if (distance <= 380 && currentTime >= nextLungeAt) {
            lungeUntil = currentTime + BLUE_BEAST_SPEC.lungeDurationMs;
            nextLungeAt = currentTime + BLUE_BEAST_SPEC.lungeCooldownMs;
        }

        const isLunging = currentTime < lungeUntil;
        const speed = isLunging ? BLUE_BEAST_SPEC.lungeSpeed : BLUE_BEAST_SPEC.baseSpeed;

        // Slight predictive lead toward moving player for more aggressive interception
        const leadFrames = Math.min(10, distance / 45);
        const aimedX = playerX + (Number.isFinite(playerVx) ? playerVx * leadFrames : 0);
        const aimedY = playerY + (Number.isFinite(playerVy) ? playerVy * leadFrames : 0);
        const aimDx = aimedX - enemy.x;
        const aimDy = aimedY - enemy.y;
        const aimDist = Math.hypot(aimDx, aimDy) || distance;

        return {
            vx: (aimDx / aimDist) * speed,
            vy: (aimDy / aimDist) * speed,
            isLunging,
            nextLungeAt,
            lungeUntil,
        };
    }

    function createAcidSpitVolley(originX, originY, originRadius, targetX, targetY, now, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const acid = BLUE_BEAST_SPEC.acid;
        const baseAngle = Math.atan2(targetY - originY, targetX - originX);
        const spawnOffset = (Number.isFinite(originRadius) ? originRadius : BLUE_BEAST_SPEC.radius) * 0.85;
        const createdAt = Number.isFinite(now) ? now : Date.now();

        return acid.spreadAngles.map((offsetAngle, idx) => {
            const angle = baseAngle + offsetAngle + (rand() - 0.5) * 0.04;
            const isCenter = idx === 1;
            const speed = isCenter ? acid.centerSpeed : acid.sideSpeed;
            const sx = originX + Math.cos(angle) * spawnOffset;
            const sy = originY + Math.sin(angle) * spawnOffset;
            const trailCount = 2 + Math.floor(rand() * 2);
            const trailDots = [];
            for (let t = 0; t < trailCount; t++) {
                trailDots.push({
                    dist: 2.1 + t * 0.85 + rand() * 0.5,
                    offset: (rand() - 0.5) * 0.9,
                    size: 0.24 + rand() * 0.22,
                });
            }
            return {
                x: sx,
                y: sy,
                prevX: sx,
                prevY: sy,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                angle,
                radius: (isCenter ? acid.centerRadius : acid.sideRadius) * (0.9 + rand() * 0.25),
                damage: isCenter ? acid.centerDamage : acid.sideDamage,
                maxDist: isCenter ? acid.maxDist : acid.maxDist - 40,
                traveled: 0,
                createdAt,
                tailScale: 2.35 + rand() * 1.15,
                widthScale: 0.8 + rand() * 0.35,
                asymmetry: (rand() - 0.5) * 0.5,
                bulgeOffset: (rand() - 0.5) * 0.35,
                wobblePhase: rand() * Math.PI * 2,
                wobbleSpeed: 0.018 + rand() * 0.016,
                trailDots,
            };
        });
    }

    const ACID_ORGANIC_COLORS = [
        '#8cff00',
        '#a8ff00',
        '#6ee600',
        '#c8ff4d',
        '#4dcc00',
        '#e1ff80',
        '#39b800',
        '#96f200',
    ];

    function createAcidPoolShape(radius, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const r = Number.isFinite(radius) ? radius : BLUE_BEAST_SPEC.acid.poolRadius;

        const clusterCount = 12;
        const clusters = [];
        for (let i = 0; i < clusterCount; i++) {
            const distFactor = Math.pow(rand(), 0.7);
            clusters.push({
                angle: rand() * Math.PI * 2,
                dist: r * distFactor * 1.15,
                radius: 2.2 + rand() * 5.2,
                color: ACID_ORGANIC_COLORS[Math.floor(rand() * ACID_ORGANIC_COLORS.length)],
                alpha: 0.25 + rand() * 0.4,
                phase: rand() * Math.PI * 2,
            });
        }

        const satCount = 8;
        const satellites = [];
        for (let i = 0; i < satCount; i++) {
            satellites.push({
                angle: rand() * Math.PI * 2,
                dist: r * (0.75 + rand() * 0.75),
                radius: 1.4 + rand() * 3.0,
                color: ACID_ORGANIC_COLORS[Math.floor(rand() * ACID_ORGANIC_COLORS.length)],
                phase: rand() * Math.PI * 2,
            });
        }

        return { clusters, satellites };
    }

    function createPermanentAcidStains(x, y, radius, rng) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const r = Number.isFinite(radius) ? radius : BLUE_BEAST_SPEC.acid.poolRadius;
        const count = 15;
        const stains = [];
        const spreadRadius = r * 1.45;
        for (let i = 0; i < count; i++) {
            const angle = rand() * Math.PI * 2;
            const dist = Math.pow(rand(), 0.75) * spreadRadius;
            stains.push({
                type: 'acid',
                x: x + Math.cos(angle) * dist,
                y: y + Math.sin(angle) * dist,
                size: 1.4 + rand() * 3.6,
                color: ACID_ORGANIC_COLORS[Math.floor(rand() * ACID_ORGANIC_COLORS.length)],
                opacity: 0.14 + rand() * 0.26,
            });
        }
        return stains;
    }

    return {
        BLUE_BEAST_SPEC,
        ACID_ORGANIC_COLORS,
        hasUnlockedBlueBeasts,
        shouldSpawnBlueBeast,
        getBlueBeastRegionPool,
        selectBlueBeastCandidateRegions,
        isBlueSpawnSeparated,
        getBlueBeastCollisionRadius,
        getBlueBeastOuterRadius,
        circleOverlapsRect,
        computeBlueBeastSpeedFactor,
        resolveBlueBeastCoreSeparation,
        segmentHitsRect,
        computeBlueBeastVelocity,
        createAcidSpitVolley,
        createAcidPoolShape,
        createPermanentAcidStains,
    };
});
