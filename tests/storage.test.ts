import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { classify } from '../worker/classify.ts';
import {
  encodeSummary,
  listDomains,
  listMail,
  mailId,
  receive,
  toggleImportant,
  validId,
} from '../worker/storage.ts';
import { bodyText } from '../shared/mime.ts';
import { validDomain } from '../shared/mail.ts';
import type { Env } from '../worker/env.ts';

test('domain and key validation confines mail to safe prefixes', () => {
  assert.ok(validDomain('mx.xn--fiqs8s.com'));
  for (const name of [
    'example.com/important',
    '..',
    'x.com@evil',
    'a..b',
    'localhost',
    'a.-cn',
    'x.cn/',
  ])
    assert.equal(validDomain(name), false);
  assert.ok(mailId(555) < mailId(123));
  assert.ok(validId(mailId(123)));
  assert.ok(!validId('../' + mailId(123)));
});

test('triage is conservative by default and resolves sender rules before hints', () => {
  const check = (headers: Record<string, string> = {}, subject = '', config = {}) =>
    classify('Mail@sender.net', new Headers(headers), subject, config).category;
  assert.equal(check(), 'inbox');
  assert.equal(check({ 'x-spam-score': '4.9' }), 'inbox');
  assert.equal(check({ 'x-spam-score': '5' }), 'suspect');
  assert.equal(check({ 'x-spam-score': '8' }), 'spam');
  assert.equal(check({ 'x-spam-flag': 'YES' }), 'spam');
  assert.equal(check({ 'x-spam-status': 'Yes, score=9' }), 'spam');
  assert.equal(check({ 'x-suspected-spam': 'true' }), 'suspect');
  assert.equal(check({}, '中奖通知'), 'suspect');
  assert.equal(check({}, '', { SPAM_SENDERS: 'user@a.test, @Sender.net' }), 'spam');
  assert.equal(check({}, '', { SPAM_SENDERS: '@ender.net' }), 'inbox');
  assert.equal(check({ 'x-spam-flag': 'YES' }, '', { SUSPECT_SENDERS: 'mail@sender.net' }), 'suspect');
});

test('HTML-only mail becomes inert readable text', () => {
  const html =
    '<head><style>malicious</style></head><p>Hello &amp; welcome</p><script>malicious</script><div>hi<br>there</div><img src="https://invalid.example/tracker">';
  assert.equal(bodyText({ html }), 'Hello & welcome\nhi\nthere');
  assert.equal(bodyText({ text: 'plain', html }), 'plain');
  assert.equal(
    bodyText({ html: '<a href="https://example.org/a">打开</a><a href="javascript:alert(1)">bad</a>' }),
    '打开 (https://example.org/a)bad',
  );
});

test('long UTF-8 and escaped values fit the metadata budget', () => {
  const huge = '汉字😃"\\'.repeat(1000);
  const summary = encodeSummary({
    name: huge,
    from: huge,
    to: huge,
    preview: huge,
    subject: huge,
    category: 'inbox',
    reason: '测试',
  });
  assert.ok(summary.length < 1850);
  assert.ok(JSON.parse(Buffer.from(summary, 'base64').toString()).subject.endsWith('…'));
});

test('lifecycle commands cover three literal prefixes per domain and never replace existing rules', () => {
  const out = execFileSync(
    process.execPath,
    ['scripts/lifecycle.ts', 'EXAMPLE.com', 'example.org', 'example.com'],
    { encoding: 'utf8' },
  );
  assert.equal(out.trim().split('\n').length, 6);
  assert.match(out, / example\.com\/spam\/ --expire-days 3\r?\n/);
  assert.match(out, / example\.org\/suspect\/ --expire-days 7\r?\n/);
  assert.match(out, / example\.org\/inbox\/ --expire-days 90\r?\n/);
  assert.doesNotMatch(out, /important|lifecycle set|--force/);
});

test('domain discovery follows R2 pages and ignores invalid prefixes', async () => {
  const bucket = {
    list: async ({ delimiter, cursor }: R2ListOptions) => {
      assert.equal(delimiter, '/');
      if (!cursor) return { delimitedPrefixes: ['z.test/', '_demo/'], truncated: true, cursor: 'more' };
      assert.equal(cursor, 'more');
      return { delimitedPrefixes: ['a.test/', 'bad_domain.test/', 'z.test/'], truncated: false };
    },
  } as unknown as R2Bucket;
  assert.deepEqual(await listDomains(bucket), ['a.test', 'z.test']);
});

test('receive accepts any valid envelope domain, preserves raw bytes and falls back on large mail', async () => {
  const raw = new Uint8Array(2 * 1024 * 1024 + 1).fill(65);
  let saved: ArrayBuffer | undefined;
  const env = {
    EMAIL: {
      put: async (_: string, data: ArrayBuffer) => {
        saved = data;
      },
    },
  } as unknown as Env;
  let rejected = false;
  const envelope = {
    from: 'a@other.org',
    to: 'user@elsewhere.org/spam',
    headers: new Headers({ to: 'a@example.com', subject: 'Test' }),
    raw: new Response(raw).body!,
    setReject() {
      rejected = true;
    },
  };
  await receive(envelope, env);
  assert.ok(rejected);
  assert.equal(saved, undefined);
  rejected = false;
  envelope.to = 'A@EXAMPLE.COM';
  envelope.headers.set('to', 'user@elsewhere.org');
  const key = await receive(envelope, env);
  assert.equal(rejected, false);
  assert.match(key!, /^example\.com\/inbox\/[a-f0-9-]+\.eml$/);
  assert.deepEqual(new Uint8Array(saved!), raw);
});

test('failed or conflicting copy cannot remove the source', async () => {
  const id = mailId(Date.now());
  const metadata = {
    next: mailId(Date.now()),
    summary: encodeSummary({
      from: 'sender',
      to: 'me',
      subject: 'Hello',
      preview: 'body',
      name: '',
      reason: 'ok',
      category: 'inbox',
      attachments: false,
    }),
  };
  let deleted = false;
  const bucket = {
    get: async (key: string) => ({
      key,
      uploaded: new Date(),
      customMetadata: metadata,
      size: 7,
      etag: 'original',
    }),
    delete: async () => {
      deleted = true;
    },
  };
  for (const put of [
    async () => {
      throw Error('R2 failure');
    },
    async () => ({ size: 7, etag: 'altered', customMetadata: { previous: id } }),
    async () => null,
  ]) {
    await assert.rejects(
      toggleImportant(
        { ...bucket, put, head: async () => null } as unknown as R2Bucket,
        'example.com',
        'inbox',
        id,
      ),
    );
    assert.equal(deleted, false);
  }
});

test('listing honors R2 truncation even on a short page', async () => {
  const bucket = {
    list: async () => ({ objects: [], truncated: true, cursor: 'next-page' }),
  } as unknown as R2Bucket;
  assert.deepEqual(await listMail(bucket, 'example.com', 'spam'), {
    messages: [],
    cursor: 'next-page',
  });
});
