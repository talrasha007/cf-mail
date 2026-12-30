import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64',
);
const sender = 'gallery@sender.example';
const good = 'mx.cloudflare.net; dmarc=pass header.from=sender.example';

async function deliver(
  request: APIRequestContext,
  tag: string,
  category = 'inbox',
  verification = good,
) {
  const html = [
    '<head><link rel="stylesheet" href="https://images.invalid/style"><style>@import "https://images.invalid/leak"</style></head>',
    '<table><tr><td style="color: #204060;background-image:url(https://images.invalid/bg)">Welcome!</td></tr></table>',
    '<img src="cid:icon%40sender.example" alt="embedded">',
    '<img src="https://images.invalid/' +
      tag +
      '" alt="remote" srcset="https://images.invalid/variant 1x" onerror="alert(1)">',
    '<script>window.top.document.title = "unexpected"</script><iframe src="https://images.invalid/frame"></iframe>',
    '<svg><image href="https://images.invalid/graphics" /></svg><form action="https://images.invalid/submit"><input type=image src="https://images.invalid/submit"></form>',
    '<a href="javascript:alert(1)">unsafe</a><a href="https://sender.example/visit" ping="https://images.invalid/ping">visit</a>',
  ].join('');
  const body = [
    'Authentication-Results: ' + verification,
    'Authentication-Results: ' + good,
    'Message-ID: <' + tag + '@sender.example>',
    'From: Gallery <' + sender + '>',
    'To: hello@example.com',
    'Subject: ' + tag,
    'X-Spam-Score: ' + (category === 'spam' ? 9 : category === 'suspect' ? 6 : 0),
    'MIME-Version: 1.0',
    'Content-Type: multipart/related; boundary="picture"',
    '',
    '--picture',
    'Content-Type: text/html; charset=UTF-8',
    '',
    html,
    '--picture',
    'Content-Type: image/png',
    'Content-ID: <icon@sender.example>',
    'Content-Transfer-Encoding: base64',
    '',
    pixel.toString('base64'),
    '--picture--',
    '',
  ].join('\r\n');
  const response = await request.post(
    '/cdn-cgi/local/email?from=gallery%40sender.example&to=hello%40example.com',
    { data: body },
  );
  expect(response.ok()).toBe(true);
}

async function record(page: Page) {
  const calls: string[] = [];
  await page.route('https://images.invalid/**', async (route) => {
    const req = route.request();
    calls.push(req.url().split('/').at(-1)!);
    expect(req.headers().referer).toBeUndefined();
    await route.fulfill({
      status: 200,
      body: pixel,
      contentType: 'image/png',
      headers: { 'Cache-Control': 'no-store' },
    });
  });
  return calls;
}

async function selectDomain(page: Page) {
  await page.goto('/');
  await page.getByLabel('切换域名').selectOption('example.com');
}

test('HTML is isolated, CID loads locally and only approved image URLs are requested', async ({
  page,
  request,
}) => {
  const tag = 'single-' + crypto.randomUUID();
  await deliver(request, tag);
  const calls = await record(page);
  await selectDomain(page);
  const frame = page.frameLocator('iframe');
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  await expect(frame.locator('td')).toHaveCSS('color', 'rgb(32, 64, 96)');
  await page.getByLabel('切换到深色模式').click();
  await expect(frame.locator('td')).toHaveCSS('color', 'rgb(208, 219, 235)');
  await page.getByLabel('切换到浅色模式').click();
  await expect(frame.locator('td')).toHaveCSS('color', 'rgb(32, 64, 96)');
  await expect(
    frame.locator('script,iframe,form,svg,link,style:not(head > style),[onerror],[srcset],[ping]'),
  ).toHaveCount(0);
  await expect(frame.locator('a[href]')).toHaveCount(1);
  await expect(frame.locator('img[alt=embedded]')).toHaveJSProperty('naturalWidth', 1);
  const image = frame.locator('img[alt=remote]');
  await expect(image).not.toHaveAttribute('src', /.+/);
  expect(calls).toEqual([]);
  await page.getByRole('button', { name: '显示图片', exact: true }).click();
  await expect(image).toHaveJSProperty('naturalWidth', 1);
  await page.getByLabel('切换到深色模式').click();
  await expect(frame.locator('td')).toHaveCSS('color', 'rgb(208, 219, 235)');
  await expect(image).toHaveJSProperty('naturalWidth', 1);
  expect(calls).toEqual([tag]);
  await page.getByRole('button', { name: '隐藏图片', exact: true }).click();
  await expect(image).not.toHaveAttribute('src', /.+/);
  await page.getByText('查看纯文本').click();
  await expect(page.locator('.body-text')).toContainText('Welcome!');
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByText('查看 HTML').click();
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  await selectDomain(page);
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  expect(calls).toEqual([tag]);
});

test('trusted sender persists, stays blocked for suspect, spam and unverified mail, and can be removed', async ({
  page,
  request,
}) => {
  const id = crypto.randomUUID();
  await deliver(request, 'unverified-' + id, 'inbox', 'mx.cloudflare.net; dmarc=fail');
  await deliver(request, 'suspect-' + id, 'suspect');
  await deliver(request, 'spam-' + id, 'spam');
  await deliver(request, 'trusted-' + id);
  const calls = await record(page);
  await selectDomain(page);
  await page.getByText('始终显示此发件人的图片').click();
  await expect(page.frameLocator('iframe').locator('img[alt=remote]')).toHaveJSProperty(
    'naturalWidth',
    1,
  );
  await selectDomain(page);
  await expect(page.getByText('已自动显示此发件人的图片')).toBeVisible();
  await expect(page.frameLocator('iframe').locator('img[alt=remote]')).toHaveJSProperty(
    'naturalWidth',
    1,
  );
  await page
    .locator('.row')
    .filter({ hasText: 'unverified-' + id })
    .click();
  await expect(page.getByText(/发件域名未经验证/)).toBeVisible();
  await page.locator('nav button').filter({ hasText: '垃圾邮件' }).click();
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  await expect(page.getByText('始终显示此发件人的图片')).toHaveCount(0);
  await page.locator('nav button').filter({ hasText: '疑似邮件' }).click();
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  await page.getByRole('button', { name: '标为重要' }).click();
  await page.getByRole('button', { name: '查看', exact: true }).click();
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  expect(calls).toEqual(['trusted-' + id, 'trusted-' + id]);
  await page.getByRole('button', { name: '显示图片', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('img[alt=remote]')).toHaveJSProperty(
    'naturalWidth',
    1,
  );
  expect(calls.at(-1)).toBe('suspect-' + id);
  await page.getByRole('button', { name: '邮箱设置' }).click();
  await page.getByRole('button', { name: '移除 ' + sender }).click();
  await page.getByLabel('关闭设置').click();
  await selectDomain(page);
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  expect(calls).toHaveLength(3);
});

test('mobile back clears one-time permission while CID stays visible', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const sample = page.locator('.row').filter({ hasText: '图片显示示例' });
  await sample.click();
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('img[alt=CloudMail]')).toHaveJSProperty('naturalWidth', 40);
  await expect(frame.locator('img[alt=蓝天与纸飞机]')).not.toHaveAttribute('src', /.+/);
  await page.getByRole('button', { name: '显示图片', exact: true }).click();
  await expect
    .poll(() =>
      frame.locator('img[alt=蓝天与纸飞机]').evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByLabel('返回列表').click();
  await expect(page.locator('iframe')).toHaveCount(0);
  await sample.click();
  await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
  await expect(frame.locator('img[alt=蓝天与纸飞机]')).not.toHaveAttribute('src', /.+/);
  await expect(frame.locator('img[alt=CloudMail]')).toHaveJSProperty('naturalWidth', 40);
});
