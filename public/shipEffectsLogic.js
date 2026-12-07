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

    return {
        SHIP_EFFECTS_SPEC,
        SHIP_HULL_SPEC,
        computeShipLocalMove,
        computeDirectionalTrails,
        computeIdleHoverOffset,
        computeIdleRedGlow,
        getPlayerShipHullGeometry,
        getPlayerShipPalette,
        resolveShipAudioMode,
    };
});
