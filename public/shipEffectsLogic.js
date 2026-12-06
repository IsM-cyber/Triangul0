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
        idleAudioVolume: 1.45,
        moveAudioVolume: 2.18,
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

    function resolveShipAudioMode(state) {
        if (!state || !state.gameStarted || !state.gameActive || state.isPaused || state.mergingEnemies) {
            return 'none';
        }
        if (state.isMoving || state.turboActive || state.blackTurboActive) {
            return 'move';
        }
        return 'idle';
    }

    return {
        SHIP_EFFECTS_SPEC,
        computeShipLocalMove,
        computeDirectionalTrails,
        computeIdleHoverOffset,
        computeIdleRedGlow,
        resolveShipAudioMode,
    };
});
