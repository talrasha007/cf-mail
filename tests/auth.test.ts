import assert from 'node:assert/strict';
import test from 'node:test';
import { SignJWT, generateKeyPair } from 'jose';
import { authenticate } from '../worker/auth.ts';
import worker from '../worker/index.ts';
import type { Env } from '../worker/env.ts';

const env = {
  ACCESS_TEAM: 'mail-team',
  ACCESS_AUD: 'app-aud',
  ALLOWED_EMAILS: 'Other@example.org, ME@example.com',
} as Env;
const issuer = 'https://mail-team.cloudflareaccess.com';
const { privateKey, publicKey } = await generateKeyPair('RS256');
const getKeys = (url: string) => {
  assert.equal(url, issuer);
  return async () => publicKey;
};
const now = Math.floor(Date.now() / 1000);
const claims = { email: 'me@EXAMPLE.com', iss: issuer, aud: ['app-aud'], exp: now + 600 };
async function request(payload: Record<string, unknown>, signingKey = privateKey) {
  const token = await new SignJWT(payload).setProtectedHeader({ alg: 'RS256' }).sign(signingKey);
  return new Request('https://mail.example.com/', { headers: { 'Cf-Access-Jwt-Assertion': token } });
}

test('Access enforces signature, issuer, audience, expiry and exact email membership', async () => {
  assert.equal(await authenticate(await request(claims), env, getKeys), 'me@example.com');
  for (const invalid of [
    { exp: now - 5 },
    { exp: undefined },
    { nbf: now + 300 },
    { iss: 'https://another.cloudflareaccess.com' },
    { aud: ['other'] },
    { email: undefined },
  ]) {
    await assert.rejects(authenticate(await request({ ...claims, ...invalid }), env, getKeys), {
      status: 401,
    });
  }
  const other = await generateKeyPair('RS256');
  await assert.rejects(authenticate(await request(claims, other.privateKey), env, getKeys), {
    status: 401,
  });
  await assert.rejects(
    authenticate(await request({ ...claims, email: 'notme@example.com' }), env, getKeys),
    { status: 403 },
  );
  await assert.rejects(authenticate(await request(claims), { ...env, ALLOWED_EMAILS: '' }, getKeys), {
    status: 503,
  });
});

test('production protects pages, assets and API before storage, even from localhost', async () => {
  for (const path of ['/', '/logo.svg', '/api/session', '/api/reader', '/api/mail/example.com/inbox']) {
    const req = new Request('http://localhost' + path, {
      headers: { 'Cf-Access-Authenticated-User-Email': 'me@example.com' },
    });
    const res = await worker.fetch(req, env, {} as never);
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
    assert.equal((await worker.fetch(req, {} as Env, {} as never)).status, 503);
  }
});
