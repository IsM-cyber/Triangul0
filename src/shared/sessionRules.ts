export const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
export const INACTIVITY_WARNING_LEAD_MS = 60 * 1000; // warn 1 minute before logout
export const SESSION_HEARTBEAT_INTERVAL_MS = 2 * 60 * 1000; // refresh active session every 2 minutes
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days sliding TTL

export function shouldEmitInactivityWarning(
  lastActivityMs: number,
  nowMs: number,
  warningAlreadyShown: boolean,
  timeoutMs = INACTIVITY_TIMEOUT_MS,
  warningLeadMs = INACTIVITY_WARNING_LEAD_MS,
): boolean {
  if (warningAlreadyShown) return false;
  if (!Number.isFinite(lastActivityMs) || !Number.isFinite(nowMs)) return false;
  const elapsed = nowMs - lastActivityMs;
  const warnAt = Math.max(0, timeoutMs - warningLeadMs);
  return elapsed >= warnAt && elapsed < timeoutMs;
}

export function shouldExpireSessionForInactivity(
  lastActivityMs: number,
  nowMs: number,
  timeoutMs = INACTIVITY_TIMEOUT_MS,
): boolean {
  if (!Number.isFinite(lastActivityMs) || !Number.isFinite(nowMs)) return false;
  return nowMs - lastActivityMs >= timeoutMs;
}

export function shouldSendSessionHeartbeat(
  lastHeartbeatMs: number,
  lastActivityMs: number,
  nowMs: number,
  intervalMs = SESSION_HEARTBEAT_INTERVAL_MS,
): boolean {
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastActivityMs)) return false;
  if (!Number.isFinite(lastHeartbeatMs)) return true;
  if (nowMs - lastHeartbeatMs < intervalMs) return false;
  return lastActivityMs > lastHeartbeatMs;
}

export function extractApiErrorMessage(rawText: string, status: number): string {
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';

  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown; message?: unknown };
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.error === 'string' && parsed.error.trim()) {
          return parsed.error.trim();
        }
        if (typeof parsed.message === 'string' && parsed.message.trim()) {
          return parsed.message.trim();
        }
      }
    } catch {
      // Non-JSON error response (e.g. HTML 413/502/504 from reverse proxy / serverless host)
    }
  }

  if (status === 413) {
    return 'La partida es demasiado grande para enviarla en una sola petición. Intenta guardar de nuevo.';
  }
  if (status === 401) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  }
  if (status === 403) {
    return 'Solicitud bloqueada por verificación de origen.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'El servidor tardó en responder. Intenta guardar nuevamente en unos segundos.';
  }
  if (status >= 500) {
    return 'Error interno del servidor al procesar la solicitud.';
  }
  if (trimmed && !trimmed.startsWith('<')) {
    return trimmed.slice(0, 180);
  }
  return 'Respuesta inesperada del servidor. Intenta nuevamente.';
}

export function parseApiResponseText<T = Record<string, unknown>>(
  rawText: string,
  ok: boolean,
  status: number,
): { ok: true; data: T } | { ok: false; error: string; code?: string } {
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as T & { error?: unknown; code?: unknown };
      if (!ok) {
        const msg =
          parsed && typeof parsed === 'object' && typeof parsed.error === 'string' && parsed.error.trim()
            ? parsed.error.trim()
            : extractApiErrorMessage(trimmed, status);
        const code =
          parsed && typeof parsed === 'object' && typeof parsed.code === 'string'
            ? parsed.code
            : undefined;
        return { ok: false, error: msg, code };
      }
      return { ok: true, data: parsed };
    } catch {
      return {
        ok: false,
        error: extractApiErrorMessage(trimmed, ok ? 502 : status),
      };
    }
  }

  if (!ok) {
    return { ok: false, error: extractApiErrorMessage('', status) };
  }
  return { ok: true, data: {} as T };
}
