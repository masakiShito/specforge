import { readFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { headline, openDemo, runPath, view } from './helpers';

const NETWORK_QUESTION = '通信が途中で切れたとき、何と表示しますか？';

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await view(page, '路線図').click();
});

test('the map shows where each path stops and leads into the run', async ({ page }) => {
  await expect(headline(page)).toHaveText('15本の経路のうち、5本が最後まで通ります');
  await page.getByRole('button', { name: '次に答える問いから試運転' }).click();
  await expect(page.getByText('ここから先は、設計書に書かれていません')).toBeVisible();
});

test('answering a question writes the document and lets the run continue', async ({ page }) => {
  await runPath(page, '注文を確定する', '通信が切れた');
  await expect(page.getByRole('heading', { name: NETWORK_QUESTION })).toBeVisible();
  const submit = page.getByRole('button', { name: '書き込んで先へ進む' });
  await expect(submit).toBeDisabled();

  await page.getByLabel(/文言/).fill('通信できませんでした。もう一度お試しください');
  await submit.click();
  await expect(page.getByRole('heading', { name: '最後まで通りました' })).toBeVisible();

  await view(page, '設計書').click();
  await page.getByRole('button', { name: /^メッセージ/ }).click();
  await expect(
    page
      .locator('input, textarea')
      .filter({ visible: true })
      .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))
  ).resolves.toContain('通信できませんでした。もう一度お試しください');

  // Two paths stopped at this question. Both now reach the end, also after a reload.
  await page.reload();
  await view(page, '路線図').click();
  await expect(headline(page)).toContainText('7本が');
});

test('an answer can be undone', async ({ page }) => {
  await runPath(page, '注文を確定する', '通信が切れた');
  await page.getByLabel(/文言/).fill('通信できませんでした');
  await page.getByRole('button', { name: '書き込んで先へ進む' }).click();
  await page.getByRole('button', { name: '元に戻す' }).click();
  await expect(page.getByRole('heading', { name: NETWORK_QUESTION })).toBeVisible();
  await view(page, '路線図').click();
  await expect(headline(page)).toContainText('5本が');
});

test('a question can be set aside with a reason', async ({ page }) => {
  await runPath(page, '注文を確定する', '続けて2回押した');
  await page.getByRole('button', { name: '扱わないと決める' }).click();
  await page.getByLabel('扱わない理由').fill('共通部品が二重送信を防ぐため');
  await page.getByRole('button', { name: '理由を残して先へ進む' }).click();
  await expect(page.getByRole('heading', { name: /扱わない範囲を除いて/ })).toBeVisible();
  await view(page, '路線図').click();
  await expect(page.getByText('扱わない: 共通部品が二重送信を防ぐため')).toBeVisible();
});

test('operating the screen with bad input runs the invalid path', async ({ page }) => {
  await runPath(page, '注文を確定する', '成功');
  const stage = page.getByRole('region', { name: '動かす画面' });
  await stage.getByRole('button', { name: '空にする' }).click();
  await stage.getByRole('button', { name: '注文を確定する' }).click();
  await expect(page.getByRole('button', { name: /^入力に誤り/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('every path is exported as a test case', async ({ page }) => {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'テスト項目表をCSVで保存' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('オンライン書店_テスト項目表.csv');
  const csv = await readFile(await file.path(), 'utf8');
  expect(csv).toContain('在庫が足りない商品があります');
  expect(csv).toContain(NETWORK_QUESTION);
});
