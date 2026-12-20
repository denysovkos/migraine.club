# Push Notifications Setup

This document describes how to set up Web Push notifications for Migrennity.

## Overview

Migrennity supports Web Push notifications for:
- Desktop browsers (Chrome, Firefox, Edge, Safari 16+)
- Android (Chrome, Firefox)
- iOS (Safari, when installed as PWA via "Add to Home Screen")

## Prerequisites

- HTTPS is required for push notifications (localhost works for development)
- Service Worker registered at `/sw.js`
- Valid VAPID keys

## VAPID Keys Setup

VAPID (Voluntary Application Server Identification) keys are required for secure push notifications.

### 1. Generate VAPID Keys

Install web-push globally (optional) or use npx:

```bash
npx web-push generate-vapid-keys
```

This outputs:

```
=======================================

Public Key:
BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM

Private Key:
Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM

=======================================
```

### 2. Configure Environment Variables

Add the following to your `.env.local` file:

```bash
# VAPID Keys for Web Push Notifications
# Generate with: npx web-push generate-vapid-keys

# Public key (shared with browser)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-public-key-here

# Private key (server-side only, KEEP SECRET!)
VAPID_PRIVATE_KEY=your-private-key-here

# Subject - must be mailto: or https://
# Use mailto: with your contact email or your app URL
VAPID_SUBJECT=mailto:hello@migraine.club
```

**Important:**
- The public key is safe to expose (it's sent to the browser)
- The private key must be kept secret (server-side only)
- The subject identifies your application to push services

### 3. Production Deployment

For production deployments (Vercel, Railway, etc.):

1. Add the environment variables to your deployment platform
2. Ensure `VAPID_PRIVATE_KEY` is marked as "Secret" or "Sensitive"
3. `NEXT_PUBLIC_VAPID_PUBLIC_KEY` should be prefixed with `NEXT_PUBLIC_` to be available client-side

## Database Migration

The push subscription table will be created automatically on first run. The migration file is at:

```
migrations/0008_push_subscriptions.sql
```

## How It Works

### 1. User Enables Notifications

1. User goes to Settings → Notifications
2. User clicks "Enable notifications"
3. Browser requests notification permission
4. If granted, browser creates a push subscription via Service Worker
5. Subscription is sent to `/api/push/subscribe` and stored in the database

### 2. Sending Notifications

Notifications are sent via the `pushService`:

```typescript
import { pushService } from '@/server/push/push.service';

// Send to a specific user (all their devices)
await pushService.sendToUser(userId, {
  title: 'Weather Alert',
  body: 'High migraine risk expected today',
  icon: '/android-chrome-192x192.png',
  url: '/dashboard',
});
```

### 3. Handling Stale Subscriptions

When a push notification fails with 404 or 410 status, the subscription is automatically removed from the database. This handles:
- User uninstalling the PWA
- Expired subscriptions
- Browser clearing data

## API Routes

### POST /api/push/subscribe
Subscribe the current user's device to push notifications.

Request body:
```json
{
  "endpoint": "https://fcm.googleapis.com/...",
  "keys": {
    "p256dh": "base64-encoded-key",
    "auth": "base64-encoded-key"
  },
  "expirationTime": null
}
```

### POST /api/push/unsubscribe
Unsubscribe a specific endpoint.

Request body:
```json
{
  "endpoint": "https://fcm.googleapis.com/..."
}
```

### POST /api/push/test
Send a test notification to all of the current user's subscribed devices.

## iOS Support

Push notifications on iOS require:
1. iOS 16.4 or later
2. Safari browser
3. App installed as PWA (Add to Home Screen)

The notification settings page shows guidance for iOS users who haven't installed the PWA.

## Troubleshooting

### "Push notifications not configured"
- Check that VAPID keys are set in environment variables
- Ensure `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is prefixed correctly

### "Notifications blocked"
- User has denied permission in browser settings
- User needs to manually allow notifications in browser settings

### Test notification not received
- Check browser console for errors
- Verify Service Worker is registered (`navigator.serviceWorker.controller`)
- Check that the subscription was saved (database or API logs)

### iOS notifications not working
- Ensure user has installed the app via "Add to Home Screen"
- iOS 16.4+ is required
- Safari is required (not Chrome on iOS)

## Daily Risk Alerts (Cron)

Migrennity can send daily risk alerts during the day (local time) when weather or upcoming solar conditions indicate elevated migraine risk.

### How It Works

1. A cron job runs every 4 hours
2. For each run, it loads fresh solar data and reads the latest GFZ payload (which contains future Kp values)
3. For each user with alerts enabled, it checks if the user's local time is within 09:00–19:59
4. If WPI ≥ 5.0 (high) and/or the **max future Kp** ≥ 5 (storm level), a grouped notification is sent
5. Deduplication ensures at most one alert per user per day

### Setup

1. Add the `CRON_SECRET` environment variable:

```bash
# Generate a secure secret
openssl rand -base64 32

# Add to .env.local
CRON_SECRET=your-generated-secret-here
```

2. For Vercel deployment, the cron is configured in `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/daily-risk",
      "schedule": "0 */4 * * *"
    }
  ]
}
```

Note: Vercel automatically adds the `x-cron-secret` header to cron requests.

3. For local testing, run manually:

```bash
curl -X POST \
  -H "x-cron-secret: $CRON_SECRET" \
  http://localhost:3000/api/cron/daily-risk
```

### User Settings

Users can enable/disable daily risk alerts in Settings → Notifications. Alerts require:
- Push notifications enabled
- Location configured in Weather Settings

### Database Tables

- `risk_alert_run` - Tracks sent alerts for deduplication
- `user_weather_settings.alerts_enabled` - User preference

## Dose Check-In ("Did it help?")

About 2 hours after an acute dose, the user gets a push asking whether it helped. The 2-hour mark is the one trials use for acute treatment. Tapping it opens `/quick/dose/<doseId>`, where one tap records helped, partly or didn't help, plus "back to normal activities". The answer is stored in `dose_outcomes` and feeds the acute medication report. Opening the page never writes anything by itself.

### How It Works

1. The scheduler calls `/api/cron/dose-outcome-reminders` hourly, with `x-cron-secret`. The 2-hour claim window means every dose is seen by at least two runs.
2. The job claims acute doses taken 2 to 4 hours ago by setting `acute_doses.outcome_reminder_sent_at`, so each dose is asked about once, even when runs overlap. It skips a dose when any of these is true:
   - it already has an outcome,
   - its medication is not acute,
   - the user has turned the reminder off,
   - the user lacks one of the health-data, terms or privacy consents,
   - the user has no push device.
3. The push has no action buttons. Browsers show at most two, so one of the three answers would go missing and bias the report.

### User Settings

The reminder is on by default (`user_outcome_settings.acute_outcome_reminder_enabled`, no row counts as on). Users turn it off in Settings, Notifications, which calls `GET/PUT /api/user/dose-checkin`.

## Medication-Overuse Alert

When a user's acute medication days rise towards the level linked to medication-overuse headache, they get one push and can open the acute medication report (`/dashboard/outcomes/acute-meds`). The counts are the MOH status ones: days per medication class over the last 30 days and the calendar month, each class against its own ICHD-3 threshold (10 days for triptans, ergotamines, combination painkillers and opioids, 15 for simple painkillers), plus 10 days for several classes together. "Approaching" is 80% of a threshold, "exceeded" is at or above it.

### How It Works

1. The scheduler calls `/api/cron/moh-alerts` hourly, with `x-cron-secret`.
2. The job looks at users with an acute dose in the last 31 days, and at users whose last told level is not "ok".
3. The level a user was last told about is stored in `user_outcome_settings.moh_alert_level`. A rise (ok to approaching, approaching to exceeded, ok to exceeded) is claimed with a compare-and-set on that column before the push goes out, so overlapping runs never send it twice. A fall is recorded silently, so a later rise alerts again.
4. A rise is only sent, and only recorded, when the user has the alert on, has a push device, and it is between 09:00 and 21:00 in their timezone. Otherwise the job tries again next hour.
5. A user without the health-data, terms and privacy consents is never read: their stored level falls back to "ok".

### User Settings

The alert is on by default (`user_outcome_settings.moh_alert_enabled`, no row counts as on). Users turn it off in Settings, Notifications, which calls `GET/PUT /api/user/moh-alerts`.

## Monthly Summary

On the first days of a month, users get one push with the month that just ended: migraine and headache days, compared with their usual month when there is a baseline. It opens the monthly summary page (`/dashboard/reports/monthly?month=YYYY-MM`), which shows migraine, headache and acute medication days, the change against the average of the three months before (months with nothing recorded are left out), and the best and worst Monday-to-Sunday week (weeks with at least four recorded days, ranked by headache days).

### How It Works

1. The scheduler calls `/api/cron/monthly-summary` hourly, with `x-cron-secret`.
2. The job looks at users with the summary on, a push device, the health-data, terms and privacy consents, and a diary day in the last 45 days.
3. It sends between 10:00 and 21:00 on days 1 to 3 of the month in the user's timezone, and only when the month has a recorded diary day.
4. The month sent is stored in `user_outcome_settings.monthly_summary_sent_month` and claimed with a compare-and-set before the push goes out, so overlapping runs never send it twice.

### User Settings

The summary is on by default (`user_outcome_settings.monthly_summary_enabled`, no row counts as on). Users turn it off in Settings, Notifications, which calls `GET/PUT /api/user/monthly-summary`. The page itself is always available under Reports, `GET /api/reports/monthly-summary?month=YYYY-MM`.

## Daily Diary Reminder

A gentle nudge to fill in the diary, at a time the user picks. It is off until the user turns it on in Settings, Notifications (`GET/PUT /api/user/diary-reminder`, `{enabled, time}` with `time` as `HH:MM`).

### How It Works

1. It runs inside `/api/cron/medication-reminders`, every 30 minutes, so the scheduler needs no extra entry.
2. A reminder goes out from the chosen time to 90 minutes after it, once per local day, only when today has no diary entry and no attack is going on.
3. Reminders that go unanswered back it off: after 3 blank days in a row it comes every other day, after 6 once a week. A logged day, or changing the setting, starts it over (`user_outcome_settings.diary_reminder_ignored`).
4. The day sent is claimed with a compare-and-set on `diary_reminder_sent_date`, so overlapping runs never send twice.

## Weekly Recap

On Monday, users get one push from Ollie about the Monday-to-Sunday week that just ended: how many days they logged and their migraine and headache days, compared with the week before when both weeks have at least three logged days. It opens the recap page (`/dashboard/recap?week=YYYY-MM-DD`, the Monday), which shows the week day by day, migraine and headache days against the week before, attacks and acute medication days. Home also offers the recap from Monday to Wednesday when the week has entries. Pain-free days are shown, never celebrated.

### How It Works

1. The scheduler calls `/api/cron/weekly-recap` hourly, with `x-cron-secret`.
2. The job looks at users with the recap on, a push device, the health-data, terms and privacy consents, and a diary day in the last 14 days.
3. It sends between 10:00 and 21:00 on Monday in the user's timezone, and only when the week has a logged diary day.
4. The week sent is stored in `user_outcome_settings.weekly_recap_sent_week` and claimed with a compare-and-set before the push goes out, so overlapping runs never send it twice.

### User Settings

The recap is on by default (`user_outcome_settings.weekly_recap_enabled`, no row counts as on). Users turn it off in Settings, Notifications, which calls `GET/PUT /api/user/weekly-recap`. The page is always available, `GET /api/recap/week?week=YYYY-MM-DD`.

## Security Considerations

1. **Authentication**: All push API routes require Clerk authentication
2. **Cron Security**: Cron endpoint requires `x-cron-secret` header
3. **Endpoint Uniqueness**: Subscriptions are stored with unique endpoints
4. **User Isolation**: Users can only manage their own subscriptions
5. **VAPID Security**: Private key is server-side only
6. **Cleanup**: Stale subscriptions are automatically removed
