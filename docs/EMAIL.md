# Email

The only email today is the monthly summary. It goes out through Resend
(free plan: 100 emails a day, 3,000 a month) from `hello@migraine.club`, on
the same days and hours as the monthly summary push: days 1 to 3 of the
month, 10:00 to 21:00 in the user's timezone, to users with a diary day in
the last 45 days. The hourly `monthly-summary` cron sends both.

## Opt-in and consent

Email is off until the user subscribes in Settings → Notifications → Email.
Subscribing needs health-data consent, because the email is built from the
diary. Every subscribe and unsubscribe is recorded in `email_consent_event`
with where it came from (`settings`, `link`, `bounced`, `complained`,
`suppressed`). By default the email only says the summary is ready; the user
can choose to show the month's counts in it, and its language.

## Sending

Each email is claimed in `email_send` (unique per user, kind and period)
before it is sent, so overlapping cron runs never send twice, and the claim's
id is Resend's `Idempotency-Key`. A failed send gives the claim back for the
next run. At most 90 emails go out per UTC day; the rest wait for the next
hourly run inside the three-day window. Test emails from settings count too,
and a user can send one every ten minutes.

## Unsubscribe and bounces

Every email has a signed one-click unsubscribe link (RFC 8058
`List-Unsubscribe` and `List-Unsubscribe-Post` headers, and a link to
`/unsubscribe?token=…` that asks before it unsubscribes). The token is an
HMAC of the user id with `EMAIL_LINK_SECRET`, so it works without signing in
and cannot be made for another user.

Resend posts `email.bounced`, `email.complained` and `email.suppressed` to
`/api/email/webhook`, signed with `RESEND_WEBHOOK_SECRET` (Svix). The user is
unsubscribed and marked suppressed; settings explain why, and subscribing
again clears it.

## Configuration

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Sending-only key for the migraine.club domain |
| `RESEND_WEBHOOK_SECRET` | `whsec_…` signing secret of the webhook |
| `EMAIL_FROM` | `Migraine Club <hello@migraine.club>` |
| `EMAIL_LINK_SECRET` | Random secret the unsubscribe links are signed with |

Without `RESEND_API_KEY` nothing is sent. The e2e build (`E2E_MOCK_AUTH`)
sends through a sink that only records `email_send` rows, with a fixed link
secret the specs know.
