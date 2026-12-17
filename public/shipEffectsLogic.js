(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.SHIP_EFFECTS_LOGIC = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function () {
    const SHIP_EFFECTS_SPEC = Object.freeze({
        hoverAmpX: 0.68,
        hoverAmpY: 0.76,
        hoverFreqPrimaryX: 0.0026,
        hoverFreqSecondaryX: 0.0043,
        hoverFreqPrimaryY: 0.0021,
        hoverFreqSecondaryY: 0.0037,
        glowCycleMs: 2200,
        baseRearTrailAtRest: 0,
        forwardRearTrailBoost: 1.0,
        reverseRearTrailScale: 0,
        idleAudioVolume: 0.725,
        moveAudioVolume: 1.09,
    });

    function clamp(value, min, max) {
        if (!Number.isFinite(value)) return min;
        return Math.min(max, Math.max(min, value));
    }

    function computeShipLocalMove(moveX, moveY, lookAngle) {
        const mx = Number.isFinite(moveX) ? moveX : 0;
        const my = Number.isFinite(moveY) ? moveY : 0;
        const mag = Math.hypot(mx, my);
        if (mag <= 1e-6) {
            return {
                moving: false,
                forwardAmount: 0,
                rightAmount: 0,
            };
        }

        const nx = mx / mag;
        const ny = my / mag;
        const ang = Number.isFinite(lookAngle) ? lookAngle : -Math.PI / 2;
        const fx = Math.cos(ang);
        const fy = Math.sin(ang);
        const rx = -Math.sin(ang);
        const ry = Math.cos(ang);

        const rawFwd = clamp(nx * fx + ny * fy, -1, 1);
        const rawRight = clamp(nx * rx + ny * ry, -1, 1);

        return {
            moving: true,
            forwardAmount: Math.abs(rawFwd) < 1e-6 ? 0 : rawFwd,
            rightAmount: Math.abs(rawRight) < 1e-6 ? 0 : rawRight,
        };
    }

    function computeDirectionalTrails(moveX, moveY, lookAngle, options = {}) {
        const turboActive = Boolean(options && options.turboActive);
        const blackTurboActive = Boolean(options && options.blackTurboActive);

        if (turboActive) {
            return {
                moving: true,
                forwardAmount: 1,
                rightAmount: 0,
                rear: blackTurboActive ? 1.25 : 1.15,
                left: 0,
                right: 0,
                leftReverseBlend: 0,
                rightReverseBlend: 0,
                isReversing: false,
            };
        }

        const local = computeShipLocalMove(moveX, moveY, lookAngle);
        if (!local.moving) {
            return {
                moving: false,
                forwardAmount: 0,
                rightAmount: 0,
                rear: SHIP_EFFECTS_SPEC.baseRearTrailAtRest,
                left: 0,
                right: 0,
                leftReverseBlend: 0,
                rightReverseBlend: 0,
                isReversing: false,
            };
        }

        const forwardPos = Math.max(0, local.forwardAmount);
        const reversePos = Math.max(0, -local.forwardAmount);
        // Strafe right -> left thruster fires; strafe left -> right thruster fires
        const rightStrafe = Math.max(0, local.rightAmount);
        const leftStrafe = Math.max(0, -local.rightAmount);

        const rearBase = SHIP_EFFECTS_SPEC.baseRearTrailAtRest * (1 - reversePos * (1 - SHIP_EFFECTS_SPEC.reverseRearTrailScale));
        const rear = clamp(rearBase + forwardPos * SHIP_EFFECTS_SPEC.forwardRearTrailBoost, 0, 1.2);
        const left = clamp(rightStrafe + reversePos, 0, 1.15);
        const right = clamp(leftStrafe + reversePos, 0, 1.15);

        const leftReverseBlend = left > 1e-4 ? clamp(reversePos / (reversePos + rightStrafe), 0, 1) : 0;
        const rightReverseBlend = right > 1e-4 ? clamp(reversePos / (reversePos + leftStrafe), 0, 1) : 0;

        return {
            moving: true,
            forwardAmount: local.forwardAmount,
            rightAmount: local.rightAmount,
            rear,
            left,
            right,
            leftReverseBlend,
            rightReverseBlend,
            isReversing: reversePos > 0.15,
        };
    }

    function computeIdleHoverOffset(nowMs, idleBlend = 1, allowHover = true) {
        const blend = clamp(idleBlend, 0, 1);
        if (!allowHover || blend <= 0.001) {
            return { x: 0, y: 0 };
        }
        const t = Number.isFinite(nowMs) ? nowMs : 0;
        const rawX =
            Math.sin(t * SHIP_EFFECTS_SPEC.hoverFreqPrimaryX) * (SHIP_EFFECTS_SPEC.hoverAmpX * 0.78) +
            Math.sin(t * SHIP_EFFECTS_SPEC.hoverFreqSecondaryX + 0.9) * (SHIP_EFFECTS_SPEC.hoverAmpX * 0.22);
        const rawY =
            Math.cos(t * SHIP_EFFECTS_SPEC.hoverFreqPrimaryY + 0.4) * (SHIP_EFFECTS_SPEC.hoverAmpY * 0.78) +
            Math.cos(t * SHIP_EFFECTS_SPEC.hoverFreqSecondaryY) * (SHIP_EFFECTS_SPEC.hoverAmpY * 0.22);

        return {
            x: clamp(rawX, -SHIP_EFFECTS_SPEC.hoverAmpX, SHIP_EFFECTS_SPEC.hoverAmpX) * blend,
            y: clamp(rawY, -SHIP_EFFECTS_SPEC.hoverAmpY, SHIP_EFFECTS_SPEC.hoverAmpY) * blend,
        };
    }

    function computeIdleRedGlow(nowMs, idleBlend = 1) {
        const blend = clamp(idleBlend, 0, 1);
        const t = Number.isFinite(nowMs) ? Math.max(0, nowMs) : 0;
        const cycle = SHIP_EFFECTS_SPEC.glowCycleMs;
        const phase = (t % cycle) / cycle;
        const breath = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
        const outerBreath = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2 - 0.55);

        return {
            phase,
            shadowBlurPx: 6 + (breath - 0.5) * 1.8 * blend,
            shadowAlpha: 0.8 + (breath - 0.5) * 0.18 * blend,
            outerShadowBlurPx: 8.5 + (outerBreath - 0.5) * 2.6 * blend,
            outerShadowAlpha: (0.14 + outerBreath * 0.16) * blend,
        };
    }

    const SHIP_HULL_SPEC = Object.freeze({
        halfWidth: 8,
        height: 16,
        wingRootX: 4.0,
        cockpitOffsetY: 1.8,
        cockpitRx: 1.65,
        cockpitRy: 3.25,
    });

    function getPlayerShipHullGeometry() {
        const hw = SHIP_HULL_SPEC.halfWidth;
        const hh = SHIP_HULL_SPEC.height * 0.5;
        const wr = SHIP_HULL_SPEC.wingRootX;
        // Intersección exacta del corte vertical x = ±wingRootX con los lados del triángulo (0, -hh) -> (±hw, +hh)
        const seamY = -hh + (wr / hw) * (hh * 2);

        return {
            outline: [
                { x: 0, y: -hh },
                { x: hw, y: hh },
                { x: -hw, y: hh },
            ],
            fuselage: [
                { x: 0, y: -hh },
                { x: wr, y: seamY },
                { x: wr, y: hh },
                { x: -wr, y: hh },
                { x: -wr, y: seamY },
            ],
            leftWing: [
                { x: -wr, y: seamY },
                { x: -wr, y: hh },
                { x: -hw, y: hh },
            ],
            rightWing: [
                { x: wr, y: seamY },
                { x: wr, y: hh },
                { x: hw, y: hh },
            ],
            wingRootX: wr,
            seamY,
            baseY: hh,
            cockpit: {
                cx: 0,
                cy: SHIP_HULL_SPEC.cockpitOffsetY,
                rx: SHIP_HULL_SPEC.cockpitRx,
                ry: SHIP_HULL_SPEC.cockpitRy,
            },
        };
    }

    function getPlayerShipPalette(state = {}) {
        const cockpit = {
            cockpitHighlight: '#bdf7ff',
            cockpitMid: '#24d6f5',
            cockpitRim: '#0a7ca3',
            cockpitFrame: 'rgba(6, 22, 36, 0.78)',
        };

        if (state.splashHit) {
            return {
                ...cockpit,
                spine: '#ff8a66',
                mid: '#ff3300',
                edge: '#991800',
                wingFlat: '#cc2400',
                seam: 'rgba(60, 8, 0, 0.55)',
                glowRgb: '255, 51, 0',
                glowBlur: 10,
                glowAlpha: 0.9,
            };
        }
        if (state.blackTurboActive) {
            return {
                ...cockpit,
                spine: '#454a61',
                mid: '#181a24',
                edge: '#05060a',
                wingFlat: '#0d0f17',
                seam: 'rgba(130, 145, 190, 0.25)',
                glowRgb: '0, 0, 0',
                glowBlur: 15,
                glowAlpha: 1,
            };
        }
        if (state.turboActive) {
            return {
                ...cockpit,
                spine: '#fff4ad',
                mid: '#ffcc00',
                edge: '#b36b00',
                wingFlat: '#d99600',
                seam: 'rgba(92, 52, 0, 0.52)',
                glowRgb: '255, 204, 0',
                glowBlur: 15,
                glowAlpha: 0.9,
            };
        }
        if (state.bluePlayerActive) {
            return {
                ...cockpit,
                spine: '#4f86e8',
                mid: '#1f4280',
                edge: '#0b1833',
                wingFlat: '#152b54',
                seam: 'rgba(6, 14, 30, 0.65)',
                glowRgb: '22, 33, 62',
                glowBlur: 10,
                glowAlpha: 0.85,
            };
        }
        if (state.isOnRubble) {
            return {
                ...cockpit,
                spine: '#c2c7d1',
                mid: '#888888',
                edge: '#4a4d54',
                wingFlat: '#6b6e75',
                seam: 'rgba(28, 30, 34, 0.55)',
                glowRgb: '136, 136, 136',
                glowBlur: 8,
                glowAlpha: 0.7,
            };
        }
        if (state.isInVioletAura || state.isOnVioletStain) {
            return {
                ...cockpit,
                spine: '#ebccff',
                mid: '#c77dff',
                edge: '#6d23ad',
                wingFlat: '#9947db',
                seam: 'rgba(48, 12, 82, 0.55)',
                glowRgb: '157, 78, 221',
                glowBlur: 10,
                glowAlpha: 0.9,
            };
        }
        if (state.isInCorpse) {
            return {
                ...cockpit,
                spine: '#ffb3cc',
                mid: '#ff6b9d',
                edge: '#a62655',
                wingFlat: '#d64578',
                seam: 'rgba(72, 12, 36, 0.52)',
                glowRgb: '255, 107, 157',
                glowBlur: 10,
                glowAlpha: 0.9,
            };
        }
        if (Number(state.slowZonesCount || 0) >= 2) {
            return {
                ...cockpit,
                spine: '#ffb870',
                mid: '#ff6600',
                edge: '#993600',
                wingFlat: '#cc4d00',
                seam: 'rgba(70, 22, 0, 0.55)',
                glowRgb: '255, 102, 0',
                glowBlur: 10,
                glowAlpha: 0.9,
            };
        }
        if (Number(state.slowZonesCount || 0) === 1) {
            return {
                ...cockpit,
                spine: '#ffd180',
                mid: '#ff9a00',
                edge: '#a85900',
                wingFlat: '#d67c00',
                seam: 'rgba(74, 38, 0, 0.52)',
                glowRgb: '255, 154, 0',
                glowBlur: 8,
                glowAlpha: 0.9,
            };
        }

        // Estado base #e94560: línea central luminosa hacia afuera (fuselaje) + alas planas en extremos
        return {
            ...cockpit,
            spine: '#ff7d93',
            mid: '#e94560',
            edge: '#8f132a',
            wingFlat: '#b8223d',
            seam: 'rgba(46, 6, 15, 0.52)',
            glowRgb: '233, 69, 96',
            glowBlur: 6,
            glowAlpha: 0.8,
        };
    }

    function resolveShipAudioMode(state) {
        if (!state || !state.gameStarted || !state.gameActive || state.isPaused || state.mergingEnemies) {
            return 'none';
        }
        if (state.isMoving || state.turboActive || state.blackTurboActive) {
            return 'move';
        }
        return 'idle';
    }

    const EXO_BOOSTER_SPEC = Object.freeze({
        worldSize: 32,
        outerHalfWidth: 13.0,
        outerTopY: -12.4,
        outerBaseY: 10.2,
        nozzleOffsetX: 4.7,
        nozzleTopY: 8.2,
        nozzleBottomY: 13.6,
        cradleHalfWidth: SHIP_HULL_SPEC.halfWidth + 0.35,
        cradleTopY: -(SHIP_HULL_SPEC.height * 0.5) - 0.35,
        cradleBaseY: SHIP_HULL_SPEC.height * 0.5 + 0.35,
        collisionRadius: 15,
        blackTurboDurationMs: 86136,
        exoTransformDurationSec: 1.8,
        postReleaseInvulnMs: 1500,
    });

    function getExoBoosterGeometry() {
        const hw = EXO_BOOSTER_SPEC.outerHalfWidth;
        const topY = EXO_BOOSTER_SPEC.outerTopY;
        const baseY = EXO_BOOSTER_SPEC.outerBaseY;
        const nx = EXO_BOOSTER_SPEC.nozzleOffsetX;
        const nTop = EXO_BOOSTER_SPEC.nozzleTopY;
        const nBot = EXO_BOOSTER_SPEC.nozzleBottomY;
        const cHw = EXO_BOOSTER_SPEC.cradleHalfWidth;
        const cTop = EXO_BOOSTER_SPEC.cradleTopY;
        const cBase = EXO_BOOSTER_SPEC.cradleBaseY;

        return {
            worldSize: EXO_BOOSTER_SPEC.worldSize,
            cradle: [
                { x: 0, y: cTop },
                { x: cHw, y: cBase },
                { x: -cHw, y: cBase },
            ],
            noseCollar: [
                { x: 0, y: topY },
                { x: 3.4, y: -5.4 },
                { x: 1.5, y: -5.2 },
                { x: 0, y: cTop + 0.3 },
                { x: -1.5, y: -5.2 },
                { x: -3.4, y: -5.4 },
            ],
            leftWingPod: [
                { x: -2.9, y: -4.2 },
                { x: -7.9, y: 5.6 },
                { x: -cHw, y: cBase },
                { x: -2.4, y: baseY - 0.2 },
                { x: -10.8, y: baseY + 0.4 },
                { x: -hw, y: 8.4 },
                { x: -6.2, y: -3.6 },
            ],
            rightWingPod: [
                { x: 2.9, y: -4.2 },
                { x: 6.2, y: -3.6 },
                { x: hw, y: 8.4 },
                { x: 10.8, y: baseY + 0.4 },
                { x: 2.4, y: baseY - 0.2 },
                { x: cHw, y: cBase },
                { x: 7.9, y: 5.6 },
            ],
            rearBridge: [
                { x: -7.6, y: 7.8 },
                { x: 7.6, y: 7.8 },
                { x: 8.8, y: baseY + 0.2 },
                { x: -8.8, y: baseY + 0.2 },
            ],
            nozzles: [
                { x: -nx, topY: nTop, bottomY: nBot, topHalfW: 2.15, bottomHalfW: 2.95 },
                { x: nx, topY: nTop, bottomY: nBot, topHalfW: 2.15, bottomHalfW: 2.95 },
            ],
            clamps: [
                { x: 0, y: cTop - 0.1 },
                { x: -7.0, y: 5.2 },
                { x: 7.0, y: 5.2 },
            ],
        };
    }

    function _drawPolyPath(ctx, pts, cx, cy, scale) {
        if (!pts || pts.length < 3) return;
        ctx.beginPath();
        ctx.moveTo(cx + pts[0].x * scale, cy + pts[0].y * scale);
        for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(cx + pts[i].x * scale, cy + pts[i].y * scale);
        }
        ctx.closePath();
    }

    function buildExitTriangleExoShipCanvas(docked = false) {
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
            return null;
        }
        const size = 128; // 4x supersampled over 32x32 world space
        const c = document.createElement('canvas');
        if (!c || typeof c.getContext !== 'function') return null;
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (!ctx) return null;

        const scale = 4;
        const cx = size * 0.5;
        const cy = size * 0.5;
        const geom = getExoBoosterGeometry();

        ctx.save();
        ctx.lineJoin = 'round';

        // 1) Twin auxiliary rear thruster bells (propulsor extra doble)
        for (let i = 0; i < geom.nozzles.length; i++) {
            const nz = geom.nozzles[i];
            const nCx = cx + nz.x * scale;
            const nTop = cy + nz.topY * scale;
            const nBot = cy + nz.bottomY * scale;
            const tW = nz.topHalfW * scale;
            const bW = nz.bottomHalfW * scale;

            ctx.beginPath();
            ctx.moveTo(nCx - tW, nTop);
            ctx.lineTo(nCx + tW, nTop);
            ctx.lineTo(nCx + bW, nBot);
            ctx.lineTo(nCx - bW, nBot);
            ctx.closePath();

            if (typeof ctx.createLinearGradient === 'function') {
                const nGrad = ctx.createLinearGradient(nCx - bW, nTop, nCx + bW, nTop);
                nGrad.addColorStop(0, '#0d101b');
                nGrad.addColorStop(0.25, '#465275');
                nGrad.addColorStop(0.52, '#798bbd');
                nGrad.addColorStop(0.8, '#283047');
                nGrad.addColorStop(1, '#090b12');
                ctx.fillStyle = nGrad;
            } else {
                ctx.fillStyle = '#36415e';
            }
            ctx.fill();

            ctx.strokeStyle = 'rgba(176, 198, 248, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            // Machined cooling rings across booster bell
            const midY1 = nTop + (nBot - nTop) * 0.36;
            const midY2 = nTop + (nBot - nTop) * 0.68;
            ctx.strokeStyle = 'rgba(5, 7, 14, 0.9)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(nCx - (tW + bW) * 0.47, midY1);
            ctx.lineTo(nCx + (tW + bW) * 0.47, midY1);
            ctx.moveTo(nCx - (tW + bW) * 0.53, midY2);
            ctx.lineTo(nCx + (tW + bW) * 0.53, midY2);
            ctx.stroke();

            // Dark exhaust throat + crisp metallic lip
            ctx.fillStyle = '#04060c';
            ctx.fillRect(nCx - bW * 0.78, nBot - 2.8, bW * 1.56, 2.8);
            ctx.fillStyle = 'rgba(175, 202, 255, 0.78)';
            ctx.fillRect(nCx - bW * 0.92, nBot - 1.2, bW * 1.84, 1.2);
        }

        // 2) Rear structural cross-bridge tying twin thrusters together
        _drawPolyPath(ctx, geom.rearBridge, cx, cy, scale);
        if (typeof ctx.createLinearGradient === 'function') {
            const bGrad = ctx.createLinearGradient(cx, cy + 7.5 * scale, cx, cy + 11 * scale);
            bGrad.addColorStop(0, '#36405e');
            bGrad.addColorStop(0.5, '#1b2133');
            bGrad.addColorStop(1, '#0a0d16');
            ctx.fillStyle = bGrad;
        } else {
            ctx.fillStyle = '#1d2438';
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 170, 224, 0.62)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 3) Left & right swept exo-wing clamp pods + forward prow collar
        const pods = [geom.leftWingPod, geom.rightWingPod, geom.noseCollar];
        for (let i = 0; i < pods.length; i++) {
            _drawPolyPath(ctx, pods[i], cx, cy, scale);
            if (typeof ctx.createLinearGradient === 'function') {
                const pGrad = ctx.createLinearGradient(cx, cy + EXO_BOOSTER_SPEC.outerTopY * scale, cx, cy + EXO_BOOSTER_SPEC.outerBaseY * scale);
                pGrad.addColorStop(0, '#5a688f');
                pGrad.addColorStop(0.32, '#283047');
                pGrad.addColorStop(0.72, '#121624');
                pGrad.addColorStop(1, '#07090f');
                ctx.fillStyle = pGrad;
            } else {
                ctx.fillStyle = '#1b2133';
            }
            ctx.fill();

            ctx.strokeStyle = 'rgba(176, 198, 248, 0.68)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }

        // Swept specular intake bevel + glowing cooling slits on wing pods
        for (let side = -1; side <= 1; side += 2) {
            ctx.strokeStyle = 'rgba(205, 224, 255, 0.5)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cx + side * 6.0 * scale, cy - 2.6 * scale);
            ctx.lineTo(cx + side * 12.1 * scale, cy + 8.0 * scale);
            ctx.stroke();

            // Vent intake slit + faint indigo coil inside
            ctx.fillStyle = '#05070d';
            ctx.beginPath();
            ctx.moveTo(cx + side * 7.8 * scale, cy + 3.6 * scale);
            ctx.lineTo(cx + side * 10.6 * scale, cy + 8.2 * scale);
            ctx.lineTo(cx + side * 9.0 * scale, cy + 8.6 * scale);
            ctx.lineTo(cx + side * 6.7 * scale, cy + 4.4 * scale);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = 'rgba(125, 168, 255, 0.65)';
            ctx.lineWidth = 1.0;
            ctx.stroke();
        }

        // 4) Recessed triangular ship-docking cradle (open when floating on map)
        if (!docked) {
            _drawPolyPath(ctx, geom.cradle, cx, cy, scale);
            if (typeof ctx.createLinearGradient === 'function') {
                const cGrad = ctx.createLinearGradient(cx, cy + EXO_BOOSTER_SPEC.cradleTopY * scale, cx, cy + EXO_BOOSTER_SPEC.cradleBaseY * scale);
                cGrad.addColorStop(0, 'rgba(4, 6, 14, 0.94)');
                cGrad.addColorStop(0.65, 'rgba(9, 13, 24, 0.9)');
                cGrad.addColorStop(1, 'rgba(16, 22, 38, 0.94)');
                ctx.fillStyle = cGrad;
            } else {
                ctx.fillStyle = 'rgba(7, 10, 18, 0.92)';
            }
            ctx.fill();

            // Inner stepped rail walls matching 16x16 ship triangle
            ctx.strokeStyle = 'rgba(130, 168, 240, 0.68)';
            ctx.lineWidth = 1.8;
            ctx.stroke();

            // Magnetic spine docking rail inside the bay
            ctx.strokeStyle = 'rgba(147, 197, 253, 0.36)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(cx, cy - 5.2 * scale);
            ctx.lineTo(cx, cy + 6.4 * scale);
            ctx.stroke();
        }

        // 5) Mechanical locking latches around the docking bay vertices
        for (let i = 0; i < geom.clamps.length; i++) {
            const cl = geom.clamps[i];
            const lx = cx + cl.x * scale;
            const ly = cy + cl.y * scale;
            ctx.fillStyle = '#798bbd';
            ctx.fillRect(lx - 2.3, ly - 2.3, 4.6, 4.6);
            ctx.fillStyle = '#dbeafe';
            ctx.fillRect(lx - 1.0, ly - 1.0, 2.0, 2.0);
        }

        ctx.restore();
        return c;
    }

    function pickExoShipLaunchAngle(rng = Math.random) {
        const sample = typeof rng === 'function' ? Number(rng()) : Math.random();
        const norm = Number.isFinite(sample) ? (sample - Math.floor(sample)) : 0;
        return norm * Math.PI * 2 - Math.PI;
    }

    function resolveExoShipCanvasRotationRad(angle) {
        return Number.isFinite(angle) ? (angle + Math.PI * 0.5) : 0;
    }

    function resolveBlackTurboLaunchAngle(params = {}) {
        if (params && Number.isFinite(params.exoAngle)) {
            return params.exoAngle;
        }
        const px = params && Number.isFinite(params.playerX) ? params.playerX : 0;
        const py = params && Number.isFinite(params.playerY) ? params.playerY : 0;
        const mx = params && Number.isFinite(params.mouseWorldX) ? params.mouseWorldX : px;
        const my = params && Number.isFinite(params.mouseWorldY) ? params.mouseWorldY : py - 1;
        return Math.atan2(my - py, mx - px);
    }

    function normalizeAngleDelta(target, current) {
        let diff = (target - current) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return diff;
    }

    function createDetachedExoShipState(x, y, launchAngle) {
        const px = Number.isFinite(x) ? x : 0;
        const py = Number.isFinite(y) ? y : 0;
        const ang = Number.isFinite(launchAngle) ? launchAngle : -Math.PI * 0.5;
        const backwardSpeed = 85;
        const duration = EXO_BOOSTER_SPEC.exoTransformDurationSec || 1.8;
        return {
            x: px - Math.cos(ang) * 6,
            y: py - Math.sin(ang) * 6,
            angle: ang,
            targetAngle: -Math.PI * 0.5,
            vx: -Math.cos(ang) * backwardSpeed,
            vy: -Math.sin(ang) * backwardSpeed,
            rotVel: 0.45,
            elapsed: 0,
            duration,
            progress: 0,
            phase: 'braking',
            podSpread: 0,
            baseReveal: 0,
            beaconReveal: 0,
            shockwaveEmitted: false,
            life: duration,
            maxLife: duration,
        };
    }

    function stepDetachedExoShipState(state, deltaTime) {
        if (!state) return null;
        const dt = Number.isFinite(deltaTime) ? Math.min(0.1, Math.max(0, deltaTime)) : 0;
        const maxLife = Number.isFinite(state.maxLife) && state.maxLife > 0 ? state.maxLife : (EXO_BOOSTER_SPEC.exoTransformDurationSec || 1.8);
        const nextLife = (Number.isFinite(state.life) ? state.life : 0) - dt;
        const prevElapsed = Number.isFinite(state.elapsed) ? state.elapsed : Math.max(0, maxLife - (Number.isFinite(state.life) ? state.life : maxLife));
        const nextElapsed = Math.min(maxLife, prevElapsed + dt);

        const drag = Math.exp(-4.6 * dt);
        const vx = (Number.isFinite(state.vx) ? state.vx : 0) * drag;
        const vy = (Number.isFinite(state.vy) ? state.vy : 0) * drag;
        const rotVel = (Number.isFinite(state.rotVel) ? state.rotVel : 0) * drag;

        state.vx = vx;
        state.vy = vy;
        state.rotVel = rotVel;
        state.x = (Number.isFinite(state.x) ? state.x : 0) + vx * dt;
        state.y = (Number.isFinite(state.y) ? state.y : 0) + vy * dt;

        const targetAngle = Number.isFinite(state.targetAngle) ? state.targetAngle : (-Math.PI * 0.5);
        const currAngle = Number.isFinite(state.angle) ? state.angle : targetAngle;
        if (nextElapsed < 0.3) {
            state.angle = currAngle + rotVel * dt;
        } else {
            const orientT = clamp(1 - Math.exp(-6.5 * dt), 0, 1);
            state.angle = currAngle + normalizeAngleDelta(targetAngle, currAngle) * orientT;
        }

        state.elapsed = nextElapsed;
        state.progress = clamp(nextElapsed / maxLife, 0, 1);
        state.podSpread = clamp((nextElapsed - 0.2) / 0.8, 0, 1);
        state.baseReveal = clamp((nextElapsed - 0.52) / 0.92, 0, 1);
        state.beaconReveal = clamp((nextElapsed - 1.1) / 0.65, 0, 1);
        state.phase = nextElapsed < 0.45 ? 'braking' : (state.progress < 1 ? 'morphing' : 'completed');
        state.life = Math.max(0, nextLife);

        if (nextLife <= 0) {
            state.angle = targetAngle;
            state.completed = true;
            return null;
        }
        return state;
    }

    const EXO_SPAWN_SPEC = Object.freeze({
        exoClearancePx: 16,
        minBlackClearancePx: 14,
        playerPathRadiusPx: 8,
        bfsStepPx: 20,
        dockTriggerRadiusPx: 30,
        maxSearchNodes: 15000,
    });

    function resolveObstacleBounds(obstacle) {
        if (!obstacle) return null;
        if (
            Number.isFinite(obstacle.left) &&
            Number.isFinite(obstacle.top) &&
            Number.isFinite(obstacle.right) &&
            Number.isFinite(obstacle.bottom)
        ) {
            return {
                left: obstacle.left,
                top: obstacle.top,
                right: obstacle.right,
                bottom: obstacle.bottom,
            };
        }
        if (
            Number.isFinite(obstacle.x) &&
            Number.isFinite(obstacle.y) &&
            Number.isFinite(obstacle.width) &&
            Number.isFinite(obstacle.height)
        ) {
            const hw = obstacle.width * 0.5;
            const hh = obstacle.height * 0.5;
            return {
                left: obstacle.x - hw,
                top: obstacle.y - hh,
                right: obstacle.x + hw,
                bottom: obstacle.y + hh,
            };
        }
        return null;
    }

    function matchesObstacleFilter(obstacle, options = {}) {
        if (!obstacle) return false;
        const includeBlack = options.includeBlack !== false;
        const includeDestructible = options.includeDestructible !== false;
        const includeSlow = options.includeSlow === true;
        if (includeBlack && obstacle.isBlack) return true;
        if (includeDestructible && (obstacle.isDestructible || obstacle.isBrick)) return true;
        if (includeSlow && obstacle.isSlow) return true;
        return false;
    }

    function isPointClearForExoShip(x, y, obstacles, clearance = EXO_SPAWN_SPEC.exoClearancePx, options = {}) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        if (!Array.isArray(obstacles) || obstacles.length === 0) return true;
        const pad = Number.isFinite(clearance) && clearance >= 0 ? clearance : EXO_SPAWN_SPEC.exoClearancePx;
        for (let i = 0; i < obstacles.length; i++) {
            const obs = obstacles[i];
            if (!matchesObstacleFilter(obs, options)) continue;
            const b = resolveObstacleBounds(obs);
            if (!b) continue;
            if (x + pad >= b.left && x - pad <= b.right && y + pad >= b.top && y - pad <= b.bottom) {
                return false;
            }
        }
        return true;
    }

    function segmentIntersectsExpandedBounds(ax, ay, bx, by, bounds, pad = 0) {
        if (!bounds) return false;
        const minX = bounds.left - pad;
        const maxX = bounds.right + pad;
        const minY = bounds.top - pad;
        const maxY = bounds.bottom + pad;
        const dx = bx - ax;
        const dy = by - ay;
        let tEnter = 0;
        let tExit = 1;

        if (dx === 0) {
            if (ax < minX || ax > maxX) return false;
        } else {
            let t1 = (minX - ax) / dx;
            let t2 = (maxX - ax) / dx;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tEnter) tEnter = t1;
            if (t2 < tExit) tExit = t2;
            if (tEnter > tExit) return false;
        }

        if (dy === 0) {
            if (ay < minY || ay > maxY) return false;
        } else {
            let t1 = (minY - ay) / dy;
            let t2 = (maxY - ay) / dy;
            if (t1 > t2) {
                const tmp = t1;
                t1 = t2;
                t2 = tmp;
            }
            if (t1 > tEnter) tEnter = t1;
            if (t2 < tExit) tExit = t2;
            if (tEnter > tExit) return false;
        }

        return tExit >= 0 && tEnter <= 1;
    }

    function isSegmentClearForExoPath(ax, ay, bx, by, obstacles, pad = EXO_SPAWN_SPEC.playerPathRadiusPx, options = {}) {
        if (![ax, ay, bx, by].every(Number.isFinite)) return false;
        if (!Array.isArray(obstacles) || obstacles.length === 0) return true;
        const p = Number.isFinite(pad) && pad >= 0 ? pad : EXO_SPAWN_SPEC.playerPathRadiusPx;
        for (let i = 0; i < obstacles.length; i++) {
            const obs = obstacles[i];
            if (!matchesObstacleFilter(obs, options)) continue;
            const b = resolveObstacleBounds(obs);
            if (!b) continue;
            if (segmentIntersectsExpandedBounds(ax, ay, bx, by, b, p)) {
                return false;
            }
        }
        return true;
    }

    function buildLocalObstacleSpatialIndex(obstacles, cellSize = 60) {
        const grid = new Map();
        const boundsList = [];
        const len = Array.isArray(obstacles) ? obstacles.length : 0;
        for (let i = 0; i < len; i++) {
            const obs = obstacles[i];
            if (!obs || (!obs.isBlack && !obs.isDestructible && !obs.isBrick && !obs.isSlow)) continue;
            const b = resolveObstacleBounds(obs);
            if (!b) continue;
            const entry = { obs, b, mark: 0 };
            boundsList.push(entry);
            const cMinX = Math.floor(b.left / cellSize);
            const cMaxX = Math.floor(b.right / cellSize);
            const cMinY = Math.floor(b.top / cellSize);
            const cMaxY = Math.floor(b.bottom / cellSize);
            for (let cx = cMinX; cx <= cMaxX; cx++) {
                for (let cy = cMinY; cy <= cMaxY; cy++) {
                    const key = `${cx},${cy}`;
                    let arr = grid.get(key);
                    if (!arr) {
                        arr = [];
                        grid.set(key, arr);
                    }
                    arr.push(entry);
                }
            }
        }
        let stamp = 0;
        const out = [];
        return {
            queryRect(minX, minY, maxX, maxY) {
                stamp++;
                out.length = 0;
                const cMinX = Math.floor(minX / cellSize);
                const cMaxX = Math.floor(maxX / cellSize);
                const cMinY = Math.floor(minY / cellSize);
                const cMaxY = Math.floor(maxY / cellSize);
                for (let cx = cMinX; cx <= cMaxX; cx++) {
                    for (let cy = cMinY; cy <= cMaxY; cy++) {
                        const arr = grid.get(`${cx},${cy}`);
                        if (!arr) continue;
                        for (let i = 0; i < arr.length; i++) {
                            const entry = arr[i];
                            if (entry.mark !== stamp) {
                                entry.mark = stamp;
                                out.push(entry);
                            }
                        }
                    }
                }
                return out;
            },
        };
    }

    function runExoReachabilitySearch(startX, startY, targetX, targetY, spatialIndex, config) {
        const {
            stepPx,
            minX,
            maxX,
            minY,
            maxY,
            maxNodes,
            includeDestructibleInPath,
            playerRadius,
            exoClearance,
            minBlackClearance,
            stopOnReachGoal,
            goalToleranceSq,
        } = config;

        const minBlackPad = Number.isFinite(minBlackClearance) && minBlackClearance > 0
            ? Math.min(exoClearance, minBlackClearance)
            : Math.min(exoClearance, EXO_SPAWN_SPEC.minBlackClearancePx);

        const visited = new Set();
        const queue = [];

        const pushSeed = (sx, sy) => {
            if (sx < minX || sx > maxX || sy < minY || sy > maxY) return;
            const key = `${Math.round(sx / stepPx)},${Math.round(sy / stepPx)}`;
            if (visited.has(key)) return;
            visited.add(key);
            queue.push([sx, sy]);
        };

        pushSeed(startX, startY);
        // If player stands tight against a wall, also seed nearest half-step offsets that don't cross walls
        const halfStep = stepPx * 0.5;
        const seedOffsets = [
            [halfStep, 0], [-halfStep, 0],
            [0, halfStep], [0, -halfStep],
            [halfStep, halfStep], [-halfStep, halfStep],
            [halfStep, -halfStep], [-halfStep, -halfStep],
        ];
        for (let i = 0; i < seedOffsets.length; i++) {
            const ox = startX + seedOffsets[i][0];
            const oy = startY + seedOffsets[i][1];
            if (ox < minX || ox > maxX || oy < minY || oy > maxY) continue;
            const nearby = spatialIndex.queryRect(
                Math.min(startX, ox) - playerRadius,
                Math.min(startY, oy) - playerRadius,
                Math.max(startX, ox) + playerRadius,
                Math.max(startY, oy) + playerRadius
            );
            let blocked = false;
            for (let j = 0; j < nearby.length; j++) {
                const { obs, b } = nearby[j];
                if (!obs.isBlack && !(includeDestructibleInPath && (obs.isDestructible || obs.isBrick))) continue;
                if (segmentIntersectsExpandedBounds(startX, startY, ox, oy, b, playerRadius)) {
                    blocked = true;
                    break;
                }
            }
            if (!blocked) pushSeed(ox, oy);
        }

        let bestTier1 = null; // Clear of black + destructible (exoClearance) AND clear of slow
        let bestTier2 = null; // Clear of black + destructible (exoClearance), may touch slow
        let bestTier3 = null; // Clear of black (exoClearance) + brick tight (playerRadius)
        let bestTier4 = null; // Clear of black (exoClearance) if brick clearance isn't available
        let bestTier5 = null; // Tight corridor fallback: strictly >= minBlackPad (14px) clear of black, never overlapping

        const evaluateCandidate = (cx, cy) => {
            const pad = exoClearance;
            const nearby = spatialIndex.queryRect(cx - pad, cy - pad, cx + pad, cy + pad);
            let hitBlackFloor = false;
            let hitBlackWide = false;
            let hitBrickTight = false;
            let hitBrickWide = false;
            let hitSlow = false;

            for (let i = 0; i < nearby.length; i++) {
                const { obs, b } = nearby[i];
                const overlapsWide = cx + pad >= b.left && cx - pad <= b.right && cy + pad >= b.top && cy - pad <= b.bottom;
                if (!overlapsWide) continue;
                const overlapsMinBlack =
                    cx + minBlackPad >= b.left &&
                    cx - minBlackPad <= b.right &&
                    cy + minBlackPad >= b.top &&
                    cy - minBlackPad <= b.bottom;
                const overlapsTight =
                    cx + playerRadius >= b.left &&
                    cx - playerRadius <= b.right &&
                    cy + playerRadius >= b.top &&
                    cy - playerRadius <= b.bottom;

                if (obs.isBlack) {
                    hitBlackWide = true;
                    if (overlapsMinBlack) hitBlackFloor = true;
                } else if (obs.isDestructible || obs.isBrick) {
                    hitBrickWide = true;
                    if (overlapsTight) hitBrickTight = true;
                } else if (obs.isSlow) {
                    hitSlow = true;
                }
            }

            if (hitBlackFloor) return false; // Never place exo-ship where its hull/shadow (<14px) touches a black block

            const dTargetSq = (cx - targetX) * (cx - targetX) + (cy - targetY) * (cy - targetY);
            const dPlayerSq = (cx - startX) * (cx - startX) + (cy - startY) * (cy - startY);

            if (stopOnReachGoal && dTargetSq <= goalToleranceSq) {
                return true;
            }

            if (!hitBlackWide && !hitBrickWide && !hitSlow) {
                if (!bestTier1 || dTargetSq < bestTier1.dTargetSq || (dTargetSq === bestTier1.dTargetSq && dPlayerSq > bestTier1.dPlayerSq)) {
                    bestTier1 = { x: cx, y: cy, dTargetSq, dPlayerSq };
                }
            } else if (!hitBlackWide && !hitBrickWide) {
                if (!bestTier2 || dTargetSq < bestTier2.dTargetSq || (dTargetSq === bestTier2.dTargetSq && dPlayerSq > bestTier2.dPlayerSq)) {
                    bestTier2 = { x: cx, y: cy, dTargetSq, dPlayerSq };
                }
            } else if (!hitBlackWide && !hitBrickTight) {
                if (!bestTier3 || dTargetSq < bestTier3.dTargetSq) {
                    bestTier3 = { x: cx, y: cy, dTargetSq, dPlayerSq };
                }
            } else if (!hitBlackWide) {
                if (!bestTier4 || dTargetSq < bestTier4.dTargetSq) {
                    bestTier4 = { x: cx, y: cy, dTargetSq, dPlayerSq };
                }
            } else if (!hitBrickTight) {
                if (!bestTier5 || dTargetSq < bestTier5.dTargetSq || (dTargetSq === bestTier5.dTargetSq && dPlayerSq > bestTier5.dPlayerSq)) {
                    bestTier5 = { x: cx, y: cy, dTargetSq, dPlayerSq };
                }
            }
            return false;
        };

        let head = 0;
        const dirs = [
            [stepPx, 0], [-stepPx, 0],
            [0, stepPx], [0, -stepPx],
        ];

        while (head < queue.length && head < maxNodes) {
            const [cx, cy] = queue[head++];
            if (evaluateCandidate(cx, cy)) {
                return { x: cx, y: cy, reachedGoal: true };
            }

            for (let d = 0; d < dirs.length; d++) {
                const nx = cx + dirs[d][0];
                const ny = cy + dirs[d][1];
                if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
                const key = `${Math.round(nx / stepPx)},${Math.round(ny / stepPx)}`;
                if (visited.has(key)) continue;

                const nearby = spatialIndex.queryRect(
                    Math.min(cx, nx) - playerRadius,
                    Math.min(cy, ny) - playerRadius,
                    Math.max(cx, nx) + playerRadius,
                    Math.max(cy, ny) + playerRadius
                );
                let edgeBlocked = false;
                for (let i = 0; i < nearby.length; i++) {
                    const { obs, b } = nearby[i];
                    if (!obs.isBlack && !(includeDestructibleInPath && (obs.isDestructible || obs.isBrick))) continue;
                    if (segmentIntersectsExpandedBounds(cx, cy, nx, ny, b, playerRadius)) {
                        edgeBlocked = true;
                        break;
                    }
                }
                if (!edgeBlocked) {
                    visited.add(key);
                    queue.push([nx, ny]);
                }
            }
        }

        if (stopOnReachGoal) return null;
        return bestTier1 || bestTier2 || bestTier3 || bestTier4 || bestTier5 || null;
    }

    function isExoPointReachableFromPlayer(params = {}) {
        const playerX = Number.isFinite(params.playerX) ? params.playerX : 0;
        const playerY = Number.isFinite(params.playerY) ? params.playerY : 0;
        const targetX = Number.isFinite(params.targetX) ? params.targetX : playerX;
        const targetY = Number.isFinite(params.targetY) ? params.targetY : playerY;
        const obstacles = Array.isArray(params.obstacles) ? params.obstacles : [];
        const stepPx = Number.isFinite(params.stepPx) && params.stepPx >= 8 ? params.stepPx : EXO_SPAWN_SPEC.bfsStepPx;
        const playerRadius = Number.isFinite(params.playerRadius) && params.playerRadius >= 1
            ? params.playerRadius
            : EXO_SPAWN_SPEC.playerPathRadiusPx;
        const minBlackClearance = Number.isFinite(params.clearance) && params.clearance >= 1
            ? params.clearance
            : EXO_SPAWN_SPEC.minBlackClearancePx;

        if (!isPointClearForExoShip(targetX, targetY, obstacles, minBlackClearance, {
            includeBlack: true,
            includeDestructible: false,
        })) {
            return false;
        }

        const dx = targetX - playerX;
        const dy = targetY - playerY;
        const dockDist = EXO_SPAWN_SPEC.dockTriggerRadiusPx;
        if (dx * dx + dy * dy <= dockDist * dockDist && isSegmentClearForExoPath(
            playerX, playerY, targetX, targetY, obstacles, playerRadius,
            { includeBlack: true, includeDestructible: false }
        )) {
            return true;
        }

        const bounds = params.bounds || {};
        const minX = Number.isFinite(bounds.minX) ? bounds.minX : Math.min(playerX, targetX) - 1800;
        const maxX = Number.isFinite(bounds.maxX) ? bounds.maxX : Math.max(playerX, targetX) + 1800;
        const minY = Number.isFinite(bounds.minY) ? bounds.minY : Math.min(playerY, targetY) - 1800;
        const maxY = Number.isFinite(bounds.maxY) ? bounds.maxY : Math.max(playerY, targetY) + 1800;
        const maxNodes = Number.isFinite(params.maxNodes) && params.maxNodes > 0
            ? params.maxNodes
            : EXO_SPAWN_SPEC.maxSearchNodes;

        const spatialIndex = buildLocalObstacleSpatialIndex(obstacles, 60);
        const goalTol = Math.max(stepPx * 1.4, dockDist);
        const hit = runExoReachabilitySearch(playerX, playerY, targetX, targetY, spatialIndex, {
            stepPx,
            minX,
            maxX,
            minY,
            maxY,
            maxNodes,
            includeDestructibleInPath: false,
            playerRadius,
            exoClearance: minBlackClearance,
            minBlackClearance,
            stopOnReachGoal: true,
            goalToleranceSq: goalTol * goalTol,
        });
        if (!hit) return false;
        return isSegmentClearForExoPath(
            hit.x, hit.y, targetX, targetY, obstacles, playerRadius,
            { includeBlack: true, includeDestructible: false }
        );
    }

    function findAccessibleExoSpawnPoint(params = {}) {
        const playerX = Number.isFinite(params.playerX) ? params.playerX : 0;
        const playerY = Number.isFinite(params.playerY) ? params.playerY : 0;
        const target = params.targetPoint || { x: playerX, y: playerY };
        const targetX = Number.isFinite(target.x) ? target.x : playerX;
        const targetY = Number.isFinite(target.y) ? target.y : playerY;
        const obstacles = Array.isArray(params.obstacles) ? params.obstacles : [];
        const stepPx = Number.isFinite(params.stepPx) && params.stepPx >= 8 ? params.stepPx : EXO_SPAWN_SPEC.bfsStepPx;
        const playerRadius = Number.isFinite(params.playerRadius) && params.playerRadius >= 1
            ? params.playerRadius
            : EXO_SPAWN_SPEC.playerPathRadiusPx;
        const exoClearance = Number.isFinite(params.clearance) && params.clearance >= 1
            ? params.clearance
            : EXO_SPAWN_SPEC.exoClearancePx;
        const minBlackClearance = Number.isFinite(params.minBlackClearance) && params.minBlackClearance >= 1
            ? Math.min(exoClearance, params.minBlackClearance)
            : Math.min(exoClearance, EXO_SPAWN_SPEC.minBlackClearancePx);
        const maxNodes = Number.isFinite(params.maxNodes) && params.maxNodes > 0
            ? params.maxNodes
            : EXO_SPAWN_SPEC.maxSearchNodes;

        const bounds = params.bounds || {};
        const minX = Number.isFinite(bounds.minX) ? bounds.minX : Math.min(playerX, targetX) - 1800;
        const maxX = Number.isFinite(bounds.maxX) ? bounds.maxX : Math.max(playerX, targetX) + 1800;
        const minY = Number.isFinite(bounds.minY) ? bounds.minY : Math.min(playerY, targetY) - 1800;
        const maxY = Number.isFinite(bounds.maxY) ? bounds.maxY : Math.max(playerY, targetY) + 1800;

        const spatialIndex = buildLocalObstacleSpatialIndex(obstacles, 60);

        // Pass 1: strictly reachable without crossing either black blocks or destructible brick walls
        const passStrict = runExoReachabilitySearch(playerX, playerY, targetX, targetY, spatialIndex, {
            stepPx,
            minX,
            maxX,
            minY,
            maxY,
            maxNodes,
            includeDestructibleInPath: true,
            playerRadius,
            exoClearance,
            minBlackClearance,
        });
        if (passStrict) {
            return { x: passStrict.x, y: passStrict.y, pass: 'strict' };
        }

        // Pass 2: if breakable bricks surround the player, allow crossing bricks while STILL strictly blocking isBlack
        const passBlackOnly = runExoReachabilitySearch(playerX, playerY, targetX, targetY, spatialIndex, {
            stepPx,
            minX,
            maxX,
            minY,
            maxY,
            maxNodes,
            includeDestructibleInPath: false,
            playerRadius,
            exoClearance,
            minBlackClearance,
        });
        if (passBlackOnly) {
            return { x: passBlackOnly.x, y: passBlackOnly.y, pass: 'blackOnly' };
        }

        return null;
    }

    const ENTROPY_CYCLE_SPEC = Object.freeze({
        initialBaseScale: 1.0,
        contractionSlopePerRegion: 0.5,
        decompressionSlopePerRegion: 0.05,
        minDecompressionScale: 0.4,
        defaultLoadRadius: 2,
    });

    function computeContractiveScaleForRegion(regionX, regionY, state = {}) {
        const regionSize = Number.isFinite(state && state.regionSize) && state.regionSize > 0
            ? state.regionSize
            : 600;
        const contractionOrigin = state && state.contractionOrigin;
        if (
            contractionOrigin &&
            typeof contractionOrigin === 'object' &&
            Number.isFinite(contractionOrigin.x) &&
            Number.isFinite(contractionOrigin.y)
        ) {
            const originRegionX = Math.floor(contractionOrigin.x / regionSize);
            const originRegionY = Math.floor(contractionOrigin.y / regionSize);
            const baseScale = Number.isFinite(state.contractionBaseScale)
                ? Math.max(ENTROPY_CYCLE_SPEC.minDecompressionScale, state.contractionBaseScale)
                : ENTROPY_CYCLE_SPEC.initialBaseScale;
            const radiusOffset = Number.isFinite(state.contractionRadiusOffset)
                ? Math.max(0, state.contractionRadiusOffset)
                : ENTROPY_CYCLE_SPEC.defaultLoadRadius;
            const rawDist = Math.abs(regionX - originRegionX) + Math.abs(regionY - originRegionY);
            const effectiveDist = Math.max(0, rawDist - radiusOffset);
            return baseScale + effectiveDist * ENTROPY_CYCLE_SPEC.contractionSlopePerRegion;
        }
        const distanceFromOrigin = Math.abs(regionX) + Math.abs(regionY);
        return ENTROPY_CYCLE_SPEC.initialBaseScale + distanceFromOrigin * ENTROPY_CYCLE_SPEC.contractionSlopePerRegion;
    }

    function computeRegionScaleFactor(regionX, regionY, state = {}) {
        const regionSize = Number.isFinite(state && state.regionSize) && state.regionSize > 0
            ? state.regionSize
            : 600;
        const decompressionOrigin = state && state.decompressionOrigin;
        if (
            state &&
            state.decompressionMode &&
            decompressionOrigin &&
            typeof decompressionOrigin === 'object' &&
            Number.isFinite(decompressionOrigin.x) &&
            Number.isFinite(decompressionOrigin.y)
        ) {
            const originRegionX = Math.floor(decompressionOrigin.x / regionSize);
            const originRegionY = Math.floor(decompressionOrigin.y / regionSize);
            const originBaseScale = computeContractiveScaleForRegion(originRegionX, originRegionY, state);
            const distanceToOrigin = Math.abs(regionX - originRegionX) + Math.abs(regionY - originRegionY);
            return Math.max(
                ENTROPY_CYCLE_SPEC.minDecompressionScale,
                originBaseScale / (1.0 + distanceToOrigin * ENTROPY_CYCLE_SPEC.decompressionSlopePerRegion)
            );
        }
        return computeContractiveScaleForRegion(regionX, regionY, state);
    }

    function createContractiveReversionState(params = {}) {
        const playerX = Number.isFinite(params.playerX) ? params.playerX : 900;
        const playerY = Number.isFinite(params.playerY) ? params.playerY : 900;
        const regionSize = Number.isFinite(params.regionSize) && params.regionSize > 0 ? params.regionSize : 600;
        const loadRadius = Number.isFinite(params.loadRadius) && params.loadRadius >= 0
            ? Math.floor(params.loadRadius)
            : ENTROPY_CYCLE_SPEC.defaultLoadRadius;

        const landingRegionX = Math.floor(playerX / regionSize);
        const landingRegionY = Math.floor(playerY / regionSize);

        let landingScale;
        if (Number.isFinite(params.existingSealedScale) && params.existingSealedScale >= ENTROPY_CYCLE_SPEC.minDecompressionScale) {
            landingScale = params.existingSealedScale;
        } else {
            landingScale = computeRegionScaleFactor(landingRegionX, landingRegionY, {
                regionSize,
                decompressionMode: Boolean(params.decompressionMode),
                decompressionOrigin: params.decompressionOrigin || null,
                contractionOrigin: params.contractionOrigin || null,
                contractionBaseScale: params.contractionBaseScale,
                contractionRadiusOffset: params.contractionRadiusOffset,
            });
        }

        return {
            decompressionMode: false,
            decompressionOrigin: null,
            contractionOrigin: {
                x: Number(playerX.toFixed(2)),
                y: Number(playerY.toFixed(2)),
            },
            contractionBaseScale: Number(Math.max(ENTROPY_CYCLE_SPEC.minDecompressionScale, landingScale).toFixed(4)),
            contractionRadiusOffset: loadRadius,
        };
    }

    function resolvePostBlackTurboShipState(params = {}) {
        const nextDir = params && params.nextColorCycleDirection;
        let bluePlayerActive;
        if (nextDir === 'to-blue' || nextDir === 'to-red') {
            bluePlayerActive = nextDir === 'to-blue';
        } else {
            bluePlayerActive = !Boolean(params && params.preBlackTurboBlueActive);
        }
        return {
            bluePlayerActive,
            shipColorHex: bluePlayerActive ? '#16213e' : '#e94560',
        };
    }

    return {
        SHIP_EFFECTS_SPEC,
        SHIP_HULL_SPEC,
        EXO_BOOSTER_SPEC,
        EXO_SPAWN_SPEC,
        ENTROPY_CYCLE_SPEC,
        computeShipLocalMove,
        computeDirectionalTrails,
        computeIdleHoverOffset,
        computeIdleRedGlow,
        getPlayerShipHullGeometry,
        getPlayerShipPalette,
        getExoBoosterGeometry,
        buildExitTriangleExoShipCanvas,
        pickExoShipLaunchAngle,
        resolveExoShipCanvasRotationRad,
        resolveBlackTurboLaunchAngle,
        createDetachedExoShipState,
        stepDetachedExoShipState,
        resolveShipAudioMode,
        resolveObstacleBounds,
        isPointClearForExoShip,
        segmentIntersectsExpandedBounds,
        isSegmentClearForExoPath,
        isExoPointReachableFromPlayer,
        findAccessibleExoSpawnPoint,
        computeContractiveScaleForRegion,
        computeRegionScaleFactor,
        createContractiveReversionState,
        resolvePostBlackTurboShipState,
    };
});
