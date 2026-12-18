import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createApiApp } from './app.ts';
import { isOriginAllowed, parseAllowedOrigins, resolveCorsOriginHeader } from './cors.ts';
import { RoomManager } from './rooms.ts';

test('cors helpers support exact origins, wildcard vercel subdomains, and block spoofing', () => {
  const allowed = parseAllowedOrigins('https://triangul0.vercel.app/, https://*.vercel.app');
  assert.deepEqual(allowed, ['https://triangul0.vercel.app', 'https://*.vercel.app']);

  assert.equal(isOriginAllowed('https://triangul0.vercel.app', allowed), true);
  assert.equal(isOriginAllowed('https://triangul0-git-main.vercel.app', allowed), true);
  assert.equal(isOriginAllowed('https://evil-vercel.app', allowed), false);
  assert.equal(isOriginAllowed('http://triangul0.vercel.app', allowed), false);
  assert.equal(isOriginAllowed('https://other-site.com', allowed), false);

  assert.equal(resolveCorsOriginHeader('https://any.example', []), '*');
  assert.equal(resolveCorsOriginHeader('https://triangul0.vercel.app', allowed), 'https://triangul0.vercel.app');
  assert.equal(resolveCorsOriginHeader('https://evil.example', allowed), null);
});

test('room and health endpoints send scoped CORS headers and reject disallowed origins when configured', async () => {
  const prevAllowed = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://triangul0.vercel.app,https://*.vercel.app';
  const app = createApiApp(new RoomManager());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const preflight = await fetch(`${baseUrl}/api/rooms`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://triangul0.vercel.app',
        'Access-Control-Request-Method': 'POST',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://triangul0.vercel.app');
    assert.equal(preflight.headers.get('vary'), 'Origin');

    const createAllowed = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: {
        Origin: 'https://preview-123.vercel.app',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ seed: 'CORS-TEST' }),
    });
    assert.equal(createAllowed.status, 201);
    assert.equal(createAllowed.headers.get('access-control-allow-origin'), 'https://preview-123.vercel.app');

    const healthBlocked = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://blocked.example.com' },
    });
    assert.equal(healthBlocked.status, 403);

    // Non-room endpoints (auth) should not receive wildcard CORS headers
    const authRes = await fetch(`${baseUrl}/api/session`, {
      headers: { Origin: 'https://triangul0.vercel.app' },
    });
    assert.equal(authRes.headers.get('access-control-allow-origin'), null);
  } finally {
    server.close();
    if (prevAllowed === undefined) {
      delete process.env.ALLOWED_ORIGINS;
    } else {
      process.env.ALLOWED_ORIGINS = prevAllowed;
    }
  }
});

test('multiplayerClient.resolveServerEndpoints handles same-origin and external Render URLs', () => {
  const code = fs.readFileSync(path.resolve(process.cwd(), 'public/multiplayerClient.js'), 'utf8');
  const sandbox: Record<string, unknown> = {
    Math,
    Number,
    Date,
    Set,
    Map,
    Array,
    URL,
    console,
    setTimeout,
    clearTimeout,
    performance: { now: () => 0 },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    location: { protocol: 'https:', host: 'triangul0.vercel.app' },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const client = sandbox.MULTIPLAYER_CLIENT as {
    resolveServerEndpoints: (raw?: string) => { isExternal: boolean; apiBase: string; wsUrl: string };
  };

  assert.deepEqual({ ...client.resolveServerEndpoints('') }, {
    isExternal: false,
    apiBase: '',
    wsUrl: 'wss://triangul0.vercel.app/ws/room',
  });

  assert.deepEqual({ ...client.resolveServerEndpoints('https://triangul0-mp-server.onrender.com/') }, {
    isExternal: true,
    apiBase: 'https://triangul0-mp-server.onrender.com',
    wsUrl: 'wss://triangul0-mp-server.onrender.com/ws/room',
  });

  assert.deepEqual({ ...client.resolveServerEndpoints('wss://triangul0-mp-server.onrender.com/ws/room') }, {
    isExternal: true,
    apiBase: 'https://triangul0-mp-server.onrender.com',
    wsUrl: 'wss://triangul0-mp-server.onrender.com/ws/room',
  });

  assert.deepEqual({ ...client.resolveServerEndpoints('triangul0-mp-server.onrender.com') }, {
    isExternal: true,
    apiBase: 'https://triangul0-mp-server.onrender.com',
    wsUrl: 'wss://triangul0-mp-server.onrender.com/ws/room',
  });

  assert.deepEqual({ ...client.resolveServerEndpoints('https://triangul0.vercel.app') }, {
    isExternal: false,
    apiBase: 'https://triangul0.vercel.app',
    wsUrl: 'wss://triangul0.vercel.app/ws/room',
  });
});

test('WebSocket upgrade enforces ALLOWED_ORIGINS when configured', async () => {
  const { WebSocket } = await import('ws');
  const { attachRoomWebSocketServer } = await import('./rooms.ts');
  const prevAllowed = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://triangul0.vercel.app';
  const rm = new RoomManager();
  const app = createApiApp(rm);
  const server = http.createServer(app);
  attachRoomWebSocketServer(server, rm);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const wsUrl = `ws://127.0.0.1:${address.port}/ws/room`;

  try {
    const blockedResult = await new Promise<string>((resolve) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://evil.example.com' } });
      ws.once('unexpected-response', (_req, res) => resolve(`status:${res.statusCode}`));
      ws.once('open', () => { ws.close(); resolve('open'); });
      ws.once('error', () => resolve('error'));
    });
    assert.equal(blockedResult, 'status:403');

    const allowedResult = await new Promise<string>((resolve) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://triangul0.vercel.app' } });
      ws.once('open', () => { ws.close(); resolve('open'); });
      ws.once('error', () => resolve('error'));
    });
    assert.equal(allowedResult, 'open');
  } finally {
    rm.disposeAll();
    server.close();
    if (prevAllowed === undefined) {
      delete process.env.ALLOWED_ORIGINS;
    } else {
      process.env.ALLOWED_ORIGINS = prevAllowed;
    }
  }
});
