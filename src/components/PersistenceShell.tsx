import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildGameOverWorldSave, buildHydratedLoadState, type PersistedUserProfile } from '../shared/saveRules';

declare global {
  interface Window {
    TRIANGUL0_GAME?: {
      startWithProfile: (hydratedSave: ReturnType<typeof buildHydratedLoadState> | null) => void;
      returnToTitle: () => void;
      initGame: (hydratedSave?: ReturnType<typeof buildHydratedLoadState> | null) => void;
      setPaused: (paused: boolean) => void;
      togglePause: () => void;
      getSavePayload: () => Record<string, unknown>;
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
      getActiveWorldForRespawn: () => ReturnType<typeof buildHydratedLoadState> | null;
    };
  }
}

type AuthMode = 'login' | 'register';
type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export const PersistenceShell: React.FC = () => {
  const [user, setUser] = useState<PersistedUserProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
  const lobbyMount = typeof document !== 'undefined' ? document.getElementById('auth-lobby-mount') : null;

  useEffect(() => {
    userRef.current = user;
  }, [user]);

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
    async (mode: 'manual' | 'gameover' = 'manual'): Promise<boolean> => {
      const currentUser = userRef.current;
      if (!currentUser) {
        if (mode === 'manual') {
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
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'No se pudo guardar la partida.');
          }
          if (epoch !== sessionEpochRef.current) {
            return true;
          }
          userRef.current = data.user;
          setUser(data.user);
          const regionsCount = data.user.world.exploredRegions.length;
          if (mode === 'manual') {
            showToast(
              `PARTIDA GUARDADA (G) · ${regionsCount} ${regionsCount === 1 ? 'REGIÓN' : 'REGIONES'} · POSICIÓN Y MUNICIONES GUARDADAS`,
            );
          } else {
            showToast(
              `EXPLORACIÓN Y MANCHAS GUARDADAS (${regionsCount} ${regionsCount === 1 ? 'REGIÓN' : 'REGIONES'}) · AL MORIR REINICIAS EN EL INICIO SIN MUNICIONES`,
            );
          }
          return true;
        } catch (err) {
          if (epoch === sessionEpochRef.current) {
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
    [apiFetch, showToast],
  );

  const launchSavedGame = useCallback((profile: PersistedUserProfile) => {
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
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo iniciar una nueva partida.');
      }
      userRef.current = data.user;
      setUser(data.user);
      setGamePhase('playing');
      setLiveExploredCount(1);
      setLiveLevel(0);
      setLiveScore(0);
      window.TRIANGUL0_GAME?.startWithProfile(buildHydratedLoadState(data.user));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error creando nueva partida.');
    } finally {
      setSubmitting(false);
    }
  }, [apiFetch]);

  const handleLogout = useCallback(
    async (saveFirst = false) => {
      if (saveFirst && window.TRIANGUL0_GAME?.isPlaying()) {
        await saveGame('manual');
      } else if (inFlightSaveRef.current) {
        await inFlightSaveRef.current;
      }

      sessionEpochRef.current += 1;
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
      showToast('Sesión cerrada.');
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
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error de autenticación.');
      }
      sessionEpochRef.current += 1;
      authTokenRef.current = data.token;
      userRef.current = data.user;
      setUser(data.user);
      setPassword('');
      showToast(
        authMode === 'register'
          ? `Cuenta creada: ${data.user.username}`
          : `Bienvenido de vuelta, ${data.user.username}`,
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error conectando con el servidor.');
    } finally {
      setSubmitting(false);
    }
  };

  // Restore cookie-backed session on mount and wire engine hooks
  useEffect(() => {
    let active = true;

    window.TRIANGUL0_PERSISTENCE = {
      saveGame,
      logout: () => {
        void handleLogout(false);
      },
      onGameOver: () => {
        setGamePhase('gameover');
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
        if (!userRef.current) return null;
        return buildHydratedLoadState(userRef.current);
      },
    };

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    (async () => {
      try {
        const res = await apiFetch('/api/session', { method: 'GET' });
        const data = await res.json();
        if (res.ok && data.authenticated && data.user && active && !userRef.current) {
          userRef.current = data.user;
          setUser(data.user);
          if (autostart) {
            launchSavedGame(data.user);
          }
        } else if (autostart && active) {
          setGamePhase('playing');
          window.TRIANGUL0_GAME?.startWithProfile(null);
        }
      } catch {
        if (autostart && active) {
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
  }, [apiFetch, handleLogout, launchSavedGame, saveGame, syncLiveTelemetryFromDom]);

  // Poll lightweight DOM telemetry while playing
  useEffect(() => {
    if (gamePhase !== 'playing') return;
    const id = window.setInterval(syncLiveTelemetryFromDom, 400);
    return () => window.clearInterval(id);
  }, [gamePhase, syncLiveTelemetryFromDom]);

  // Title screen Enter/Space start shortcut when logged in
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
              onClick={() => handleLogout(false)}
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
                onClick={handleNewGame}
              >
                NUEVA PARTIDA (REINICIAR MUNDO)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {lobbyMount && gamePhase === 'title' ? createPortal(lobbyContent, lobbyMount) : null}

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

              {user && (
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
                  setGamePhase('title');
                  window.TRIANGUL0_GAME?.returnToTitle();
                }}
              >
                VOLVER AL MENÚ PRINCIPAL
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
