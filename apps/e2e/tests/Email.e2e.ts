import { Buffer } from 'node:buffer';
import { createHmac } from 'node:crypto';

import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * The monthly summary email: opt-in in notification settings, its language
 * and whether it shows the numbers, a test email, and the one-click
 * unsubscribe link that works without signing in. The e2e build sends
 * through a sink, so email_send rows are what a send leaves behind.
 */
const OTHER_USER = 'e2e_email_other_user';
// apps/server/internal/api/emailapi: E2ELinkSecret.
const LINK_SECRET = 'e2e-email-link-secret';

function unsubscribeToken(userId: string): string {
  const mac = createHmac('sha256', LINK_SECRET).update(`unsubscribe:v1:${userId}`).digest().subarray(0, 18);
  return `v1.${Buffer.from(userId).toString('base64url')}.${mac.toString('base64url')}`;
}

async function preference(userId: string) {
  const [row] = await query<{ monthly_summary: boolean; locale: string | null; show_numbers: boolean }>(
    'select monthly_summary, locale, show_numbers from email_preference where user_id = $1',
    [userId],
  );
  return row;
}

test.describe('monthly summary email', () => {
  test.beforeEach(async () => {
    for (const table of ['email_send', 'email_consent_event', 'email_preference']) {
      await query(`delete from ${table} where user_id = any($1)`, [[E2E_USER_ID, OTHER_USER]]);
    }
    await query('delete from "user" where id = $1', [OTHER_USER]);
    await query('insert into "user" (id) values ($1)', [OTHER_USER]);
    await query('insert into email_preference (user_id, monthly_summary, locale, show_numbers) values ($1, true, $2, true)', [OTHER_USER, 'fr']);
  });

  test.afterAll(async () => {
    for (const table of ['email_send', 'email_consent_event', 'email_preference']) {
      await query(`delete from ${table} where user_id = $1`, [OTHER_USER]);
    }
    await query('delete from "user" where id = $1', [OTHER_USER]);
  });

  test('subscribes, picks a language and the numbers, and sends a test email', async ({ page }) => {
    await page.goto('/dashboard/settings/notifications');
    const section = page.getByTestId('email-settings');

    await expect(section.getByText('Sent to e2e@test.local')).toBeVisible();
    await expect(section.getByRole('switch')).toHaveCount(0);

    await section.getByRole('button', { name: 'Subscribe' }).click();

    await expect(section.getByRole('switch', { name: 'Monthly summary by email' })).toBeChecked();
    await expect.poll(async () => (await preference(E2E_USER_ID))?.monthly_summary).toBe(true);

    await section.getByLabel('Email language').selectOption('de');

    await expect.poll(async () => (await preference(E2E_USER_ID))?.locale).toBe('de');

    await section.getByRole('switch', { name: 'Show my numbers in the email' }).click();

    await expect.poll(async () => (await preference(E2E_USER_ID))?.show_numbers).toBe(true);

    const events = await query('select source from email_consent_event where user_id = $1 and subscribed', [E2E_USER_ID]);

    expect(events).toEqual([{ source: 'settings' }]);

    await section.getByRole('button', { name: 'Send a test email' }).click();

    await expect(section.getByText('Test email sent. It can take a minute to arrive.')).toBeVisible();

    const sent = await query('select kind, status from email_send where user_id = $1', [E2E_USER_ID]);

    expect(sent).toEqual([{ kind: 'test', status: 'sent' }]);

    await section.getByRole('button', { name: 'Send a test email' }).click();

    await expect(section.getByText('A test email was sent a moment ago. Try again in a few minutes.')).toBeVisible();

    // Turning it off from settings.
    await section.getByRole('switch', { name: 'Monthly summary by email' }).click();

    await expect(section.getByRole('button', { name: 'Subscribe' })).toBeVisible();
    await expect.poll(async () => (await preference(E2E_USER_ID))?.monthly_summary).toBe(false);
    expect(await preference(OTHER_USER)).toEqual({ monthly_summary: true, locale: 'fr', show_numbers: true });
  });

  test('the unsubscribe link works without a session and only for its user', async ({ browser }) => {
    await query('insert into email_preference (user_id, monthly_summary) values ($1, true)', [E2E_USER_ID]);
    // A fresh context: the link is opened from a mail app, not the signed-in app.
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(`/unsubscribe?token=${encodeURIComponent(unsubscribeToken(E2E_USER_ID))}`);

    await expect(page.getByRole('heading', { name: 'Unsubscribe from the monthly summary email' })).toBeVisible();
    expect((await preference(E2E_USER_ID))?.monthly_summary).toBe(true);

    await page.getByRole('button', { name: 'Unsubscribe' }).click();

    await expect(page.getByTestId('unsubscribe-done')).toContainText('You\'re unsubscribed');

    expect((await preference(E2E_USER_ID))?.monthly_summary).toBe(false);
    expect((await preference(OTHER_USER))?.monthly_summary).toBe(true);

    const events = await query('select source from email_consent_event where user_id = $1 and not subscribed', [E2E_USER_ID]);

    expect(events).toEqual([{ source: 'link' }]);

    // A token signed with another key, or none at all, is refused.
    const forged = `v1.${Buffer.from(OTHER_USER).toString('base64url')}.${unsubscribeToken(E2E_USER_ID).split('.')[2]}`;
    await page.goto(`/unsubscribe?token=${encodeURIComponent(forged)}`);
    await page.getByRole('button', { name: 'Unsubscribe' }).click();

    await expect(page.getByTestId('unsubscribe-invalid')).toBeVisible();

    expect((await preference(OTHER_USER))?.monthly_summary).toBe(true);

    await page.goto('/unsubscribe');

    await expect(page.getByTestId('unsubscribe-invalid')).toBeVisible();

    // RFC 8058 one-click post from a mail provider.
    const res = await page.request.post(`/api/email/unsubscribe?token=${encodeURIComponent(unsubscribeToken(OTHER_USER))}`, {
      form: { 'List-Unsubscribe': 'One-Click' },
    });

    expect(res.status()).toBe(200);
    expect((await preference(OTHER_USER))?.monthly_summary).toBe(false);

    await context.close();
  });

  test('the API validates input and shows only the caller\'s settings', async ({ page }) => {
    const res = await page.request.get('/api/user/email');

    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({
      address: 'e2e@test.local',
      configured: true,
      monthlySummary: false,
      locale: null,
      showNumbers: false,
      suppressed: false,
      suppressedReason: null,
    });

    for (const data of [{}, { monthlySummary: 'yes', locale: null, showNumbers: false }, { monthlySummary: true, locale: 'xx', showNumbers: false }]) {
      expect((await page.request.put('/api/user/email', { data })).status()).toBe(400);
    }

    expect((await page.request.post('/api/email/unsubscribe', { data: { token: 'nope' } })).status()).toBe(400);
    expect((await page.request.post('/api/email/webhook', { data: {} })).status()).toBe(503);
  });
});
