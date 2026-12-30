import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMail } from '../shared/mime.ts';
import { authenticatedSender } from '../src/image-policy.ts';
import { imagePreferenceKey } from '../src/image-preferences.ts';

const good = 'mx.cloudflare.net; spf=pass; dmarc=pass header.from=sender.example';
async function sender(results: string[], from = ['News <NEWS@sender.example>']) {
  const raw = [
    ...results.map((value) => 'Authentication-Results: ' + value),
    ...from.map((value) => 'From: ' + value),
    'To: user@lumen.studio',
    '',
    'sample',
  ].join('\r\n');
  return authenticatedSender(await parseMail(new TextEncoder().encode(raw).buffer));
}

test('only the top Cloudflare authentication result can enable sender trust', async () => {
  assert.equal(await sender([good]), 'news@sender.example');
  assert.equal(await sender(['mx.cloudflare.net; dmarc=pass']), 'news@sender.example');
  for (const headers of [
    [],
    ['mx.cloudflare.net; spf=pass; dkim=pass'],
    ['mx.cloudflare.net; dmarc=fail', good],
    ['unknown; dmarc=pass', good],
    ['bad.mx.cloudflare.net; dmarc=pass'],
    ['invalid', good],
    ['mx.cloudflare.net; dmarc=pass header.from=other.example'],
  ])
    assert.equal(await sender(headers), null);
  assert.equal(await sender([good], ['first@sender.example', 'second@sender.example']), null);
  assert.equal(await sender([good], ['first@sender.example,second@sender.example']), null);
});

test('preferences are scoped to the current account and recipient domain', () => {
  const key = imagePreferenceKey('user@example.com', 'domain.example');
  assert.notEqual(key, imagePreferenceKey('other@example.com', 'domain.example'));
  assert.notEqual(key, imagePreferenceKey('user@example.com', 'other.example'));
});
