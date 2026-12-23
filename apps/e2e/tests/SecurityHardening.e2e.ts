import { Buffer } from 'node:buffer';
import { E2E_USER_ID, query } from './_db';
import { expect, test } from './_fixtures';

/**
 * Behaviour added by the December 2026 security audit fixes: each test is a
 * path a user (or an attacker using their session) can reach.
 */
const OTHER_USER_ID = 'e2e_hardening_other_user';

test.describe('security hardening', () => {
  test.afterEach(async () => {
    await query('DELETE FROM community_comment WHERE author_id = $1 OR post_id IN (SELECT id FROM community_post WHERE author_id = $1)', [OTHER_USER_ID]);
    await query('DELETE FROM community_post WHERE author_id = $1', [OTHER_USER_ID]);
    await query('DELETE FROM "user" WHERE id = $1', [OTHER_USER_ID]);
  });

  test('a sleep check-in link from a notification saves only after a tap', async ({ page }) => {
    const logged: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/programs/sleep-regularity/log')) {
        logged.push(r.url());
      }
    });
    const today = new Date().toISOString().slice(0, 10);
    await page.goto(`/en/quick/sleep?d=${today}&v=on_target`);

    await expect(page.getByText('Mark last night as on target?')).toBeVisible();

    // Opening the link alone (a prefetch, a forwarded link) saves nothing:
    // the page asks first.

    expect(logged).toEqual([]);

    const saved = page.waitForResponse(r => r.url().endsWith('/api/programs/sleep-regularity/log') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save' }).click();

    expect((await saved).status()).toBe(200);
  });

  test('dismissing the sleep check-in saves nothing', async ({ page }) => {
    const logged: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/programs/sleep-regularity/log')) {
        logged.push(r.url());
      }
    });
    await page.goto(`/en/quick/sleep?d=${new Date().toISOString().slice(0, 10)}&v=skip`);
    await page.getByRole('button', { name: 'Not now' }).click();
    await page.waitForURL(/\/dashboard/);

    expect(logged).toEqual([]);
  });

  test('a share link stops working once the patient withdraws health-data consent', async ({ page, context }) => {
    const token = 'e2e_consent_withdrawn_token_000000000';
    await query(
      `INSERT INTO doctor_share_link (user_id, token_hash, expires_at) VALUES ($1, encode(sha256($2::text::bytea), 'hex'), now() + interval '7 days')`,
      [E2E_USER_ID, token],
    );

    expect((await page.request.get(`/api/share/${token}`)).status()).toBe(200);

    await query(
      `UPDATE user_consent SET withdrawn_at = now() WHERE user_id = $1 AND consent_type = 'health_data'`,
      [E2E_USER_ID],
    );
    const res = await page.request.get(`/api/share/${token}`);

    expect(res.status()).toBe(403);
    expect(await res.json()).toEqual({ error: 'This link is no longer active', code: 'CONSENT_WITHDRAWN' });

    const doctor = await context.newPage();
    await doctor.goto(`/share/${token}`);

    await expect(doctor.getByText('Link Revoked')).toBeVisible();
  });

  test('a doctor document must really be the type it claims, and downloads under a safe name', async ({ page }) => {
    await page.request.put('/api/doctor-verification/application', { data: { verificationMethod: 'document_upload' } });
    const html = await page.request.post('/api/doctor-verification/upload', {
      multipart: { file: { name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<html><script>alert(1)</script>') } },
    });

    expect(html.status()).toBe(415);

    const pdf = await page.request.post('/api/doctor-verification/upload', {
      multipart: { file: { name: 'cv.html', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 e2e') } },
    });

    expect(pdf.status()).toBe(200);

    const file = (await pdf.json()).file as { id: string };
    const download = await page.request.get(`/api/doctor-verification/files/${file.id}`);

    expect(download.headers()['content-disposition']).toBe('attachment; filename=cv.pdf');
  });

  test('an Idempotency-Key cannot be reused for a different kind of write', async ({ page }) => {
    await page.goto('/en/dashboard');
    const key = `e2e-${Date.now()}-reuse`;
    const first = await page.request.post('/api/quick-add/episode', {
      headers: { 'Idempotency-Key': key },
      data: { attackType: 'migraine' },
    });

    expect(first.status()).toBe(201);

    const reused = await page.request.post('/api/quick-add/medication-intake', {
      headers: { 'Idempotency-Key': key },
      data: {},
    });

    expect(reused.status()).toBe(422);
    expect((await reused.json()).code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  test('a write from another site with the session cookie is refused', async ({ page }) => {
    const before = await query('SELECT id FROM community_post WHERE author_id = $1', [E2E_USER_ID]);
    const res = await page.request.post('/api/community/posts', {
      headers: { 'Cookie': '__session=e2e', 'Origin': 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' },
      data: { title: 'Cross-site post', body: 'should not exist' },
    });

    expect(res.status()).toBe(403);
    expect((await res.json()).code).toBe('CROSS_SITE_REQUEST');
    expect(await query('SELECT id FROM community_post WHERE author_id = $1', [E2E_USER_ID])).toHaveLength(before.length);

    const same = await page.request.post('/api/community/posts', {
      headers: { 'Cookie': '__session=e2e', 'Sec-Fetch-Site': 'same-origin' },
      data: { title: 'Same-site post', body: 'fine' },
    });

    expect(same.status()).toBe(201);
  });

  test('an unknown timezone is rejected and the saved one is kept', async ({ request }) => {
    const ok = await request.put('/api/user/weather-settings', {
      data: { lat: 52.52, lon: 13.405, locationLabel: 'Berlin', timezone: 'Europe/Berlin' },
    });

    expect(ok.status()).toBe(200);

    const bad = await request.put('/api/user/weather-settings', {
      data: { lat: 52.52, lon: 13.405, locationLabel: 'Berlin', timezone: 'Mars/Olympus_Mons' },
    });

    expect(bad.status()).toBe(400);

    const [row] = await query<{ timezone: string }>('SELECT timezone FROM user_weather_settings WHERE user_id = $1', [E2E_USER_ID]);

    expect(row!.timezone).toBe('Europe/Berlin');
  });

  test('a reply must answer a visible comment on the same post', async ({ page }) => {
    await query('INSERT INTO "user" (id, display_name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [OTHER_USER_ID, 'Other']);
    const [other] = await query<{ post: string; comment: string }>(
      `WITH p AS (INSERT INTO community_post (author_id, title, body) VALUES ($1, 'Other post', 'body') RETURNING id),
            c AS (INSERT INTO community_comment (post_id, author_id, body) SELECT id, $1, 'their comment' FROM p RETURNING id, post_id)
       SELECT post_id AS post, id AS comment FROM c`,
      [OTHER_USER_ID],
    );
    const own = await page.request.post('/api/community/posts', { data: { title: 'My post', body: 'mine' } });

    expect(own.status()).toBe(201);

    const ownId = (await own.json()).id as string;

    const res = await page.request.post('/api/community/comments', {
      data: { postId: ownId, parentCommentId: other!.comment, body: 'reply across posts' },
    });

    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe('Parent comment not found');

    const ok = await page.request.post('/api/community/comments', {
      data: { postId: other!.post, parentCommentId: other!.comment, body: 'a real reply' },
    });

    expect(ok.status()).toBe(201);
  });

  test('an oversized request body is refused before it is read', async ({ request }) => {
    const res = await request.post('/api/community/posts', {
      data: { title: 'Huge', body: 'x'.repeat(3 * 1024 * 1024) },
    });

    expect(res.status()).toBe(413);
  });
});
