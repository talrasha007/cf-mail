import assert from 'node:assert/strict';
import test from 'node:test';
import { matchLanguage, requestLanguage, reasonText, reasons } from '../shared/locale.ts';
import { messages } from '../src/messages.ts';
import worker from '../worker/index.ts';
import type { Env } from '../worker/env.ts';

test('language preferences honor supported variants in order and default to English', () => {
  for (const languages of [[], ['fr-FR'], ['ja', 'de'], ['en-GB', 'zh'], ['zhong']]) {
    assert.equal(matchLanguage(languages), 'en');
  }
  for (const tag of ['zh', 'zh-CN', 'ZH_hans', 'zh-Hant-TW']) {
    assert.equal(matchLanguage(['fr', tag, 'en']), 'zh');
  }
  assert.equal(requestLanguage('fr, en;q=0.3, zh-HK;q=0.8'), 'zh');
  assert.equal(requestLanguage('zh;q=0, fr'), 'en');
  assert.equal(requestLanguage(null), 'en');
  assert.deepEqual(Object.keys(messages.zh).sort(), Object.keys(messages.en).sort());
});

test('both new reason codes and legacy R2 summaries use the selected language', () => {
  for (const [key, reason] of Object.entries(reasons)) {
    for (const language of ['zh', 'en'] as const) {
      assert.equal(reasonText(key, language), reason[language]);
      assert.equal(reasonText(reason.zh, language), reason[language]);
    }
  }
});

test('Access errors before the client loads also default to English', async () => {
  for (const tag of ['zh-CN', 'en', 'fr-FR']) {
    const request = new Request('https://mail.example.org/', { headers: { 'Accept-Language': tag } });
    const response = await worker.fetch(request, {} as Env, {} as never);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('content-language'), tag === 'zh-CN' ? 'zh' : 'en');
    const body = (await response.json()) as { error: string };
    assert.match(body.error, tag === 'zh-CN' ? /尚未配置/ : /not configured/);
  }
});
