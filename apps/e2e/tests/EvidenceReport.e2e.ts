import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The evidence report (Reports → Evidence report): a factual month-by-month
 * record for a GdB application, an employer or an insurer, printed or saved
 * as PDF from the browser. Another user's records never appear in it.
 */
const OTHER_USER = 'e2e_evidence_report_other_user';

// The e2e user lives in Europe/Kyiv; the report covers complete months.
function lastCompleteMonth() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
  const [y, m] = today.split('-').map(Number);
  const first = new Date(Date.UTC(y!, m! - 2, 1));
  const ym = first.toISOString().slice(0, 7);
  return { ym, label: new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first) };
}

test.describe('evidence report', () => {
  test.beforeEach(async () => {
    const { ym } = lastCompleteMonth();
    await query(`delete from episode where user_id = any($1) and to_char(start_time, 'YYYY-MM') = $2`, [[E2E_USER_ID, OTHER_USER], ym]);
    await query(`delete from daily_diary_entry where user_id = any($1) and to_char(local_date, 'YYYY-MM') = $2`, [[E2E_USER_ID, OTHER_USER], ym]);
    await query(
      `insert into daily_diary_entry (user_id, local_date, timezone, day_type, impact) values
        ($1, $3::date + 9, 'Europe/Kyiv', 'migraine_day', 4),
        ($1, $3::date + 10, 'Europe/Kyiv', 'migraine_day', 3),
        ($1, $3::date + 11, 'Europe/Kyiv', 'headache_day', 1),
        ($2, $3::date + 9, 'Europe/Kyiv', 'migraine_day', 4),
        ($2, $3::date + 12, 'Europe/Kyiv', 'migraine_day', 4)`,
      [E2E_USER_ID, OTHER_USER, `${ym}-01`],
    );
    await query(
      `insert into episode (user_id, start_time, end_time, is_ongoing, intensity, pain_location, pain_type) values
        ($1, $3::date + 9 + time '08:00', $3::date + 9 + time '14:00', false, 5, 'LEFT', 'PULSATING'),
        ($2, $3::date + 9 + time '08:00', $3::date + 12 + time '08:00', false, 5, 'LEFT', 'PULSATING')`,
      [E2E_USER_ID, OTHER_USER, `${ym}-01`],
    );
  });

  test.afterAll(async () => {
    await query('delete from episode where user_id = $1', [OTHER_USER]);
    await query('delete from daily_diary_entry where user_id = $1', [OTHER_USER]);
  });

  test('opens from Reports and lists last month from the user\'s own records only', async ({ page }) => {
    const { label } = lastCompleteMonth();
    await page.goto('/dashboard/reports');
    await page.getByRole('link', { name: 'Create report' }).click();

    await expect(page).toHaveURL(/\/dashboard\/reports\/evidence$/);

    const report = page.getByRole('article', { name: 'Migraine record for a disability (GdB) application' });

    await expect(report).toBeVisible();
    await expect(report).toContainText('It is not a medical assessment and does not rate or estimate a degree of disability');

    const row = report.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label }) });

    // Migraine days, headache days, medication days, high impact, attacks, hours.
    await expect(row.getByRole('cell')).toHaveText([/^2$/, /^3$/, /^\d+$/, /^2$/, /^1$/, /^6$/, /\/\d+$/]);
  });

  test('changes purpose and period, and prints without the app chrome', async ({ page }) => {
    await page.goto('/dashboard/reports/evidence');

    await expect(page.getByTestId('evidence-report')).toBeVisible();

    await page.getByText('Employer', { exact: true }).click();

    await expect(page.getByRole('heading', { level: 2, name: 'Migraine record for my employer' })).toBeVisible();

    await page.getByText('Last 6 months', { exact: true }).click();

    await expect(page.getByTestId('evidence-report').locator('tbody tr')).toHaveCount(6);

    await page.getByLabel('Name on the report (optional)').fill('Alex Example');

    await expect(page.getByText('Report for Alex Example')).toBeVisible();

    await page.emulateMedia({ media: 'print' });

    await expect(page.getByTestId('evidence-controls')).toBeHidden();
    await expect(page.getByTestId('evidence-report')).toBeVisible();
    await expect(page.getByRole('navigation').first()).toBeHidden();
  });

  test('fits a phone-width page with the logo on top and no cookie banner in print', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // Undo the fixture's stored cookie choice so the banner shows on screen.
    await page.addInitScript(() => localStorage.removeItem('migrennity_cookie_prefs'));
    await page.goto('/dashboard/reports/evidence');
    const report = page.getByTestId('evidence-report');

    await expect(report).toBeVisible();

    const brand = report.getByTestId('report-brand-header');

    await expect(brand).toContainText('Migraine Club');
    await expect(brand).toContainText('Evidence report');

    // All eight columns, Recorded included, stay inside the report card.
    const table = report.getByRole('table');
    const recorded = await table.getByRole('columnheader', { name: 'Recorded' }).boundingBox();

    expect(recorded!.x + recorded!.width).toBeLessThanOrEqual(390);

    const fit = await table.evaluate(t => ({ table: t.scrollWidth, card: t.closest('article')!.clientWidth }));

    expect(fit.table).toBeLessThanOrEqual(fit.card);

    const banner = page.getByRole('dialog', { name: /privacy/i });

    await expect(banner).toBeVisible();

    await page.emulateMedia({ media: 'print' });

    await expect(banner).toBeHidden();
    await expect(brand).toBeVisible();
  });

  test('the API validates the period and covers only the caller', async ({ page }) => {
    for (const bad of ['7', '0', 'abc', '36']) {
      const res = await page.request.get(`/api/reports/evidence?months=${bad}`);

      expect(res.status(), bad).toBe(400);
    }

    const res = await page.request.get('/api/reports/evidence?months=6');

    expect(res.status()).toBe(200);
    expect(res.headers()['cache-control']).toBe('no-store');

    const body = await res.json();
    const { ym } = lastCompleteMonth();
    const month = body.months.find((m: { month: string }) => m.month === ym);

    expect(body.months).toHaveLength(6);
    expect(month.attacks).toBe(1);
    // The other user's 72-hour attack in the same month is not counted.
    expect(month.attackHours).toBe(6);
  });
});
