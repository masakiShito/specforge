import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { openDemo, view } from './helpers';

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await view(page, 'ユースケース').click();
});

const reached = (page: Page) => page.getByRole('heading', { name: /ゴールに着くのは/ });
const trace = (page: Page) => page.getByRole('region', { name: '試運転の記録' });
const question = (page: Page, name: string | RegExp) => trace(page).getByRole('heading', { name });
const proceed = (page: Page) => page.getByRole('button', { name: '書き込んで先へ進む' }).click();

async function answer(page: Page, asked: RegExp, label: RegExp, text: string) {
  await expect(question(page, asked)).toBeVisible();
  await page
    .getByRole('textbox', { name: label })
    .or(page.getByRole('combobox', { name: label }))
    .fill(text);
  await proceed(page);
}

test('a run ends at the goal once every question is answered', async ({ page }) => {
  await expect(reached(page)).toHaveText('3件のユースケースのうち、ゴールに着くのは0件です');
  await page.getByRole('button', { name: '「支払い方法を選んで注文する」を試運転' }).click();

  await answer(page, /お届け予定日/, /値の出どころ/, '注文日の3営業日後');
  await answer(page, /addressId/, /値の出どころ/, '会員の既定の配送先');
  await answer(page, /合計金額/, /total_amount/, 'カートの合計');
  await answer(page, /獲得ポイント/, /値の出どころ/, '合計の1%');
  await expect(page.getByRole('heading', { name: 'ゴールに着きました' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'ユースケース' })).toContainText('確認できた');

  await page.getByRole('button', { name: '一覧へ戻る' }).click();
  await expect(reached(page)).toContainText('1件です');
  await page.reload();
  await view(page, 'ユースケース').click();
  await expect(reached(page)).toContainText('1件です');
});

test('a missing screen is specified from the run, and can be taken back', async ({ page }) => {
  await page.getByRole('button', { name: '「カートに入れた本を注文する」を試運転' }).click();
  await answer(page, /「カート画面」は、何をする/, /画面の目的/, 'カートの中身を確かめる');
  await expect(question(page, /カート画面からどう進みますか/)).toBeVisible();

  await page.getByRole('button', { name: '元に戻す' }).click();
  await expect(question(page, /「カート画面」は、何をする/)).toBeVisible();
  await view(page, '設計書').click();
  await expect(page.getByRole('button', { name: /^カート画面/ })).toHaveCount(0);

  await view(page, '試運転').click();
  await answer(page, /「カート画面」は、何をする/, /画面の目的/, 'カートの中身を確かめる');
  await page.getByLabel('操作の名前').fill('注文へ進む');
  await page.getByLabel('移る先').selectOption({ label: '注文確認画面' });
  await proceed(page);
  await expect(question(page, /お届け予定日/)).toBeVisible();
  await view(page, '設計書').click();
  await expect(page.getByRole('button', { name: /^カート画面/ })).toBeVisible();
});

test('a missing operation is added together with its API', async ({ page }) => {
  await page.getByRole('button', { name: '「確定した注文を取り消す」を試運転' }).click();
  await page.getByLabel('操作の名前').fill('注文を取り消す');
  await page.getByLabel(/APIのパス/).fill('/api/v1/orders/{orderId}/cancel');
  await proceed(page);
  await expect(question(page, /獲得ポイント/)).toBeVisible();
  await view(page, '設計書').click();
  await expect(page.getByRole('button', { name: /^注文を取り消すAPI/ })).toBeVisible();
});

test('a use case can be written, corrected and deleted', async ({ page }) => {
  await page.getByRole('button', { name: 'ユースケースを書く' }).click();
  await page.getByLabel('役割').fill('会員');
  await page.getByLabel('したいこと').last().fill('買い物を続ける');
  await page.getByLabel('始まる画面').fill('注文完了画面');
  await page.getByLabel('着く画面', { exact: true }).fill('商品一覧画面');
  await expect(page.getByText(/「商品一覧画面」\s*の設計書はまだありません/)).toBeVisible();
  await page.getByRole('button', { name: '条件を足す' }).click();
  const second = page.getByRole('group', { name: '条件2' });
  await second.getByLabel('条件の種類').selectOption('変わるデータ');
  await second.getByLabel('データ', { exact: true }).selectOption({ label: '注文' });
  await second.getByLabel('変化').selectOption('更新');
  await page.getByRole('button', { name: '保存する' }).click();

  await expect(reached(page)).toContainText('4件のユースケース');
  await page.reload();
  await view(page, 'ユースケース').click();
  await page.getByRole('button', { name: '買い物を続ける', exact: true }).click();
  await expect(page.getByLabel('着く画面', { exact: true })).toHaveValue('商品一覧画面');
  await expect(page.getByRole('group', { name: '条件2' }).getByLabel('変化')).toHaveValue('UPDATE');
  await page.getByLabel('したいこと').last().fill('別の本を探す');
  await page.getByRole('button', { name: '保存する' }).click();
  await page.getByRole('button', { name: '別の本を探す', exact: true }).click();

  await page.getByRole('button', { name: 'このユースケースを削除' }).click();
  await page.getByRole('button', { name: '削除する' }).click();
  await expect(reached(page)).toContainText('3件のユースケース');
});

test('use cases stay out of the design documents but are exported as tests', async ({ page }) => {
  await view(page, '設計書').click();
  await expect(page.getByRole('button', { name: /確定した注文を取り消す/ })).toHaveCount(0);
  await view(page, '路線図').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'テスト項目表をCSVで保存' }).click();
  const csv = await readFile(await (await download).path(), 'utf8');
  expect(csv).toContain('カートに本が1冊以上ある');
});
