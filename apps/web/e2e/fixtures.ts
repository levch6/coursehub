import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every test fails on a script error in the page: an uncaught exception or a
 * console error (a hydration mismatch, a blocked script, a failed request).
 * A test that expects a failed request lists it in `allowConsole`.
 */
export const test = base.extend<{ allowConsole: RegExp[] }>({
  allowConsole: [
    async ({ page }, use) => {
      const allowed: RegExp[] = [];
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use(allowed);
      expect(
        errors.filter((text) => !allowed.some((pattern) => pattern.test(text))),
      ).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * WCAG 2.2 A and AA as axe checks them; the report names each rule and where it failed.
 * Two rules skip one kind of element each, on purpose:
 * - contrast skips what is hidden from assistive technology: only decoration is (the
 *   ASCII bars beside the numbers they draw), and WCAG exempts pure decoration;
 * - the catalog's filter rail (`#filters`) sits in a `<details>` that CSS keeps open
 *   from the lg breakpoint, and axe takes a closed `<details>` as empty, so it misses
 *   the filters inside; the keyboard test in guest.spec.ts proves them reachable.
 */
export async function expectAccessible(page: Page): Promise<void> {
  const special = ['color-contrast', 'scrollable-region-focusable'];
  // one after another: axe refuses to run twice at once in a page
  const runs = [
    await new AxeBuilder({ page })
      .withTags(WCAG)
      .disableRules(special)
      .analyze(),
    await new AxeBuilder({ page })
      .withRules(['color-contrast'])
      .exclude('[aria-hidden="true"]')
      .analyze(),
    await new AxeBuilder({ page })
      .withRules(['scrollable-region-focusable'])
      .exclude('#filters')
      .analyze(),
  ];
  const violations = runs.flatMap((run) => run.violations);
  expect(
    violations.map(
      (v) =>
        `${v.id} (${v.impact ?? 'n/a'}): ${v.help}; ${v.nodes
          .slice(0, 3)
          .map((node) => node.target.join(' '))
          .join(' | ')}`,
    ),
  ).toEqual([]);
}

/** The first course a search finds, and the first line of its title: tests never depend on a particular course. */
export async function openFirstCourse(
  page: Page,
  query: string,
): Promise<string> {
  await page.goto(`/en/courses?q=${encodeURIComponent(query)}`);
  const link = page.locator('main a[href*="/en/courses/"]').first();
  const [title = ''] = (await link.innerText()).trim().split('\n');
  await link.click();
  await expect(page).toHaveURL(/\/en\/courses\/\d+$/);
  return title;
}
