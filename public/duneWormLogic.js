// duneWormLogic.js
// Pure logic and balance constants for Dune-style Sandworms & aggressive mini-worms
// spawned from overlapping blue slow zones after the 3rd completed Black Turbo.

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.DUNE_WORM_LOGIC = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DUNE_WORM_SPEC = Object.freeze({
        unlockBlackTurbos: 3,
        maxActiveWorms: 2,
        searchRadius: 960,
        minOverlapDim: 26,
        minRadius: 22,
        maxRadius: 52,
        lengthRatio: 4.5, // anterior half-body emerged length relative to body radius
        segments: 16,
        damageRatio: 0.75, // 3/4 of full player energy bar
        playerInvulnAfterHitMs: 1100,
        retreatHitsThreshold: 35,
        retreatScoreBonus: 2500,
        spawnIntervalMinMs: 9000,
        spawnIntervalMaxMs: 14500,
        overlapCooldownMs: 14000,
        timings: Object.freeze({
            telegraphMs: 2400,
            surgeMs: 1450,
            slamMs: 1200,
            lingerMs: 1150,
            retreatMs: 1950,
        }),
        miniWorm: Object.freeze({
            type: 'mini-worm',
            radius: 2.0, // ultra-fine lightning-filament scale
            hitsRequired: 1,
            contactDamage: 2, // exactly 2 energy points
            score: 35,
            minCountPerSpit: 10,
            maxCountPerSpit: 15,
            maxActiveCount: 38,
            baseSpeed: 4.55,
            speedVariance: 0.95,
            wiggleFreq: 0.03,
            wiggleAmp: 0.72,
            spitLaunchSpeed: 6.1,
            separationRadius: 34,
            separationStrength: 3.1,
            maxLifetimeMs: 22000,
            slowZoneFactor: 0.9, // barely slowed inside blue zones
        }),
    });

    const TOTAL_CYCLE_MS =
        DUNE_WORM_SPEC.timings.telegraphMs +
        DUNE_WORM_SPEC.timings.surgeMs +
        DUNE_WORM_SPEC.timings.slamMs +
        DUNE_WORM_SPEC.timings.lingerMs +
        DUNE_WORM_SPEC.timings.retreatMs;

    function isDuneWormUnlocked(state) {
        if (!state) return false;
        if (Number(state.blackTurboCount || 0) >= DUNE_WORM_SPEC.unlockBlackTurbos) {
            return true;
        }
        // Fallback for older saves that already transformed >= 3 exo-ships into extra bases
        // (homeBases[0] is the starter base, so length >= 4 means >= 3 completed Black Turbos).
        if (Array.isArray(state.homeBases) && state.homeBases.length >= DUNE_WORM_SPEC.unlockBlackTurbos + 1) {
            return true;
        }
        return false;
    }

    function computeDuneWormDamage(maxLives) {
        const total = Number.isFinite(maxLives) && maxLives > 0 ? maxLives : 99;
        return total * DUNE_WORM_SPEC.damageRatio;
    }

    function getObstacleRect(obs) {
        if (!obs || !obs.isSlow) return null;
        const left = Number.isFinite(obs.left) ? obs.left : (obs.x - (obs.width || 0) * 0.5);
        const right = Number.isFinite(obs.right) ? obs.right : (obs.x + (obs.width || 0) * 0.5);
        const top = Number.isFinite(obs.top) ? obs.top : (obs.y - (obs.height || 0) * 0.5);
        const bottom = Number.isFinite(obs.bottom) ? obs.bottom : (obs.y + (obs.height || 0) * 0.5);
        if (![left, right, top, bottom].every(Number.isFinite)) return null;
        if (right <= left || bottom <= top) return null;
        return { left, right, top, bottom };
    }

    function computeSlowZoneOverlaps(
        obstacles,
        centerX,
        centerY,
        maxDist = DUNE_WORM_SPEC.searchRadius,
        minOverlapDim = DUNE_WORM_SPEC.minOverlapDim
    ) {
        if (!Array.isArray(obstacles) || obstacles.length < 2) return [];
        const slowRects = [];
        const maxRange = Number.isFinite(maxDist) && maxDist > 0 ? maxDist : DUNE_WORM_SPEC.searchRadius;
        const minDim = Number.isFinite(minOverlapDim) && minOverlapDim > 0 ? minOverlapDim : DUNE_WORM_SPEC.minOverlapDim;
        const cullPad = maxRange + 260;

        for (let i = 0; i < obstacles.length; i++) {
            const obs = obstacles[i];
            const rect = getObstacleRect(obs);
            if (!rect) continue;
            if (
                Number.isFinite(centerX) &&
                Number.isFinite(centerY) &&
                (rect.right < centerX - cullPad ||
                    rect.left > centerX + cullPad ||
                    rect.bottom < centerY - cullPad ||
                    rect.top > centerY + cullPad)
            ) {
                continue;
            }
            slowRects.push(rect);
        }

        const overlaps = [];
        const seenKeys = new Set();

        for (let i = 0; i < slowRects.length; i++) {
            const a = slowRects[i];
            for (let j = i + 1; j < slowRects.length; j++) {
                const b = slowRects[j];
                const left = Math.max(a.left, b.left);
                const right = Math.min(a.right, b.right);
                const top = Math.max(a.top, b.top);
                const bottom = Math.min(a.bottom, b.bottom);
                const width = right - left;
                const height = bottom - top;
                if (width < minDim || height < minDim) continue;

                const cx = (left + right) * 0.5;
                const cy = (top + bottom) * 0.5;
                const dist =
                    Number.isFinite(centerX) && Number.isFinite(centerY)
                        ? Math.hypot(cx - centerX, cy - centerY)
                        : 0;
                if (Number.isFinite(centerX) && Number.isFinite(centerY) && dist > maxRange) {
                    continue;
                }

                const key = `${Math.round(left / 12)},${Math.round(top / 12)},${Math.round(right / 12)},${Math.round(bottom / 12)}`;
                if (seenKeys.has(key)) continue;
                seenKeys.add(key);

                const unionLeft = Math.min(a.left, b.left);
                const unionRight = Math.max(a.right, b.right);
                const unionTop = Math.min(a.top, b.top);
                const unionBottom = Math.max(a.bottom, b.bottom);

                overlaps.push({
                    key,
                    left,
                    top,
                    right,
                    bottom,
                    width,
                    height,
                    cx,
                    cy,
                    unionBounds: { left: unionLeft, top: unionTop, right: unionRight, bottom: unionBottom },
                    area: width * height,
                    dist,
                });
            }
        }

        overlaps.sort((o1, o2) => o1.dist - o2.dist || o2.area - o1.area);
        return overlaps;
    }

    function pickWormSpawnOverlap(overlaps, activeWorms, cooldownByKey, nowMs, rng) {
        if (!Array.isArray(overlaps) || overlaps.length === 0) return null;
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const rand = typeof rng === 'function' ? rng : Math.random;
        const activeKeys = new Set();
        if (Array.isArray(activeWorms)) {
            for (let i = 0; i < activeWorms.length; i++) {
                const w = activeWorms[i];
                if (w && w.overlapKey) activeKeys.add(w.overlapKey);
            }
        }

        const ready = overlaps.filter((o) => {
            if (!o || activeKeys.has(o.key)) return false;
            const readyAt = cooldownByKey && typeof cooldownByKey.get === 'function'
                ? (cooldownByKey.get(o.key) || 0)
                : 0;
            return now >= readyAt;
        });

        if (ready.length === 0) return null;
        // Prefer closest dramatic overlaps with a touch of randomness among the top 4
        const pool = ready.slice(0, Math.min(4, ready.length));
        return pool[Math.floor(rand() * pool.length)];
    }

    function computeWormRadiusForOverlap(overlap) {
        if (!overlap) return 32;
        const minSide = Math.min(overlap.width || 60, overlap.height || 60);
        const scaled = minSide * 0.42 + 12;
        return Math.max(DUNE_WORM_SPEC.minRadius, Math.min(DUNE_WORM_SPEC.maxRadius, scaled));
    }

    function createDuneWorm(overlap, playerX, playerY, id, nowMs, rng) {
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const rand = typeof rng === 'function' ? rng : Math.random;
        const radius = computeWormRadiusForOverlap(overlap);
        const angle =
            Number.isFinite(playerX) && Number.isFinite(playerY)
                ? Math.atan2(playerY - overlap.cy, playerX - overlap.cx)
                : rand() * Math.PI * 2;

        // Slam point sits right on/past the rim of the overlapping blue zone toward the player
        const edgeDist = Math.hypot(
            Math.cos(angle) * (overlap.width * 0.52),
            Math.sin(angle) * (overlap.height * 0.52)
        );
        const maxLength = Math.max(radius * DUNE_WORM_SPEC.lengthRatio, edgeDist + radius * 1.35);

        return {
            id: id || `worm_${now}_${Math.floor(rand() * 10000)}`,
            overlapKey: overlap.key,
            pitX: overlap.cx,
            pitY: overlap.cy,
            overlapWidth: overlap.width,
            overlapHeight: overlap.height,
            angle,
            radius,
            maxLength: Math.min(250, maxLength),
            startedAt: now,
            hitsTaken: 0,
            hasHitPlayer: false,
            hasSlammed: false,
            hasSpit: false,
            spitWaveCount: 0,
            forcedRetreatAt: 0,
            seed: rand() * 1000,
        };
    }

    function computeWormState(worm, nowMs) {
        if (!worm) {
            return { phase: 'done', elapsed: 0, phaseProgress: 1, emergence: 0, jawOpen: 0, slamPulse: 0, shake: 0 };
        }
        const t = DUNE_WORM_SPEC.timings;
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();

        if (worm.forcedRetreatAt && now >= worm.forcedRetreatAt) {
            const retElapsed = now - worm.forcedRetreatAt;
            if (retElapsed >= t.retreatMs) {
                return { phase: 'done', elapsed: TOTAL_CYCLE_MS, phaseProgress: 1, emergence: 0, jawOpen: 0, slamPulse: 0, shake: 0 };
            }
            const p = Math.max(0, Math.min(1, retElapsed / t.retreatMs));
            const ease = p * p;
            return {
                phase: 'retreat',
                elapsed: retElapsed,
                phaseProgress: p,
                emergence: Math.max(0, (1 - ease) * (Number.isFinite(worm.forcedRetreatEmergence) ? worm.forcedRetreatEmergence : 1)),
                jawOpen: Math.max(0.08, (1 - p) * 0.65),
                slamPulse: 0,
                shake: (1 - p) * 0.25,
            };
        }

        const elapsed = Math.max(0, now - (worm.startedAt || 0));
        const tTeleEnd = t.telegraphMs;
        const tSurgeEnd = tTeleEnd + t.surgeMs;
        const tSlamEnd = tSurgeEnd + t.slamMs;
        const tLingerEnd = tSlamEnd + t.lingerMs;
        const tRetreatEnd = tLingerEnd + t.retreatMs;

        if (elapsed < tTeleEnd) {
            const p = elapsed / t.telegraphMs;
            return {
                phase: 'telegraph',
                elapsed,
                phaseProgress: p,
                emergence: 0,
                jawOpen: 0,
                slamPulse: 0,
                shake: 0.15 + p * 0.35,
            };
        }
        if (elapsed < tSurgeEnd) {
            const p = (elapsed - tTeleEnd) / t.surgeMs;
            // Heavy accelerating breach with ponderous inertia (smooth easeInOut + weighted crest)
            const inv = 1 - p;
            const easeOut = 1 - Math.pow(inv, 2.35);
            const easeIn = p * p * (3 - 2 * p);
            const emergence = easeIn * 0.42 + easeOut * 0.58;
            return {
                phase: 'surge',
                elapsed,
                phaseProgress: p,
                emergence,
                jawOpen: Math.min(1, 0.16 + p * 0.86),
                slamPulse: 0,
                shake: 0.35 + p * 0.55,
            };
        }
        if (elapsed < tSlamEnd) {
            const p = (elapsed - tSurgeEnd) / t.slamMs;
            const slamPulse = Math.max(0, 1 - p * 1.18);
            return {
                phase: 'slam',
                elapsed,
                phaseProgress: p,
                emergence: 1.0 - Math.sin(p * Math.PI) * 0.045,
                jawOpen: 1.0 - p * 0.08,
                slamPulse,
                shake: Math.max(0.28, 1.0 * (1 - p * 0.85)),
            };
        }
        if (elapsed < tLingerEnd) {
            const p = (elapsed - tSlamEnd) / t.lingerMs;
            return {
                phase: 'linger',
                elapsed,
                phaseProgress: p,
                emergence: 0.96 - p * 0.07,
                jawOpen: 0.78 + Math.sin(p * Math.PI * 2.2) * 0.15,
                slamPulse: 0,
                shake: 0.24 * (1 - p),
            };
        }
        if (elapsed < tRetreatEnd) {
            const p = (elapsed - tLingerEnd) / t.retreatMs;
            // Heavy grinding drag back beneath the silt
            const ease = p * p * (1.25 - 0.25 * p);
            return {
                phase: 'retreat',
                elapsed,
                phaseProgress: p,
                emergence: Math.max(0, 0.89 * (1 - Math.min(1, ease))),
                jawOpen: Math.max(0.05, 0.62 * (1 - p)),
                slamPulse: 0,
                shake: 0.28 * (1 - p),
            };
        }
        return { phase: 'done', elapsed, phaseProgress: 1, emergence: 0, jawOpen: 0, slamPulse: 0, shake: 0 };
    }

    function computeWormSegmentChain(worm, nowMs) {
        const state = computeWormState(worm, nowMs);
        if (state.emergence <= 0.01) {
            return { state, segments: [], head: null };
        }
        const count = DUNE_WORM_SPEC.segments;
        const cosA = Math.cos(worm.angle);
        const sinA = Math.sin(worm.angle);
        const perpX = -sinA;
        const perpY = cosA;
        const currentLen = worm.maxLength * state.emergence;
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        // Slow, weighty muscular undulation instead of fast whipping
        const wrigglePhase = now * 0.0034 + (worm.seed || 0);
        const slamArch = state.phase === 'slam' ? Math.sin(state.phaseProgress * Math.PI) * 18 : 0;

        const segments = [];
        for (let i = 0; i < count; i++) {
            const u = i / (count - 1); // 0 = emerging pit base, 1 = gaping head maw
            const distAlong = currentLen * u;
            // Ponderous sinuous heave as the massive front half drags outward
            const lateralWave =
                Math.sin(wrigglePhase - u * 2.4) * (5 + u * 8.5) * state.emergence +
                Math.sin(u * Math.PI) * (state.phase === 'surge' ? 10 : 4);
            const sx = worm.pitX + cosA * distAlong + perpX * lateralWave;
            const sy = worm.pitY + sinA * distAlong + perpY * lateralWave - slamArch * u * 0.42;
            // Heavy muscular swell along anterior hull
            const taper = 0.76 + Math.sin(u * Math.PI * 0.74) * 0.34;
            const segRadius = worm.radius * taper;
            segments.push({
                x: sx,
                y: sy,
                radius: segRadius,
                u,
                angle: worm.angle,
            });
        }

        // Compute tangent angle for each segment so overlapping armor plates align crisply
        for (let i = 0; i < segments.length; i++) {
            const prev = segments[Math.max(0, i - 1)];
            const next = segments[Math.min(segments.length - 1, i + 1)];
            segments[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
        }

        return {
            state,
            segments,
            head: segments[segments.length - 1],
        };
    }

    function createMiniWorm(originX, originY, targetX, targetY, id, rng, nowMs, spreadOpts) {
        const rand = typeof rng === 'function' ? rng : Math.random;
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const spec = DUNE_WORM_SPEC.miniWorm;
        const baseAngle =
            Number.isFinite(targetX) && Number.isFinite(targetY)
                ? Math.atan2(targetY - originY, targetX - originX)
                : rand() * Math.PI * 2;
        // Wide fanned burst so all 10-15 filaments emerge clearly separated instead of clumping
        let fanOffset;
        if (spreadOpts && Number.isFinite(spreadOpts.fanIndex) && Number.isFinite(spreadOpts.fanCount) && spreadOpts.fanCount > 1) {
            const frac = spreadOpts.fanIndex / (spreadOpts.fanCount - 1) - 0.5;
            fanOffset = frac * 2.55 + (rand() - 0.5) * 0.28;
        } else {
            fanOffset = (rand() - 0.5) * 2.55;
        }
        const launchAngle = baseAngle + fanOffset;
        const radialBurst = 10 + rand() * 24;
        const sx = originX + Math.cos(launchAngle) * radialBurst;
        const sy = originY + Math.sin(launchAngle) * radialBurst;
        const speed = spec.baseSpeed + (rand() - 0.5) * spec.speedVariance;
        return {
            id: id || `mw_${now}_${Math.floor(rand() * 100000)}`,
            type: spec.type,
            x: sx,
            y: sy,
            prevX: sx,
            prevY: sy,
            radius: spec.radius,
            hitsTaken: 0,
            hitsRequired: spec.hitsRequired,
            speed,
            speedX: Math.cos(launchAngle) * spec.spitLaunchSpeed,
            speedY: Math.sin(launchAngle) * spec.spitLaunchSpeed,
            angle: launchAngle,
            wigglePhase: rand() * Math.PI * 2,
            createdAt: now,
            expiresAt: now + spec.maxLifetimeMs,
            active: true,
            deadClass: false,
            slowZonesCount: 0,
        };
    }

    function stepMiniWorm(miniWorm, targetX, targetY, nowMs, neighbors) {
        if (!miniWorm) return { vx: 0, vy: 0, angle: 0 };
        const spec = DUNE_WORM_SPEC.miniWorm;
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const dx = targetX - miniWorm.x;
        const dy = targetY - miniWorm.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 0.001) {
            return { vx: 0, vy: 0, angle: miniWorm.angle || 0 };
        }
        const directAngle = Math.atan2(dy, dx);
        // Relentless frenetic sidewinding pursuit
        const wiggle = Math.sin(now * spec.wiggleFreq + (miniWorm.wigglePhase || 0)) * spec.wiggleAmp;
        const wiggleScale = dist < 70 ? Math.max(0.18, dist / 70) : 1;
        const steerAngle = directAngle + wiggle * wiggleScale;
        const slowFactor = Number(miniWorm.slowZonesCount || 0) > 0 ? spec.slowZoneFactor : 1;
        const speed = (Number.isFinite(miniWorm.speed) ? miniWorm.speed : spec.baseSpeed) * slowFactor;

        let vx = Math.cos(steerAngle) * speed;
        let vy = Math.sin(steerAngle) * speed;

        // Strong pairwise separation so swarms stay legible and never collapse into a ball
        if (Array.isArray(neighbors) && neighbors.length > 0) {
            const sepR = spec.separationRadius || 34;
            const sepR2 = sepR * sepR;
            let repX = 0;
            let repY = 0;
            for (let i = 0; i < neighbors.length; i++) {
                const other = neighbors[i];
                if (!other || other === miniWorm || other.type !== spec.type || other.deadClass) continue;
                const ox = miniWorm.x - other.x;
                const oy = miniWorm.y - other.y;
                const d2 = ox * ox + oy * oy;
                if (d2 >= sepR2) continue;
                if (d2 < 0.0001) {
                    const fallbackAng = (miniWorm.wigglePhase || 0) + i * 2.1;
                    repX += Math.cos(fallbackAng);
                    repY += Math.sin(fallbackAng);
                } else {
                    const d = Math.sqrt(d2);
                    const push = (sepR - d) / sepR;
                    repX += (ox / d) * push * push;
                    repY += (oy / d) * push * push;
                }
            }
            const repMag = Math.hypot(repX, repY);
            if (repMag > 0.001) {
                const maxPush = spec.separationStrength || 3.1;
                const scale = Math.min(maxPush, repMag * maxPush) / repMag;
                vx += repX * scale;
                vy += repY * scale;
                const combinedMag = Math.hypot(vx, vy);
                const maxAllowed = speed * 1.18;
                if (combinedMag > maxAllowed) {
                    vx = (vx / combinedMag) * maxAllowed;
                    vy = (vy / combinedMag) * maxAllowed;
                }
            }
        }

        const finalAngle = Math.atan2(vy, vx);
        miniWorm.angle = finalAngle;
        return { vx, vy, angle: finalAngle };
    }

    return {
        DUNE_WORM_SPEC,
        TOTAL_CYCLE_MS,
        isDuneWormUnlocked,
        computeDuneWormDamage,
        computeSlowZoneOverlaps,
        pickWormSpawnOverlap,
        computeWormRadiusForOverlap,
        createDuneWorm,
        computeWormState,
        computeWormSegmentChain,
        createMiniWorm,
        stepMiniWorm,
    };
});
