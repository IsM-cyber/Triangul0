import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const baseDefenseLogic = require('./baseDefenseLogic.js');

const {
    getBaseDefenseWeapons,
    getPrimaryTurretWeaponId,
    getSecondaryTurretWeaponIds,
    getDefenseTierLabel,
    getTurretMountPositions,
    stepTurretAngle,
    selectBestTarget,
    ensureBaseTurretState,
    getMaxWeaponRange,
    TURRET_WEAPON_SPECS,
} = baseDefenseLogic;

test('weapon progression follows 0..6 and stacks 6 + 0 starting at Black Turbo 8', () => {
    assert.deepEqual(getBaseDefenseWeapons(0), []);
    assert.deepEqual(getBaseDefenseWeapons(-3), []);
    assert.deepEqual(getBaseDefenseWeapons(1), [0]); // Contact
    assert.deepEqual(getBaseDefenseWeapons(2), [1]); // Rifle
    assert.deepEqual(getBaseDefenseWeapons(3), [2]); // Escopeta
    assert.deepEqual(getBaseDefenseWeapons(4), [3]); // Ametralladora
    assert.deepEqual(getBaseDefenseWeapons(5), [4]); // Sniper
    assert.deepEqual(getBaseDefenseWeapons(6), [5]); // Bazooka
    assert.deepEqual(getBaseDefenseWeapons(7), [6]); // Minigun
    assert.deepEqual(getBaseDefenseWeapons(8), [6, 0]); // Minigun + Contact
    assert.deepEqual(getBaseDefenseWeapons(9), [6, 1]); // Minigun + Rifle
    assert.deepEqual(getBaseDefenseWeapons(14), [6, 6]); // 2x Minigun
    assert.deepEqual(getBaseDefenseWeapons(15), [6, 6, 0]); // 2x Minigun + Contact
    assert.equal(getPrimaryTurretWeaponId(8), 6);
    assert.deepEqual(getSecondaryTurretWeaponIds(8), [0]);
    assert.equal(getDefenseTierLabel(0), 'Sin defensas');
    assert.equal(getDefenseTierLabel(8), 'N8 · Minigun + Contacto');
    assert.equal(getDefenseTierLabel(15), 'N15 · 2× Minigun + Contacto');
});

test('turret mount positions sit strictly at the 3 edge midpoints between red beacons', () => {
    const cx = 900;
    const cy = 900;
    const mounts = getTurretMountPositions(cx, cy, 1, 1.65);
    assert.equal(mounts.length, 3);
    // Slot 0: upper-right edge (x > cx, y < cy)
    assert.ok(mounts[0].x > cx && mounts[0].y < cy);
    // Slot 1: bottom edge (x === cx, y > cy)
    assert.ok(Math.abs(mounts[1].x - cx) < 0.001 && mounts[1].y > cy);
    // Slot 2: upper-left edge (x < cx, y < cy)
    assert.ok(mounts[2].x < cx && mounts[2].y < cy);
    // All mounts keep clear distance from center so ship docking bay stays clean
    for (const m of mounts) {
        const d = Math.hypot(m.x - cx, m.y - cy);
        assert.ok(d > 5.5 && d < 12, `mount distance ${d} out of expected perimeter range`);
    }
});

test('selectBestTarget targets both regular enemies, mini-worms, and emerged giant Dune worms', () => {
    const farEnemy = { type: 'orange', x: 1050, y: 900, active: true, deadClass: false };
    const closeMini = { type: 'mini-worm', x: 930, y: 900, radius: 2, active: true, deadClass: false };
    const deadEnemy = { type: 'fuchsia', x: 905, y: 900, active: true, deadClass: true };

    const t1 = selectBestTarget(900, 900, 120, [farEnemy, deadEnemy, closeMini], []);
    assert.ok(t1);
    assert.equal(t1.kind, 'enemy');
    assert.equal(t1.ref, closeMini);

    const wormEntries = [
        {
            worm: { id: 'w1', forcedRetreatAt: 0 },
            state: { emergence: 0.9 },
            segments: [
                { x: 960, y: 900, radius: 30 },
                { x: 932, y: 900, radius: 36 },
            ],
        },
    ];
    // Worm segment edge distance = 32 - 36 = 0 (closer than mini-worm at edge distance 28)
    const t2 = selectBestTarget(900, 900, 120, [farEnemy, closeMini], wormEntries);
    assert.ok(t2);
    assert.equal(t2.kind, 'worm');
    assert.equal(t2.ref.id, 'w1');

    // Retreating or submerged worm is ignored
    const hiddenWorm = [
        {
            worm: { id: 'w2', forcedRetreatAt: 1234 },
            state: { emergence: 0.9 },
            segments: [{ x: 910, y: 900, radius: 30 }],
        },
        {
            worm: { id: 'w3', forcedRetreatAt: 0 },
            state: { emergence: 0.1 },
            segments: [{ x: 910, y: 900, radius: 30 }],
        },
    ];
    const t3 = selectBestTarget(900, 900, 120, [closeMini], hiddenWorm);
    assert.ok(t3);
    assert.equal(t3.ref, closeMini);
});

test('stepTurretAngle turns smoothly via shortest wraparound path', () => {
    const cur = Math.PI - 0.1;
    const tgt = -Math.PI + 0.1;
    const next = stepTurretAngle(cur, tgt, 0.12);
    // Should wrap across +PI toward -PI (increase angle past PI)
    assert.ok(next > cur && Math.abs(next - (Math.PI + 0.02)) < 0.01);
});

test('ensureBaseTurretState initializes 3 independent runtime turret slots and max range scales', () => {
    const base = { x: 1000, y: 1000, defenseLevel: 8 };
    const turrets = ensureBaseTurretState(base);
    assert.equal(turrets.length, 3);
    assert.ok(getMaxWeaponRange(8) >= TURRET_WEAPON_SPECS[6].range);
    assert.equal(getMaxWeaponRange(0), 0);
});

test('index.html, homeBaseLogic, gameFunctions, and canvasRender wire base defenses cleanly', () => {
    const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const gf = fs.readFileSync(path.join(root, 'public/gameFunctions.js'), 'utf8');
    const cr = fs.readFileSync(path.join(root, 'public/canvasRender.js'), 'utf8');
    const hb = fs.readFileSync(path.join(root, 'public/homeBaseLogic.js'), 'utf8');

    assert.ok(html.includes('/baseDefenseTextures.js'));
    assert.ok(html.includes('/baseDefenseLogic.js'));
    assert.ok(gf.includes('function updateBaseDefenses'));
    assert.ok(gf.includes('function fireBaseTurretWeapon'));
    assert.ok(gf.includes('function triggerBaseDeploymentShockwave'));
    assert.ok(gf.includes('function updateBaseShockwavesAndShields'));
    assert.ok(gf.includes('function isPlayerProtectedByEnergyShield'));
    assert.ok(cr.includes('_drawBaseDefenseTurrets'));
    assert.ok(cr.includes('drawBaseShockwaves'));
    assert.ok(cr.includes('drawBaseEnergyShields'));
    assert.ok(hb.includes('defenseLevel: safeDefenseLevel'));
});

test('base deployment shockwave spares only black blocks and blue slow zones and uses 300px progressive sweep', () => {
    const {
        BASE_SHOCKWAVE_SPEC,
        shouldShockwaveDestroyObstacle,
        isPointInShockwave,
        isRectInShockwave,
        createBaseShockwaveState,
        getShockwaveProgress,
    } = baseDefenseLogic;

    assert.equal(BASE_SHOCKWAVE_SPEC.radius, 300);
    assert.ok(BASE_SHOCKWAVE_SPEC.maxObstaclesPerTick >= 1 && BASE_SHOCKWAVE_SPEC.maxObstaclesPerTick <= 8);
    assert.ok(BASE_SHOCKWAVE_SPEC.maxEnemiesPerTick >= 1 && BASE_SHOCKWAVE_SPEC.maxEnemiesPerTick <= 6);
    assert.equal(shouldShockwaveDestroyObstacle(null), false);
    assert.equal(shouldShockwaveDestroyObstacle({ isBlack: true, isDestructible: true }), false);
    assert.equal(shouldShockwaveDestroyObstacle({ isSlow: true, isDestructible: true }), false);
    assert.equal(shouldShockwaveDestroyObstacle({ isBlack: false, isSlow: false, isDestructible: true }), true);
    assert.equal(shouldShockwaveDestroyObstacle({ isBrickWall: true }), true);
    assert.equal(shouldShockwaveDestroyObstacle({ isBrick: true }), true);

    assert.equal(isPointInShockwave(1200, 900, 900, 900, 300, 0), true);
    assert.equal(isPointInShockwave(1205, 900, 900, 900, 300, 0), false);
    assert.equal(isPointInShockwave(1215, 900, 900, 900, 300, 20), true);

    assert.equal(isRectInShockwave({ left: 1190, right: 1240, top: 890, bottom: 910 }, 900, 900, 300), true);
    assert.equal(isRectInShockwave({ left: 1210, right: 1260, top: 890, bottom: 910 }, 900, 900, 300), false);

    const sw = createBaseShockwaveState(900, 900, 300, 5000);
    assert.equal(sw.x, 900);
    assert.equal(sw.y, 900);
    assert.equal(sw.radius, 300);
    assert.equal(sw.elapsedMs, 0);
    assert.ok(sw.durationMs >= 900);

    sw.elapsedMs = sw.durationMs * 0.5;
    const mid = getShockwaveProgress(sw);
    assert.ok(mid.curR > 150 && mid.curR < 300);
    sw.elapsedMs = sw.durationMs * 2;
    const end = getShockwaveProgress(sw);
    assert.equal(end.p, 1);
    assert.equal(end.curR, 300);
});

test('base energy shield protects 200px radius for 20s and pushes enemies cleanly outside', () => {
    const {
        BASE_ENERGY_SHIELD_SPEC,
        createBaseEnergyShieldState,
        isPointInsideEnergyShield,
        isPointProtectedByAnyShield,
        pushPointOutsideEnergyShield,
    } = baseDefenseLogic;

    assert.equal(BASE_ENERGY_SHIELD_SPEC.radius, 200);
    assert.equal(BASE_ENERGY_SHIELD_SPEC.durationMs, 20000);

    const shield = createBaseEnergyShieldState(900, 900);
    assert.equal(shield.radius, 200);
    assert.equal(shield.durationMs, 20000);
    assert.equal(isPointInsideEnergyShield(950, 900, shield), true);
    assert.equal(isPointInsideEnergyShield(1105, 900, shield), false);
    assert.equal(isPointProtectedByAnyShield(900, 900, [shield]), true);

    const pushed = pushPointOutsideEnergyShield(960, 900, shield, 10);
    assert.equal(pushed.pushed, true);
    assert.ok(Math.hypot(pushed.x - 900, pushed.y - 900) >= 210);

    const untouched = pushPointOutsideEnergyShield(1250, 900, shield, 10);
    assert.equal(untouched.pushed, false);

    shield.elapsedMs = 20001;
    assert.equal(isPointProtectedByAnyShield(900, 900, [shield]), false);
});
