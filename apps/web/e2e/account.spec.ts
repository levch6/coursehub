import { expect, openFirstCourse, test } from './fixtures';

/** Resend accepts and discards mail to this domain; CI sends none at all. */
const email = () =>
  `delivered+e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@resend.dev`;
const PASSWORD = 'e2e-check-2026';

test('a guest saves a course by signing up on the spot, finds it again and deletes the account', async ({
  page,
}) => {
  const address = email();
  const title = await openFirstCourse(page, 'python');

  // saving asks a guest to sign in, in a dialog, without leaving the page
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Sign in to save the course');
  await dialog.getByRole('button', { name: 'Sign up', exact: true }).click();
  await dialog.getByLabel('Email').fill(address);
  await dialog.getByLabel('Password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Sign up', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Saved', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/en/wishlist');
  await expect(page.locator('main')).toContainText(title.split('\n')[0]);

  // a new session sees the same list
  await page.context().clearCookies();
  await page.goto('/en/login');
  await page.getByLabel('Email').fill(address);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto('/en/wishlist');
  await expect(page.locator('main')).toContainText(title.split('\n')[0]);

  // the owner deletes the account with the password, and it is gone
  await page.goto('/en/profile');
  await page.getByText('Delete account', { exact: true }).click();
  await page.getByLabel('Password to confirm').fill(PASSWORD);
  await page
    .getByRole('button', { name: 'Delete my account for good' })
    .click();
  await expect(page).not.toHaveURL(/\/profile/);
  expect(
    (await page.context().cookies()).filter(({ name }) =>
      name.endsWith('_token'),
    ),
  ).toEqual([]);

  await page.goto('/en/login');
  await page.getByLabel('Email').fill(address);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
});
