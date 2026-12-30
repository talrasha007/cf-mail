import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import type { Mail, Page } from '../shared/mail.ts';

test('local inbox, search, filters, downloads and reader navigation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('article h2')).toHaveText('品牌视觉升级方案与设计资源');
  await expect(page.locator('.body-text')).toContainText('Hi Alex');
  const attachment = page.waitForEvent('download');
  await page.locator('.file').click();
  const zip = await attachment;
  expect(zip.suggestedFilename()).toBe('品牌视觉设计资源.zip');
  expect(unzipSync(await readFile(await zip.path()))).toHaveProperty(['brand/logo.svg']);
  const original = page.waitForEvent('download');
  await page.getByLabel('下载原文').click();
  expect(await readFile(await (await original).path(), 'utf8')).toContain('multipart/mixed');
  await page.getByLabel('下一封').click();
  await expect(page.locator('.body-text')).toContainText('A new pull request');
  await page.getByLabel('标为未读').click();
  await expect(page.locator('.selected')).toHaveClass(/unread/);
  await page.getByLabel('上一封').click();
  await page.getByLabel('搜索邮件').fill('github');
  await expect(page.locator('.row')).toHaveCount(2);
  await page.getByLabel('清空搜索').click();
  await page.getByLabel('筛选邮件').click();
  await page.getByText('有附件', { exact: true }).click();
  await expect(page.locator('.row')).toHaveCount(1);
  await page.getByRole('button', { name: '邮箱设置' }).click();
  await expect(page.getByRole('dialog')).toContainText('90 天');
  await page.getByLabel('关闭设置').click();
  expect(errors).toEqual([]);
});

test('important survives reload and restores the same raw message to its original folder', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await page.locator('nav button').filter({ hasText: '疑似邮件' }).click();
  await expect(page.locator('.warning')).toContainText('命中疑似发件人规则');
  const originalPath = await page.getByLabel('下载原文').getAttribute('href');
  const raw = await (await request.get(originalPath!)).body();
  await page.getByRole('button', { name: '标为重要' }).click();
  await page.getByRole('button', { name: '查看', exact: true }).click();
  await expect(page.locator('.expiry')).toContainText('永久保留');
  expect((await request.get(originalPath!)).status()).toBe(404);
  await page.reload();
  await page.locator('nav button').filter({ hasText: '重要邮件' }).click();
  await page.locator('.row').filter({ hasText: '您的账户需要重新验证' }).click();
  await expect(page.locator('.expiry')).toContainText('移回疑似邮件');
  await page.getByRole('button', { name: '取消重要' }).click();
  await page.getByRole('button', { name: '查看', exact: true }).click();
  await expect(page.locator('.expiry')).toContainText('保留 7 天');
  const restored = await page.getByLabel('下载原文').getAttribute('href');
  expect(restored).toContain('/suspect/');
  expect(restored).not.toBe(originalPath);
  expect(await (await request.get(restored!)).body()).toEqual(raw);
});

test('mobile fetches raw content only on tap and can switch domains', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const raw: string[] = [];
  page.on('request', (r) => {
    if (/\/api\/mail\/[^/]+\/[^/]+\//.test(r.url())) raw.push(r.url());
  });
  await page.goto('/');
  await expect(page.locator('.row').first()).toBeVisible();
  expect(raw).toEqual([]);
  await page.locator('.row').first().click();
  await expect(page.locator('.body-text')).toContainText('Hi Alex');
  await page.getByLabel('返回列表').click();
  await page.getByLabel('打开导航').click();
  await page.getByLabel('切换域名').selectOption('example.com');
  await page.locator('.row').filter({ hasText: '测试邮件' }).click();
  await expect(page.locator('.body-text')).toContainText('另一个域名');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('Wrangler SMTP event, untrusted HTML, origin enforcement and retention', async ({
  request,
  page,
  baseURL,
}) => {
  const base = '/api/mail/example.com';
  const title = 'sample-' + crypto.randomUUID();
  const body = [
    'Message-ID: <' + title + '@sender.example>',
    'From: demo@sender.example',
    'To: fake@lumen.studio',
    'Subject: ' + title,
    'X-Spam-Flag: YES',
    'Content-Type: text/html; charset=UTF-8',
    '',
    '<p>Safe &amp; sound</p><img src="https://tracker.invalid/a"><script>document.title="XSS"</script>',
  ].join('\r\n');
  const response = await request.post(
    '/cdn-cgi/local/email?from=demo%40sender.example&to=hello%40example.com',
    { data: body },
  );
  expect(response.ok()).toBeTruthy();
  const list: Page = await (await request.get(base + '/spam')).json();
  const mail = list.messages.find((m) => m.subject === title)!;
  expect(mail.to).toBe('hello@example.com');
  expect(Math.round((mail.expires! - mail.received) / 86400000)).toBe(3);
  const path = base + '/spam/' + mail.id;
  const raw = await request.get(path);
  expect(raw.headers()['cache-control']).toContain('no-store');
  expect(await raw.text()).toBe(body);
  const action = path + '/important';
  expect((await request.post(action)).status()).toBe(403);
  expect(
    (
      await request.post(action, {
        headers: { origin: 'https://foreign.example', 'X-Mail-Action': 'important' },
      })
    ).status(),
  ).toBe(403);
  expect(await (await request.get('/api/mail/unconfigured.test/spam')).json()).toEqual({
    messages: [],
  });
  expect((await request.get('/api/mail/bad_domain.test/spam')).status()).toBe(400);
  expect((await request.get(base + '/other')).status()).toBe(400);
  expect((await request.get(base + '/spam/bad-id')).status()).toBe(400);
  const external: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith('https://tracker.invalid')) external.push(r.url());
  });
  await page.goto('/');
  await page.getByLabel('切换域名').selectOption('example.com');
  await page.locator('nav button').filter({ hasText: '垃圾邮件' }).click();
  await expect(page.frameLocator('iframe').locator('body')).toHaveText('Safe & sound');
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  await page.getByRole('button', { name: '邮件详情' }).click();
  await expect(page.locator('.details')).toContainText('demo@sender.example');
  await expect(page.locator('.details')).toContainText('example.com/spam/' + mail.id + '.eml');
  expect(external).toEqual([]);
  expect(await page.title()).not.toBe('XSS');
  const moved = await request.post(action, {
    headers: { origin: baseURL!, 'X-Mail-Action': 'important' },
  });
  const important: Mail = await moved.json();
  expect(important.expires).toBeNull();
  expect((await request.get(path)).status()).toBe(404);
  expect(await (await request.get(base + '/important/' + important.id)).text()).toBe(body);
});

test('empty mailbox discovers a newly routed domain on refresh', async ({ page, request }) => {
  const domain = 'new-' + crypto.randomUUID() + '.example';
  const mailRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/mail/')) mailRequests.push(r.url());
  });
  await page.route(
    '**/api/session',
    (route) => route.fulfill({ json: { email: 'alex@lumen.studio', domains: [], demo: true } }),
    { times: 1 },
  );
  await page.goto('/');
  await expect(page.getByText('收到第一封邮件后，请刷新邮箱')).toBeVisible();
  await expect(page.getByLabel('切换域名')).toBeDisabled();
  expect(mailRequests).toEqual([]);
  const response = await request.post(
    '/cdn-cgi/local/email?from=demo%40sender.example&to=hello%40' + domain,
    {
      data: [
        'Message-ID: <test@' + domain + '>',
        'From: demo@sender.example',
        'To: fake@lumen.studio',
        'Subject: First incoming message',
        '',
        'Delivered to ' + domain,
      ].join('\r\n'),
    },
  );
  expect(response.ok()).toBeTruthy();
  await page.getByLabel('刷新邮件').click();
  await page.getByLabel('切换域名').selectOption(domain);
  await expect(page.locator('.body-text')).toContainText('Delivered to ' + domain);
  await page.getByLabel('刷新邮件').click();
  await expect(page.getByLabel('切换域名')).toBeEnabled();
  await expect(page.getByLabel('切换域名')).toHaveValue(domain);
});

test('unread counts span pages and concurrent important requests keep a single copy', async ({
  page,
  request,
  baseURL,
}) => {
  const base = '/api/mail/example.com';
  const tag = crypto.randomUUID();
  for (let i = 0; i < 51; i++) {
    const id = tag + '-' + i;
    const response = await request.post(
      '/cdn-cgi/local/email?from=sender%40example.org&to=a%40example.com',
      {
        data:
          'Message-ID: <' +
          id +
          '@example.org>\r\nFrom: sender@example.org\r\nTo: a@example.com\r\nSubject: ' +
          id +
          '\r\n\r\nHello',
      },
    );
    expect(response.ok()).toBeTruthy();
  }
  const first: Page = await (await request.get(base + '/inbox')).json();
  expect(first.cursor).toBeTruthy();
  const rest: Page = await (
    await request.get(base + '/inbox', { params: { cursor: first.cursor! } })
  ).json();
  const received = [...first.messages, ...rest.messages].filter((m) => m.subject.startsWith(tag));
  expect(new Set(received.map((m) => m.id)).size).toEqual(51);
  expect(received[0].received).toBeGreaterThan(received.at(-1)!.received);
  expect(Math.round((received[0].expires! - received[0].received) / 86400000)).toBe(90);
  // One saved read on the second page, plus the desktop reader opening the first message.
  await page.goto('/');
  await page.evaluate((id) => {
    localStorage.setItem('cfmail:read:alex@lumen.studio:example.com', JSON.stringify({ [id]: true }));
  }, rest.messages[0].id);
  await page.getByLabel('切换域名').selectOption('example.com');
  const badge = page.locator('nav .active .count');
  const expected = first.messages.length + rest.messages.length - 2;
  await expect(badge).toHaveText(String(expected));
  await page.getByRole('button', { name: '加载更多' }).click();
  await expect(page.locator('.row.unread')).toHaveCount(expected);
  await expect(badge).toHaveText(String(expected));
  await page.getByLabel('标为未读').click();
  await expect(badge).toHaveText(String(expected + 1));
  const path = base + '/inbox/' + received[0].id;
  const save = () =>
    request.post(path + '/important', {
      headers: { origin: baseURL!, 'X-Mail-Action': 'important' },
    });
  const results = await Promise.all([save(), save()]);
  expect(results.some((r) => r.ok())).toBeTruthy();
  expect((await request.get(path)).status()).toBe(404);
  const final: Page = await (await request.get(base + '/important')).json();
  expect(final.messages.filter((m) => m.subject === received[0].subject)).toHaveLength(1);
});
