// ========== SISTEMA DE DEGRADADO PROGRESIVO REVERSIBLE (NIVEL 32 ↔ ORIGEN) ==========
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.COLOR_SYSTEM = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const MAP_START = Object.freeze({ r: 22, g: 33, b: 62 });
    const PLAYER_COLOR = Object.freeze({ r: 233, g: 69, b: 96 });
    const BLUE_BORDER_ACCENT = Object.freeze({ r: 59, g: 130, b: 246 });

    const MAX_LEVEL = 32;
    const TRANSITION_SPEED = 0.3;

    function clampByte(n) {
        if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
        return Math.max(0, Math.min(255, Math.round(n)));
    }

    function normalizeRgb(rgb, fallback) {
        if (!rgb || typeof rgb !== 'object') {
            return { r: fallback.r, g: fallback.g, b: fallback.b };
        }
        if (
            typeof rgb.r !== 'number' || !Number.isFinite(rgb.r) ||
            typeof rgb.g !== 'number' || !Number.isFinite(rgb.g) ||
            typeof rgb.b !== 'number' || !Number.isFinite(rgb.b)
        ) {
            return { r: fallback.r, g: fallback.g, b: fallback.b };
        }
        return {
            r: clampByte(rgb.r),
            g: clampByte(rgb.g),
            b: clampByte(rgb.b),
        };
    }

    function blendColors(color1, color2, factor) {
        const t = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 0));
        return {
            r: Math.round(color1.r + (color2.r - color1.r) * t),
            g: Math.round(color1.g + (color2.g - color1.g) * t),
            b: Math.round(color1.b + (color2.b - color1.b) * t),
        };
    }

    function rgbToString(rgb) {
        return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    }

    function resolveExploredCount(state) {
        if (!state || typeof state !== 'object') return 1;
        if (state.exploredRegions instanceof Set) {
            return Math.max(1, state.exploredRegions.size);
        }
        if (Array.isArray(state.exploredRegions)) {
            return Math.max(1, state.exploredRegions.length);
        }
        if (typeof state.exploredCount === 'number' && Number.isFinite(state.exploredCount)) {
            return Math.max(1, Math.floor(state.exploredCount));
        }
        return null;
    }

    function getCycleProgress(state) {
        const isObj = Boolean(state && typeof state === 'object');
        const direction = isObj && state.colorCycleDirection === 'to-blue' ? 'to-blue' : 'to-red';
        const anchorCount = isObj && typeof state.colorCycleAnchorCount === 'number' && Number.isFinite(state.colorCycleAnchorCount)
            ? Math.max(1, Math.floor(state.colorCycleAnchorCount))
            : 1;

        const exploredCount = resolveExploredCount(state);
        let stepsExplored;
        if (exploredCount !== null) {
            stepsExplored = Math.max(0, Math.min(MAX_LEVEL, exploredCount - anchorCount));
        } else if (isObj && typeof state.colorCycleLevel === 'number' && Number.isFinite(state.colorCycleLevel)) {
            stepsExplored = Math.max(0, Math.min(MAX_LEVEL, Math.floor(state.colorCycleLevel)));
        } else if (isObj && typeof state.currentLevel === 'number' && Number.isFinite(state.currentLevel)) {
            stepsExplored = Math.max(0, Math.min(MAX_LEVEL, Math.floor(state.currentLevel)));
        } else {
            stepsExplored = 0;
        }

        const defaultStart = direction === 'to-blue' ? PLAYER_COLOR : MAP_START;
        const startRgb = isObj && state.colorCycleStartRgb
            ? normalizeRgb(state.colorCycleStartRgb, defaultStart)
            : { r: defaultStart.r, g: defaultStart.g, b: defaultStart.b };
        const targetRgb = direction === 'to-blue'
            ? { r: MAP_START.r, g: MAP_START.g, b: MAP_START.b }
            : { r: PLAYER_COLOR.r, g: PLAYER_COLOR.g, b: PLAYER_COLOR.b };

        const factor = stepsExplored / MAX_LEVEL;
        const floorColor = blendColors(startRgb, targetRgb, factor);

        return {
            direction,
            anchorCount,
            exploredCount: exploredCount !== null ? exploredCount : anchorCount + stepsExplored,
            stepsExplored,
            factor,
            startRgb,
            targetRgb,
            floorColor,
        };
    }

    function getFloorColorForState(state) {
        return getCycleProgress(state).floorColor;
    }

    function getColorForLevel(levelOrState) {
        if (levelOrState && typeof levelOrState === 'object') {
            return getFloorColorForState(levelOrState);
        }
        const raw = typeof levelOrState === 'number' && Number.isFinite(levelOrState) ? levelOrState : 0;
        const normalizedLevel = Math.max(0, Math.min(raw, MAX_LEVEL));
        if (normalizedLevel === 0) {
            return { r: MAP_START.r, g: MAP_START.g, b: MAP_START.b };
        }
        const factor = normalizedLevel / MAX_LEVEL;
        return blendColors(MAP_START, PLAYER_COLOR, factor);
    }

    function advanceCycleOnBlackTurboFinish(state) {
        const current = getCycleProgress(state);
        const nextDirection = current.direction === 'to-blue' ? 'to-red' : 'to-blue';
        return {
            colorCycleDirection: nextDirection,
            colorCycleAnchorCount: Math.max(1, current.exploredCount),
            colorCycleStartRgb: {
                r: current.floorColor.r,
                g: current.floorColor.g,
                b: current.floorColor.b,
            },
            colorCycleLevel: 0,
        };
    }

    function getLevelBarVisualState(levelOrState) {
        const cycle = (levelOrState && typeof levelOrState === 'object')
            ? getCycleProgress(levelOrState)
            : (() => {
                const raw = typeof levelOrState === 'number' && Number.isFinite(levelOrState) ? levelOrState : 0;
                const steps = Math.max(0, Math.min(raw, MAX_LEVEL));
                const factor = steps / MAX_LEVEL;
                return {
                    direction: 'to-red',
                    anchorCount: 1,
                    exploredCount: 1 + steps,
                    stepsExplored: steps,
                    factor,
                    startRgb: { r: MAP_START.r, g: MAP_START.g, b: MAP_START.b },
                    targetRgb: { r: PLAYER_COLOR.r, g: PLAYER_COLOR.g, b: PLAYER_COLOR.b },
                    floorColor: blendColors(MAP_START, PLAYER_COLOR, factor),
                };
            })();

        const widthPercent = Number(((cycle.stepsExplored / MAX_LEVEL) * 100).toFixed(4));

        if (cycle.direction === 'to-blue') {
            const leftRgb = blendColors(cycle.startRgb, cycle.targetRgb, Math.pow(cycle.factor, 1.35));
            const rightRgb = cycle.floorColor;
            const borderRgb = blendColors(cycle.startRgb, BLUE_BORDER_ACCENT, cycle.factor);
            const wrapperBgRgb = blendColors(cycle.startRgb, cycle.targetRgb, cycle.factor >= 1 ? 1 : 0);

            return {
                direction: 'to-blue',
                stepsExplored: cycle.stepsExplored,
                factor: cycle.factor,
                widthPercent,
                barBackground: `linear-gradient(to right, ${rgbToString(leftRgb)}, ${rgbToString(rightRgb)})`,
                wrapperBackground: rgbToString(wrapperBgRgb),
                wrapperBorderColor: rgbToString(borderRgb),
                wrapperBoxShadow: `0 0 5px rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, 0.5)`,
                floorColor: cycle.floorColor,
            };
        }

        const isDefaultBlueStart =
            cycle.startRgb.r === MAP_START.r &&
            cycle.startRgb.g === MAP_START.g &&
            cycle.startRgb.b === MAP_START.b;
        const leftCss = isDefaultBlueStart ? '#16213e' : rgbToString(cycle.startRgb);
        const rightCss = '#e94560';

        return {
            direction: 'to-red',
            stepsExplored: cycle.stepsExplored,
            factor: cycle.factor,
            widthPercent,
            barBackground: `linear-gradient(to right, ${leftCss}, ${rightCss})`,
            wrapperBackground: 'rgba(10, 10, 26, 0.8)',
            wrapperBorderColor: '#e94560',
            wrapperBoxShadow: '0 0 4px rgba(233, 69, 96, 0.4)',
            floorColor: cycle.floorColor,
        };
    }

    function updateVisualProgress(levelOrState) {
        if (typeof document === 'undefined') return;
        const levelBar = document.getElementById('level-bar');
        const levelBarWrapper = document.getElementById('level-bar-wrapper');
        const visual = getLevelBarVisualState(levelOrState);

        if (levelBar) {
            levelBar.style.width = `${visual.widthPercent}%`;
            levelBar.style.background = visual.barBackground;

            const gs = (typeof gameState !== 'undefined' && gameState)
                ? gameState
                : (typeof window !== 'undefined' ? window.gameState : null);
            const prevStep = gs && Number.isFinite(gs.previousColorCycleLevel)
                ? gs.previousColorCycleLevel
                : (gs && Number.isFinite(gs.previousLevel) ? gs.previousLevel : 0);

            if (visual.stepsExplored > prevStep) {
                levelBar.style.animation = 'none';
                setTimeout(() => {
                    levelBar.style.animation = 'healthShine 1s';
                }, 10);
            }
        }

        if (levelBarWrapper) {
            levelBarWrapper.style.backgroundColor = visual.wrapperBackground;
            levelBarWrapper.style.borderColor = visual.wrapperBorderColor;
            levelBarWrapper.style.boxShadow = visual.wrapperBoxShadow;
        }
    }

    function applyColorTransition(targetColor) {
        if (typeof document === 'undefined') return;
        const transitionEffect = document.getElementById('color-transition');
        if (!transitionEffect || !targetColor) return;

        transitionEffect.style.background = `radial-gradient(circle at center, 
            rgba(${targetColor.r}, ${targetColor.g}, ${targetColor.b}, 0.15) 0%, 
            transparent 70%)`;
        transitionEffect.style.opacity = '0.7';

        setTimeout(() => {
            transitionEffect.style.opacity = '0';
        }, 800);
    }

    return {
        MAP_START,
        PLAYER_COLOR,
        MAX_LEVEL,
        TRANSITION_SPEED,
        getColorForLevel,
        getCycleProgress,
        getFloorColorForState,
        getLevelBarVisualState,
        advanceCycleOnBlackTurboFinish,
        blendColors,
        rgbToString,
        updateVisualProgress,
        applyColorTransition,
    };
});