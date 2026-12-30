import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

function prepare(overrides: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), 'cf-mail-deploy-'));
  try {
    copyFileSync('wrangler.jsonc', join(cwd, 'wrangler.jsonc'));
    const result = spawnSync(process.execPath, [resolve('scripts/prepare-deploy.ts')], {
      cwd,
      env: {
        ACCESS_TEAM: 'test-team',
        ACCESS_AUD: 'aud-for-tests',
        ALLOWED_EMAILS: 'Alice@example.org, bob@example.net',
        ...overrides,
      },
      encoding: 'utf8',
    });
    if (result.error) throw result.error;
    const read = (name: string) => {
      const path = join(cwd, name);
      return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
    };
    return { ...result, config: read('wrangler.production.jsonc'), secrets: read('.secrets.json') };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test('deployment needs no domain and leaves web and email routing to Cloudflare', () => {
  const { status, stdout, stderr, config, secrets } = prepare({});
  assert.equal(status, 0, stderr);
  assert.equal(stdout, '');
  assert.equal(config.routes, undefined);
  assert.equal(config.route, undefined);
  assert.equal(config.addresses, undefined);
  assert.equal(config.vars, undefined);
  assert.equal(config.keep_vars, true);
  assert.equal(config.main, 'worker/index.ts');
  assert.equal(config.assets.run_worker_first, true);
  assert.equal(config.r2_buckets[0].bucket_name, 'email');
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.secrets.required, Object.keys(secrets));
  assert.deepEqual(secrets, {
    ACCESS_TEAM: 'test-team',
    ACCESS_AUD: 'aud-for-tests',
    ALLOWED_EMAILS: 'alice@example.org,bob@example.net',
  });
  assert.doesNotMatch(JSON.stringify(config), /alice@|aud-for-tests|test-team/);
});

test('invalid or missing secrets fail before generating production files', () => {
  for (const invalid of [
    { ACCESS_TEAM: 'team.cloudflareaccess.com' },
    { ACCESS_AUD: '' },
    { ALLOWED_EMAILS: '*@example.com' },
  ]) {
    const result = prepare(invalid);
    assert.notEqual(result.status, 0);
    assert.equal(result.config, null);
    assert.equal(result.secrets, null);
    assert.doesNotMatch(result.stderr, /alice@|aud-for-tests|test-team/);
  }
});
