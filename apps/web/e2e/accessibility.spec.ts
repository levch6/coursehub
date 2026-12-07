import { expectAccessible, openFirstCourse, test } from './fixtures';

const PAGES = [
  '/en',
  '/ua',
  '/en/courses?q=python',
  '/ua/courses',
  '/en/categories',
  '/en/compare',
  '/en/login',
  '/ua/register',
  '/en/privacy',
  '/en/bot',
];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const path of PAGES) {
      test(`${path} passes WCAG 2.2 AA checks`, async ({ page }) => {
        await page.goto(path);
        await expectAccessible(page);
      });
    }

    test('a course page passes WCAG 2.2 AA checks', async ({ page }) => {
      await openFirstCourse(page, 'python');
      await expectAccessible(page);
    });

    test('the 404 page passes WCAG 2.2 AA checks', async ({
      page,
      allowConsole,
    }) => {
      allowConsole.push(/status of 404/);
      await page.goto('/en/no-such-page');
      await expectAccessible(page);
    });
  });
}
