// baseDefenseLogic.js
// Pure logic, progression rules, mount geometry, targeting, and cooldown specs
// for Triangul0's autonomous armed home base turrets (3 edge-midpoint mounts between red beacons).

(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.BASE_DEFENSE_LOGIC = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const BASE_HALF_WIDTH = 8;
    const BASE_HEIGHT = 16;
    const BASE_EXTRA_PERIPHERY_PX = 1;
    const TURRET_OUTWARD_OFFSET_PX = 1.15;
    const TURRET_BARREL_TIP_PX = 4.2;

    const TURRET_WEAPON_SPECS = Object.freeze({
        0: Object.freeze({
            id: 0,
            key: 'contact',
            name: 'CONTACT',
            label: 'Contacto',
            range: 78,
            damage: 2,
            cooldownMs: 720,
            muzzleColor: '#7af7e4',
            accentHex: '#2dd4bf',
            coneAngle: 45 * (Math.PI / 180),
            projectileCount: 1,
            speed: 0,
            maxDistance: 78,
            spreadAngle: 0,
            areaDamage: 0,
            explosionRadius: 0,
            penetrating: false,
            penetrationLoss: 0,
        }),
        1: Object.freeze({
            id: 1,
            key: 'rifle',
            name: 'RIFLE',
            label: 'Rifle',
            range: 250,
            damage: 1,
            cooldownMs: 920,
            muzzleColor: '#ffdd66',
            accentHex: '#cbd5e1',
            projectileCount: 1,
            speed: 24,
            maxDistance: 300,
            spreadAngle: 0,
            areaDamage: 0,
            explosionRadius: 0,
            penetrating: false,
            penetrationLoss: 0,
        }),
        2: Object.freeze({
            id: 2,
            key: 'shotgun',
            name: 'ESCOPETA',
            label: 'Escopeta',
            range: 155,
            damage: 1,
            cooldownMs: 1800,
            muzzleColor: '#ffcc44',
            accentHex: '#f59e0b',
            projectileCount: 8,
            speed: 18,
            maxDistance: 175,
            spreadAngle: 35 * (Math.PI / 180),
            areaDamage: 0,
            explosionRadius: 0,
            penetrating: false,
            penetrationLoss: 0,
        }),
        3: Object.freeze({
            id: 3,
            key: 'machinegun',
            name: 'AMETRALLADORA',
            label: 'Ametralladora',
            range: 245,
            damage: 1,
            cooldownMs: 330,
            muzzleColor: '#ff5533',
            accentHex: '#ef4444',
            projectileCount: 1,
            speed: 22,
            maxDistance: 295,
            spreadAngle: 4 * (Math.PI / 180),
            areaDamage: 0,
            explosionRadius: 0,
            penetrating: false,
            penetrationLoss: 0,
        }),
        4: Object.freeze({
            id: 4,
            key: 'sniper',
            name: 'SNIPER',
            label: 'Sniper',
            range: 420,
            damage: 28,
            cooldownMs: 3800,
            muzzleColor: '#34ff77',
            accentHex: '#22c55e',
            projectileCount: 1,
            speed: 50,
            maxDistance: 560,
            spreadAngle: 0,
            areaDamage: 0,
            explosionRadius: 0,
            penetrating: true,
            penetrationLoss: 7,
        }),
        5: Object.freeze({
            id: 5,
            key: 'bazooka',
            name: 'BAZOOKA',
            label: 'Bazooka',
            range: 235,
            damage: 37,
            cooldownMs: 4400,
            muzzleColor: '#ff55dd',
            accentHex: '#d946ef',
            projectileCount: 1,
            speed: 16,
            maxDistance: 265,
            spreadAngle: 0,
            areaDamage: 11,
            explosionRadius: 60,
            penetrating: false,
            penetrationLoss: 0,
        }),
        6: Object.freeze({
            id: 6,
            key: 'minigun',
            name: 'MINIGUN',
            label: 'Minigun',
            range: 300,
            damage: 8,
            cooldownMs: 170,
            muzzleColor: '#66eeff',
            accentHex: '#e879f9',
            projectileCount: 1,
            speed: 30,
            maxDistance: 380,
            spreadAngle: 10 * (Math.PI / 180),
            areaDamage: 0,
            explosionRadius: 0,
            penetrating: false,
            penetrationLoss: 0,
        }),
    });

    const BASE_DEFENSE_SPEC = Object.freeze({
        turretSlotsPerBase: 3,
        outwardOffsetPx: TURRET_OUTWARD_OFFSET_PX,
        barrelTipPx: TURRET_BARREL_TIP_PX,
        turnSpeedRadPerSec: 6.8,
        recoilDecayPerSec: 4.5,
        flashDecayPerSec: 8.5,
        weapons: TURRET_WEAPON_SPECS,
    });

    const BASE_SHOCKWAVE_SPEC = Object.freeze({
        radius: 300,
        durationMs: 1150,
        lethalDamage: 9999,
        maxObstaclesPerTick: 5,
        maxEnemiesPerTick: 3,
    });

    const BASE_ENERGY_SHIELD_SPEC = Object.freeze({
        radius: 200,
        durationMs: 20000,
        warnMs: 3500,
    });

    function normalizeDefenseLevel(rawLevel) {
        const n = Math.floor(Number(rawLevel));
        if (!Number.isFinite(n) || n <= 0) return 0;
        return Math.min(999, n);
    }

    /**
     * Exact weapon progression requested by the player:
     * L=0 -> [] (unarmed starter base)
     * L=1 -> [0] (Contact)
     * L=2 -> [1] (Rifle)
     * L=3 -> [2] (Escopeta)
     * L=4 -> [3] (Ametralladora)
     * L=5 -> [4] (Sniper)
     * L=6 -> [5] (Bazooka)
     * L=7 -> [6] (Minigun)
     * L=8 -> [6, 0] (Minigun + Contact)
     * L=9 -> [6, 1] (Minigun + Rifle)
     * L=14 -> [6, 6]
     * L=15 -> [6, 6, 0]
     */
    function getBaseDefenseWeapons(defenseLevel) {
        const level = normalizeDefenseLevel(defenseLevel);
        if (level <= 0) return [];
        const fullMiniguns = Math.floor((level - 1) / 7);
        const remainderWeapon = (level - 1) % 7;
        const weapons = [];
        for (let i = 0; i < fullMiniguns; i++) {
            weapons.push(6);
        }
        weapons.push(remainderWeapon);
        return weapons;
    }

    function getPrimaryTurretWeaponId(defenseLevel) {
        const list = getBaseDefenseWeapons(defenseLevel);
        return list.length > 0 ? list[0] : -1;
    }

    function getSecondaryTurretWeaponIds(defenseLevel) {
        const list = getBaseDefenseWeapons(defenseLevel);
        return list.length > 1 ? list.slice(1) : [];
    }

    function getDefenseTierLabel(defenseLevel) {
        const weapons = getBaseDefenseWeapons(defenseLevel);
        if (weapons.length === 0) return 'Sin defensas';
        const counts = new Map();
        for (let i = 0; i < weapons.length; i++) {
            const id = weapons[i];
            counts.set(id, (counts.get(id) || 0) + 1);
        }
        const parts = [];
        counts.forEach((count, id) => {
            const spec = TURRET_WEAPON_SPECS[id];
            const label = spec ? spec.label : `Arma ${id}`;
            parts.push(count > 1 ? `${count}× ${label}` : label);
        });
        return `N${normalizeDefenseLevel(defenseLevel)} · ${parts.join(' + ')}`;
    }

    function getBaseVertices(cx, cy, extraPx = BASE_EXTRA_PERIPHERY_PX) {
        const hw = BASE_HALF_WIDTH;
        const hh = BASE_HEIGHT * 0.5;
        const pad = Number.isFinite(extraPx) ? extraPx : BASE_EXTRA_PERIPHERY_PX;
        return {
            top: { x: cx, y: cy - hh - pad * 1.2 },
            right: { x: cx + hw + pad, y: cy + hh + pad },
            left: { x: cx - hw - pad, y: cy + hh + pad },
        };
    }

    /**
     * Returns the 3 turret mount coordinates situated at the midpoint BETWEEN each pair
     * of red vertex beacons, nudged outward along each edge's normal so beacons stay
     * untouched and the central docking zone (r=9) remains clear.
     */
    function getTurretMountPositions(cx, cy, extraPx = BASE_EXTRA_PERIPHERY_PX, outwardOffset = TURRET_OUTWARD_OFFSET_PX) {
        const v = getBaseVertices(cx, cy, extraPx);
        const edges = [
            [v.top, v.right],
            [v.right, v.left],
            [v.left, v.top],
        ];
        const offset = Number.isFinite(outwardOffset) ? outwardOffset : TURRET_OUTWARD_OFFSET_PX;
        const mounts = [];

        for (let i = 0; i < edges.length; i++) {
            const a = edges[i][0];
            const b = edges[i][1];
            const mx = (a.x + b.x) * 0.5;
            const my = (a.y + b.y) * 0.5;
            let dx = mx - cx;
            let dy = my - cy;
            const len = Math.hypot(dx, dy) || 1;
            const nx = dx / len;
            const ny = dy / len;
            const x = mx + nx * offset;
            const y = my + ny * offset;
            mounts.push({
                slotIndex: i,
                x,
                y,
                restAngle: Math.atan2(ny, nx),
                normalX: nx,
                normalY: ny,
            });
        }

        return mounts;
    }

    function normalizeAngleDiff(targetAngle, currentAngle) {
        let diff = (targetAngle - currentAngle) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return diff;
    }

    function stepTurretAngle(currentAngle, targetAngle, maxStepRad) {
        const cur = Number.isFinite(currentAngle) ? currentAngle : 0;
        const tgt = Number.isFinite(targetAngle) ? targetAngle : cur;
        const step = Number.isFinite(maxStepRad) && maxStepRad > 0 ? maxStepRad : Math.PI * 2;
        const diff = normalizeAngleDiff(tgt, cur);
        if (Math.abs(diff) <= step) return tgt;
        return cur + Math.sign(diff) * step;
    }

    function getEnemyTargetRadius(enemy) {
        if (!enemy) return 10;
        if (enemy.type === 'orange') return 10;
        if (enemy.type === 'fuchsia') return 20;
        if (enemy.type === 'green') return 80;
        if (enemy.type === 'blue') return Number.isFinite(enemy.coreRadius) ? enemy.coreRadius : 24;
        if (enemy.type === 'violet') return Number.isFinite(enemy.coreRadius) ? enemy.coreRadius : 40;
        if (enemy.type === 'mini-worm') return Number.isFinite(enemy.radius) ? enemy.radius : 2.5;
        return Number.isFinite(enemy.radius) ? enemy.radius : 10;
    }

    /**
     * Picks the closest valid threat (regular beasts, blue/violet beasts, mini-worms,
     * and emerged giant Dune sandworm segments) within maxRange of the turret mount.
     */
    function selectBestTarget(mountX, mountY, maxRange, enemies, wormChainEntries) {
        if (!Number.isFinite(mountX) || !Number.isFinite(mountY)) return null;
        const range = Number.isFinite(maxRange) && maxRange > 0 ? maxRange : 0;
        if (range <= 0) return null;

        let best = null;
        let bestEdgeDist = Infinity;

        if (Array.isArray(enemies)) {
            for (let i = 0; i < enemies.length; i++) {
                const e = enemies[i];
                if (!e || e.deadClass || e.active === false) continue;
                if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
                const r = getEnemyTargetRadius(e);
                const centerDist = Math.hypot(e.x - mountX, e.y - mountY);
                const edgeDist = Math.max(0, centerDist - r);
                if (edgeDist > range) continue;
                if (edgeDist < bestEdgeDist) {
                    bestEdgeDist = edgeDist;
                    best = {
                        kind: 'enemy',
                        ref: e,
                        x: e.x,
                        y: e.y,
                        dist: centerDist,
                        edgeDist,
                        radius: r,
                        angle: Math.atan2(e.y - mountY, e.x - mountX),
                        segmentIndex: -1,
                    };
                }
            }
        }

        if (Array.isArray(wormChainEntries)) {
            for (let w = 0; w < wormChainEntries.length; w++) {
                const entry = wormChainEntries[w];
                if (!entry || !entry.worm || entry.worm.forcedRetreatAt) continue;
                if (!entry.state || entry.state.emergence < 0.25) continue;
                const segs = entry.segments;
                if (!Array.isArray(segs) || segs.length === 0) continue;
                for (let s = segs.length - 1; s >= 0; s -= 2) {
                    const seg = segs[s];
                    if (!seg || !Number.isFinite(seg.x) || !Number.isFinite(seg.y)) continue;
                    const r = Number.isFinite(seg.radius) ? seg.radius : 28;
                    const centerDist = Math.hypot(seg.x - mountX, seg.y - mountY);
                    const edgeDist = Math.max(0, centerDist - r);
                    if (edgeDist > range) continue;
                    if (edgeDist < bestEdgeDist) {
                        bestEdgeDist = edgeDist;
                        best = {
                            kind: 'worm',
                            ref: entry.worm,
                            x: seg.x,
                            y: seg.y,
                            dist: centerDist,
                            edgeDist,
                            radius: r,
                            angle: Math.atan2(seg.y - mountY, seg.x - mountX),
                            segmentIndex: s,
                        };
                    }
                }
            }
        }

        return best;
    }

    function ensureBaseTurretState(base) {
        if (!base) return null;
        const mounts = getTurretMountPositions(base.x || 0, base.y || 0);
        if (!Array.isArray(base._turrets) || base._turrets.length !== mounts.length) {
            base._turrets = mounts.map((m, idx) => ({
                slotIndex: idx,
                angle: m.restAngle,
                recoil: 0,
                flash: 0,
                lastWeaponFired: -1,
                nextFireAt: [],
                targetX: null,
                targetY: null,
                spinPhase: idx * 1.1,
            }));
        }
        return base._turrets;
    }

    function getMaxWeaponRange(defenseLevel) {
        const weapons = getBaseDefenseWeapons(defenseLevel);
        let maxR = 0;
        for (let i = 0; i < weapons.length; i++) {
            const spec = TURRET_WEAPON_SPECS[weapons[i]];
            if (spec && spec.range > maxR) maxR = spec.range;
        }
        return maxR;
    }

    function isAimAligned(currentAngle, targetAngle, toleranceRad = 0.38) {
        return Math.abs(normalizeAngleDiff(targetAngle, currentAngle)) <= toleranceRad;
    }

    /**
     * Deployment shockwave spares ONLY solid black blocks (isBlack) and blue slow zones (isSlow).
     * Every destructible obstacle/brick wall inside the 300 px radius is cleared.
     */
    function shouldShockwaveDestroyObstacle(obs) {
        if (!obs) return false;
        if (obs.isBlack || obs.isSlow) return false;
        return Boolean(obs.isDestructible || obs.isBrickWall || obs.isBrick);
    }

    function isPointInShockwave(px, py, cx, cy, radius = BASE_SHOCKWAVE_SPEC.radius, entityRadius = 0) {
        if (![px, py, cx, cy].every(Number.isFinite)) return false;
        const r = Number.isFinite(radius) && radius > 0 ? radius : BASE_SHOCKWAVE_SPEC.radius;
        const er = Number.isFinite(entityRadius) && entityRadius > 0 ? entityRadius : 0;
        const total = r + er;
        const dx = px - cx;
        const dy = py - cy;
        return dx * dx + dy * dy <= total * total;
    }

    function isRectInShockwave(obs, cx, cy, radius = BASE_SHOCKWAVE_SPEC.radius) {
        if (!obs || !Number.isFinite(cx) || !Number.isFinite(cy)) return false;
        const r = Number.isFinite(radius) && radius > 0 ? radius : BASE_SHOCKWAVE_SPEC.radius;
        const left = Number.isFinite(obs.left) ? obs.left : (obs.x - (obs.width || 0) * 0.5);
        const right = Number.isFinite(obs.right) ? obs.right : (obs.x + (obs.width || 0) * 0.5);
        const top = Number.isFinite(obs.top) ? obs.top : (obs.y - (obs.height || 0) * 0.5);
        const bottom = Number.isFinite(obs.bottom) ? obs.bottom : (obs.y + (obs.height || 0) * 0.5);
        if (![left, right, top, bottom].every(Number.isFinite)) return false;
        const closestX = Math.max(left, Math.min(cx, right));
        const closestY = Math.max(top, Math.min(cy, bottom));
        const dx = closestX - cx;
        const dy = closestY - cy;
        return dx * dx + dy * dy <= r * r;
    }

    function createBaseShockwaveState(x, y, radius = BASE_SHOCKWAVE_SPEC.radius, nowMs = Date.now()) {
        return {
            x: Number.isFinite(x) ? x : 900,
            y: Number.isFinite(y) ? y : 900,
            radius: Number.isFinite(radius) && radius > 0 ? radius : BASE_SHOCKWAVE_SPEC.radius,
            startedAt: Number.isFinite(nowMs) ? nowMs : Date.now(),
            elapsedMs: 0,
            currentRadius: 0,
            durationMs: BASE_SHOCKWAVE_SPEC.durationMs,
            seed: Math.random() * 1000,
            pendingObstacles: null,
            pendingEnemies: null,
            pendingAcidSpitsCleared: false,
            fromRemote: false,
        };
    }

    function getShockwaveProgress(sw) {
        if (!sw) return { p: 1, ease: 1, curR: 0 };
        const durationMs = Number.isFinite(sw.durationMs) && sw.durationMs > 0 ? sw.durationMs : BASE_SHOCKWAVE_SPEC.durationMs;
        const maxR = Number.isFinite(sw.radius) && sw.radius > 0 ? sw.radius : BASE_SHOCKWAVE_SPEC.radius;
        const elapsedMs = Number.isFinite(sw.elapsedMs) ? Math.max(0, sw.elapsedMs) : 0;
        const p = Math.min(1, elapsedMs / durationMs);
        const ease = 1 - Math.pow(1 - p, 2.2);
        return { p, ease, curR: Math.max(0, maxR * ease) };
    }

    function createBaseEnergyShieldState(
        x,
        y,
        radius = BASE_ENERGY_SHIELD_SPEC.radius,
        durationMs = BASE_ENERGY_SHIELD_SPEC.durationMs
    ) {
        return {
            x: Number.isFinite(x) ? x : 900,
            y: Number.isFinite(y) ? y : 900,
            radius: Number.isFinite(radius) && radius > 0 ? radius : BASE_ENERGY_SHIELD_SPEC.radius,
            elapsedMs: 0,
            durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : BASE_ENERGY_SHIELD_SPEC.durationMs,
            seed: Math.random() * 1000,
            ripples: [],
        };
    }

    function isPointInsideEnergyShield(px, py, shield, entityRadius = 0) {
        if (!shield || !Number.isFinite(px) || !Number.isFinite(py)) return false;
        const r = (Number.isFinite(shield.radius) && shield.radius > 0 ? shield.radius : BASE_ENERGY_SHIELD_SPEC.radius)
            + (Number.isFinite(entityRadius) && entityRadius > 0 ? entityRadius : 0);
        const dx = px - shield.x;
        const dy = py - shield.y;
        return dx * dx + dy * dy < r * r;
    }

    function isPointProtectedByAnyShield(px, py, shields, entityRadius = 0) {
        if (!Array.isArray(shields) || shields.length === 0) return false;
        for (let i = 0; i < shields.length; i++) {
            const s = shields[i];
            if (!s || (Number.isFinite(s.elapsedMs) && Number.isFinite(s.durationMs) && s.elapsedMs >= s.durationMs)) continue;
            if (isPointInsideEnergyShield(px, py, s, entityRadius)) return true;
        }
        return false;
    }

    function pushPointOutsideEnergyShield(px, py, shield, entityRadius = 0) {
        if (!shield || !Number.isFinite(px) || !Number.isFinite(py)) {
            return { pushed: false, x: px, y: py, nx: 1, ny: 0 };
        }
        const safeR = (Number.isFinite(shield.radius) && shield.radius > 0 ? shield.radius : BASE_ENERGY_SHIELD_SPEC.radius)
            + (Number.isFinite(entityRadius) && entityRadius > 0 ? entityRadius : 0)
            + 1.5;
        let dx = px - shield.x;
        let dy = py - shield.y;
        const distSq = dx * dx + dy * dy;
        if (distSq >= safeR * safeR) {
            return { pushed: false, x: px, y: py, nx: 1, ny: 0 };
        }
        const dist = Math.sqrt(distSq);
        let nx = 1;
        let ny = 0;
        if (dist > 0.001) {
            nx = dx / dist;
            ny = dy / dist;
        } else {
            const fallbackAng = Math.random() * Math.PI * 2;
            nx = Math.cos(fallbackAng);
            ny = Math.sin(fallbackAng);
        }
        return {
            pushed: true,
            x: shield.x + nx * safeR,
            y: shield.y + ny * safeR,
            nx,
            ny,
        };
    }

    return {
        BASE_DEFENSE_SPEC,
        BASE_SHOCKWAVE_SPEC,
        BASE_ENERGY_SHIELD_SPEC,
        TURRET_WEAPON_SPECS,
        normalizeDefenseLevel,
        getBaseDefenseWeapons,
        getPrimaryTurretWeaponId,
        getSecondaryTurretWeaponIds,
        getDefenseTierLabel,
        getTurretMountPositions,
        normalizeAngleDiff,
        stepTurretAngle,
        getEnemyTargetRadius,
        selectBestTarget,
        ensureBaseTurretState,
        getMaxWeaponRange,
        isAimAligned,
        shouldShockwaveDestroyObstacle,
        isPointInShockwave,
        isRectInShockwave,
        createBaseShockwaveState,
        getShockwaveProgress,
        createBaseEnergyShieldState,
        isPointInsideEnergyShield,
        isPointProtectedByAnyShield,
        pushPointOutsideEnergyShield,
    };
});
