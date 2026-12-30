import { expect, test, type Page } from '@playwright/test';

import { openDemo, runPath, view } from './helpers';

const question = (page: Page) => page.getByRole('main').getByRole('heading', { level: 3 });
const left = (page: Page) => page.getByText(/いま分かっている問いは/);

test.beforeEach(({ page }) => openDemo(page));

test('answers the next question by picking, then moves on, and can take it back', async ({
  page,
}) => {
  await expect(left(page)).toContainText('13個');
  await expect(question(page)).toContainText('お届け予定日');
  await page
    .getByRole('option', { name: /^合計金額/ })
    .first()
    .click();
  await expect(page.getByRole('combobox', { name: '値の出どころ' })).toHaveValue(
    'カート取得APIの応答 totalAmount'
  );
  await page.getByRole('button', { name: '書き込んで先へ進む' }).click();

  await expect(left(page)).toContainText('12個');
  await expect(question(page)).not.toContainText('お届け予定日');
  await page.getByRole('button', { name: '元に戻す' }).click();
  await expect(left(page)).toContainText('13個');
  await expect(question(page)).toContainText('お届け予定日');
});

test('a question can be put off, and comes back after the others', async ({ page }) => {
  const seen = new Set<string>();
  for (let index = 0; index < 13; index += 1) {
    seen.add((await question(page).textContent()) ?? '');
    await page.getByRole('button', { name: /あとで答える/ }).click();
  }
  expect(seen.size).toBeGreaterThan(10);
  await expect(question(page)).toContainText('お届け予定日');
});

test('every question can be answered from the home view', async ({ page }) => {
  for (let guard = 0; guard < 60; guard += 1) {
    const submit = page.getByRole('button', { name: '書き込んで先へ進む' });
    if (!(await submit.isVisible())) break;
    const before = await question(page).textContent();
    const form = page.locator('form');
    for (const input of await form.locator('input').all()) {
      if (!(await input.inputValue())) await input.fill(`答え${guard}`);
    }
    for (const select of await form.locator('select').all()) {
      if (!(await select.inputValue())) await select.selectOption({ index: 1 });
    }
    await submit.click();
    await expect
      .poll(
        async () => (await question(page).count()) === 0 || (await question(page).textContent())
      )
      .not.toBe(before);
  }
  await expect(page.getByRole('heading', { name: 'すべての問いに答えました' })).toBeVisible();
});

test('the list of answers works from the keyboard and narrows while typing', async ({ page }) => {
  const input = page.getByRole('combobox', { name: '値の出どころ' });
  await input.fill('注文番号ではない何か');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(page.getByText('合う候補はありません')).toBeVisible();
  await input.fill('cartId');
  await expect(page.getByRole('option')).toHaveCount(1);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(input).toHaveValue('カート取得APIの応答 cartId');
  await expect(left(page)).toContainText('13個');
  await input.press('Enter');
  await expect(left(page)).toContainText('12個');
});

test('shows choices and timings in words, not in code', async ({ page }) => {
  await runPath(page, '注文を確定する', '成功');
  const stage = page.getByRole('region', { name: '動かす画面' });
  await expect(stage.getByLabel(/支払い方法/).locator('option:checked')).toHaveText(
    'クレジットカード'
  );
  await expect(page.getByText('クレジットカード（credit）')).toBeVisible();
  await expect(stage.getByLabel(/カード番号/)).toBeVisible();
  await view(page, '路線図').click();
  await expect(page.getByText(/onLoad|onSubmit|onChange|onClick/)).toHaveCount(0);
});
