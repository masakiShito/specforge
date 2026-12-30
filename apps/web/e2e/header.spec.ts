import { expect, test } from '@playwright/test';

import { openDemo } from './helpers';

for (const width of [375, 640, 720, 960, 1024, 1080, 1200, 1279, 1280, 1440]) {
  test(`the header controls do not overlap at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openDemo(page);

    const overlaps = await page
      .locator('header')
      .first()
      .evaluate((header) => {
        const items = [...header.querySelectorAll('button, a')].map((element) => ({
          name: element.textContent,
          box: element.getBoundingClientRect(),
        }));
        return items.flatMap((a, index) =>
          items
            .slice(index + 1)
            .filter(
              (b) =>
                a.box.left < b.box.right - 1 &&
                b.box.left < a.box.right - 1 &&
                a.box.top < b.box.bottom - 1 &&
                b.box.top < a.box.bottom - 1
            )
            .map((b) => `${a.name} / ${b.name}`)
        );
      });
    expect(overlaps).toEqual([]);
  });
}
