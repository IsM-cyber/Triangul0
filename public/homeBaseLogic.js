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

    return {
        HOME_BASE_SPEC,
        getHomeBaseVertices,
        isPlayerOnHomeBase,
        stepHomeBaseRecharge,
    };
});
