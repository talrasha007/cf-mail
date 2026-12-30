import { test, expect } from '@playwright/test';

test.describe('automatic and manual language selection', () => {
  test.use({ locale: 'fr-FR' });
  test('unsupported language falls back to English and switching keeps the open message', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveText('Inbox');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle('Inbox · CloudMail');
    await expect(page.locator('.expiry')).toContainText('90 days');
    await page.locator('.row').filter({ hasText: '图片显示示例' }).click();
    await expect(page.getByText('1 remote image blocked')).toBeVisible();
    const title = await page.locator('article h2').innerText();
    await page.getByLabel('Filter mail').click();
    await page.getByText('With attachments', { exact: true }).click();
    await page.getByRole('button', { name: 'Mailbox settings' }).click();
    await page.getByRole('combobox', { name: 'Language' }).selectOption('zh');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await page.getByLabel('关闭设置').click();
    await expect(page.locator('article h2')).toHaveText(title);
    await expect(page.locator('.chip')).toContainText('有附件');
    await expect(page.getByText('已拦截 1 张远程图片')).toBeVisible();
    await expect(page.locator('.expiry')).toContainText('保留 90 天');
    await page.reload();
    await expect(page.locator('h1')).toHaveText('收件箱');
    await page.getByRole('button', { name: '邮箱设置' }).click();
    await page.getByRole('combobox', { name: '界面语言' }).selectOption('system');
    await page.getByLabel('Close settings').click();
    await page.locator('nav button').filter({ hasText: 'Suspect' }).click();
    await expect(page.locator('.warning')).toContainText('Sender matched a suspect rule');
  });
});

test('English mobile navigation hides the badge once the last message is read', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByLabel('打开导航').click();
  await page.getByRole('button', { name: '邮箱设置' }).click();
  await page.getByRole('combobox', { name: '界面语言' }).selectOption('en');
  await page.getByLabel('Close settings').click();
  const inbox = page.locator('nav button').filter({ hasText: 'Inbox' }).locator('.count');
  await expect(inbox).toHaveText('4');
  await page.getByLabel('Close navigation').click();
  for (let n = 4; n > 0; n--) {
    await page.locator('.row.unread').first().click();
    await page.getByLabel('Back to list').click();
  }
  await page.getByLabel('Open navigation').click();
  await expect(inbox).toHaveCount(0);
  await page.reload();
  await page.getByLabel('Open navigation').click();
  await expect(page.locator('nav button').first()).toBeEnabled();
  await expect(inbox).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test.describe('unread badges', () => {
  test.use({ locale: 'en-GB' });
  test('counts follow read status, search and moves between folders', async ({ page }) => {
    await page.goto('/');
    const inbox = page.locator('nav button').filter({ hasText: 'Inbox' }).locator('.count');
    const important = page.locator('nav button').filter({ hasText: 'Important' }).locator('.count');
    await expect(inbox).toHaveText('4');
    const prev = Number(await important.innerText());
    await page.getByLabel('Search mail').fill('github');
    await expect(inbox).toHaveText('4');
    await page.getByLabel('Clear search').click();
    await page.locator('.unread').first().click();
    await expect(inbox).toHaveText('3');
    await page.getByLabel('Mark as unread').click();
    await expect(inbox).toHaveText('4');
    await page.getByRole('button', { name: 'Star', exact: true }).click();
    await expect(important).toHaveText(String(prev + 1));
    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expect(important).toHaveText(String(prev));
    await page.getByRole('button', { name: 'Unstar', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Moved to Inbox');
    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expect(inbox).toHaveText(String(await page.locator('.unread').count()));
  });
});
