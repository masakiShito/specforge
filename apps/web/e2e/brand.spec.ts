import { expect, test } from '@playwright/test';

import { openDemo } from './helpers';

test('the browser is given an icon for the tab, the home screen and the installed app', async ({
  page,
  request,
}) => {
  await page.goto('/login');
  const linked = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(linked).toHaveLength(4);

  const manifest = await (await request.get('/manifest.webmanifest')).json();
  const icons = manifest.icons.map((icon: { src: string }) => icon.src);
  for (const url of [...linked, ...icons]) {
    expect((await request.get(url)).status(), url).toBe(200);
  }
});

test('the tab is named after the page, also after moving between pages', async ({ page }) => {
  await openDemo(page);
  await expect(page).toHaveTitle('オンライン書店 | SpecForge');

  await page.getByRole('link', { name: 'ログイン' }).click();
  await expect(page).toHaveTitle('ログイン | SpecForge');

  await page.getByRole('link', { name: '新規登録' }).click();
  await expect(page).toHaveTitle('新規登録 | SpecForge');
});
