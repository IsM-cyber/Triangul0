import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeRoomCode } from '../shared/roomRules';
import { buildGameOverWorldSave, buildHydratedLoadState, type PersistedUserProfile } from '../shared/saveRules';
import {
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_LEAD_MS,
  parseApiResponseText,
  SESSION_HEARTBEAT_INTERVAL_MS,
  shouldEmitInactivityWarning,
  shouldExpireSessionForInactivity,
  shouldSendSessionHeartbeat,
} from '../shared/sessionRules';

interface CoopPlayerEntry {
  id: string;
  name: string;
  color: string;
  slotIndex: number;
}

interface CoopSummaryState {
  status: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
  error: string | null;
  roomCode: string | null;
  seed: string | null;
  playerId: string | null;
  playerName: string;
  color: string;
  slotIndex: number;
  hostId: string | null;
  isHost: boolean;
  players: CoopPlayerEntry[];
  playerCount: number;
}

interface WelcomePayload {
  roomCode: string;
  seed: string;
  playerId: string;
  color: string;
  centralRegionTemplate?: { obstacles: Array<Record<string, unknown>>; enemies?: Array<Record<string, unknown>> } | null;
  destroyedBricks?: string[];
  damagedBricks?: Record<string, number>;
  shipWrecks?: Array<Record<string, unknown>>;
  extraBases?: Array<{ x: number; y: number }>;
  enemies?: Array<Record<string, unknown>>;
  killedEnemyIds?: string[];
  pickups?: Array<Record<string, unknown>>;
  colorCycleDirection?: 'to-red' | 'to-blue';
  colorCycleAnchorCount?: number;
  regionScales?: Record<string, number>;
  entropyState?: {
    decompressionMode: boolean;
    decompressionOrigin: { x: number; y: number } | null;
    contractionOrigin: { x: number; y: number } | null;
    contractionBaseScale: number;
    contractionRadiusOffset: number;
  } | null;
}

declare global {
  interface Window {
    TRIANGUL0_GAME?: {
      startWithProfile: (hydratedSave: ReturnType<typeof buildHydratedLoadState> | Record<string, unknown> | null) => void;
      returnToTitle: () => void;
      initGame: (hydratedSave?: ReturnType<typeof buildHydratedLoadState> | Record<string, unknown> | null) => void;
      setPaused: (paused: boolean) => void;
      togglePause: () => void;
      getSavePayload: () => Record<string, unknown>;
      getCoopRespawnPayload?: () => Record<string, unknown> | null;
      requestFullscreen?: () => void;
      unlockAudio?: () => void;
      isPlaying: () => boolean;
      isPaused: () => boolean;
    };
    TRIANGUL0_PERSISTENCE?: {
      saveGame: (mode?: 'manual' | 'gameover') => Promise<boolean>;
      logout: () => void;
      onGameOver: () => void;
      onPauseChange: (paused: boolean) => void;
      onProgressChange: () => void;
      handleStartRequest: () => void;
      getActiveWorldForRespawn: () => ReturnType<typeof buildHydratedLoadState> | Record<string, unknown> | null;
    };
    MULTIPLAYER_CLIENT?: {
      subscribe: (fn: (summary: CoopSummaryState) => void) => () => void;
      getSummary: () => CoopSummaryState;
      isInRoom: () => boolean;
      isConnected: () => boolean;
      createRoom: (opts: {
        playerName?: string;
        seed?: string;
        centralRegionTemplate?: Record<string, unknown> | null;
        destroyedBricks?: string[];
        extraBases?: Array<{ x: number; y: number }>;
        regionScales?: Record<string, number>;
        entropyState?: {
          decompressionMode: boolean;
          decompressionOrigin: { x: number; y: number } | null;
          contractionOrigin: { x: number; y: number } | null;
          contractionBaseScale: number;
          contractionRadiusOffset: number;
        } | null;
        colorCycleDirection?: 'to-red' | 'to-blue';
        colorCycleAnchorCount?: number;
      }) => Promise<WelcomePayload>;
      joinRoom: (opts: { roomCode: string; playerName?: string }) => Promise<WelcomePayload>;
      leaveRoom: () => void;
    };
  }
}

type AuthMode = 'login' | 'register';
type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

const EMPTY_COOP: CoopSummaryState = {
  status: 'idle',
  error: null,
  roomCode: null,
  seed: null,
  playerId: null,
  playerName: 'Piloto',
  color: '#0cc0df',
  slotIndex: 0,
  hostId: null,
  isHost: false,
  players: [],
  playerCount: 0,
};

function buildRoomLaunchHydration(
  welcome: WelcomePayload,
  profile: PersistedUserProfile | null,
): Record<string, unknown> {
  const base = profile ? buildHydratedLoadState(profile) : null;
  const tpl =
    welcome.centralRegionTemplate &&
    Array.isArray(welcome.centralRegionTemplate.obstacles) &&
    welcome.centralRegionTemplate.obstacles.length > 0
      ? welcome.centralRegionTemplate
      : base?.centralRegionTemplate || { obstacles: [], enemies: [] };

  const destroyed = Array.isArray(welcome.destroyedBricks)
    ? welcome.destroyedBricks
    : base?.destroyedBricks || [];
  const extraBases = Array.isArray(welcome.extraBases)
    ? welcome.extraBases
    : base?.extraBases || [];
  const baseStains = Array.isArray(base?.permanentStains) ? base.permanentStains : [];
  const welcomeWrecks = Array.isArray(welcome.shipWrecks) ? welcome.shipWrecks : [];
  const permanentStains = [...baseStains, ...welcomeWrecks];

  let spawnX = 900;
  let spawnY = 900;
  const fallbackHome = base?.homeBase as { x?: number; y?: number } | undefined;
  if (fallbackHome && Number.isFinite(Number(fallbackHome.x)) && Number.isFinite(Number(fallbackHome.y))) {
    spawnX = Number(fallbackHome.x);
    spawnY = Number(fallbackHome.y);
  }
  for (let i = extraBases.length - 1; i >= 0; i--) {
    const eb = extraBases[i] as { x?: number; y?: number } | undefined;
    if (eb && Number.isFinite(Number(eb.x)) && Number.isFinite(Number(eb.y))) {
      spawnX = Number(eb.x);
      spawnY = Number(eb.y);
      break;
    }
  }

  const entropy =
    welcome.entropyState && typeof welcome.entropyState === 'object'
      ? welcome.entropyState
      : null;

  return {
    ...(base || {}),
    schemaVersion: 2,
    seed: welcome.seed,
    roomCode: welcome.roomCode,
    squadColor: welcome.color,
    exploredRegions: base?.exploredRegions || ['1,1'],
    centralRegionTemplate: tpl,
    destroyedBricks: destroyed,
    damagedBricks:
      welcome.damagedBricks && typeof welcome.damagedBricks === 'object'
        ? welcome.damagedBricks
        : {},
    regionScales:
      welcome.regionScales && typeof welcome.regionScales === 'object'
        ? welcome.regionScales
        : {},
    decompressionMode: entropy ? Boolean(entropy.decompressionMode) : false,
    decompressionOrigin:
      entropy && entropy.decompressionOrigin
        ? { x: Number(entropy.decompressionOrigin.x), y: Number(entropy.decompressionOrigin.y) }
        : null,
    contractionOrigin:
      entropy && entropy.contractionOrigin
        ? { x: Number(entropy.contractionOrigin.x), y: Number(entropy.contractionOrigin.y) }
        : null,
    contractionBaseScale:
      entropy && Number.isFinite(Number(entropy.contractionBaseScale))
        ? Math.min(1000, Math.max(0.4, Number(entropy.contractionBaseScale)))
        : 1.0,
    contractionRadiusOffset:
      entropy && Number.isFinite(Number(entropy.contractionRadiusOffset))
        ? Math.max(0, Math.floor(Number(entropy.contractionRadiusOffset)))
        : 2,
    permanentStains,
    extraBases,
    enemies: Array.isArray(welcome.enemies) ? welcome.enemies : [],
    killedEnemyIds: Array.isArray(welcome.killedEnemyIds) ? welcome.killedEnemyIds : [],
    pickups: Array.isArray(welcome.pickups) ? welcome.pickups : [],
    colorCycleDirection:
      welcome.colorCycleDirection === 'to-blue' || welcome.colorCycleDirection === 'to-red'
        ? welcome.colorCycleDirection
        : base?.colorCycleDirection || 'to-red',
    colorCycleAnchorCount:
      typeof welcome.colorCycleAnchorCount === 'number'
        ? welcome.colorCycleAnchorCount
        : base?.colorCycleAnchorCount || 1,
    spawn: {
      x: spawnX,
      y: spawnY,
      regionX: Math.floor(spawnX / 600),
      regionY: Math.floor(spawnY / 600),
    },
  };
}

export const PersistenceShell: React.FC = () => {
  const [user, setUser] = useState<PersistedUserProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [coopState, setCoopState] = useState<CoopSummaryState>(EMPTY_COOP);
  const [coopCallsign, setCoopCallsign] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [coopBusy, setCoopBusy] = useState(false);
  const [coopError, setCoopError] = useState<string | null>(null);
  const [invitedRoomCode, setInvitedRoomCode] = useState<string | null>(null);

  const [gamePhase, setGamePhase] = useState<GamePhase>('title');
  const [liveExploredCount, setLiveExploredCount] = useState<number>(1);
  const [liveLevel, setLiveLevel] = useState<number>(0);
  const [liveScore, setLiveScore] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);

  const authTokenRef = useRef<string | null>(null);
  const userRef = useRef<PersistedUserProfile | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const inFlightSaveRef = useRef<Promise<boolean> | null>(null);
  const sessionEpochRef = useRef<number>(0);
  const activeRoomHydrationRef = useRef<Record<string, unknown> | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const lastHeartbeatAtRef = useRef<number>(Date.now());
  const inactivityWarningShownRef = useRef<boolean>(false);
  const inactivityLoggingOutRef = useRef<boolean>(false);
  const lobbyMount = typeof document !== 'undefined' ? document.getElementById('auth-lobby-mount') : null;

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (!window.MULTIPLAYER_CLIENT) return;
    return window.MULTIPLAYER_CLIENT.subscribe((summary) => {
      setCoopState(summary);
    });
  }, []);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  const apiFetch = useCallback(async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set('Content-Type', 'application/json');
    headers.set('X-Requested-With', 'Triangul0');
    if (authTokenRef.current) {
      headers.set('Authorization', `Bearer ${authTokenRef.current}`);
    }
    return fetch(url, {
      ...init,
      headers,
      credentials: 'include',
    });
  }, []);

  const readApiJson = useCallback(async <T = Record<string, unknown>,>(res: Response) => {
    const rawText = await res.text();
    return parseApiResponseText<T>(rawText, res.ok, res.status);
  }, []);

  const syncLiveTelemetryFromDom = useCallback(() => {
    const body = document.body;
    const domState = body.dataset.state as GamePhase | undefined;
    if (domState === 'playing' || domState === 'paused' || domState === 'gameover' || domState === 'title') {
      setGamePhase((prev) => (prev !== domState ? domState : prev));
    }
    const explored = Number(body.dataset.exploredCount || '1');
    const level = Number(body.dataset.level || '0');
    const score = Number(body.dataset.score || '0');
    setLiveExploredCount(Number.isFinite(explored) ? explored : 1);
    setLiveLevel(Number.isFinite(level) ? level : 0);
    setLiveScore(Number.isFinite(score) ? score : 0);
  }, []);

  const saveGame = useCallback(
    async (mode: 'manual' | 'gameover' = 'manual', opts?: { silent?: boolean }): Promise<boolean> => {
      const currentUser = userRef.current;
      if (!currentUser) {
        if (mode === 'manual' && !opts?.silent) {
          showToast('Inicia sesión para guardar tu progreso en la nube.', true);
        }
        return false;
      }
      if (!window.TRIANGUL0_GAME) return false;

      const epoch = sessionEpochRef.current;
      const runSave = async (): Promise<boolean> => {
        setSaving(true);
        try {
          const snapshot = window.TRIANGUL0_GAME!.getSavePayload();
          const res = await apiFetch('/api/save', {
            method: 'POST',
            body: JSON.stringify({ mode, state: snapshot }),
          });
          const parsed = await readApiJson<{ user?: PersistedUserProfile }>(res);
          if (!parsed.ok) {
            throw new Error(parsed.error || 'No se pudo guardar la partida.');
          }
          if (epoch !== sessionEpochRef.current) {
            return true;
          }
          const savedUser = parsed.data.user;
          if (!savedUser) {
            throw new Error('Respuesta incompleta del servidor al guardar.');
          }
          lastHeartbeatAtRef.current = Date.now();
          userRef.current = savedUser;
          setUser(savedUser);
          if (!opts?.silent) {
            const regionsCount = savedUser.world.exploredRegions.length;
            if (mode === 'manual') {
              showToast(
                `PARTIDA GUARDADA (G) · ${regionsCount} ${regionsCount === 1 ? 'REGIÓN' : 'REGIONES'} · POSICIÓN Y MUNICIONES GUARDADAS`,
              );
            } else {
              showToast(
                `EXPLORACIÓN Y MANCHAS GUARDADAS (${regionsCount} ${regionsCount === 1 ? 'REGIÓN' : 'REGIONES'}) · AL MORIR REINICIAS EN EL INICIO SIN MUNICIONES`,
              );
            }
          }
          return true;
        } catch (err) {
          if (epoch === sessionEpochRef.current && !opts?.silent) {
            const msg = err instanceof Error ? err.message : 'Error guardando en el servidor.';
            showToast(msg, true);
          }
          return false;
        } finally {
          setSaving(false);
        }
      };

      const pending = runSave();
      inFlightSaveRef.current = pending;
      try {
        return await pending;
      } finally {
        if (inFlightSaveRef.current === pending) {
          inFlightSaveRef.current = null;
        }
      }
    },
    [apiFetch, readApiJson, showToast],
  );

  const launchSavedGame = useCallback((profile: PersistedUserProfile) => {
    activeRoomHydrationRef.current = null;
    const hydrated = buildHydratedLoadState(profile);
    setGamePhase('playing');
    setLiveExploredCount(hydrated.exploredRegions.length);
    setLiveLevel(hydrated.currentLevel);
    setLiveScore(hydrated.score);
    window.TRIANGUL0_GAME?.startWithProfile(hydrated);
  }, []);

  const handleContinue = useCallback(() => {
    if (!userRef.current) return;
    window.TRIANGUL0_GAME?.unlockAudio?.();
    window.TRIANGUL0_GAME?.requestFullscreen?.();
    launchSavedGame(userRef.current);
  }, [launchSavedGame]);

  const handleNewGame = useCallback(async () => {
    if (!userRef.current) return;
    window.TRIANGUL0_GAME?.unlockAudio?.();
    window.TRIANGUL0_GAME?.requestFullscreen?.();
    setSubmitting(true);
    setAuthError(null);
    try {
      const res = await apiFetch('/api/new-game', { method: 'POST', body: '{}' });
      const parsed = await readApiJson<{ user?: PersistedUserProfile }>(res);
      if (!parsed.ok) {
        throw new Error(parsed.error || 'No se pudo iniciar una nueva partida.');
      }
      const freshUser = parsed.data.user;
      if (!freshUser) {
        throw new Error('Respuesta incompleta del servidor al iniciar nueva partida.');
      }
      lastActivityAtRef.current = Date.now();
      lastHeartbeatAtRef.current = Date.now();
      inactivityWarningShownRef.current = false;
      userRef.current = freshUser;
      setUser(freshUser);
      setGamePhase('playing');
      setLiveExploredCount(1);
      setLiveLevel(0);
      setLiveScore(0);
      activeRoomHydrationRef.current = null;
      window.TRIANGUL0_GAME?.startWithProfile(buildHydratedLoadState(freshUser));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error creando nueva partida.');
    } finally {
      setSubmitting(false);
    }
  }, [apiFetch, readApiJson]);

  const handleCreateCoopRoom = useCallback(async () => {
    if (!window.MULTIPLAYER_CLIENT) {
      setCoopError('Módulo multijugador no disponible.');
      return;
    }
    window.TRIANGUL0_GAME?.unlockAudio?.();
    window.TRIANGUL0_GAME?.requestFullscreen?.();
    setCoopBusy(true);
    setCoopError(null);
    try {
      const currentUser = userRef.current;
      const pilotName = currentUser?.username || coopCallsign.trim() || undefined;
      const welcome = await window.MULTIPLAYER_CLIENT.createRoom({
        playerName: pilotName,
      });
      const hydration = buildRoomLaunchHydration(welcome, null);
      activeRoomHydrationRef.current = hydration;
      setGamePhase('playing');
      setLiveExploredCount(1);
      setLiveLevel(0);
      setLiveScore(0);
      window.TRIANGUL0_GAME?.startWithProfile(hydration);
      showToast(`SALA CO-OP ${welcome.roomCode} CREADA · COMPARTE EL CÓDIGO PARA JUGAR (2–4)`);
    } catch (err) {
      setCoopError(err instanceof Error ? err.message : 'No se pudo crear la sala Co-op.');
    } finally {
      setCoopBusy(false);
    }
  }, [coopCallsign, showToast]);

  const handleJoinCoopRoom = useCallback(
    async (overrideCode?: string) => {
      if (!window.MULTIPLAYER_CLIENT) {
        setCoopError('Módulo multijugador no disponible.');
        return;
      }
      const normalized = normalizeRoomCode(overrideCode ?? joinCode);
      if (normalized.length !== 4) {
        setCoopError('Ingresa un código válido de 4 caracteres.');
        return;
      }
      window.TRIANGUL0_GAME?.unlockAudio?.();
      window.TRIANGUL0_GAME?.requestFullscreen?.();
      setCoopBusy(true);
      setCoopError(null);
      try {
        const currentUser = userRef.current;
        const pilotName = currentUser?.username || coopCallsign.trim() || undefined;
        const welcome = await window.MULTIPLAYER_CLIENT.joinRoom({
          roomCode: normalized,
          playerName: pilotName,
        });
        const hydration = buildRoomLaunchHydration(welcome, null);
        activeRoomHydrationRef.current = hydration;
        setJoinCode(welcome.roomCode);
        setGamePhase('playing');
        setLiveExploredCount(1);
        setLiveLevel(0);
        setLiveScore(0);
        window.TRIANGUL0_GAME?.startWithProfile(hydration);
        showToast(`CONECTADO A SALA ${welcome.roomCode}`);
      } catch (err) {
        setCoopError(err instanceof Error ? err.message : 'No se pudo unir a la sala.');
      } finally {
        setCoopBusy(false);
      }
    },
    [coopCallsign, joinCode, showToast],
  );

  const handleCopyInvite = useCallback(async () => {
    if (!coopState.roomCode) return;
    const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(coopState.roomCode)}`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(inviteUrl);
        showToast(`ENLACE COPIADO · SALA ${coopState.roomCode}`);
        return;
      }
    } catch {
      // Clipboard fallback below
    }
    showToast(`CÓDIGO DE SALA: ${coopState.roomCode}`);
  }, [coopState.roomCode, showToast]);

  const handleLogout = useCallback(
    async (saveFirst = false, customMessage?: string) => {
      if (saveFirst && window.TRIANGUL0_GAME?.isPlaying() && !window.MULTIPLAYER_CLIENT?.isInRoom()) {
        await saveGame('manual');
      } else if (inFlightSaveRef.current) {
        await inFlightSaveRef.current;
      }

      sessionEpochRef.current += 1;
      activeRoomHydrationRef.current = null;
      inactivityWarningShownRef.current = false;
      inactivityLoggingOutRef.current = false;
      window.MULTIPLAYER_CLIENT?.leaveRoom();
      try {
        await apiFetch('/api/logout', { method: 'POST', body: '{}' });
      } catch {
        // Ignore network errors on logout cleanup
      }
      authTokenRef.current = null;
      userRef.current = null;
      setUser(null);
      setAuthMode('login');
      setPassword('');
      setAuthError(null);
      setGamePhase('title');
      window.TRIANGUL0_GAME?.returnToTitle();
      showToast(customMessage || 'Sesión cerrada.');
    },
    [apiFetch, saveGame, showToast],
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmedUser = username.trim();
    if (trimmedUser.length < 3) {
      setAuthError('El usuario debe tener al menos 3 caracteres.');
      return;
    }
    if (password.length < 6) {
      setAuthError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = authMode === 'register' ? '/api/register' : '/api/login';
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ username: trimmedUser, password }),
      });
      const parsed = await readApiJson<{ token?: string; user?: PersistedUserProfile }>(res);
      if (!parsed.ok) {
        throw new Error(parsed.error || 'Error de autenticación.');
      }
      if (!parsed.data.user) {
        throw new Error('Respuesta incompleta del servidor al iniciar sesión.');
      }
      sessionEpochRef.current += 1;
      const now = Date.now();
      lastActivityAtRef.current = now;
      lastHeartbeatAtRef.current = now;
      inactivityWarningShownRef.current = false;
      inactivityLoggingOutRef.current = false;
      authTokenRef.current = parsed.data.token || null;
      userRef.current = parsed.data.user;
      setUser(parsed.data.user);
      setPassword('');
      showToast(
        authMode === 'register'
          ? `Cuenta creada: ${parsed.data.user.username}`
          : `Bienvenido de vuelta, ${parsed.data.user.username}`,
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error conectando con el servidor.');
    } finally {
      setSubmitting(false);
    }
  };

  // Restore cookie-backed session on mount, inspect ?room= deep-link, and wire engine hooks
  useEffect(() => {
    let active = true;

    window.TRIANGUL0_PERSISTENCE = {
      saveGame,
      logout: () => {
        void handleLogout(false);
      },
      onGameOver: () => {
        setGamePhase('gameover');
        if (window.MULTIPLAYER_CLIENT?.isInRoom()) {
          return;
        }
        if (userRef.current && window.TRIANGUL0_GAME) {
          const snapshot = window.TRIANGUL0_GAME.getSavePayload();
          const { world, savedRun } = buildGameOverWorldSave(snapshot, userRef.current.world);
          const nextProfile: PersistedUserProfile = {
            ...userRef.current,
            world,
            savedRun,
            updatedAt: savedRun.savedAt || new Date().toISOString(),
          };
          userRef.current = nextProfile;
          setUser(nextProfile);
        }
        void saveGame('gameover');
      },
      onPauseChange: (paused: boolean) => {
        syncLiveTelemetryFromDom();
        setGamePhase(paused ? 'paused' : 'playing');
      },
      onProgressChange: () => {
        syncLiveTelemetryFromDom();
      },
      handleStartRequest: () => {
        if (userRef.current) {
          launchSavedGame(userRef.current);
        }
      },
      getActiveWorldForRespawn: () => {
        if (window.MULTIPLAYER_CLIENT?.isInRoom()) {
          const liveRespawn = window.TRIANGUL0_GAME?.getCoopRespawnPayload?.();
          if (liveRespawn) {
            activeRoomHydrationRef.current = liveRespawn;
            return liveRespawn;
          }
          if (activeRoomHydrationRef.current) {
            return activeRoomHydrationRef.current;
          }
        }
        if (!userRef.current) return null;
        return buildHydratedLoadState(userRef.current);
      },
    };

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const roomParam = normalizeRoomCode(params.get('room') || '');
    const validInvite = roomParam.length === 4 ? roomParam : null;
    if (validInvite) {
      setJoinCode(validInvite);
      setInvitedRoomCode(validInvite);
    }

    (async () => {
      try {
        const res = await apiFetch('/api/session', { method: 'GET' });
        const parsed = await readApiJson<{ authenticated?: boolean; user?: PersistedUserProfile | null }>(res);
        const restoredUser = parsed.ok && parsed.data.authenticated ? parsed.data.user : null;
        if (restoredUser && active && !userRef.current) {
          const now = Date.now();
          lastActivityAtRef.current = now;
          lastHeartbeatAtRef.current = now;
          inactivityWarningShownRef.current = false;
          userRef.current = restoredUser;
          setUser(restoredUser);
          if (validInvite && autostart) {
            void handleJoinCoopRoom(validInvite);
          } else if (autostart && !validInvite) {
            launchSavedGame(restoredUser);
          }
        } else if (validInvite && autostart && active) {
          void handleJoinCoopRoom(validInvite);
        } else if (autostart && active) {
          setGamePhase('playing');
          window.TRIANGUL0_GAME?.startWithProfile(null);
        }
      } catch {
        if (validInvite && autostart && active) {
          void handleJoinCoopRoom(validInvite);
        } else if (autostart && active) {
          setGamePhase('playing');
          window.TRIANGUL0_GAME?.startWithProfile(null);
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [apiFetch, handleJoinCoopRoom, handleLogout, launchSavedGame, readApiJson, saveGame, syncLiveTelemetryFromDom]);

  // Track real player activity, keep active sessions alive via heartbeat,
  // and auto-save + log out after 10 minutes without any input.
  useEffect(() => {
    if (!user) return;
    const nowInit = Date.now();
    lastActivityAtRef.current = nowInit;
    lastHeartbeatAtRef.current = nowInit;
    inactivityWarningShownRef.current = false;
    inactivityLoggingOutRef.current = false;

    let lastThrottleMs = 0;
    const markActivity = (e: Event) => {
      if (!e.isTrusted) return;
      const now = Date.now();
      if (now - lastThrottleMs < 1000) return;
      lastThrottleMs = now;
      lastActivityAtRef.current = now;
      inactivityWarningShownRef.current = false;
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'pointermove',
      'keydown',
      'wheel',
      'touchstart',
      'touchmove',
      'mousedown',
      'click',
    ];
    for (const evt of events) {
      window.addEventListener(evt, markActivity, { passive: true });
    }

    const timerId = window.setInterval(() => {
      if (!userRef.current || inactivityLoggingOutRef.current) return;
      const now = Date.now();

      if (
        shouldSendSessionHeartbeat(
          lastHeartbeatAtRef.current,
          lastActivityAtRef.current,
          now,
          SESSION_HEARTBEAT_INTERVAL_MS,
        )
      ) {
        lastHeartbeatAtRef.current = now;
        void apiFetch('/api/session/heartbeat', { method: 'POST', body: '{}' }).catch(() => undefined);
      }

      if (
        shouldEmitInactivityWarning(
          lastActivityAtRef.current,
          now,
          inactivityWarningShownRef.current,
          INACTIVITY_TIMEOUT_MS,
          INACTIVITY_WARNING_LEAD_MS,
        )
      ) {
        inactivityWarningShownRef.current = true;
        showToast('1 minuto sin actividad — se guardará tu partida y se cerrará la sesión automáticamente.', false);
      }

      if (shouldExpireSessionForInactivity(lastActivityAtRef.current, now, INACTIVITY_TIMEOUT_MS)) {
        inactivityLoggingOutRef.current = true;
        const canAutoSaveSolo = Boolean(window.TRIANGUL0_GAME?.isPlaying() && !window.MULTIPLAYER_CLIENT?.isInRoom());
        void (async () => {
          let savedOk = false;
          if (canAutoSaveSolo) {
            savedOk = await saveGame('manual', { silent: true });
          }
          const msg = canAutoSaveSolo
            ? savedOk
              ? 'Sesión cerrada tras 10 minutos sin actividad. Tu partida se guardó automáticamente.'
              : 'Sesión cerrada tras 10 minutos sin actividad. No se pudo confirmar el guardado automático.'
            : 'Sesión cerrada tras 10 minutos sin actividad.';
          await handleLogout(false, msg);
        })();
      }
    }, 15_000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, markActivity);
      }
      window.clearInterval(timerId);
    };
  }, [user, apiFetch, handleLogout, saveGame, showToast]);

  // Poll lightweight DOM telemetry while playing
  useEffect(() => {
    if (gamePhase !== 'playing') return;
    const id = window.setInterval(syncLiveTelemetryFromDom, 400);
    return () => window.clearInterval(id);
  }, [gamePhase, syncLiveTelemetryFromDom]);

  // Title screen Enter/Space start shortcut when logged in and not typing
  useEffect(() => {
    if (gamePhase !== 'title' || !user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gamePhase, user, handleContinue]);

  const hasSavedProgress = Boolean(
    user &&
      (user.savedRun.hasSavedRun ||
        user.world.exploredRegions.length > 1 ||
        (user.world.permanentStains?.length ?? 0) > 0 ||
        (user.world.destroyedBricks?.length ?? 0) > 0),
  );

  const coopSection = (
    <div className="t0-coop-divider" data-testid="coop-lobby-section">
      <div className="t0-coop-header">
        <span className="t0-label">Salas Co-op en Línea</span>
        <span className="t0-coop-badge">2–4 Pilotos</span>
      </div>

      {invitedRoomCode && (
        <div
          style={{
            fontSize: '12px',
            color: '#00ff88',
            marginBottom: '8px',
            padding: '6px 8px',
            background: 'rgba(0, 255, 136, 0.1)',
            border: '1px solid rgba(0, 255, 136, 0.4)',
            borderRadius: '4px',
          }}
        >
          Invitación detectada para la sala <strong>{invitedRoomCode}</strong>. Pulsa Unirse para desplegar juntos.
        </div>
      )}

      {!user && (
        <div className="t0-field" style={{ marginBottom: '8px' }}>
          <label className="t0-label" htmlFor="t0-coop-callsign">
            Nombre de Piloto (opcional)
          </label>
          <input
            id="t0-coop-callsign"
            type="text"
            maxLength={18}
            className="t0-input"
            placeholder="Piloto invitado"
            value={coopCallsign}
            onChange={(e) => setCoopCallsign(e.target.value)}
          />
        </div>
      )}

      <button
        type="button"
        data-testid="coop-create-btn"
        className="t0-btn-secondary"
        style={{ width: '100%' }}
        disabled={coopBusy || submitting}
        onClick={() => void handleCreateCoopRoom()}
      >
        {coopBusy ? 'CONECTANDO SALA...' : 'CREAR SALA CO-OP'}
      </button>

      <div className="t0-coop-row">
        <input
          data-testid="coop-code-input"
          type="text"
          maxLength={4}
          className="t0-input t0-code-input"
          placeholder="CÓDIGO"
          aria-label="Código de sala de 4 caracteres"
          value={joinCode}
          onChange={(e) => {
            setJoinCode(normalizeRoomCode(e.target.value));
            setCoopError(null);
          }}
        />
        <button
          type="button"
          data-testid="coop-join-btn"
          className="t0-btn-primary"
          style={{ width: 'auto', padding: '10px 16px', fontSize: '13px' }}
          disabled={coopBusy || submitting || joinCode.length !== 4}
          onClick={() => void handleJoinCoopRoom()}
        >
          UNIRSE
        </button>
      </div>

      {coopError && (
        <div className="t0-error" role="alert" style={{ marginTop: '8px', marginBottom: 0 }}>
          {coopError}
        </div>
      )}
    </div>
  );

  const lobbyContent = (
    <div className="t0-panel" data-testid="auth-lobby-panel">
      {checkingSession ? (
        <div style={{ textAlign: 'center', padding: '14px 0', color: '#0cc0df' }}>
          CONECTANDO CON SERVIDOR...
        </div>
      ) : !user ? (
        <div>
          <div className="t0-tabs" role="tablist" aria-label="Acceso de usuario">
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'login'}
              className={`t0-tab ${authMode === 'login' ? 'active' : ''}`}
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
            >
              Iniciar Sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'register'}
              className={`t0-tab ${authMode === 'register' ? 'active' : ''}`}
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
            >
              Registrarse
            </button>
          </div>

          <form onSubmit={handleAuthSubmit}>
            <div className="t0-field">
              <label className="t0-label" htmlFor="t0-username">
                Usuario
              </label>
              <input
                id="t0-username"
                name="username"
                type="text"
                autoComplete="username"
                className="t0-input"
                placeholder="ej: cyber_piloto"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="t0-field">
              <label className="t0-label" htmlFor="t0-password">
                Contraseña
              </label>
              <input
                id="t0-password"
                name="password"
                type="password"
                autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                className="t0-input"
                placeholder="Mínimo 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {authError && (
              <div className="t0-error" role="alert">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="t0-btn-primary"
              disabled={submitting}
            >
              {submitting
                ? 'PROCESANDO...'
                : authMode === 'register'
                  ? 'CREAR CUENTA Y ENTRAR'
                  : 'INICIAR SESIÓN'}
            </button>
          </form>

          {coopSection}
        </div>
      ) : (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '8px',
            }}
          >
            <div>
              <div style={{ fontSize: '11px', color: '#8fb8c9', letterSpacing: '1px' }}>
                SESIÓN ACTIVA
              </div>
              <div
                data-testid="logged-username"
                style={{ fontSize: '20px', fontWeight: 'bold', color: '#ffffff' }}
              >
                {user.username}
              </div>
            </div>
            <button
              type="button"
              className="t0-btn-danger"
              onClick={() => void handleLogout(false)}
            >
              Cerrar Sesión
            </button>
          </div>

          <div className="t0-stats-grid">
            <div className="t0-stat-box">
              <span className="t0-stat-label">Regiones</span>
              <span className="t0-stat-value" data-testid="saved-regions-count">
                {user.world.exploredRegions.length}
              </span>
            </div>
            <div className="t0-stat-box">
              <span className="t0-stat-label">Nivel</span>
              <span className="t0-stat-value" data-testid="saved-level-value">
                {user.savedRun.currentLevel}
              </span>
            </div>
            <div className="t0-stat-box">
              <span className="t0-stat-label">Puntaje</span>
              <span className="t0-stat-value" data-testid="saved-score-value">
                {user.savedRun.score}
              </span>
            </div>
          </div>

          {hasSavedProgress && (
            <p
              style={{
                fontSize: '12px',
                color: '#0cc0df',
                margin: '0 0 12px',
                lineHeight: 1.4,
              }}
            >
              Al continuar conservas el mapa, manchas, posición, municiones y puntaje guardados; solo al morir reinicias al inicio sin municiones.
            </p>
          )}

          {authError && (
            <div className="t0-error" role="alert">
              {authError}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              type="button"
              data-start="true"
              className="t0-btn-primary"
              disabled={submitting}
              onClick={handleContinue}
            >
              {hasSavedProgress ? 'CONTINUAR PARTIDA' : 'COMENZAR VERSIÓN INFINITA'}
            </button>

            {hasSavedProgress && (
              <button
                type="button"
                className="t0-btn-secondary"
                disabled={submitting}
                onClick={() => void handleNewGame()}
              >
                NUEVA PARTIDA (REINICIAR MUNDO)
              </button>
            )}
          </div>

          {coopSection}
        </div>
      )}
    </div>
  );

  const inActiveCoopRoom = Boolean(coopState.roomCode && (gamePhase === 'playing' || gamePhase === 'paused'));

  return (
    <>
      {lobbyMount && gamePhase === 'title' ? createPortal(lobbyContent, lobbyMount) : null}

      {/* Squad HUD badge during active Co-op room */}
      {inActiveCoopRoom && coopState.roomCode && (
        <aside className="t0-squad-hud" data-testid="squad-hud" aria-label="Escuadra Co-op">
          <div className="t0-squad-hud-top">
            <span className="t0-squad-title" data-testid="squad-room-badge">
              SALA {coopState.roomCode} · {coopState.playerCount}/4
            </span>
            <button
              type="button"
              data-testid="coop-copy-invite"
              className="t0-squad-copy"
              onClick={() => void handleCopyInvite()}
            >
              INVITAR
            </button>
          </div>
          <div className="t0-squad-list">
            {coopState.players.map((member) => (
              <div key={member.id} className="t0-squad-member">
                <span
                  className="t0-squad-dot"
                  style={{ backgroundColor: member.color, color: member.color }}
                />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {member.name}
                  {member.id === coopState.playerId ? ' (TÚ)' : ''}
                </span>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Pause Modal (ESC / P) */}
      {gamePhase === 'paused' && (
        <div className="t0-overlay" role="dialog" aria-modal="true" aria-label="Menú de Pausa">
          <div className="t0-panel" style={{ marginBottom: 0 }}>
            <div style={{ fontSize: '11px', color: '#0cc0df', letterSpacing: '1.5px' }}>
              SISTEMA EN PAUSA
            </div>
            <h2 style={{ margin: '4px 0 12px', fontSize: '24px', color: '#ffffff' }}>
              {user ? `PILOTO: ${user.username}` : 'MODO PAUSA'}
            </h2>

            {coopState.roomCode && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '8px 10px',
                  marginBottom: '12px',
                  borderRadius: '5px',
                  border: '1px solid rgba(12, 192, 223, 0.4)',
                  background: 'rgba(12, 192, 223, 0.1)',
                }}
              >
                <span style={{ fontSize: '12px', color: '#e6f7ff' }}>
                  SALA CO-OP: <strong>{coopState.roomCode}</strong> ({coopState.playerCount}/4)
                </span>
                <button
                  type="button"
                  className="t0-squad-copy"
                  onClick={() => void handleCopyInvite()}
                >
                  COPIAR LINK
                </button>
              </div>
            )}

            <div className="t0-stats-grid">
              <div className="t0-stat-box">
                <span className="t0-stat-label">Regiones</span>
                <span className="t0-stat-value">{liveExploredCount}</span>
              </div>
              <div className="t0-stat-box">
                <span className="t0-stat-label">Nivel</span>
                <span className="t0-stat-value">{liveLevel}</span>
              </div>
              <div className="t0-stat-box">
                <span className="t0-stat-label">Puntaje</span>
                <span className="t0-stat-value">{liveScore}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' }}>
              <button
                type="button"
                className="t0-btn-primary"
                onClick={() => window.TRIANGUL0_GAME?.setPaused(false)}
              >
                REANUDAR (ESC)
              </button>

              {user && !coopState.roomCode && (
                <>
                  <button
                    type="button"
                    className="t0-btn-secondary"
                    disabled={saving}
                    onClick={() => void saveGame('manual')}
                  >
                    {saving ? 'GUARDANDO...' : 'GUARDAR PROGRESO (G)'}
                  </button>
                  <button
                    type="button"
                    className="t0-btn-secondary"
                    disabled={saving}
                    onClick={() => void handleLogout(true)}
                  >
                    GUARDAR Y CERRAR SESIÓN
                  </button>
                </>
              )}

              <button
                type="button"
                className="t0-btn-danger"
                onClick={() => {
                  activeRoomHydrationRef.current = null;
                  setGamePhase('title');
                  window.TRIANGUL0_GAME?.returnToTitle();
                }}
              >
                {coopState.roomCode ? 'SALIR DE SALA Y VOLVER AL MENÚ' : 'VOLVER AL MENÚ PRINCIPAL'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save confirmation / error toast */}
      {toast && (
        <div
          className="t0-toast"
          role="status"
          aria-live="polite"
          style={
            toast.isError
              ? { borderColor: '#e94560', color: '#ffb3c1', boxShadow: '0 0 18px rgba(233, 69, 96, 0.35)' }
              : undefined
          }
        >
          {toast.message}
        </div>
      )}
    </>
  );
};
