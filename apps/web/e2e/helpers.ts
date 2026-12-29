import { expect, type Locator, type Page } from '@playwright/test';

export async function openDemo(page: Page) {
  await page.goto('/demo');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('オンライン書店');
}

export const view = (page: Page, name: string): Locator =>
  page.getByRole('navigation', { name: '画面の切り替え' }).getByRole('button', { name });

export const headline = (page: Page): Locator =>
  page.getByRole('heading', { name: /本の経路のうち/ });

/** Pick one ending of one event in the trial run. */
export async function runPath(page: Page, event: string, outcome: string) {
  await view(page, '試運転').click();
  await page.getByLabel('操作').selectOption(event);
  await page.getByRole('group', { name: 'どうなった場合を試すか' }).getByText(outcome).click();
}
