import { expect, test } from '@playwright/test';

import { openDemo, view } from './helpers';

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await view(page, '設計書').click();
});

test('edits survive a reload', async ({ page }) => {
  await page.getByLabel(/目的/).fill('注文を間違いなく確定する');
  await page.reload();
  await view(page, '設計書').click();
  await expect(page.getByLabel(/目的/)).toHaveValue('注文を間違いなく確定する');
});

test('the project can be renamed', async ({ page }) => {
  await page.getByRole('heading', { level: 1 }).getByRole('button').click();
  await page.getByRole('textbox', { name: 'プロジェクト名' }).fill('新しい書店');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('新しい書店');
});

test('sample can be restored', async ({ page }) => {
  await page.getByLabel(/目的/).fill('変更');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '最初に戻す' }).click();
  await view(page, '設計書').click();
  await expect(page.getByLabel(/目的/)).toHaveValue(/カートの中身/);
});

test('no page scrolls sideways on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ['ホーム', '設計書', 'ユースケース', '試運転', '路線図', '点検']) {
    await view(page, name).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, name).toBeLessThanOrEqual(0);
  }
});
