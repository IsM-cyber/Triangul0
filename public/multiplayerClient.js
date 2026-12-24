// ========== CLIENTE MULTIJUGADOR CO-OP (WEBSOCKET + INTERPOLACIÓN) ==========
(function () {
    const SNAPSHOT_INTERVAL_MS = 33; // 30 Hz para jugadores
    const ENEMY_SYNC_INTERVAL_MS = 50; // 20 Hz para enemigos (interpolado a 60+ FPS, 33% menos carga en WAN)
    const RECONNECT_BASE_MS = 700;
    const RECONNECT_MAX_MS = 8000;
    const CLIENT_PLAYER_ID_KEY = 'triangul0_coop_player_id';

    function getOrCreateClientPlayerId() {
        try {
            const existing = sessionStorage.getItem(CLIENT_PLAYER_ID_KEY);
            if (existing && /^[A-Za-z0-9_-]{4,40}$/.test(existing)) {
                return existing;
            }
            const generated = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
            sessionStorage.setItem(CLIENT_PLAYER_ID_KEY, generated);
            return generated;
        } catch (_) {
            return 'p_' + Math.random().toString(36).slice(2, 12);
        }
    }

    function normalizeCode(raw) {
        if (typeof raw !== 'string') return '';
        return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    }

    function normalizeAngleRad(a) {
        let r = a;
        while (r > Math.PI) r -= Math.PI * 2;
        while (r < -Math.PI) r += Math.PI * 2;
        return r;
    }

    function lerpAngleDeg(fromDeg, toDeg, t) {
        const diff = ((toDeg - fromDeg + 540) % 360) - 180;
        return fromDeg + diff * t;
    }

    const listeners = new Set();

    const state = {
        status: 'idle', // idle | connecting | connected | reconnecting | error
        error: null,
        roomCode: null,
        seed: null,
        playerId: getOrCreateClientPlayerId(),
        playerName: 'Piloto',
        color: '#0cc0df',
        slotIndex: 0,
        hostId: null,
        players: [],
        remoteBuffers: new Map(), // id -> { prevX, prevY, prevRot, targetX, targetY, targetRot, lastUpdateMs, meta }
        killedEnemyIds: new Set(),
        latestEnemies: [],
        latestPickups: [],
        latestCorpses: [],
        latestExitTriangles: [],
        activeBlackTurbos: [],
        lastSentEnemyMap: new Map(),
        forceFullEnemySync: true,
        lastSeq: 0,
        seq: 0,
        lastStateSentAt: 0,
        lastSentPlayerX: null,
        lastSentPlayerY: null,
        lastSentVx: 0,
        lastSentVy: 0,
        lastEnemiesSentAt: 0,
        lastFullEnemySyncAt: 0,
        lastEnemyHostSampleAt: 0,
        lastEnemyPosMap: new Map(),
        serverClockOffsetMs: null,
        ws: null,
        reconnectAttempts: 0,
        reconnectTimer: null,
        manualDisconnect: false,
        pendingJoinParams: null,
        exoBatchAnchors: [],
        pendingRegionScales: {},
        regionScaleFlushTimer: null,
    };

    function mapServerTimeToLocal(serverTime, localNow, updateOffset = true) {
        if (!Number.isFinite(serverTime)) return localNow;
        if (updateOffset || !Number.isFinite(state.serverClockOffsetMs)) {
            const sampleOffset = localNow - serverTime;
            if (!Number.isFinite(state.serverClockOffsetMs)) {
                state.serverClockOffsetMs = sampleOffset;
            } else {
                const diff = sampleOffset - state.serverClockOffsetMs;
                // Re-sincronizar solo si el reloj cambió bruscamente (>2.5s); si llega más rápido que antes, ajustar rápido (piso mínimo de latencia)
                if (Math.abs(diff) > 2500) {
                    state.serverClockOffsetMs = sampleOffset;
                } else if (diff < 0) {
                    state.serverClockOffsetMs += diff * 0.25;
                } else {
                    state.serverClockOffsetMs += diff * 0.015;
                }
            }
        }
        const mapped = serverTime + state.serverClockOffsetMs;
        // Evitar timestamps futuros o excesivamente viejos
        return Math.max(localNow - 450, Math.min(localNow + 40, mapped));
    }

    function getSummary() {
        return {
            status: state.status,
            error: state.error,
            roomCode: state.roomCode,
            seed: state.seed,
            playerId: state.playerId,
            playerName: state.playerName,
            color: state.color,
            slotIndex: state.slotIndex,
            hostId: state.hostId,
            isHost: Boolean(state.hostId && state.hostId === state.playerId),
            players: state.players.slice(),
            playerCount: state.players.length,
        };
    }

    function notify() {
        const summary = getSummary();
        for (const fn of listeners) {
            try {
                fn(summary);
            } catch (err) {
                console.error('[MULTIPLAYER_CLIENT listener error]', err);
            }
        }
    }

    function resolveServerEndpoints(rawOverride) {
        const raw = typeof rawOverride === 'string'
            ? rawOverride.trim()
            : (typeof window !== 'undefined' && typeof window.TRIANGUL0_MP_SERVER === 'string'
                ? window.TRIANGUL0_MP_SERVER.trim()
                : '');
        if (!raw) {
            const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            return {
                isExternal: false,
                apiBase: '',
                wsUrl: `${proto}//${window.location.host}/ws/room`,
            };
        }
        const cleaned = raw.replace(/\/+$/, '');
        const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
        const parsed = new URL(withScheme);
        const isSecure = parsed.protocol === 'https:' || parsed.protocol === 'wss:';
        const httpProto = isSecure ? 'https:' : 'http:';
        const wsProto = isSecure ? 'wss:' : 'ws:';
        const basePath = parsed.pathname.replace(/\/+$/, '').replace(/\/ws\/room$/i, '');
        return {
            isExternal: parsed.host !== window.location.host,
            apiBase: `${httpProto}//${parsed.host}${basePath}`,
            wsUrl: `${wsProto}//${parsed.host}${basePath}/ws/room`,
        };
    }

    function buildWsUrl() {
        return resolveServerEndpoints().wsUrl;
    }

    async function fetchRoomJson(pathSuffix, init, isExternal) {
        const timeoutMs = isExternal ? 65000 : 10000;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
            const res = await fetch(pathSuffix, {
                ...(init || {}),
                signal: controller ? controller.signal : undefined,
            });
            const data = await res.json();
            return { res, data };
        } catch (err) {
            if (err && err.name === 'AbortError') {
                throw new Error(
                    isExternal
                        ? 'El servidor multijugador tardó demasiado en despertar. Intenta de nuevo en unos segundos.'
                        : 'Tiempo de espera agotado al contactar el servidor de salas.'
                );
            }
            throw err;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    const MAX_REMOTE_SAMPLES = 14;
    const TELEPORT_SNAP_DIST_SQ = 260 * 260;

    function pushRemoteSample(entry, x, y, rot, vx, vy, sampleTime, seq, updatedAt) {
        if (!Array.isArray(entry.samples)) entry.samples = [];
        const samples = entry.samples;
        const last = samples.length > 0 ? samples[samples.length - 1] : null;
        if (last) {
            // Descartar duplicados exactos (cuando otro jugador disparó un snapshot sin cambios para este)
            const sameSeq = Number.isFinite(seq) && seq > 0 && last.seq === seq;
            const sameUpdated = Number.isFinite(updatedAt) && updatedAt > 0 && last.updatedAt === updatedAt;
            if (sameSeq && sameUpdated) {
                return;
            }
            // Ignorar muestras fuera de orden
            if (Number.isFinite(seq) && seq > 0 && Number.isFinite(last.seq) && seq < last.seq) {
                return;
            }
            const jdx = x - last.x;
            const jdy = y - last.y;
            if (jdx * jdx + jdy * jdy > TELEPORT_SNAP_DIST_SQ) {
                samples.length = 0;
                samples.push({ x, y, rot, vx, vy, t: sampleTime, seq: seq || 0, updatedAt: updatedAt || 0 });
                entry.lastRenderTime = sampleTime;
                return;
            }
            // Asegurar orden temporal estricto aunque lleguen en ráfaga TCP
            const safeT = sampleTime > last.t ? sampleTime : (last.t + 1);
            const dt = safeT - last.t;
            if (dt > 8 && dt < 320) {
                const prevInterval = entry.emaIntervalMs || SNAPSHOT_INTERVAL_MS;
                const jitterSample = Math.abs(dt - prevInterval);
                entry.emaIntervalMs = prevInterval * 0.85 + dt * 0.15;
                entry.jitterMs = (entry.jitterMs || 14) * 0.85 + jitterSample * 0.15;
            }
            samples.push({ x, y, rot, vx, vy, t: safeT, seq: seq || 0, updatedAt: updatedAt || 0 });
        } else {
            samples.push({ x, y, rot, vx, vy, t: sampleTime, seq: seq || 0, updatedAt: updatedAt || 0 });
        }
        if (samples.length > MAX_REMOTE_SAMPLES) {
            samples.shift();
        }
    }

    function syncRemotePlayersFromRoster(roster, serverTime) {
        const now = performance.now();
        const mappedPacketTime = mapServerTimeToLocal(serverTime, now);
        const activeIds = new Set();

        for (let i = 0; i < roster.length; i++) {
            const p = roster[i];
            if (!p || !p.id || p.id === state.playerId) continue;
            activeIds.add(p.id);
            const px = Number.isFinite(p.x) ? p.x : 900;
            const py = Number.isFinite(p.y) ? p.y : 900;
            const prot = Number.isFinite(p.rot) ? p.rot : 0;
            const pvx = Number.isFinite(p.vx) ? p.vx : 0;
            const pvy = Number.isFinite(p.vy) ? p.vy : 0;
            const pSeq = Number.isFinite(p.seq) ? p.seq : 0;
            const pUpdatedAt = Number.isFinite(p.updatedAt) ? p.updatedAt : 0;
            const sampleTime = pUpdatedAt > 0
                ? mapServerTimeToLocal(pUpdatedAt, now, false)
                : mappedPacketTime;

            const existing = state.remoteBuffers.get(p.id);
            if (!existing) {
                state.remoteBuffers.set(p.id, {
                    samples: [{ x: px, y: py, rot: prot, vx: pvx, vy: pvy, t: sampleTime, seq: pSeq, updatedAt: pUpdatedAt }],
                    emaIntervalMs: SNAPSHOT_INTERVAL_MS,
                    jitterMs: 16,
                    smoothDelayMs: 92,
                    lastRenderTime: null,
                    lastEvalNowMs: now,
                    lastUpdateMs: now,
                    meta: p,
                });
            } else {
                const prevMeta = existing.meta;
                const wasAlive = !prevMeta || (prevMeta.alive !== false && Number(prevMeta.hp ?? 99) > 0);
                const nowDead = p.alive === false || Number(p.hp) <= 0;
                const cur = interpolateEntry(existing, now);
                pushRemoteSample(existing, px, py, prot, pvx, pvy, sampleTime, pSeq, pUpdatedAt);
                existing.lastUpdateMs = now;
                existing.meta = p;
                if (wasAlive && nowDead && typeof window.onRemotePlayerDestroyed === 'function') {
                    window.onRemotePlayerDestroyed({
                        playerId: p.id,
                        x: Number.isFinite(p.x) ? p.x : cur.x,
                        y: Number.isFinite(p.y) ? p.y : cur.y,
                        rot: Number.isFinite(p.rot) ? p.rot : cur.rot,
                        bluePlayerActive: Boolean(prevMeta && prevMeta.bluePlayerActive),
                        blackTurboActive: Boolean(prevMeta && prevMeta.blackTurboActive),
                        turboActive: Boolean(prevMeta && prevMeta.turboActive),
                        squadColor: p.color,
                    });
                }
            }
        }

        for (const id of state.remoteBuffers.keys()) {
            if (!activeIds.has(id)) {
                state.remoteBuffers.delete(id);
            }
        }
    }

    function interpolateEntry(entry, nowMs) {
        const samples = entry.samples;
        if (!Array.isArray(samples) || samples.length === 0) {
            return { ...entry.meta };
        }
        if (samples.length === 1) {
            const s = samples[0];
            return { ...entry.meta, x: s.x, y: s.y, rot: s.rot };
        }

        // Suavizado progresivo del retardo de render (evita que renderTime salte hacia atrás en picos de jitter)
        const ema = entry.emaIntervalMs || SNAPSHOT_INTERVAL_MS;
        const jitter = entry.jitterMs || 14;
        const targetDelay = Math.max(55, Math.min(210, ema * 1.45 + jitter * 1.65));
        const curDelay = Number.isFinite(entry.smoothDelayMs) ? entry.smoothDelayMs : targetDelay;
        const dtEval = Number.isFinite(entry.lastEvalNowMs) ? Math.max(0, Math.min(100, nowMs - entry.lastEvalNowMs)) : 16;
        const maxUp = Math.max(0.5, dtEval * 0.08);
        const maxDown = Math.max(0.3, dtEval * 0.045);
        if (targetDelay > curDelay) {
            entry.smoothDelayMs = Math.min(targetDelay, curDelay + maxUp);
        } else {
            entry.smoothDelayMs = Math.max(targetDelay, curDelay - maxDown);
        }
        entry.lastEvalNowMs = nowMs;

        let renderTime = nowMs - entry.smoothDelayMs;
        if (Number.isFinite(entry.lastRenderTime) && Math.abs(renderTime - entry.lastRenderTime) < 1000) {
            // Reloj estrictamente monótono: nunca retroceder al jugador remoto
            renderTime = Math.max(entry.lastRenderTime, renderTime);
        }
        entry.lastRenderTime = renderTime;

        // Antes de la muestra más vieja
        if (renderTime <= samples[0].t) {
            const s = samples[0];
            return { ...entry.meta, x: s.x, y: s.y, rot: s.rot };
        }

        // Interpolación lineal continua entre dos muestras reales bracketing renderTime
        for (let i = 0; i < samples.length - 1; i++) {
            const a = samples[i];
            const b = samples[i + 1];
            if (renderTime >= a.t && renderTime <= b.t) {
                const span = Math.max(1, b.t - a.t);
                const t = (renderTime - a.t) / span;
                return {
                    ...entry.meta,
                    x: a.x + (b.x - a.x) * t,
                    y: a.y + (b.y - a.y) * t,
                    rot: lerpAngleDeg(a.rot, b.rot, t),
                };
            }
        }

        // Extrapolación suave (máx 120ms) con amortiguación cuadrática cuando hay retraso puntual de red
        const last = samples[samples.length - 1];
        const prev = samples[samples.length - 2];
        const extraMs = Math.max(0, Math.min(120, renderTime - last.t));
        const extraSec = extraMs / 1000;
        const sampleDtSec = Math.max(0.016, (last.t - prev.t) / 1000);
        const derivedVx = (last.x - prev.x) / sampleDtSec;
        const derivedVy = (last.y - prev.y) / sampleDtSec;
        const useVx = Number.isFinite(last.vx) && Math.abs(last.vx) > 0.5 ? last.vx : derivedVx;
        const useVy = Number.isFinite(last.vy) && Math.abs(last.vy) > 0.5 ? last.vy : derivedVy;
        const speedSq = useVx * useVx + useVy * useVy;
        const normExtra = extraMs / 120;
        const damp = Math.max(0.15, 1 - normExtra * normExtra * 0.85);
        const clampedVx = speedSq > 1600 * 1600 ? 0 : useVx;
        const clampedVy = speedSq > 1600 * 1600 ? 0 : useVy;
        return {
            ...entry.meta,
            x: last.x + clampedVx * extraSec * damp,
            y: last.y + clampedVy * extraSec * damp,
            rot: last.rot,
        };
    }

    function sendRaw(payload) {
        if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return false;
        try {
            state.ws.send(JSON.stringify(payload));
            return true;
        } catch (_) {
            return false;
        }
    }

    function openWebSocket(joinPayload, isReconnect = false) {
        return new Promise((resolve, reject) => {
            if (state.reconnectTimer) {
                clearTimeout(state.reconnectTimer);
                state.reconnectTimer = null;
            }
            if (state.ws) {
                try {
                    state.ws.onclose = null;
                    state.ws.onerror = null;
                    state.ws.onmessage = null;
                    state.ws.close();
                } catch (_) {}
                state.ws = null;
            }

            state.manualDisconnect = false;
            state.status = isReconnect ? 'reconnecting' : 'connecting';
            state.error = null;
            state.pendingJoinParams = joinPayload;
            notify();

            let settled = false;
            const wsEndpoints = resolveServerEndpoints();
            const handshakeTimeoutMs = wsEndpoints.isExternal ? 15000 : 6000;
            const ws = new WebSocket(wsEndpoints.wsUrl);
            state.ws = ws;

            const timeoutId = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    try { ws.close(); } catch (_) {}
                    state.status = 'error';
                    state.error = 'Tiempo de espera agotado al conectar con la sala.';
                    notify();
                    reject(new Error(state.error));
                }
            }, handshakeTimeoutMs);

            ws.onopen = () => {
                sendRaw({
                    type: 'room:join',
                    roomCode: joinPayload.roomCode,
                    playerId: state.playerId,
                    name: joinPayload.playerName || state.playerName,
                    create: Boolean(joinPayload.create),
                    seed: joinPayload.seed,
                    centralRegionTemplate: joinPayload.centralRegionTemplate || null,
                    destroyedBricks: joinPayload.destroyedBricks,
                    extraBases: joinPayload.extraBases,
                    regionScales: joinPayload.regionScales,
                    entropyState: joinPayload.entropyState,
                    colorCycleDirection: joinPayload.colorCycleDirection,
                    colorCycleAnchorCount: joinPayload.colorCycleAnchorCount,
                });
            };

            ws.onmessage = (event) => {
                let msg;
                try {
                    msg = JSON.parse(event.data);
                } catch (_) {
                    return;
                }
                if (!msg || typeof msg !== 'object') return;

                if (msg.type === 'room:error') {
                    const errMsg = msg.error || 'No se pudo entrar a la sala.';
                    if (!settled) {
                        settled = true;
                        clearTimeout(timeoutId);
                        state.status = 'error';
                        state.error = errMsg;
                        notify();
                        reject(new Error(errMsg));
                    }
                    return;
                }

                if (msg.type === 'room:welcome') {
                    state.status = 'connected';
                    state.error = null;
                    state.reconnectAttempts = 0;
                    state.roomCode = msg.roomCode;
                    state.seed = msg.seed;
                    state.playerId = msg.playerId;
                    state.playerName = msg.name;
                    state.color = msg.color || '#0cc0df';
                    state.slotIndex = Number(msg.slotIndex || 0);
                    state.hostId = msg.hostId || null;
                    state.players = Array.isArray(msg.players) ? msg.players : [];
                    const welcomeSampleTime = mapServerTimeToLocal(msg.serverTime, performance.now());
                    syncRemotePlayersFromRoster(state.players, msg.serverTime);
                    state.killedEnemyIds = new Set(Array.isArray(msg.killedEnemyIds) ? msg.killedEnemyIds : []);
                    state.latestEnemies = Array.isArray(msg.enemies) ? msg.enemies.slice() : [];
                    state.latestPickups = Array.isArray(msg.pickups) ? msg.pickups.slice() : [];
                    state.latestCorpses = Array.isArray(msg.corpses) ? msg.corpses.slice(-250) : [];
                    state.latestExitTriangles = Array.isArray(msg.exitTriangles) ? msg.exitTriangles.slice() : [];
                    state.activeBlackTurbos = Array.isArray(msg.activeBlackTurbos) ? msg.activeBlackTurbos.slice() : [];

                    if (window.gameState) {
                        window.gameState.roomCode = state.roomCode;
                        window.gameState.localPlayerId = state.playerId;
                        window.gameState.squadColor = state.color;
                        if (isReconnect) {
                            if (typeof window.applyRemoteEntropyUpdated === 'function') {
                                window.applyRemoteEntropyUpdated(msg.entropyState, msg.regionScales);
                            } else if (msg.regionScales && typeof window.applyRemoteRegionScales === 'function') {
                                window.applyRemoteRegionScales(msg.regionScales);
                            }
                            if (msg.damagedBricks && typeof msg.damagedBricks === 'object' && typeof window.applyRemoteBrickDamaged === 'function') {
                                Object.entries(msg.damagedBricks).forEach(([brickKey, health]) => {
                                    window.applyRemoteBrickDamaged({ brickKey, health, silentFx: true });
                                });
                            }
                            if (Array.isArray(msg.destroyedBricks) && typeof window.applyRemoteBrickDestroyed === 'function') {
                                msg.destroyedBricks.forEach((bk) => window.applyRemoteBrickDestroyed(bk));
                            }
                            if (Array.isArray(msg.shipWrecks) && typeof window.applyRemoteShipWreck === 'function') {
                                msg.shipWrecks.forEach((w) => window.applyRemoteShipWreck(w));
                            }
                            if (Array.isArray(msg.extraBases) && typeof window.applyRemoteBaseCreated === 'function') {
                                msg.extraBases.forEach((b) => window.applyRemoteBaseCreated({
                                    x: b.x,
                                    y: b.y,
                                    defenseLevel: b.defenseLevel,
                                    colorCycleDirection: msg.colorCycleDirection,
                                    colorCycleAnchorCount: msg.colorCycleAnchorCount,
                                }));
                            }
                            if (Array.isArray(msg.enemies) && typeof window.syncRemoteEnemiesFromServer === 'function' && state.hostId !== state.playerId) {
                                window.syncRemoteEnemiesFromServer(msg.enemies, welcomeSampleTime);
                            }
                            if (Array.isArray(msg.pickups) && typeof window.applyRemotePickupSpawned === 'function') {
                                msg.pickups.forEach((pk) => window.applyRemotePickupSpawned(pk));
                            }
                        }
                        if (state.latestCorpses.length > 0 && typeof window.applyRemoteCorpseList === 'function') {
                            window.applyRemoteCorpseList(state.latestCorpses);
                        }
                        if (state.latestExitTriangles.length > 0 && typeof window.applySyncedExitTriangles === 'function') {
                            window.applySyncedExitTriangles(state.latestExitTriangles, { isWelcome: true });
                        }
                        if (typeof window.handleRemoteExoUpdated === 'function') {
                            window.handleRemoteExoUpdated({
                                exitTriangles: state.latestExitTriangles,
                                activeBlackTurbos: state.activeBlackTurbos,
                                reason: 'welcome',
                            });
                        }
                        state.exoBatchAnchors = Array.isArray(msg.exoBatchAnchors) ? msg.exoBatchAnchors.slice() : [];
                        if (state.exoBatchAnchors.length > 0 && typeof window.applySyncedExoAnchors === 'function') {
                            window.applySyncedExoAnchors(state.exoBatchAnchors);
                        }
                    }

                    notify();
                    if (!settled) {
                        settled = true;
                        clearTimeout(timeoutId);
                        resolve(msg);
                    }
                    return;
                }

                if (msg.type === 'room:presence') {
                    state.hostId = msg.hostId || state.hostId;
                    state.players = Array.isArray(msg.players) ? msg.players : [];
                    syncRemotePlayersFromRoster(state.players);
                    if (msg.action === 'joined' && state.hostId === state.playerId) {
                        state.forceFullEnemySync = true;
                        state.lastEnemiesSentAt = 0;
                    }
                    notify();
                    return;
                }

                if (msg.type === 'room:snapshot') {
                    const localNow = performance.now();
                    if (Array.isArray(msg.players)) {
                        state.players = msg.players;
                        syncRemotePlayersFromRoster(msg.players, msg.serverTime);
                    }
                    if (Array.isArray(msg.enemies)) {
                        const enemySampleTime = mapServerTimeToLocal(msg.serverTime, localNow);
                        state.latestEnemies = msg.enemies.slice();
                        if (
                            state.hostId !== state.playerId &&
                            typeof window.syncRemoteEnemiesFromServer === 'function'
                        ) {
                            window.syncRemoteEnemiesFromServer(msg.enemies, enemySampleTime);
                        }
                    }
                    return;
                }

                if (msg.type === 'enemies:full') {
                    if (Array.isArray(msg.enemies)) {
                        const enemySampleTime = mapServerTimeToLocal(msg.serverTime, performance.now());
                        state.latestEnemies = msg.enemies.slice();
                        if (
                            state.hostId !== state.playerId &&
                            typeof window.syncRemoteEnemiesFromServer === 'function'
                        ) {
                            window.syncRemoteEnemiesFromServer(msg.enemies, enemySampleTime);
                        }
                    }
                    return;
                }

                if (msg.type === 'enemies:delta') {
                    const updated = Array.isArray(msg.enemies) ? msg.enemies : [];
                    const removed = Array.isArray(msg.removedIds) ? msg.removedIds : [];
                    if (updated.length > 0 || removed.length > 0) {
                        const enemySampleTime = mapServerTimeToLocal(msg.serverTime, performance.now());
                        const removedSet = removed.length > 0 ? new Set(removed) : null;
                        const byId = new Map();
                        for (let i = 0; i < state.latestEnemies.length; i++) {
                            const existing = state.latestEnemies[i];
                            if (!existing || !existing.id) continue;
                            if (removedSet && removedSet.has(existing.id)) continue;
                            byId.set(existing.id, existing);
                        }
                        for (let i = 0; i < updated.length; i++) {
                            const u = updated[i];
                            if (u && u.id) byId.set(u.id, u);
                        }
                        state.latestEnemies = Array.from(byId.values());
                        if (
                            state.hostId !== state.playerId &&
                            typeof window.applyRemoteEnemiesDelta === 'function'
                        ) {
                            window.applyRemoteEnemiesDelta(updated, removed, enemySampleTime);
                        }
                    }
                    return;
                }

                if (msg.type === 'fx:muzzle') {
                    if (msg.playerId !== state.playerId && window.WEAPON_SYSTEM && typeof window.WEAPON_SYSTEM.spawnRemoteWeaponShot === 'function') {
                        window.WEAPON_SYSTEM.spawnRemoteWeaponShot(msg);
                    }
                    return;
                }

                if (msg.type === 'brick:damaged') {
                    if (msg.playerId !== state.playerId && typeof window.applyRemoteBrickDamaged === 'function') {
                        window.applyRemoteBrickDamaged(msg);
                    }
                    return;
                }

                if (msg.type === 'brick:destroyed') {
                    if (msg.playerId !== state.playerId && typeof window.applyRemoteBrickDestroyed === 'function') {
                        window.applyRemoteBrickDestroyed(msg.brickKey);
                    }
                    return;
                }

                if (msg.type === 'player:destroyed') {
                    if (msg.playerId !== state.playerId && typeof window.onRemotePlayerDestroyed === 'function') {
                        window.onRemotePlayerDestroyed(msg);
                    }
                    return;
                }

                if (msg.type === 'base:created') {
                    if (msg.playerId !== state.playerId && typeof window.applyRemoteBaseCreated === 'function') {
                        window.applyRemoteBaseCreated(msg);
                    }
                    return;
                }

                if (msg.type === 'region:scales') {
                    if (msg.playerId !== state.playerId && typeof window.applyRemoteRegionScales === 'function') {
                        window.applyRemoteRegionScales(msg.scales);
                    }
                    return;
                }

                if (msg.type === 'entropy:updated') {
                    if (msg.playerId !== state.playerId && typeof window.applyRemoteEntropyUpdated === 'function') {
                        window.applyRemoteEntropyUpdated(msg.entropyState, msg.scales);
                    }
                    return;
                }

                if (msg.type === 'enemy:damaged') {
                    if (typeof window.applyRemoteEnemyDamaged === 'function') {
                        window.applyRemoteEnemyDamaged(msg);
                    }
                    return;
                }

                if (msg.type === 'enemy:killed') {
                    if (msg.enemyId) {
                        state.killedEnemyIds.add(msg.enemyId);
                        state.latestEnemies = state.latestEnemies.filter((e) => e && e.id !== msg.enemyId);
                        if (
                            msg.enemyType &&
                            msg.enemyType !== 'mini-worm' &&
                            Number.isFinite(Number(msg.x)) &&
                            Number.isFinite(Number(msg.y)) &&
                            !state.latestCorpses.some((c) => c && c.id === msg.enemyId)
                        ) {
                            if (state.latestCorpses.length >= 250) state.latestCorpses.shift();
                            state.latestCorpses.push({
                                id: msg.enemyId,
                                enemyType: msg.enemyType,
                                x: Number(msg.x),
                                y: Number(msg.y),
                                impactAngle: Number.isFinite(Number(msg.impactAngle)) ? Number(msg.impactAngle) : 0,
                                createdAt: Date.now(),
                            });
                        }
                    }
                    if (typeof window.applyRemoteEnemyKilled === 'function') {
                        window.applyRemoteEnemyKilled(msg);
                    }
                    return;
                }

                if (msg.type === 'fx:acid') {
                    if (msg.playerId !== state.playerId && typeof window.applyRemoteAcidVolley === 'function') {
                        window.applyRemoteAcidVolley(msg.volley);
                    }
                    return;
                }

                if (msg.type === 'pickup:spawned') {
                    if (msg.id) {
                        state.latestPickups = state.latestPickups.filter((p) => p && p.id !== msg.id);
                        state.latestPickups.push(msg);
                    }
                    if (typeof window.applyRemotePickupSpawned === 'function') {
                        window.applyRemotePickupSpawned(msg);
                    }
                    return;
                }

                if (msg.type === 'pickup:collected') {
                    if (msg.pickupId) {
                        state.latestPickups = state.latestPickups.filter((p) => p && p.id !== msg.pickupId);
                    }
                    if (typeof window.applyRemotePickupCollected === 'function') {
                        window.applyRemotePickupCollected(msg);
                    }
                    return;
                }

                if (msg.type === 'exo:spawned') {
                    if (Array.isArray(msg.exitTriangles)) {
                        state.latestExitTriangles = msg.exitTriangles.slice();
                    }
                    if (Array.isArray(msg.activeBlackTurbos)) {
                        state.activeBlackTurbos = msg.activeBlackTurbos.slice();
                    }
                    if (Array.isArray(msg.exitTriangles) && typeof window.applySyncedExitTriangles === 'function') {
                        window.applySyncedExitTriangles(msg.exitTriangles, {
                            isSpawnEvent: true,
                            triggeredBy: msg.triggeredBy,
                            playerCount: msg.playerCount,
                        });
                    }
                    return;
                }

                if (msg.type === 'exo:claimed') {
                    if (Array.isArray(msg.exitTriangles)) {
                        state.latestExitTriangles = msg.exitTriangles.slice();
                    }
                    if (Array.isArray(msg.activeBlackTurbos)) {
                        state.activeBlackTurbos = msg.activeBlackTurbos.slice();
                    }
                    if (typeof window.handleRemoteExitTriangleClaimed === 'function') {
                        window.handleRemoteExitTriangleClaimed(msg);
                    }
                    return;
                }

                if (msg.type === 'exo:updated') {
                    if (Array.isArray(msg.exitTriangles)) {
                        state.latestExitTriangles = msg.exitTriangles.slice();
                    }
                    if (Array.isArray(msg.activeBlackTurbos)) {
                        state.activeBlackTurbos = msg.activeBlackTurbos.slice();
                    }
                    if (msg.cancelledPlayerId) {
                        const cancelledEntry = state.remoteBuffers.get(msg.cancelledPlayerId);
                        if (cancelledEntry && cancelledEntry.meta) {
                            cancelledEntry.meta = {
                                ...cancelledEntry.meta,
                                blackTurboActive: false,
                                turboActive: false,
                            };
                        }
                    }
                    if (typeof window.handleRemoteExoUpdated === 'function') {
                        window.handleRemoteExoUpdated(msg);
                    }
                    return;
                }

                if (msg.type === 'exo:anchored') {
                    if (msg.batchId) {
                        state.exoBatchAnchors = state.exoBatchAnchors.filter((a) => a && a.batchId !== msg.batchId);
                        state.exoBatchAnchors.push(msg);
                        if (state.exoBatchAnchors.length > 6) {
                            state.exoBatchAnchors.shift();
                        }
                    }
                    if (typeof window.handleRemoteExoAnchored === 'function') {
                        window.handleRemoteExoAnchored(msg);
                    }
                    return;
                }
            };

            ws.onclose = () => {
                clearTimeout(timeoutId);
                if (!settled) {
                    settled = true;
                    state.status = 'error';
                    state.error = state.error || 'Conexión cerrada con el servidor.';
                    notify();
                    reject(new Error(state.error));
                    return;
                }
                if (state.manualDisconnect || !state.roomCode || !state.pendingJoinParams) {
                    return;
                }
                state.status = 'reconnecting';
                notify();
                const attempt = state.reconnectAttempts++;
                const delay = Math.min(RECONNECT_MAX_MS, Math.round(RECONNECT_BASE_MS * Math.pow(1.6, attempt)));
                state.reconnectTimer = setTimeout(() => {
                    if (state.manualDisconnect || !state.pendingJoinParams) return;
                    openWebSocket(state.pendingJoinParams, true).catch(() => {});
                }, delay);
            };

            ws.onerror = () => {
                // onclose handles cleanup / retry
            };
        });
    }

    const MULTIPLAYER_CLIENT = {
        subscribe(fn) {
            if (typeof fn !== 'function') return () => {};
            listeners.add(fn);
            fn(getSummary());
            return () => listeners.delete(fn);
        },

        getSummary,

        isInRoom() {
            return Boolean(state.roomCode && (state.status === 'connected' || state.status === 'reconnecting' || state.status === 'connecting'));
        },

        isConnected() {
            return Boolean(state.roomCode && state.status === 'connected' && state.ws && state.ws.readyState === WebSocket.OPEN);
        },

        getLocalPlayerId() {
            return state.playerId;
        },

        getRemotePlayersSnapshot(nowMs = performance.now(), options = null) {
            if (!state.roomCode || state.remoteBuffers.size === 0) return [];
            const includeDead = Boolean(options && options.includeDead);
            const list = [];
            for (const entry of state.remoteBuffers.values()) {
                if (!includeDead && entry.meta && (entry.meta.alive === false || Number(entry.meta.hp) <= 0)) {
                    continue;
                }
                list.push(interpolateEntry(entry, nowMs));
            }
            return list;
        },

        async createRoom(options = {}) {
            const playerName = (options.playerName || state.playerName || '').trim() || `Piloto-${state.playerId.slice(-4).toUpperCase()}`;
            state.playerName = playerName;

            const endpoints = resolveServerEndpoints();
            if (endpoints.isExternal) {
                state.status = 'connecting';
                state.error = null;
                notify();
            }

            const { res, data } = await fetchRoomJson(
                `${endpoints.apiBase}/api/rooms`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        seed: options.seed,
                        centralRegionTemplate: options.centralRegionTemplate || null,
                        destroyedBricks: options.destroyedBricks,
                        extraBases: options.extraBases,
                        regionScales: options.regionScales,
                        entropyState: options.entropyState,
                        colorCycleDirection: options.colorCycleDirection,
                        colorCycleAnchorCount: options.colorCycleAnchorCount,
                    }),
                },
                endpoints.isExternal
            );
            if (!res.ok || !data.room) {
                if (!endpoints.isExternal && window.location.hostname.endsWith('.vercel.app') && (res.status === 404 || res.status === 503)) {
                    throw new Error('Falta configurar VITE_MP_SERVER_URL en Vercel apuntando al servidor WebSocket (Render) y volver a desplegar.');
                }
                throw new Error(data.error || 'No se pudo crear la sala.');
            }

            const welcome = await openWebSocket({
                roomCode: data.room.code,
                playerName,
                create: false,
                seed: data.room.seed,
                centralRegionTemplate: options.centralRegionTemplate || null,
                destroyedBricks: options.destroyedBricks,
                extraBases: options.extraBases,
                regionScales: options.regionScales,
                entropyState: options.entropyState,
                colorCycleDirection: options.colorCycleDirection,
                colorCycleAnchorCount: options.colorCycleAnchorCount,
            });

            return welcome;
        },

        async joinRoom(options = {}) {
            const code = normalizeCode(options.roomCode);
            if (code.length !== 4) {
                throw new Error('Ingresa un código de sala válido de 4 caracteres.');
            }
            const playerName = (options.playerName || state.playerName || '').trim() || `Piloto-${state.playerId.slice(-4).toUpperCase()}`;
            state.playerName = playerName;

            const endpoints = resolveServerEndpoints();
            if (endpoints.isExternal) {
                state.status = 'connecting';
                state.error = null;
                notify();
            }

            const { res: checkRes, data: checkData } = await fetchRoomJson(
                `${endpoints.apiBase}/api/rooms/${encodeURIComponent(code)}`,
                undefined,
                endpoints.isExternal
            );
            if (!checkRes.ok || !checkData.room) {
                if (!endpoints.isExternal && window.location.hostname.endsWith('.vercel.app') && (checkRes.status === 404 || checkRes.status === 503)) {
                    throw new Error('Falta configurar VITE_MP_SERVER_URL en Vercel apuntando al servidor WebSocket (Render) y volver a desplegar.');
                }
                throw new Error(checkData.error || 'Sala no encontrada.');
            }

            const welcome = await openWebSocket({
                roomCode: code,
                playerName,
                create: false,
            });

            return welcome;
        },

        leaveRoom() {
            state.manualDisconnect = true;
            if (state.reconnectTimer) {
                clearTimeout(state.reconnectTimer);
                state.reconnectTimer = null;
            }
            if (state.ws && state.ws.readyState === WebSocket.OPEN) {
                sendRaw({ type: 'room:leave' });
            }
            if (state.ws) {
                try {
                    state.ws.onclose = null;
                    state.ws.close();
                } catch (_) {}
                state.ws = null;
            }
            state.status = 'idle';
            state.error = null;
            state.roomCode = null;
            state.seed = null;
            state.hostId = null;
            state.players = [];
            state.remoteBuffers.clear();
            state.killedEnemyIds.clear();
            state.latestEnemies = [];
            state.latestPickups = [];
            state.latestCorpses = [];
            state.latestExitTriangles = [];
            state.activeBlackTurbos = [];
            state.lastSentEnemyMap.clear();
            state.lastEnemyPosMap.clear();
            state.lastSentPlayerX = null;
            state.lastSentPlayerY = null;
            state.lastFullEnemySyncAt = 0;
            state.lastEnemyHostSampleAt = 0;
            state.serverClockOffsetMs = null;
            state.forceFullEnemySync = true;
            state.lastEnemiesSentAt = 0;
            state.pendingJoinParams = null;
            state.exoBatchAnchors = [];
            state.pendingRegionScales = {};
            if (state.regionScaleFlushTimer) {
                clearTimeout(state.regionScaleFlushTimer);
                state.regionScaleFlushTimer = null;
            }
            if (typeof window.resetEnemySyncTimeline === 'function') {
                window.resetEnemySyncTimeline();
            }
            if (window.gameState) {
                window.gameState.roomCode = null;
                window.gameState.remotePlayers = [];
                window.gameState.activeExoBatchId = null;
                window.gameState.blackTurboTarget = null;
            }
            notify();
        },

        isHost() {
            return Boolean(this.isInRoom() && state.hostId && state.hostId === state.playerId);
        },

        hasKilledEnemy(enemyId) {
            return Boolean(enemyId && state.killedEnemyIds.has(enemyId));
        },

        markEnemyKilledLocally(enemyId) {
            if (!enemyId) return;
            state.killedEnemyIds.add(enemyId);
        },

        sendTemplateIfHost(centralRegionTemplate) {
            if (!this.isConnected()) return;
            if (state.hostId !== state.playerId) return;
            if (!centralRegionTemplate || !Array.isArray(centralRegionTemplate.obstacles) || centralRegionTemplate.obstacles.length === 0) return;
            sendRaw({
                type: 'room:template',
                centralRegionTemplate,
            });
        },

        maybeSendPlayerState(gs, nowMs = performance.now(), force = false) {
            if (!gs || !gs.gameStarted || !this.isConnected()) return;
            const elapsedMs = nowMs - state.lastStateSentAt;
            if (!force && elapsedMs < SNAPSHOT_INTERVAL_MS) return;

            let vx = 0;
            let vy = 0;
            if (state.lastSentPlayerX !== null && state.lastSentPlayerY !== null && elapsedMs > 4 && elapsedMs < 350) {
                const dtSec = elapsedMs / 1000;
                const rawVx = (gs.playerX - state.lastSentPlayerX) / dtSec;
                const rawVy = (gs.playerY - state.lastSentPlayerY) / dtSec;
                if (Math.hypot(rawVx, rawVy) < 2400) {
                    vx = state.lastSentVx * 0.35 + rawVx * 0.65;
                    vy = state.lastSentVy * 0.35 + rawVy * 0.65;
                }
            }
            state.lastStateSentAt = nowMs;
            state.lastSentPlayerX = gs.playerX;
            state.lastSentPlayerY = gs.playerY;
            state.lastSentVx = vx;
            state.lastSentVy = vy;
            state.seq += 1;

            const vs = gs.shipVisualState || {};
            const hpVal = Number.isFinite(gs.playerLives) ? Math.max(0, gs.playerLives) : 0;
            const isAlive = Boolean(gs.gameActive && hpVal > 0);

            sendRaw({
                type: 'player:state',
                seq: state.seq,
                x: Math.round(gs.playerX * 100) / 100,
                y: Math.round(gs.playerY * 100) / 100,
                rot: gs.playerRotation || 0,
                vx: Math.round(vx * 10) / 10,
                vy: Math.round(vy * 10) / 10,
                weaponId: window.WEAPON_SYSTEM && window.WEAPON_SYSTEM.currentWeapon ? window.WEAPON_SYSTEM.currentWeapon.id : 0,
                hp: hpVal,
                alive: isAlive,
                turboActive: Boolean(gs.turboActive),
                blackTurboActive: Boolean(gs.blackTurboActive),
                bluePlayerActive: Boolean(gs.bluePlayerActive),
                shipVisualState: {
                    isIdle: vs.isIdle !== undefined ? Boolean(vs.isIdle) : true,
                    isMoving: Boolean(vs.isMoving),
                    idleBlend: Number.isFinite(vs.idleBlend) ? vs.idleBlend : 1,
                    rearTrail: Number.isFinite(vs.rearTrail) ? vs.rearTrail : 0,
                    leftTrail: Number.isFinite(vs.leftTrail) ? vs.leftTrail : 0,
                    rightTrail: Number.isFinite(vs.rightTrail) ? vs.rightTrail : 0,
                    leftReverseBlend: Number.isFinite(vs.leftReverseBlend) ? vs.leftReverseBlend : 0,
                    rightReverseBlend: Number.isFinite(vs.rightReverseBlend) ? vs.rightReverseBlend : 0,
                    isReversing: Boolean(vs.isReversing),
                },
            });
        },

        sendMuzzleFx(payload) {
            if (!this.isConnected() || !payload) return;
            sendRaw({
                type: 'fx:muzzle',
                ...payload,
            });
        },

        sendBrickDamaged(brickKey, health, hitX, hitY) {
            if (!this.isConnected() || !brickKey) return;
            const parsedHealth = Number(health);
            if (!Number.isFinite(parsedHealth) || parsedHealth <= 0) return;
            sendRaw({
                type: 'brick:damage',
                brickKey,
                health: Math.round(parsedHealth * 100) / 100,
                hitX: Number.isFinite(hitX) ? Math.round(hitX * 10) / 10 : undefined,
                hitY: Number.isFinite(hitY) ? Math.round(hitY * 10) / 10 : undefined,
            });
        },

        sendBrickDestroyed(brickKey) {
            if (!this.isConnected() || !brickKey) return;
            sendRaw({
                type: 'brick:destroy',
                brickKey,
            });
        },

        flushPendingRegionScales() {
            if (state.regionScaleFlushTimer) {
                clearTimeout(state.regionScaleFlushTimer);
                state.regionScaleFlushTimer = null;
            }
            const scales = state.pendingRegionScales;
            const keys = scales ? Object.keys(scales) : [];
            if (keys.length === 0) return {};
            state.pendingRegionScales = {};
            if (this.isConnected()) {
                sendRaw({
                    type: 'region:scales',
                    scales,
                });
            }
            return scales;
        },

        sendRegionScale(regionKey, scale) {
            if (!regionKey || !/^-?\d+,-?\d+$/.test(regionKey)) return;
            const parsed = Number(scale);
            if (!Number.isFinite(parsed)) return;
            if (!this.isConnected()) return;
            state.pendingRegionScales[regionKey] = Math.round(Math.min(1000, Math.max(0.4, parsed)) * 10000) / 10000;
            if (!state.regionScaleFlushTimer) {
                state.regionScaleFlushTimer = setTimeout(() => {
                    this.flushPendingRegionScales();
                }, 40);
            }
        },

        sendEntropyState(entropyState, scales) {
            if (!this.isConnected() || !entropyState || typeof entropyState !== 'object') return;
            const flushed = this.flushPendingRegionScales();
            const mergedScales = {
                ...flushed,
                ...(scales && typeof scales === 'object' ? scales : {}),
            };
            sendRaw({
                type: 'entropy:update',
                entropyState,
                scales: Object.keys(mergedScales).length > 0 ? mergedScales : undefined,
            });
        },

        sendBaseCreated(payload) {
            if (!this.isConnected() || !payload) return;
            const flushed = this.flushPendingRegionScales();
            const mergedScales = {
                ...flushed,
                ...(payload.regionScales && typeof payload.regionScales === 'object' ? payload.regionScales : {}),
            };
            sendRaw({
                type: 'base:create',
                x: payload.x,
                y: payload.y,
                defenseLevel: Number.isFinite(Number(payload.defenseLevel)) ? Math.max(0, Math.floor(Number(payload.defenseLevel))) : 0,
                colorCycleDirection: payload.colorCycleDirection,
                colorCycleAnchorCount: payload.colorCycleAnchorCount,
                entropyState: payload.entropyState || undefined,
                regionScales: Object.keys(mergedScales).length > 0 ? mergedScales : undefined,
            });
        },

        getLatestEnemies() {
            return Array.isArray(state.latestEnemies) ? state.latestEnemies.slice() : [];
        },

        getLatestPickups() {
            return Array.isArray(state.latestPickups) ? state.latestPickups.slice() : [];
        },

        getLatestCorpses() {
            return Array.isArray(state.latestCorpses) ? state.latestCorpses.slice() : [];
        },

        getLatestExitTriangles() {
            return Array.isArray(state.latestExitTriangles) ? state.latestExitTriangles.slice() : [];
        },

        getActiveBlackTurbos() {
            return Array.isArray(state.activeBlackTurbos) ? state.activeBlackTurbos.slice() : [];
        },

        maybeSendEnemiesSync(enemies, nowMs = performance.now(), force = false) {
            if (!this.isConnected() || !this.isHost()) return;
            const elapsedMs = nowMs - state.lastEnemiesSentAt;
            if (!force && !state.forceFullEnemySync && elapsedMs < ENEMY_SYNC_INTERVAL_MS) return;
            const dtSec = state.lastEnemyHostSampleAt > 0
                ? Math.max(0.016, Math.min(0.25, (nowMs - state.lastEnemyHostSampleAt) / 1000))
                : 0.05;
            state.lastEnemiesSentAt = nowMs;
            state.lastEnemyHostSampleAt = nowMs;

            // Solo enviar lista completa al iniciar, forzar o cuando entra un jugador nuevo (nunca en timer periódico que bloquea TCP)
            const sendFull = Boolean(force || state.forceFullEnemySync || state.lastSentEnemyMap.size === 0);
            const activeList = [];
            const inactiveList = [];
            const defaultHitsByType = {
                orange: 1,
                fuchsia: 25,
                blue: 65,
                green: 100,
                violet: 50,
            };
            const toWire = (cur) => {
                const wire = {
                    id: cur.id,
                    type: cur.type,
                    x: cur.x,
                    y: cur.y,
                };
                if (cur.vx !== 0) wire.vx = cur.vx;
                if (cur.vy !== 0) wire.vy = cur.vy;
                if (cur.hitsTaken > 0) wire.hitsTaken = cur.hitsTaken;
                const defHits = defaultHitsByType[cur.type] || 1;
                if (cur.hitsRequired !== defHits) wire.hitsRequired = cur.hitsRequired;
                if (!cur.active) wire.active = false;
                if (cur.auraSlowed) wire.auraSlowed = true;
                if (cur.absorbedByVioletId) wire.absorbedByVioletId = cur.absorbedByVioletId;
                return wire;
            };
            const serialize = (e) => {
                const prevPos = state.lastEnemyPosMap.get(e.id);
                let vxVal = 0;
                let vyVal = 0;
                if (prevPos) {
                    const dx = e.x - prevPos.x;
                    const dy = e.y - prevPos.y;
                    if (dx * dx + dy * dy < 260 * 260) {
                        vxVal = dx / dtSec;
                        vyVal = dy / dtSec;
                    }
                } else if (Number.isFinite(e._realVx) && Number.isFinite(e._realVy)) {
                    vxVal = e._realVx * 60;
                    vyVal = e._realVy * 60;
                }
                state.lastEnemyPosMap.set(e.id, { x: e.x, y: e.y });
                return {
                    id: e.id,
                    type: e.type,
                    x: Math.round(e.x * 10) / 10,
                    y: Math.round(e.y * 10) / 10,
                    vx: Math.round(vxVal),
                    vy: Math.round(vyVal),
                    hitsTaken: Number(e.hitsTaken || 0),
                    hitsRequired: Number(e.hitsRequired || defaultHitsByType[e.type] || 1),
                    active: Boolean(e.active),
                    auraSlowed: Boolean(e.auraSlowed),
                    absorbedByVioletId: e.absorbedByVioletId || null,
                };
            };
            if (Array.isArray(enemies)) {
                for (let i = 0; i < enemies.length; i++) {
                    const e = enemies[i];
                    if (!e || e.deadClass || !e.id) continue;
                    if (e.active) {
                        if (activeList.length < 720) activeList.push(serialize(e));
                    } else if (activeList.length + inactiveList.length < 720) {
                        inactiveList.push(serialize(e));
                    }
                }
            }
            const list = activeList.length >= 720
                ? activeList
                : activeList.concat(inactiveList.slice(0, 720 - activeList.length));
            state.latestEnemies = list.slice();

            if (sendFull) {
                state.forceFullEnemySync = false;
                state.lastFullEnemySyncAt = nowMs;
                state.lastSentEnemyMap.clear();
                for (let i = 0; i < list.length; i++) {
                    state.lastSentEnemyMap.set(list[i].id, list[i]);
                }
                sendRaw({
                    type: 'enemies:sync',
                    mode: 'full',
                    enemies: list.map(toWire),
                });
                return;
            }

            const changed = [];
            const presentIds = new Set();
            for (let i = 0; i < list.length; i++) {
                const cur = list[i];
                presentIds.add(cur.id);
                const prev = state.lastSentEnemyMap.get(cur.id);
                const stoppedNow = (Math.abs(prev ? prev.vx : 0) >= 1 && Math.abs(cur.vx) < 1)
                    || (Math.abs(prev ? prev.vy : 0) >= 1 && Math.abs(cur.vy) < 1);
                if (
                    !prev ||
                    stoppedNow ||
                    Math.abs(cur.x - prev.x) >= 0.5 ||
                    Math.abs(cur.y - prev.y) >= 0.5 ||
                    Math.abs(cur.vx - prev.vx) >= 4 ||
                    Math.abs(cur.vy - prev.vy) >= 4 ||
                    cur.hitsTaken !== prev.hitsTaken ||
                    cur.active !== prev.active ||
                    cur.auraSlowed !== prev.auraSlowed ||
                    cur.absorbedByVioletId !== prev.absorbedByVioletId
                ) {
                    changed.push(toWire(cur));
                    state.lastSentEnemyMap.set(cur.id, cur);
                }
            }

            const removedIds = [];
            for (const prevId of state.lastSentEnemyMap.keys()) {
                if (!presentIds.has(prevId)) {
                    removedIds.push(prevId);
                    state.lastSentEnemyMap.delete(prevId);
                    state.lastEnemyPosMap.delete(prevId);
                }
            }

            if (changed.length > 0 || removedIds.length > 0) {
                sendRaw({
                    type: 'enemies:sync',
                    mode: 'delta',
                    enemies: changed,
                    removedIds,
                });
            }
        },

        sendEnemyHit(enemyId, amount, impactAngle, enemySnapshot, handledOnHost = false, fatal = Boolean(handledOnHost), fromNonPlayer = false) {
            if (!this.isConnected() || !enemyId) return;
            sendRaw({
                type: 'enemy:hit',
                enemyId,
                amount: Number.isFinite(amount) ? amount : 1,
                impactAngle: Number.isFinite(impactAngle) ? impactAngle : 0,
                handledOnHost: Boolean(handledOnHost),
                enemyType: enemySnapshot ? enemySnapshot.type : undefined,
                x: enemySnapshot ? enemySnapshot.x : undefined,
                y: enemySnapshot ? enemySnapshot.y : undefined,
                hitsRequired: enemySnapshot ? enemySnapshot.hitsRequired : undefined,
                fatal: Boolean(fatal),
                fromNonPlayer: Boolean(fromNonPlayer),
            });
        },

        sendAcidVolley(volley) {
            if (!this.isConnected() || !this.isHost() || !Array.isArray(volley) || volley.length === 0) return;
            sendRaw({
                type: 'fx:acid',
                volley,
            });
        },

        sendPickupSpawn(pickup) {
            if (!this.isConnected() || !this.isHost() || !pickup || !pickup.id) return;
            sendRaw({
                type: 'pickup:spawn',
                id: pickup.id,
                startX: pickup.startX,
                startY: pickup.startY,
                targetX: pickup.targetX,
                targetY: pickup.targetY,
                color: pickup.color,
                ammo: pickup.ammo,
            });
        },

        sendPickupCollect(pickupId) {
            if (!this.isConnected() || !pickupId) return;
            sendRaw({
                type: 'pickup:collect',
                pickupId,
            });
        },

        sendExoSpawn(payload) {
            if (!this.isConnected() || !payload) return false;
            return sendRaw({
                type: 'exo:spawn',
                x: payload.x,
                y: payload.y,
                angle: payload.angle,
            });
        },

        sendExoClaim(id) {
            if (!this.isConnected() || !id) return false;
            return sendRaw({
                type: 'exo:claim',
                id,
            });
        },

        sendExoAnchor(payload) {
            if (!this.isConnected() || !payload || !payload.batchId) return false;
            return sendRaw({
                type: 'exo:anchor',
                batchId: payload.batchId,
                x: payload.x,
                y: payload.y,
                angle: payload.angle,
            });
        },

        resolveServerEndpoints,
    };

    window.MULTIPLAYER_CLIENT = MULTIPLAYER_CLIENT;
})();
