import { expect, openFirstCourse, test } from './fixtures';

test('a guest searches the catalog and opens a course without getting a cookie', async ({
  page,
  context,
}) => {
  await page.goto('/en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // the hero's search box (the header and the end of the page have their own)
  const search = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Search courses' })
    .first();
  await search.fill('python');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/en\/courses\?(.*&)?q=python/);
  await expect(
    page.locator('main a[href*="/en/courses/"]').first(),
  ).toBeVisible();

  const title = await openFirstCourse(page, 'python');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
  const toPlatform = page.getByRole('link', { name: /Go to the course on/ });
  await expect(toPlatform).toHaveAttribute('target', '_blank');
  await expect(toPlatform).toHaveAttribute('rel', /noopener/);
  const jsonLd = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  expect(JSON.parse(jsonLd ?? '{}')).toMatchObject({ '@type': 'Course' });

  // the privacy policy promises no cookie for a guest
  expect(await context.cookies()).toEqual([]);
});

test('the home page types a misspelling and corrects it', async ({ page }) => {
  await page.goto('/en');
  const main = page.getByRole('main');
  await expect(main.getByText('typo fixed')).toBeVisible();
  await expect(
    main.getByRole('searchbox', { name: 'Search courses' }).first(),
  ).toHaveValue('python');
});

test('text typed before the scripts arrive is searched for, not lost', async ({
  page,
}) => {
  // a slow connection: the page is there, its scripts are not
  let deliver = () => {};
  const delivered = new Promise<void>((resolve) => {
    deliver = resolve;
  });
  await page.route('**/_next/static/**/*.js', async (route) => {
    await delivered;
    await route.continue();
  });
  await page.goto('/en', { waitUntil: 'commit' });
  const search = page
    .getByRole('main')
    .getByRole('searchbox', { name: 'Search courses' })
    .first();
  // not "python": the demo types that word into the field by itself
  await search.fill('data');
  deliver();
  // the page answers what was typed, so its scripts are at work
  await expect(page.getByText('Press Enter to search')).toBeVisible();
  await expect(search).toHaveValue('data');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/en\/courses\?(.*&)?q=data/);
});

test('an address without a language goes to the visitor’s language', async ({
  request,
}) => {
  const target = async (path: string, language: string) => {
    const response = await request.get(path, {
      headers: { 'accept-language': language },
      maxRedirects: 0,
    });
    return [response.status(), response.headers().location];
  };
  expect(await target('/', 'uk-UA,uk;q=0.9')).toEqual([307, '/ua']);
  expect(await target('/', 'en-GB,en;q=0.9')).toEqual([307, '/en']);
  expect(await target('/courses?q=python', 'uk')).toEqual([
    307,
    '/ua/courses?q=python',
  ]);
  expect(await target('/uk/courses', 'en')).toEqual([308, '/ua/courses']);
});

test('the home page echoes the query even without motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en');
  // the echo is a canvas: count its painted pixels
  const painted = () =>
    page.locator('.ascii-echo canvas').evaluate((canvas: HTMLCanvasElement) => {
      const context = canvas.getContext('2d');
      if (!context) return 0;
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i]) count++;
      return count;
    });
  await expect.poll(painted).toBeGreaterThan(1000);
});

test('a missing course or page answers 404', async ({ page, allowConsole }) => {
  allowConsole.push(/status of 404/);
  for (const path of [
    '/en/courses/999999999',
    '/en/courses/abc',
    '/en/no-such-page',
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page).toHaveTitle('Page not found | CourseHub');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  }
});

test('a page past the last one leads back to the courses', async ({ page }) => {
  await page.goto('/en/courses?q=python&page=9999');
  await expect(page.getByText('There is no page 9999')).toBeVisible();
  await page.getByRole('link', { name: /Go to the last one/ }).click();
  await expect(
    page.locator('main a[href*="/en/courses/"]').first(),
  ).toBeVisible();
});

test('a link to any page shows a picture and a text of its own in messengers', async ({
  page,
  request,
}) => {
  const descriptions = new Set<string | null>();
  const meta = (name: string) =>
    page.locator(`meta[property="og:${name}"]`).getAttribute('content');
  for (const path of ['/en', '/ua', '/en/courses', '/en/categories']) {
    await page.goto(path);
    expect(await meta('site_name'), path).toBe('CourseHub');
    descriptions.add(await meta('description'));
    const picture = new URL((await meta('image')) ?? '');
    const response = await request.get(picture.pathname);
    expect(response.headers()['content-type'], path).toBe('image/png');
  }
  expect(descriptions.size).toBe(4);
});

test('the English site calls every platform by its Latin name', async ({
  page,
}) => {
  await page.goto('/en/courses');
  const rail = page.locator('#filters');
  await expect(rail.getByText('Diia.Osvita')).toBeVisible();
  await expect(rail).not.toContainText('Дія.Освіта');
  await page.goto('/ua/courses');
  await expect(rail.getByText('Дія.Освіта')).toBeVisible();
});

test('a keyboard user reaches the catalog filters', async ({ page }) => {
  await page.goto('/en/courses?q=python');
  const from = page.getByLabel('Price from, hryvnias');
  for (
    let i = 0;
    i < 30 && !(await from.evaluate((e) => e === document.activeElement));
    i++
  ) {
    await page.keyboard.press('Tab');
  }
  await expect(from).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Price to, hryvnias')).toBeFocused();
});

test('a page is fetched ahead only when the visitor means to open it', async ({
  page,
}) => {
  const ahead: string[] = [];
  page.on('request', (request) => {
    if (request.headers()['next-router-prefetch'])
      ahead.push(new URL(request.url()).pathname);
  });
  await page.goto('/en/courses', { waitUntil: 'networkidle' });
  expect(ahead).toEqual([]);

  const course = page.locator('main a[href*="/en/courses/"]').first();
  const path = await course.getAttribute('href');
  await course.hover();
  await expect.poll(() => ahead).toContain(path);
  // the keyboard shows the intent with the focus
  await page.locator('header a[href="/en/categories"]').focus();
  await expect.poll(() => ahead).toContain('/en/categories');
});

test('the theme switch is remembered in the browser, not in a cookie', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/en');
  const html = page.locator('html');
  await page.getByRole('button', { name: 'Switch theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch theme' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  expect(await context.cookies()).toEqual([]);
});

test('the language switch keeps the page and remembers the choice', async ({
  page,
  context,
}) => {
  await page.goto('/en/courses?q=python');
  await page.getByRole('link', { name: 'UA, Перейти на українську' }).click();
  await expect(page).toHaveURL(/\/ua\/courses\?q=python$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  const cookies = await context.cookies();
  expect(cookies.map(({ name, value }) => [name, value])).toEqual([
    ['chosen_lang', 'uk'],
  ]);
});
