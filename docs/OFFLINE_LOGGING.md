# Offline logging and background sync

Attacks, medication doses and diary entries can be logged without a connection. They are stored on the device and synced, in the order they were logged, once the connection is back. Nothing is lost if the app is closed in between.

## What works offline

| Action | Where | Endpoint replayed |
| --- | --- | --- |
| Start an attack | Dashboard "Start attack", diary editor | `POST /api/quick-add/episode` |
| Log or edit an attack with the full form | `/dashboard/episodes/new`, attack detail | `POST /api/episodes`, `PATCH /api/episodes/:id` |
| End the ongoing attack | Today timeline | `PATCH /api/episodes/:id` (`endNow` + `endedAt`) |
| Record the pain level within an attack | Attack mode "Pain level", pain timeline on the attack page | `POST /api/episodes/:id/pain-readings` (`intensity` + `recordedAt`) |
| Record a relief exercise and whether it helped | Attack mode "Relax" | `POST /api/relief-sessions` (`exercise`, `startedAt`, `durationSeconds`, `completed`, `helped`, `episodeId`) |
| Take a medication | Take-medication sheet, Quick kit | `POST /api/quick-add/medication-intake`, `POST /api/acute-doses` |
| Diary day type, notes, sleep, pain-free | Check-in card, diary, notes | `PUT /api/diary/entry` |
| Triggers and protectors | Attack form, factor logger | `POST /api/factors/log` |

The whole app is cached when the service worker installs, so every page opens offline after a single visit. Data the device has fetched before is shown offline. A page that was never opened is served with the dashboard shell and renders from the cached code; its data appears once it has been fetched online. Reports, insights, exports and sharing stay online-only. Attack mode (`/quick/attack`, the dim three-button screen) is cached the same way as dashboard pages. It shows its own quiet "saved on this device" status instead of the sync pill.

## The installed app

| What | How |
| --- | --- |
| Install | The build writes into `dist/sw.js` the files to cache (every script, style and font except the PDF renderer, about 1 MB with Brotli) and a version derived from the build's content (`scripts/sw-build.mts`). The install downloads only missing files and fails if any file fails, so a version is never used half cached. It also caches the dashboard home for a signed-in user, because the first page loads before the worker controls it. |
| Saving for offline | The first visit's reads happen before the worker controls the page, and opening sign-in wipes what was saved. So once Clerk confirms the user, `OfflineSyncProvider` posts `SAVE_APP` and the worker saves the dashboard home and every read listed below that it does not have yet. One online visit is enough to open the app offline. |
| Consent | The app remembers in `localStorage` (`mc-consent-version`) which wording the server last confirmed, and opens on it at once. The server is still asked each time, and its answer wins. A check that fails is never read as "no consent": a device that never saw it confirmed shows that the server can't be reached and links to attack mode, not the consent form. Cleared on withdrawal, sign-out and account switch. |
| Opening a page | Dashboard pages and attack mode are served from the cache at once and refreshed in the background. A page never cached goes to the network, and offline falls back to the cached dashboard home or the offline page. The installed app starts at `/dashboard`; a user whose only saved home is in another language is sent on to it. |
| Reading data | Consent, profile, today's diary, recent attacks, medications, quick-add suggestions, factor options and MOH status are served from the device at once and refreshed in the background. When the copy changed, the worker posts `DATA_UPDATED` and the components showing it fetch again (`useDataVersion`). After any write the server is asked first, so a saved entry never shows the old copy. Other reads of the dashboard, diary, programs and an attack's page are network-first, with the last copy offline. |
| A new version | It installs in the background and waits. The app shows "A new version of the app is ready" with Update now and Later. Accepted, it takes over and the page reloads once. Put off, it starts with the next launch. Only the first install takes over at once. |
| An urgent version | To replace a version that is doing harm, raise `level` in `apps/client/sw-urgent.json` in the fixing release. A worker whose level is higher than the running one's takes over without waiting for the user and reloads every open window itself (`WindowClient.navigate`), whatever code the old page runs. Entries in the outbox are kept; an unsaved form is lost, which is why the level is only for harmful versions. Level 1 (release after 1.9.1) replaced the version whose refresh loop hit the rate limit. |
| Start | The installed app opens on `/dashboard` (manifest `start_url`), with shortcuts to attack mode, a new attack and the dashboard. |
| Size | `scripts/bundle-budget.mts`, the last step of `npm run build`, fails the build past 180 KB for the first load or 1200 KB for the offline cache (Brotli). |

## How it works

```
 tap "log"  ──► sendOrQueue() ──online──► API ──► 2xx: done
                    │  offline / network error / timeout
                    ▼
            IndexedDB outbox (mc-offline/outbox)
                    │  'online', app focus, every 60 s, "Sync now",
                    │  or Background Sync while the app is closed
                    ▼
            flushOutbox() / sw.js replayOutbox()  ──► same API, same Idempotency-Key
```

**Client** (`apps/client/src/libs/offline/outbox.ts`). `sendOrQueue` tries the request with a 15 s timeout. On a network error, a timeout, or when the device reports offline, it stores the request in IndexedDB and returns `{ queued: true }`. The UI then shows "Saved on this device". While earlier entries are still waiting, new writes join the queue instead of overtaking them.

**Replay**. Entries are sent strictly in capture order:

| Response | Effect |
| --- | --- |
| 2xx | Removed from the queue |
| network error | Stop, try again later |
| 5xx, 408, 425, 429, `IDEMPOTENCY_IN_PROGRESS` | Stop, try again later. After 8 attempts the entry is marked as failed |
| 401 | Stop and keep everything. The user needs to sign in again |
| `OFFLINE_USER_MISMATCH` | Stop. The entry belongs to another account on this device |
| other 4xx (validation, consent, `ONGOING_EXISTS`) | Marked as failed, replay continues with the next entry |

Stopping on transient errors keeps the order intact, so a dose taken during an attack is never sent before the attack itself.

**Service worker** (`apps/client/public/sw.js`). On browsers with Background Sync (Chrome, Edge, Android), the `mc-outbox-sync` tag replays the queue even after the app is closed. The SW copy of the replay logic mirrors `flushOutbox`, so keep the two in sync. Safari and Firefox don't support Background Sync, so there the queue flushes the next time the app is opened or regains focus. A Web Lock (`mc-outbox`) keeps the page and the SW from replaying at the same time.

## Server guarantees

**Idempotency** (`apps/server/internal/api/idem`, table `idempotent_request`). Every outbox write carries `Idempotency-Key` (the outbox entry id). The first request reserves the key, runs, and stores its 2xx response. A replay gets the stored response back with `Idempotent-Replayed: true` and creates nothing. Errors release the key so a retry can run. A reservation older than 2 minutes without a response is treated as abandoned. Requests without the header behave as before.

**Right account.** Each entry carries `X-Offline-User`, the Clerk user id that was signed in when it was captured. If a different account is signed in at sync time, the server answers `409 OFFLINE_USER_MISMATCH` and the entry waits for its owner.

**Real times, not sync times.** Queued payloads carry the time captured on the device:

- `startedAt` on quick-add attacks, `takenAt` on intakes and acute doses, `endedAt` with `endNow`. The attack form already sends explicit times.
- The server accepts these up to 7 days in the past. A time more than 5 minutes in the future is rejected, and a small skew is clamped to now. `endedAt` is never earlier than the attack's start.
- A dose synced late only auto-links to an ongoing attack that had already started when the dose was taken. `lastUsedAt` on a medication never moves backwards.
- `/api/diary/today` may come from the SW cache on a new day, so the client re-derives "today" from the device clock in the user's timezone (`reconcileTodayWithDeviceClock`).

The take-medication sheet now writes the intake and the acute dose in one request (`recordAcuteDose: true`), so a dose is a single queue entry.

## Privacy

The outbox and the SW caches (`migrennity-user-pages-<build>`, `migrennity-user-api`) hold the user's health data on the device. They are scoped as follows:

- Offline, API requests don't wait for Clerk to refresh the session (`spa/sessionRefresh.ts`), which otherwise holds them up to 10 s.
- Offline, Clerk's script can't load, so the last user confirmed online is kept in `localStorage` (`mc-offline-user`) to tag new entries.
- On a confirmed sign-out or account switch, the app posts `CLEAR_USER_DATA` to the SW. That deletes the cached pages and API responses. Queued entries are kept, tagged with their owner, and only sent for that owner.
- Opening sign-in or sign-up wipes them too, whatever the app saw of the sign-out, so the next person to sign in never sees the previous user's data. So does a background page refresh that the server sends to sign-in.
- Pages and data the account hasn't confirmed online for 30 days are wiped instead of shown, for a lost or handed-on device. A 401 does not wipe them: Clerk's session token lives a minute, and a request can meet an expired one before it is refreshed.
- Only the reads listed above are cached, never writes, auth, exports, sharing or reports. The server sends every API response as `Cache-Control: private, no-store`, so the browser's own HTTP cache and proxies keep none of it.

## UI

`OfflineSyncIndicator` (left out in attack mode via `OfflineSyncProvider showIndicator={false}`) shows a pill at the top of the dashboard only when there is something to say: offline, entries waiting, or entries that couldn't sync. Tapping it lists the entries on the device, with Retry and Discard for failed ones and a "Sync now" button. When a backlog drains, a snackbar confirms how many entries synced and the page data refreshes.

## Operations

- Migration `0040_offline_idempotency` adds `idempotent_request`. Rows can be pruned after about 30 days (`created_at` is indexed), and no job does this yet.
- Every deploy is a new service worker: its version is a hash of the build. Build assets live in `migrennity-next-static`, which survives upgrades because the files are content-hashed; on activate, files the new build no longer names are removed.

## Automated tests

| Layer | File | What it pins down |
| --- | --- | --- |
| Outbox | `apps/client/src/libs/offline/outbox.test.ts` | Queue/send decisions, FIFO replay, stop-on-transient, retry cap, per-user isolation, Web Lock, Background Sync registration, subscriber notifications |
| Service worker | `apps/client/src/libs/offline/sw.test.ts` | Runs the real `apps/client/public/sw.js` in a VM with fake IndexedDB/Cache Storage. Covers Background Sync replay (order, per-user blocking, retry semantics), install (whole build, all or nothing, dashboard shell), waiting for the user, cache-first pages with background refresh, local-first reads with `DATA_UPDATED` and write tracking, offline fallbacks, wipes on sign-out, sign-in, session end and after 30 days |
| Build | `apps/client/src/libs/offline/swBuild.test.ts`, `bundleBudget.test.ts` | Files to cache and the build version; the bundle budget |
| Updates and refresh | `apps/client/src/components/pwa/ServiceWorkerRegister.test.tsx`, `apps/client/src/hooks/useDataVersion.test.ts` | The update prompt, reload only on the user's word or at session end; refetching on `DATA_UPDATED` |
| No HTTP caching | `apps/server/internal/server/nostore_test.go` | API responses are `private, no-store` |
| Idempotency | `apps/server/internal/api/episodes/episodes_test.go` | Replay returns the stored response, in-flight 409, release on error or throw, account mismatch, capture-time window |
| Routes | `apps/server/internal/api/episodes/episodes_test.go`, `apps/server/internal/api/meds/meds_test.go` | Device times honoured and validated, combined intake and acute dose, 400 instead of 500 for bad payloads, `endedAt` bounds |
| Services | `apps/server/internal/service/episodes/pure_test.go` | A late dose links only to an attack that had started by then, `lastUsedAt` never moves backwards, end-time clamping |
| Client APIs and UI | `apps/client/src/features/quickAdd/offlineApis.test.ts`, `apps/client/src/features/offline/*.test.tsx`, `TakeMedicationSheet.test.tsx`, `TodayActions.offline.test.tsx`, `apps/client/src/features/diary/diaryApi.offline.test.ts` | Payloads carry device time, queued results surface as "saved on this device", Undo removes queued entries, indicator states, provider user handling, stale cached "today" |
| Installed app | `apps/e2e/tests/Pwa.e2e.ts` | In Chromium: manifest, the whole build cached on first install and an unvisited page offline, a visited dashboard reopening offline with its data, the update prompt, `no-store` on the API, and sign-in wiping the previous user's data |
| End to end | `apps/e2e/tests/OfflineLogging.e2e.ts` | In real Chromium against Postgres: offline logging survives reopening the app, syncs in order with original times, dedupes concurrent replays, refuses another account's entries, handles stale reservations, reviews rejected entries, and replays through Background Sync with the app closed |

## Testing manually

1. Open `/dashboard`, the diary and the take-medication sheet once while online.
2. In DevTools, go to Network and select Offline. Start an attack, take a medication, and mark a diary day.
3. The pill shows "Offline · 3 entries waiting to sync". Reload: the app still opens and the entries are still listed.
4. Go back online. The entries sync in order, the snackbar confirms, and the attack, dose and diary day show the times from step 2.
5. For Background Sync: queue an entry offline, close the tab, then go online. Under Application > Background services > Background sync, you can see the replay.
