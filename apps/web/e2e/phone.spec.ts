import { devices } from '@playwright/test';
import { expect, expectAccessible, test } from './fixtures';

/** The public pages with something wide on them: tables, rows of controls, long words. */
const PAGES = [
  '/ua',
  '/en',
  '/ua/courses?q=python',
  '/ua/courses?view=grid',
  '/ua/categories',
  '/en/login',
  '/ua/register',
  '/ua/privacy',
  '/ua/bot',
];

const { userAgent, isMobile, hasTouch } = devices['Pixel 7'];
test.use({ userAgent, isMobile, hasTouch });

for (const width of [320, 390, 700]) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 844 } });

    for (const path of PAGES) {
      test(`${path} is no wider than the screen`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
      });
    }

    test('a comparison scrolls inside its panel, not with the page', async ({
      page,
    }) => {
      await page.goto('/en/courses');
      const links = page.locator('main a[href*="/en/courses/"]');
      await expect(links.first()).toBeVisible();
      const ids = await links.evaluateAll((all) => [
        ...new Set(
          all.map((a) => a.getAttribute('href')?.split('/').at(-1) ?? ''),
        ),
      ]);
      expect(ids.length).toBeGreaterThan(3);
      await page.goto(`/en/compare?ids=${ids.slice(0, 4).join(',')}`);
      await expect(page.getByRole('table')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await expectAccessible(page);
    });
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the header opens a search with suggestions', async ({ page }) => {
    await page.goto('/en/categories');
    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Search courses' })
      .click();
    const search = page
      .getByRole('banner')
      .getByRole('searchbox', { name: 'Search courses' });
    await expect(search).toBeFocused();
    await search.fill('python');
    const suggestion = page
      .getByRole('region', { name: 'Suggestions' })
      .getByRole('link')
      .first();
    await expect(suggestion).toBeVisible();
    // the catalog has a search of its own: the header's one is gone there
    await search.press('Enter');
    await expect(page).toHaveURL(/\/en\/courses\?(.*&)?q=python/);
    await expect(search).toHaveCount(0);
  });

  // Safari on iPhone zooms the page into a field with smaller text
  test('text in fields is at least 16 px', async ({ page }) => {
    for (const path of ['/en/login', '/en/register', '/en/courses']) {
      await page.goto(path);
      const fields = page.locator(
        'input:not([type=checkbox], [type=radio], [type=hidden]), select',
      );
      await expect(fields.first()).toBeAttached();
      const sizes = await fields.evaluateAll((all) =>
        all.map((field) => parseFloat(getComputedStyle(field).fontSize)),
      );
      expect(Math.min(...sizes), path).toBeGreaterThanOrEqual(16);
    }
  });
});
