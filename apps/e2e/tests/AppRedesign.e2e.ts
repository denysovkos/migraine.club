import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The signed-in app's calm redesign: the palette, the grouped settings hub,
 * the single Programs page, and the admin hub with its tools in the shell.
 */
const OTHER_USER_ID = 'e2e_redesign_other_user';

async function enrollmentStatus(programId: string) {
  const [row] = await query<{ status: string }>(
    'SELECT status FROM program_enrollment WHERE user_id = $1 AND program_id = $2 ORDER BY id DESC LIMIT 1',
    [E2E_USER_ID, programId],
  );
  return row?.status;
}

async function cleanupOther() {
  await query('DELETE FROM program_enrollment WHERE user_id = $1', [OTHER_USER_ID]);
  await query('DELETE FROM feature_request WHERE user_id = $1', [OTHER_USER_ID]);
  await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
}

test.afterEach(async () => {
  await cleanupOther();
  await query('UPDATE "user" SET role = \'user\' WHERE id = $1', [E2E_USER_ID]);
});

test.describe('calm palette', () => {
  test('the dashboard sits on the calm canvas with the green action colour', async ({ page }) => {
    await page.goto('/en/dashboard');

    await expect(page.getByRole('heading', { name: /Hi,\s*E2E\./i })).toBeVisible();
    await expect(page.locator('.mc-app')).toHaveCSS('background-color', 'rgb(238, 237, 230)');

    const brand = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--mc-brand').trim());

    expect(brand).toBe('#3e6a57');
  });
});

test.describe('settings hub', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('lists every setting in groups, opens a page, and goes back', async ({ page }) => {
    await page.goto('/en/dashboard/settings');

    for (const group of ['You', 'Health', 'Tracking & reminders', 'Privacy & data', 'Help']) {
      await expect(page.getByRole('heading', { name: group, exact: true })).toBeVisible();
    }

    await page.getByRole('link', { name: /Location & Weather/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/settings\/location$/);

    await page.getByRole('link', { name: 'Settings', exact: true }).click();

    await expect(page).toHaveURL(/\/dashboard\/settings$/);
    await expect(page.getByRole('heading', { name: 'Health', exact: true })).toBeVisible();
  });
});

test.describe('settings sidebar on desktop', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('marks the open page and links to every group', async ({ page }) => {
    await page.goto('/en/dashboard/settings/privacy');

    const nav = page.getByRole('navigation', { name: 'Settings' });

    await expect(nav.getByRole('link', { name: 'Data & Privacy' })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('link', { name: 'Profile' })).not.toHaveAttribute('aria-current', 'page');

    await nav.getByRole('link', { name: 'Medications' }).click();

    await expect(page).toHaveURL(/\/dashboard\/settings\/medications$/);
  });
});

test.describe('programs page', () => {
  test('shows your programs by name, pauses, resumes and ends one only after confirming', async ({ page }) => {
    await page.goto('/en/dashboard/programs');

    const enrollments = page.getByTestId('program-enrollment');

    await expect(enrollments).toHaveCount(2);

    const sleep = enrollments.filter({ hasText: 'Sleep Regularity' });

    await expect(sleep).toContainText('Active');
    await expect(page.getByText('sleep-regularity', { exact: true })).toHaveCount(0);

    await sleep.getByRole('button', { name: 'Pause' }).click();

    await expect(sleep).toContainText('Paused');
    await expect.poll(() => enrollmentStatus('sleep-regularity')).toBe('paused');

    await sleep.getByRole('button', { name: 'Resume' }).click();

    await expect(sleep).toContainText('Active');
    await expect.poll(() => enrollmentStatus('sleep-regularity')).toBe('active');

    await sleep.getByRole('button', { name: 'End' }).click();
    await sleep.getByRole('button', { name: 'Keep it' }).click();

    expect(await enrollmentStatus('sleep-regularity')).toBe('active');

    await sleep.getByRole('button', { name: 'End' }).click();
    await sleep.getByRole('button', { name: 'Yes, end it' }).click();

    await expect(enrollments).toHaveCount(1);
    await expect.poll(() => enrollmentStatus('sleep-regularity')).toBe('ended');
  });

  test('another user\'s programs never show up', async ({ page }) => {
    await query(
      'INSERT INTO "user" (id, display_name, preferred_language) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
      [OTHER_USER_ID, 'Other', 'en'],
    );
    await query(
      `INSERT INTO program_enrollment (user_id, program_id, status, target_payload, start_date, baseline_window_start,
        baseline_window_end, evaluation_window_start, evaluation_window_end, timezone)
       VALUES ($1, 'sleep-regularity', 'paused', '{}', CURRENT_DATE, CURRENT_DATE, CURRENT_DATE, CURRENT_DATE, CURRENT_DATE, 'UTC')`,
      [OTHER_USER_ID],
    );

    await page.goto('/en/dashboard/programs');

    await expect(page.getByTestId('program-enrollment')).toHaveCount(2);
    await expect(page.getByText('Paused', { exact: true })).toHaveCount(0);
  });

  test('settings keeps the module switch and reminders, and links to the programs page', async ({ page }) => {
    await page.goto('/en/dashboard/settings/programs');

    await expect(page.getByText('Wind-down reminder')).toBeVisible();

    await page.getByRole('link', { name: /Your programs/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/programs$/);
  });
});

test.describe('admin', () => {
  test('a regular user sees no admin tools or counts', async ({ page }) => {
    await page.goto('/en/dashboard/admin');

    await expect(page.getByText('You do not have access to admin tools.')).toBeVisible();
    await expect(page.getByTestId('admin-count-new_requests')).toHaveCount(0);
  });

  test('an admin sees what is waiting in each queue and opens a tool inside the app', async ({ page }) => {
    await query('UPDATE "user" SET role = \'admin\' WHERE id = $1', [E2E_USER_ID]);
    await query(
      'INSERT INTO "user" (id, display_name, preferred_language) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
      [OTHER_USER_ID, 'Other', 'en'],
    );
    await query(
      'INSERT INTO feature_request (user_id, title, description) VALUES ($1, $2, $3)',
      [OTHER_USER_ID, 'Export to Apple Health', 'Attacks in Health'],
    );

    await page.goto('/en/dashboard/admin');

    await expect(page.getByTestId('admin-count-new_requests')).toHaveText('1 new request');
    await expect(page.getByTestId('admin-count-pending_verifications')).toHaveText('Nothing to review');

    await page.getByRole('link', { name: /Feature requests/ }).click();

    await expect(page).toHaveURL(/\/dashboard\/admin\/feature-requests$/);
    await expect(page.getByRole('heading', { name: 'Export to Apple Health' })).toBeVisible();
    await expect(page.getByText('New', { exact: true })).toBeVisible();
    // Inside the app shell: the main navigation is there.
    await expect(page.getByRole('link', { name: 'Settings' }).first()).toBeVisible();
  });

  test('old admin links redirect into the dashboard', async ({ page }) => {
    await query('UPDATE "user" SET role = \'admin\' WHERE id = $1', [E2E_USER_ID]);

    await page.goto('/admin/feature-requests');

    await expect(page).toHaveURL(/\/dashboard\/admin\/feature-requests$/);

    await page.goto('/admin/doctor-verifications');

    await expect(page).toHaveURL(/\/dashboard\/admin\/doctor-verifications$/);
    await expect(page.getByText('No pending applications.')).toBeVisible();
  });
});
