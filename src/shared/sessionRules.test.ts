import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractApiErrorMessage,
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_LEAD_MS,
  parseApiResponseText,
  SESSION_HEARTBEAT_INTERVAL_MS,
  shouldEmitInactivityWarning,
  shouldExpireSessionForInactivity,
  shouldSendSessionHeartbeat,
} from './sessionRules.ts';

test('inactivity timeout triggers exactly at 10 minutes without input', () => {
  const start = 1_000_000;
  assert.equal(INACTIVITY_TIMEOUT_MS, 600_000);
  assert.equal(shouldExpireSessionForInactivity(start, start + 599_999), false);
  assert.equal(shouldExpireSessionForInactivity(start, start + 600_000), true);
  assert.equal(shouldExpireSessionForInactivity(start, start + 900_000), true);
});

test('inactivity warning fires once at 9 minutes and resets after activity', () => {
  const start = 1_000_000;
  assert.equal(INACTIVITY_WARNING_LEAD_MS, 60_000);
  assert.equal(shouldEmitInactivityWarning(start, start + 539_999, false), false);
  assert.equal(shouldEmitInactivityWarning(start, start + 540_000, false), true);
  assert.equal(shouldEmitInactivityWarning(start, start + 545_000, true), false);
  assert.equal(shouldEmitInactivityWarning(start, start + 600_000, false), false);
});

test('heartbeat only sends after interval when user has interacted since last heartbeat', () => {
  const t0 = 1_000_000;
  assert.equal(SESSION_HEARTBEAT_INTERVAL_MS, 120_000);
  // Too soon
  assert.equal(shouldSendSessionHeartbeat(t0, t0 + 10_000, t0 + 60_000), false);
  // Interval passed, but player was idle
  assert.equal(shouldSendSessionHeartbeat(t0, t0, t0 + 120_000), false);
  // Interval passed AND player was active
  assert.equal(shouldSendSessionHeartbeat(t0, t0 + 50_000, t0 + 120_000), true);
});

test('parseApiResponseText safely handles HTML/non-JSON responses without throwing Unexpected token', () => {
  const html413 = '<!DOCTYPE html><html><body>413 Request Entity Too Large</body></html>';
  const r413 = parseApiResponseText(html413, false, 413);
  assert.equal(r413.ok, false);
  assert.ok(!r413.error.toLowerCase().includes('unexpected token'));
  assert.ok(r413.error.toLowerCase().includes('demasiado grande'));

  const html502 = '<html><body>Bad Gateway</body></html>';
  const r502 = parseApiResponseText(html502, false, 502);
  assert.equal(r502.ok, false);
  assert.ok(!r502.error.toLowerCase().includes('unexpected token'));

  const json401 = JSON.stringify({
    error: 'Tu sesión expiró. Vuelve a iniciar sesión.',
    code: 'SESSION_EXPIRED',
  });
  const r401 = parseApiResponseText(json401, false, 401);
  assert.equal(r401.ok, false);
  assert.equal(r401.code, 'SESSION_EXPIRED');
  assert.equal(r401.error, 'Tu sesión expiró. Vuelve a iniciar sesión.');

  const okJson = parseApiResponseText(JSON.stringify({ ok: true, count: 3 }), true, 200);
  assert.deepEqual(okJson, { ok: true, data: { ok: true, count: 3 } });

  const okHtml = parseApiResponseText('<html>oops</html>', true, 200);
  assert.equal(okHtml.ok, false);
  assert.ok(!okHtml.error.toLowerCase().includes('unexpected token'));

  assert.ok(extractApiErrorMessage('', 504).includes('servidor'));
});
