(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.HOME_BASE_LOGIC = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function () {
    const BEACON_RAD_PER_MS = 0.0065;
    // 1 energy unit per slow beacon blink (~1.0345 units/sec, matching idle beacon speed)
    const BEACON_PULSE_HZ = (BEACON_RAD_PER_MS * 1000) / (2 * Math.PI);

    const HOME_BASE_SPEC = Object.freeze({
        halfWidth: 8,            // Exact twin of #player (border-left: 8px, border-right: 8px)
        height: 16,              // Exact twin of #player (border-bottom: 16px)
        extraPeripheryPx: 1,     // 1px extra outer white periphery around the twin triangle
        triggerRadius: 9,        // Tight precision zone matching the twin triangle + 1px periphery
        beaconIdleRadPerMs: BEACON_RAD_PER_MS,
        beaconRechargeRadPerMs: BEACON_RAD_PER_MS,
        beaconPulseHz: BEACON_PULSE_HZ,
        rechargeRatePerSec: BEACON_PULSE_HZ,
        beaconRadius: 1.9,       // Red beacon core radius at each vertex
        rechargeAudioVolume: 1.15,
    });

    function getHomeBaseVertices(cx, cy, extraPx = HOME_BASE_SPEC.extraPeripheryPx) {
        const hw = HOME_BASE_SPEC.halfWidth;
        const hh = HOME_BASE_SPEC.height * 0.5;
        const pad = Number.isFinite(extraPx) ? extraPx : HOME_BASE_SPEC.extraPeripheryPx;
        return {
            top: { x: cx, y: cy - hh - pad * 1.2 },
            right: { x: cx + hw + pad, y: cy + hh + pad },
            left: { x: cx - hw - pad, y: cy + hh + pad },
        };
    }

    function isPlayerOnHomeBase(playerX, playerY, homeBase) {
        if (!homeBase || !Number.isFinite(homeBase.x) || !Number.isFinite(homeBase.y)) return false;
        if (!Number.isFinite(playerX) || !Number.isFinite(playerY)) return false;
        const r = Number.isFinite(homeBase.radius) && homeBase.radius > 0
            ? homeBase.radius
            : HOME_BASE_SPEC.triggerRadius;
        const dx = playerX - homeBase.x;
        const dy = playerY - homeBase.y;
        return dx * dx + dy * dy <= r * r;
    }

    function stepHomeBaseRecharge(playerX, playerY, playerLives, maxLives, homeBase, deltaTime) {
        const total = Number.isFinite(maxLives) && maxLives > 0 ? maxLives : 99;
        const currentLives = Number.isFinite(playerLives) ? playerLives : total;
        if (!homeBase || currentLives <= 0) {
            return {
                lives: currentLives,
                rechargedAmount: 0,
                recharging: false,
                onBase: false,
                full: currentLives >= total,
            };
        }

        const onBase = isPlayerOnHomeBase(playerX, playerY, homeBase);
        if (!onBase || currentLives >= total) {
            return {
                lives: Math.min(total, currentLives),
                rechargedAmount: 0,
                recharging: false,
                onBase,
                full: currentLives >= total,
            };
        }

        const dt = Number.isFinite(deltaTime) && deltaTime > 0 ? Math.min(0.25, deltaTime) : 0;
        const rate = Number.isFinite(homeBase.rechargeRate) && homeBase.rechargeRate > 0
            ? homeBase.rechargeRate
            : HOME_BASE_SPEC.rechargeRatePerSec;
        const nextLives = Math.min(total, currentLives + rate * dt);
        return {
            lives: nextLives,
            rechargedAmount: nextLives - currentLives,
            recharging: nextLives > currentLives,
            onBase: true,
            full: nextLives >= total,
        };
    }

    function isPointClearOfSolidObstacles(px, py, obstacles, clearance = 12) {
        if (!Array.isArray(obstacles) || obstacles.length === 0) return true;
        for (let i = 0; i < obstacles.length; i++) {
            const o = obstacles[i];
            if (!o || (!o.isBlack && !o.isBrick && !o.isDestructible)) continue;
            if (
                px + clearance >= o.left &&
                px - clearance <= o.right &&
                py + clearance >= o.top &&
                py - clearance <= o.bottom
            ) {
                return false;
            }
        }
        return true;
    }

    function ensureSafeHomeBaseInRegion11(base, obstacles, regionWidth = 600, regionHeight = 600) {
        const minX = regionWidth;
        const maxX = regionWidth * 2;
        const minY = regionHeight;
        const maxY = regionHeight * 2;
        const centerX = regionWidth * 1.5;
        const centerY = regionHeight * 1.5;

        const targetX = base && Number.isFinite(base.x) ? Number(base.x) : centerX;
        const targetY = base && Number.isFinite(base.y) ? Number(base.y) : centerY;
        const in11 =
            targetX >= minX + 24 &&
            targetX <= maxX - 24 &&
            targetY >= minY + 24 &&
            targetY <= maxY - 24;

        if (in11 && isPointClearOfSolidObstacles(targetX, targetY, obstacles)) {
            return { x: targetX, y: targetY };
        }
        if (isPointClearOfSolidObstacles(centerX, centerY, obstacles)) {
            return { x: centerX, y: centerY };
        }

        for (let radius = 16; radius <= 256; radius += 16) {
            const steps = 16;
            for (let s = 0; s < steps; s++) {
                const ang = (s / steps) * Math.PI * 2;
                const cx = Math.min(maxX - 40, Math.max(minX + 40, centerX + Math.cos(ang) * radius));
                const cy = Math.min(maxY - 40, Math.max(minY + 40, centerY + Math.sin(ang) * radius));
                if (isPointClearOfSolidObstacles(cx, cy, obstacles)) {
                    return { x: Math.round(cx * 100) / 100, y: Math.round(cy * 100) / 100 };
                }
            }
        }

        return { x: centerX, y: centerY };
    }

    function buildHomeBasePlatformCanvas() {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
            return null;
        }
        const size = 96; // 4x supersampled over 24x24 world space
        const c = document.createElement('canvas');
        if (!c || typeof c.getContext !== 'function') return null;
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (!ctx) return null;

        const scale = 4;
        const cx = size * 0.5;
        const cy = size * 0.5;
        const hw = HOME_BASE_SPEC.halfWidth * scale;
        const hh = HOME_BASE_SPEC.height * 0.5 * scale;

        const topX = cx;
        const topY = cy - hh;
        const rightX = cx + hw;
        const rightY = cy + hh;
        const leftX = cx - hw;
        const leftY = cy + hh;
        const centroidY = cy + hh * 0.34;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.lineTo(rightX, rightY);
        ctx.lineTo(leftX, leftY);
        ctx.closePath();
        if (typeof ctx.clip === 'function') {
            ctx.clip();
        }

        // Base blanco-titanio con sombreado metálico sutil de arriba hacia abajo
        if (typeof ctx.createLinearGradient === 'function') {
            const grad = ctx.createLinearGradient(cx, topY, cx, rightY);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.55, '#eef3fa');
            grad.addColorStop(1, '#c5d1e2');
            ctx.fillStyle = grad;
        } else {
            ctx.fillStyle = '#eef3fa';
        }
        ctx.fillRect(0, 0, size, size);

        // Grano micro-cepillado horizontal discreto sobre el blanco cerámico
        for (let py = Math.floor(topY); py <= Math.ceil(rightY); py += 2) {
            const alpha = ((py * 17) % 5) * 0.008 + 0.015;
            ctx.fillStyle = py % 4 === 0 ? `rgba(255,255,255,${alpha.toFixed(3)})` : `rgba(80,96,120,${alpha.toFixed(3)})`;
            ctx.fillRect(leftX, py, hw * 2, 1);
        }

        // Conductos de potencia radiales hacia los 3 vértices (conectan núcleo con balizas sin alterarlas)
        const endpoints = [
            { x: topX, y: topY + 6 },
            { x: rightX - 6, y: rightY - 4 },
            { x: leftX + 6, y: leftY - 4 },
        ];
        for (let i = 0; i < endpoints.length; i++) {
            const ep = endpoints[i];
            ctx.strokeStyle = 'rgba(72, 86, 108, 0.52)';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(cx, centroidY);
            ctx.lineTo(ep.x, ep.y);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(cx, centroidY - 0.8);
            ctx.lineTo(ep.x, ep.y - 0.8);
            ctx.stroke();
        }

        // Bahía triangular interior rebajada con bisel mecanizado
        const bayScale = 0.56;
        const bxTopX = cx + (topX - cx) * bayScale;
        const bxTopY = centroidY + (topY - centroidY) * bayScale;
        const bxRightX = cx + (rightX - cx) * bayScale;
        const bxRightY = centroidY + (rightY - centroidY) * bayScale;
        const bxLeftX = cx + (leftX - cx) * bayScale;
        const bxLeftY = centroidY + (leftY - centroidY) * bayScale;

        ctx.beginPath();
        ctx.moveTo(bxTopX, bxTopY);
        ctx.lineTo(bxRightX, bxRightY);
        ctx.lineTo(bxLeftX, bxLeftY);
        ctx.closePath();

        if (typeof ctx.createLinearGradient === 'function') {
            const bayGrad = ctx.createLinearGradient(cx, bxTopY, cx, bxRightY);
            bayGrad.addColorStop(0, '#c8d4e5');
            bayGrad.addColorStop(1, '#e4ecf7');
            ctx.fillStyle = bayGrad;
        } else {
            ctx.fillStyle = '#d3deed';
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(66, 80, 102, 0.58)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Anillo central receptor de acoplamiento
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(cx, centroidY, 8.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, centroidY, 7.6, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(cx, centroidY, 4.4, 0, Math.PI * 2);
        ctx.fill();

        // Borde interior sombreado inferior y filo luminoso superior
        ctx.strokeStyle = 'rgba(55, 68, 88, 0.45)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(leftX, rightY - 1);
        ctx.lineTo(rightX, rightY - 1);
        ctx.stroke();

        ctx.restore();
        return c;
    }

    function getAllHomeBases(primaryBase, extraBases) {
        const list = [];
        const addIfUnique = (b) => {
            if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return;
            for (let i = 0; i < list.length; i++) {
                if (list[i] === b) return;
                const dx = list[i].x - b.x;
                const dy = list[i].y - b.y;
                if (dx * dx + dy * dy < 1) return;
            }
            list.push(b);
        };
        addIfUnique(primaryBase);
        if (Array.isArray(extraBases)) {
            for (let i = 0; i < extraBases.length; i++) {
                addIfUnique(extraBases[i]);
            }
        }
        return list;
    }

    function stepMultiHomeBaseRecharge(playerX, playerY, playerLives, maxLives, bases, deltaTime) {
        const list = Array.isArray(bases) ? bases : [];
        const total = Number.isFinite(maxLives) && maxLives > 0 ? maxLives : 99;
        const currentLives = Number.isFinite(playerLives) ? playerLives : total;
        let activeBase = null;
        let activeIndex = -1;
        for (let i = 0; i < list.length; i++) {
            if (isPlayerOnHomeBase(playerX, playerY, list[i])) {
                activeBase = list[i];
                activeIndex = i;
                break;
            }
        }
        if (!activeBase) {
            return {
                lives: Math.min(total, currentLives),
                rechargedAmount: 0,
                recharging: false,
                onBase: false,
                full: currentLives >= total,
                activeBase: null,
                activeIndex: -1,
            };
        }
        const step = stepHomeBaseRecharge(playerX, playerY, currentLives, total, activeBase, deltaTime);
        return {
            ...step,
            activeBase,
            activeIndex,
        };
    }

    function createTransformedBaseRecord(x, y, existingBases = [], defenseLevel = 0) {
        const bx = Number.isFinite(x) ? Math.round(x * 100) / 100 : 900;
        const by = Number.isFinite(y) ? Math.round(y * 100) / 100 : 900;
        if (Array.isArray(existingBases)) {
            for (let i = 0; i < existingBases.length; i++) {
                const b = existingBases[i];
                if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
                const dx = b.x - bx;
                const dy = b.y - by;
                if (dx * dx + dy * dy < 144) {
                    return null;
                }
            }
        }
        const safeDefenseLevel = Number.isFinite(Number(defenseLevel))
            ? Math.max(0, Math.min(999, Math.floor(Number(defenseLevel))))
            : 0;
        return {
            x: bx,
            y: by,
            radius: HOME_BASE_SPEC.triggerRadius,
            recharging: false,
            soundActive: false,
            lastSparkAt: 0,
            isExoBase: true,
            defenseLevel: safeDefenseLevel,
            deployedAt: Date.now(),
        };
    }

    function getNearestHomeBase(playerX, playerY, bases) {
        if (!Array.isArray(bases) || bases.length === 0) return null;
        const px = Number.isFinite(playerX) ? playerX : 0;
        const py = Number.isFinite(playerY) ? playerY : 0;
        let nearest = null;
        let bestDistSq = Infinity;
        for (let i = 0; i < bases.length; i++) {
            const b = bases[i];
            if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
            const dx = b.x - px;
            const dy = b.y - py;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDistSq) {
                bestDistSq = distSq;
                nearest = b;
            }
        }
        return nearest;
    }

    return {
        HOME_BASE_SPEC,
        getHomeBaseVertices,
        isPlayerOnHomeBase,
        stepHomeBaseRecharge,
        stepMultiHomeBaseRecharge,
        getAllHomeBases,
        getNearestHomeBase,
        createTransformedBaseRecord,
        isPointClearOfSolidObstacles,
        ensureSafeHomeBaseInRegion11,
        buildHomeBasePlatformCanvas,
    };
});
