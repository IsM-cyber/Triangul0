import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from './auth.ts';

test('hashPassword and verifyPassword validate matching passwords and reject wrong ones', async () => {
  const hash = await hashPassword('Triangul0!Pass');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await verifyPassword('Triangul0!Pass', hash), true);
  assert.equal(await verifyPassword('WrongPass', hash), false);
});

test('signAuthToken and verifyAuthToken roundtrip and reject tampered tokens', () => {
  const secret = 'test-secret-key-at-least-16-chars';
  const token = signAuthToken({ sub: 'user-123', username: 'neo' }, secret, 3600);
  const decoded = verifyAuthToken(token, secret);
  assert.ok(decoded);
  assert.equal(decoded.sub, 'user-123');
  assert.equal(decoded.username, 'neo');

  const tampered = `${token.slice(0, -4)}xxxx`;
  assert.equal(verifyAuthToken(tampered, secret), null);
});

test('verifyAuthToken rejects expired tokens', () => {
  const secret = 'test-secret-key-at-least-16-chars';
  const expired = signAuthToken({ sub: 'user-123', username: 'neo' }, secret, -10);
  assert.equal(verifyAuthToken(expired, secret), null);
});
