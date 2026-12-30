import { expect, test } from '@playwright/test';

const light = 'rgb(255, 255, 255)';
const dark = 'rgb(16, 24, 39)';

test('the system theme updates live and explicit preferences persist and sync', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const root = page.locator('html');
  await expect(page.locator('.body-text')).toBeVisible();
  await expect(root).toHaveCSS('background-color', dark);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveCSS('background-color', light);
  await page.getByLabel('切换到深色模式').click();
  await expect(root).toHaveCSS('background-color', dark);
  await page.reload();
  await expect(page.getByLabel('切换到浅色模式')).toBeVisible();
  await expect(root).toHaveCSS('background-color', dark);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByLabel('切换到浅色模式')).toBeVisible();
  await page.getByRole('button', { name: '邮箱设置' }).click();
  const appearance = page.getByRole('group', { name: '外观' });
  await expect(appearance.getByText('深色')).toHaveAttribute('aria-pressed', 'true');
  await appearance.getByText('浅色').click();
  await expect(other.locator('html')).toHaveCSS('background-color', light);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveCSS('background-color', light);
  await appearance.getByText('跟随系统').click();
  await expect(root).toHaveCSS('background-color', dark);
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'system');
  await expect(page.getByRole('dialog')).toHaveCSS('background-color', dark);
  await expect(page.getByRole('button', { name: '跟随系统' })).toHaveAttribute('aria-pressed', 'true');
});

test('mobile theme switch works when browser storage is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('unavailable');
      },
    });
  });
  await page.goto('/');
  await page.getByLabel('切换到深色模式').click();
  await expect(page.locator('html')).toHaveCSS('background-color', dark);
  await page.getByLabel('打开导航').click();
  await page.getByRole('button', { name: '邮箱设置' }).click();
  await page.getByRole('button', { name: '浅色', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCSS('background-color', light);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
