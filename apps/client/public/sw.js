/* eslint-disable no-restricted-globals, no-console, no-undef */
/**
 * Migraine Club service worker
 * Handles push notifications and basic caching for PWA functionality.
 *
 * Offline support (see docs/OFFLINE_LOGGING.md):
 * - Hashed build assets (/assets/) are cached on first use (cache-first).
 * - Dashboard pages and a short allowlist of read APIs the logging forms need
 *   are cached network-first, so the app still opens and the forms still
 *   populate without a connection. These caches hold the signed-in user's
 *   data and are wiped on sign-out or account switch (CLEAR_USER_DATA).
 * - Entries logged offline sit in the IndexedDB outbox (src/libs/offline) and
 *   are replayed here through Background Sync where the browser supports it.
 *
 * Writes and auth requests are never cached or intercepted.
 */

// Written by the build (apps/client/scripts/sw-build.mts): a version that
// changes with every deploy, and every file of the app to cache on install.
// The placeholder below is what runs in development and in unit tests.
// `urgent` comes from apps/client/sw-urgent.json: a build that raises it
// takes over at once instead of waiting for the user (see install below).
const BUILD = /* __SW_BUILD__ */ { id: 'dev', assets: [], urgent: 0 };
const SW_VERSION = BUILD.id;
const CACHE_NAME = `migrennity-sw-v${SW_VERSION}`;
// Build assets are content-hashed, so this cache survives SW upgrades.
const NEXT_STATIC_CACHE = 'migrennity-next-static';
// User data: cleared on sign-out / account switch. Pages belong to a build:
// they name its files, so each version keeps its own copy.
const USER_CACHE_PREFIX = 'migrennity-user-';
const PAGES_CACHE_PREFIX = `${USER_CACHE_PREFIX}pages-`;
const PAGES_CACHE = `${PAGES_CACHE_PREFIX}${SW_VERSION}`;
const API_CACHE = `${USER_CACHE_PREFIX}api`;
// Kept across versions and never wiped with the user's data.
const META_CACHE = 'migrennity-sw-meta';
const URGENT_LEVEL_KEY = '/__mc/urgent-level';
const KEEP_CACHES = new Set([CACHE_NAME, NEXT_STATIC_CACHE, PAGES_CACHE, API_CACHE, META_CACHE]);

// The app's locales other than English (AppConfig; sw.test.ts keeps them in
// step), which prefix a path as-needed: /de/dashboard.
const LOCALE_PREFIX = '(?:de|es|fr|it|pl|pt|uk)';
// Dashboard routes and attack mode, with or without a locale prefix.
const APP_PAGE_RE = new RegExp(`^/(?:${LOCALE_PREFIX}/)?(?:dashboard|quick/attack)(?:/|$)`);
const AUTH_PAGE_RE = new RegExp(`^/(?:${LOCALE_PREFIX}/)?(?:sign-in|sign-up)(?:/|$)`);
const SIGN_IN_RE = new RegExp(`^/(?:${LOCALE_PREFIX}/)?sign-in(?:/|$)`);
const LOCALE_DIR_RE = new RegExp(`^/${LOCALE_PREFIX}/`);
const LOCALE_DASHBOARD_RE = new RegExp(`^/${LOCALE_PREFIX}/dashboard/?$`);

// Reads the quick-log flows and the dashboard header depend on. They are
// answered from the device at once and refreshed in the background; when
// the copy changed, the open windows get DATA_UPDATED with the path, and the
// components showing it read it again (useDataVersion). After any write the
// server is asked first, so a saved entry never shows the old copy.
// consent + profile gate the dashboard itself: without them it would show the
// consent modal (or nothing) when opened offline.
const LOCAL_FIRST_API_PATHS = [
  '/api/user/consent',
  '/api/user/profile',
  '/api/user-medications',
  '/api/quick-add/suggestions',
  '/api/diary/today',
  '/api/episodes/recent',
  '/api/factors/options',
  '/api/moh-status',
];

// The other reads of the dashboard home, the diary and an attack's page:
// network-first, with the last copy when offline.
const OFFLINE_API_RE = /^\/api\/(?:diary\/(?:range|day)|programs\/[\w/-]+|intake|action-plan|medication-supply|moderation\/role|preventives\/(?:due|\d+\/summary)|cycle\/settings|space-weather\/kp|weather\/pressure-outlook|weather-pain-index\/current|episodes\/\d+(?:\/pain-readings)?)$/;

// When the user last wrote anything, kept in the API cache too, because the
// browser stops an idle service worker and this variable goes with it.
const LAST_WRITE_KEY = '/__mc/last-write';

// When the server last answered a page or a read for this account. Pages
// and data the account hasn't confirmed online for 30 days are wiped rather
// than shown: a lost or handed-on device must not open someone's health
// records offline indefinitely.
const SESSION_SEEN_KEY = '/__mc/session-seen';
const MAX_LOCAL_DATA_AGE_MS = 30 * 24 * 60 * 60 * 1000;
let sessionSeenAt = 0;
const STORED_AT = 'X-Mc-Stored-At';
// A copy fetched less than this long ago is served without refreshing it
// again. Without it, a read whose body changes on every request (a computed
// status) loops: refreshed, DATA_UPDATED, fetched again, refreshed again.
const FRESH_MS = 60 * 1000;
let lastWriteAt = 0;
// The wipe of a user's data under way, so that saving for the next user
// starts after it.
let clearing = Promise.resolve();

// Offline outbox. Must match src/libs/offline/outboxStore.ts and outbox.ts.
const OUTBOX_DB = 'mc-offline';
const OUTBOX_DB_VERSION = 1;
const OUTBOX_STORE = 'outbox';
const OUTBOX_CHANNEL = 'mc-outbox';
const OUTBOX_SYNC_TAG = 'mc-outbox-sync';
// Mirrors REPLAY_ATTEMPT_TIMEOUT_MS in src/libs/offline/outbox.ts: a request
// that hangs must not hold the outbox lock forever.
const REPLAY_ATTEMPT_TIMEOUT_MS = 15000;

function fetchWithTimeout(url, init, ms) {
  const controller = typeof AbortController === 'undefined' ? null : new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      if (controller) {
        controller.abort();
      }
      reject(new TypeError('Replay request timed out'));
    }, ms);
  });
  const request = fetch(url, controller ? { ...init, signal: controller.signal } : init);
  return Promise.race([request, timeout]).finally(() => clearTimeout(timer));
}
const MAX_RETRY_ATTEMPTS = 8;

// Static assets to cache (conservative list)
const STATIC_ASSETS = [
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/favicon.ico',
];

// Install: cache the icons and every file of this build, and bring the
// pages the user had opened into this version. A file that fails to download
// fails the install, so a version is only ever used complete; the browser
// tries again at the next update check.
//
// The first service worker takes over at once. A new version waits until
// the user accepts it (SKIP_WAITING from ServiceWorkerRegister) or every
// window of the app is closed, so a running session never mixes versions.
// An urgent one (a higher BUILD.urgent than the running version had) takes
// over at once too, and reloads the open windows on activate: it replaces
// a version that is doing harm, which must not wait for a tap.
self.addEventListener('install', (event) => {
  console.log(`[SW] Installing service worker ${SW_VERSION}`);
  event.waitUntil((async () => {
    const app = await caches.open(CACHE_NAME);
    await app.addAll(STATIC_ASSETS);
    await precacheBuild();
    await refreshPages();
    await cacheDashboard();
    if (!self.registration.active) {
      // First install: nothing to replace or reload.
      await storeUrgentLevel();
      await self.skipWaiting();
    } else if (BUILD.urgent > await storedUrgentLevel()) {
      await self.skipWaiting();
    }
  })());
});

async function storedUrgentLevel() {
  // caches.match, unlike caches.open, creates no cache.
  const stored = await caches.match(URGENT_LEVEL_KEY, { cacheName: META_CACHE });
  return stored ? Number(await stored.text()) || 0 : 0;
}

async function storeUrgentLevel() {
  await (await caches.open(META_CACHE)).put(URGENT_LEVEL_KEY, new Response(String(BUILD.urgent)));
}

// Reloads the open windows through the worker itself, so it works whatever
// code the old page runs.
async function reloadAfterUrgentUpdate() {
  if (BUILD.urgent <= await storedUrgentLevel()) {
    return;
  }
  await storeUrgentLevel();
  const windows = await self.clients.matchAll({ type: 'window' });
  await Promise.all(windows.map(w => w.navigate(w.url).catch(() => null)));
}

async function precacheBuild() {
  const cache = await caches.open(NEXT_STATIC_CACHE);
  const missing = [];
  for (const asset of BUILD.assets) {
    if (!(await cache.match(asset))) {
      missing.push(asset);
    }
  }
  await Promise.all(missing.map(async (asset) => {
    const response = await fetch(asset, { credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`Could not download ${asset}: ${response.status}`);
    }
    await cache.put(asset, response);
  }));
}

// Pages are fetched again rather than copied: the old copies name the old
// build's files. A page that can't be fetched now is left out; it is cached
// again the next time it is opened online.
async function refreshPages() {
  const target = await caches.open(PAGES_CACHE);
  for (const name of await caches.keys()) {
    if (!name.startsWith(PAGES_CACHE_PREFIX) || name === PAGES_CACHE) {
      continue;
    }
    const old = await caches.open(name);
    for (const request of await old.keys()) {
      const path = new URL(request.url).pathname;
      try {
        const response = await fetch(path, { credentials: 'include' });
        if (response.ok && !response.redirected) {
          await target.put(path, response);
        }
      } catch {
        // Offline or failing: leave it for the next visit.
      }
    }
  }
}

// The first page the user opens loads before this worker controls it, so
// nothing would be cached until a second visit. The dashboard home is
// fetched here instead, when the server answers it (signed in), and other
// app pages fall back to it offline. A user whose language is not English
// is sent on to /<locale>/dashboard by the locale cookie: that page is kept,
// under its own path, as a fresh response (a navigation can't be answered
// with a redirected one). A redirect anywhere else (sign-in) keeps nothing.
async function cacheDashboard() {
  const cache = await caches.open(PAGES_CACHE);
  if (await cache.match('/dashboard') || await localeHome(cache)) {
    return;
  }
  try {
    const response = await fetch('/dashboard', { credentials: 'include' });
    if (!response.ok) {
      return;
    }
    if (!response.redirected) {
      await cache.put('/dashboard', response);
      return;
    }
    const target = new URL(response.url);
    if (target.origin === self.location.origin && LOCALE_DASHBOARD_RE.test(target.pathname)) {
      const copy = new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers: response.headers });
      await cache.put(target.pathname.replace(/\/$/, ''), copy);
    }
  } catch {
    // Offline or failing: cached on the next visit instead.
  }
}

// The saved dashboard home of a user whose language is not English.
async function localeHome(cache) {
  const paths = (await cache.keys()).map(request => new URL(request.url).pathname);
  return paths.find(path => LOCALE_DASHBOARD_RE.test(path));
}

// Saves the dashboard with the reads that open it, for an app opened online
// only once. The page alone is not enough: without the consent answer it has
// nothing to go by offline. Reads already saved are left as they are.
async function saveApp() {
  await clearing;
  await cacheDashboard();
  const cache = await caches.open(API_CACHE);
  await Promise.allSettled(LOCAL_FIRST_API_PATHS.map(async (path) => {
    if (await cache.match(path)) {
      return;
    }
    const response = await fetch(path, { credentials: 'include' });
    if (response.ok) {
      await storeApi(cache, path, response);
    }
  }));
}

// Activate: remove older versions' caches and the build files this version
// no longer names, then take control of the open windows.
self.addEventListener('activate', (event) => {
  console.log(`[SW] Activating service worker ${SW_VERSION}`);

  event.waitUntil(
    Promise.all([
      caches.keys().then(cacheNames =>
        Promise.all(
          cacheNames
            .filter(name => name.startsWith('migrennity-') && !KEEP_CACHES.has(name))
            .map((name) => {
              console.log('[SW] Deleting old cache:', name);
              return caches.delete(name);
            }),
        ),
      ),
      pruneBuildFiles(),
      self.clients.claim(),
    ]).then(() => reloadAfterUrgentUpdate()),
  );
});

async function pruneBuildFiles() {
  if (BUILD.assets.length === 0) {
    return;
  }
  const keep = new Set(BUILD.assets);
  const cache = await caches.open(NEXT_STATIC_CACHE);
  for (const request of await cache.keys()) {
    if (!keep.has(new URL(request.url).pathname)) {
      await cache.delete(request);
    }
  }
}

// Fetch event. Only GETs are ever answered from cache; writes go straight to
// the network (the page queues them itself when that fails).
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  if (request.method !== 'GET') {
    // Chromium sends its security (CSP) reports through the worker, about one
    // per page load. Counted as writes, they made every saved copy look old.
    if (url.pathname.startsWith('/api/') && url.pathname !== '/api/csp-report' && request.method !== 'HEAD' && request.method !== 'OPTIONS') {
      event.waitUntil(noteWrite().catch(() => {}));
    }
    return;
  }

  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request)
        .then(cached => cached || fetch(request))
        .catch(() => new Response('Offline', { status: 503 })),
    );
    return;
  }

  // Content-hashed build files: the frontend build's /assets/ (and the
  // /_next/static/ of the old Next build, still in installed clients' caches).
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request, NEXT_STATIC_CACHE));
    return;
  }

  // Whoever opens sign-in or sign-up is not the user whose pages and data
  // this device holds (or is about to sign in again): wipe them before any
  // dashboard read could answer from them, whatever the app saw of the
  // sign-out. The page itself goes to the network as usual.
  if (request.mode === 'navigate' && AUTH_PAGE_RE.test(url.pathname)) {
    event.waitUntil(clearUserData());
    return;
  }

  if (request.mode === 'navigate' && APP_PAGE_RE.test(url.pathname)) {
    event.respondWith(appPage(event, request, url));
    return;
  }

  if (LOCAL_FIRST_API_PATHS.includes(url.pathname)) {
    event.respondWith(localFirstApi(event, request, url));
    return;
  }
  if (OFFLINE_API_RE.test(url.pathname)) {
    event.respondWith(networkFirstApi(request));
  }
  // Everything else passes through untouched (auth, RSC payloads, other APIs).
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response.ok) {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

async function confirmSession() {
  const now = Date.now();
  // At most one write an hour.
  if (now - sessionSeenAt < 60 * 60 * 1000) {
    return;
  }
  sessionSeenAt = now;
  const cache = await caches.open(API_CACHE);
  await cache.put(SESSION_SEEN_KEY, new Response(String(now)));
}

// Wipes the user's pages and data when the account hasn't been confirmed
// online for too long. Read once per worker start, then kept in memory.
async function expireStaleUserData() {
  if (!sessionSeenAt) {
    const cache = await caches.open(API_CACHE);
    const stored = await cache.match(SESSION_SEEN_KEY);
    if (!stored) {
      return;
    }
    sessionSeenAt = Number(await stored.text()) || 0;
  }
  if (sessionSeenAt && Date.now() - sessionSeenAt > MAX_LOCAL_DATA_AGE_MS) {
    sessionSeenAt = 0;
    await clearUserData();
  }
}

async function noteWrite() {
  lastWriteAt = Math.max(Date.now(), lastWriteAt + 1);
  const cache = await caches.open(API_CACHE);
  await cache.put(LAST_WRITE_KEY, new Response(String(lastWriteAt)));
}

async function lastWrite(cache) {
  if (!lastWriteAt) {
    const stored = await cache.match(LAST_WRITE_KEY);
    lastWriteAt = stored ? Number(await stored.text()) || 0 : 0;
  }
  return lastWriteAt;
}

// Stores a copy marked with when it was fetched, and returns its text.
async function storeApi(cache, request, response) {
  await confirmSession();
  const body = await response.clone().text();
  const headers = new Headers(response.headers);
  headers.set(STORED_AT, String(Date.now()));
  await cache.put(request, new Response(body, { status: response.status, statusText: response.statusText, headers }));
  return body;
}

async function localFirstApi(event, request, url) {
  await expireStaleUserData();
  const cache = await caches.open(API_CACHE);
  const cached = await cache.match(request);
  const storedAt = cached ? Number(cached.headers.get(STORED_AT)) : 0;
  if (cached && storedAt > await lastWrite(cache)) {
    if (Date.now() - storedAt >= FRESH_MS) {
      event.waitUntil(revalidateApi(cache, request, url, cached.clone()).catch(() => {}));
    }
    return cached;
  }
  return networkFirstApi(request);
}

async function revalidateApi(cache, request, url, cached) {
  const before = await cached.text();
  const response = await fetch(request);
  if (!response.ok) {
    return;
  }
  const after = await storeApi(cache, request, response);
  if (after !== before) {
    const windows = await self.clients.matchAll({ type: 'window' });
    windows.forEach(w => w.postMessage({ type: 'DATA_UPDATED', path: url.pathname }));
  }
}

async function networkFirstApi(request) {
  await expireStaleUserData();
  const cache = await caches.open(API_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await storeApi(cache, request, response).catch(() => {});
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }
    throw error;
  }
}

// App pages open from the cache at once, without waiting for the network,
// and are refreshed in the background for the next visit. A page never
// opened before goes to the network, and offline falls back to the cached
// dashboard home or the offline page.
async function appPage(event, request, url) {
  await expireStaleUserData();
  const cache = await caches.open(PAGES_CACHE);
  const cached = await cache.match(url.pathname);
  if (cached) {
    event.waitUntil(revalidatePage(cache, url).catch(() => {}));
    return cached;
  }
  try {
    const response = await fetch(request);
    // Don't cache redirects (e.g. to sign-in) or errors.
    if (response.ok && !response.redirected && response.type !== 'opaqueredirect') {
      cache.put(url.pathname, response.clone()).catch(() => {});
      confirmSession().catch(() => {});
    }
    return response;
  } catch {
    // Unvisited page: fall back to the dashboard home in the same locale,
    // which carries the quick-log sheet.
    const prefix = url.pathname.match(LOCALE_DIR_RE)?.[0] ?? '/';
    const home = await cache.match(`${prefix}dashboard`) ?? await cache.match('/dashboard');
    if (home) {
      return home;
    }
    // The installed app always opens /dashboard; the server would send this
    // user on to their language, so do the same.
    const locale = await localeHome(cache);
    if (locale) {
      return Response.redirect(new URL(locale, self.location.origin).href, 302);
    }
    return offlineFallbackPage();
  }
}

// The refresh follows redirects, unlike the browser's own navigation, so it
// can see where the server sends the page. Sent to sign-in means the session
// is over: the user's cached pages go, and the open windows reload, which
// takes them to sign-in. Any other redirect (a locale) keeps the cached copy.
async function revalidatePage(cache, url) {
  const response = await fetch(url.pathname, { credentials: 'include' });
  if (response.redirected) {
    if (SIGN_IN_RE.test(new URL(response.url).pathname)) {
      await clearUserData();
      const windows = await self.clients.matchAll({ type: 'window' });
      windows.forEach(w => w.postMessage({ type: 'SESSION_ENDED' }));
    }
    return;
  }
  if (response.ok) {
    await cache.put(url.pathname, response);
    await confirmSession();
  }
}

function clearUserData() {
  clearing = (async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith(USER_CACHE_PREFIX)).map(n => caches.delete(n)));
  })();
  return clearing;
}

function offlineFallbackPage() {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>
<style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f8fafc;color:#0f172a}main{max-width:22rem;padding:24px;text-align:center}button{margin-top:16px;padding:12px 20px;border-radius:12px;border:0;background:#6d28d9;color:#fff;font-size:16px}@media (prefers-color-scheme:dark){body{background:#0f172a;color:#e2e8f0}}</style></head>
<body><main><h1>You're offline</h1><p>Open the app once while connected so it can be used offline next time. Anything you already logged on this device is kept and will sync automatically.</p><button onclick="location.reload()">Try again</button></main></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ---------------------------------------------------------------------------
// Offline outbox replay (Background Sync). Mirrors flushOutbox() in
// src/libs/offline/outbox.ts, but replays every signed-in user's entries
// because a service worker can't tell who is signed in. The server refuses
// entries whose X-Offline-User doesn't match the session, and those stay
// queued for their owner.

function idbRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function openOutboxDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OUTBOX_DB, OUTBOX_DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(OUTBOX_STORE)) {
        req.result.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function outboxOp(mode, fn) {
  const db = await openOutboxDb();
  try {
    const tx = db.transaction(OUTBOX_STORE, mode);
    const result = await idbRequest(fn(tx.objectStore(OUTBOX_STORE)));
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    return result;
  } finally {
    db.close();
  }
}

function classifyResponse(status, code) {
  if (status >= 200 && status < 300) {
    return 'done';
  }
  if (status === 401) {
    return 'auth';
  }
  if (status === 409 && code === 'OFFLINE_USER_MISMATCH') {
    return 'wrong_user';
  }
  if (status === 409 && code === 'IDEMPOTENCY_IN_PROGRESS') {
    return 'retry';
  }
  if (status === 408 || status === 425 || status === 429 || status >= 500) {
    return 'retry';
  }
  return 'failed';
}

async function replayOutbox() {
  const all = await outboxOp('readonly', s => s.getAll());
  const pending = all.filter(i => i.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
  if (pending.length > 0) {
    // Replays don't pass through this worker's own fetch handler.
    await noteWrite();
  }
  const blockedUsers = new Set();
  let changed = false;
  let networkDown = false;

  for (const item of pending) {
    if (blockedUsers.has(item.userId)) {
      continue;
    }
    let outcome;
    let errorText = null;
    try {
      const res = await fetchWithTimeout(item.url, {
        method: item.method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': item.id,
          'X-Offline-User': item.userId,
        },
        body: item.body,
      }, REPLAY_ATTEMPT_TIMEOUT_MS);
      const data = res.ok ? null : await res.json().catch(() => null);
      outcome = classifyResponse(res.status, data && data.code);
      errorText = (data && data.error) || (res.ok ? null : `HTTP ${res.status}`);
    } catch {
      networkDown = true;
      break;
    }

    if (outcome === 'done') {
      await outboxOp('readwrite', s => s.delete(item.id));
      changed = true;
      continue;
    }
    if (outcome === 'failed') {
      await outboxOp('readwrite', s => s.put({ ...item, status: 'failed', attempts: item.attempts + 1, lastError: errorText }));
      changed = true;
      continue;
    }
    if (outcome === 'retry') {
      const attempts = item.attempts + 1;
      const status = attempts >= MAX_RETRY_ATTEMPTS ? 'failed' : 'pending';
      await outboxOp('readwrite', s => s.put({ ...item, status, attempts, lastError: errorText }));
      changed = true;
      if (status === 'failed') {
        continue;
      }
    }
    // retry / auth / wrong_user: keep this user's remaining entries in order.
    blockedUsers.add(item.userId);
  }

  if (changed) {
    try {
      const ch = new BroadcastChannel(OUTBOX_CHANNEL);
      ch.postMessage({ type: 'changed' });
      ch.close();
    } catch {
      // ignore
    }
  }

  // Throwing makes the browser retry the sync later with backoff.
  if (networkDown || blockedUsers.size > 0) {
    throw new Error('Outbox not fully synced');
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag !== OUTBOX_SYNC_TAG) {
    return;
  }
  const run = () => replayOutbox();
  event.waitUntil(
    self.navigator && self.navigator.locks
      ? self.navigator.locks.request(OUTBOX_CHANNEL, run)
      : run(),
  );
});

// Push event - handle incoming push notifications
self.addEventListener('push', (event) => {
  console.log('[SW] Push received');

  let data = {
    title: 'Migraine Club',
    body: 'You have a new notification',
    icon: '/android-chrome-192x192.png',
    badge: '/android-icon-72x72.png',
    url: '/',
  };

  // Try to parse push data
  if (event.data) {
    try {
      const payload = event.data.json();
      data = {
        title: payload.title || data.title,
        body: payload.body || data.body,
        icon: payload.icon || data.icon,
        badge: payload.badge || data.badge,
        url: payload.url || payload.data?.url || data.url,
        ...payload,
      };
    } catch (e) {
      console.error('[SW] Failed to parse push data:', e);
      // Try as text
      try {
        data.body = event.data.text();
      } catch (textError) {
        console.error('[SW] Failed to read push data as text:', textError);
      }
    }
  }

  const options = {
    body: data.body,
    icon: data.icon,
    badge: data.badge,
    vibrate: [100, 50, 100],
    data: {
      url: sameOriginPath(data.url) || '/',
      deepLink: sameOriginPath(data.data?.deepLink),
      programAction: safeProgramAction(data.data?.programAction),
      dateOfArrival: Date.now(),
    },
    actions: data.actions || [],
    tag: data.tag || 'migrennity-notification',
    renotify: data.renotify || false,
    requireInteraction: data.requireInteraction || false,
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options),
  );
});

// A push payload may only send the user to a page of this app, and an
// action button may only post to this app's API.
function sameOriginPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return undefined;
  }
  try {
    const url = new URL(value, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : undefined;
  } catch {
    return undefined;
  }
}

function safeProgramAction(action) {
  const endpoint = sameOriginPath(action?.endpoint);
  if (!endpoint || !endpoint.startsWith('/api/')) {
    return undefined;
  }
  const body = action.body && typeof action.body === 'object' && !Array.isArray(action.body) ? action.body : {};
  return { endpoint, body };
}

// Notification click event - handle notification interactions
self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notification clicked');

  event.notification.close();

  const data = event.notification.data || {};
  const urlToOpen = data.url || '/';
  const action = event.action;

  // ────────────────────────────────────────────────────────────
  // Programs module: action buttons map to API calls so the user
  // doesn't have to open the app on Android/desktop. iOS Safari
  // ignores actions; users tap the body and land on the deep-link.
  // ────────────────────────────────────────────────────────────
  if (action && data.programAction) {
    event.waitUntil((async () => {
      try {
        const res = await fetch(data.programAction.endpoint, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(data.programAction.body || {}),
            action,
          }),
        });
        if (!res.ok) {
          // Fallback: open the deep-link so the user can finish in-app.
          if (data.deepLink && self.clients.openWindow) {
            await self.clients.openWindow(data.deepLink);
          }
        }
      } catch (e) {
        console.error('[SW] Program action fetch failed:', e);
        if (data.deepLink && self.clients.openWindow) {
          await self.clients.openWindow(data.deepLink);
        }
      }
    })());
    return;
  }

  // Body tap → focus existing window or open the deep-link / fallback url.
  const target = data.deepLink || urlToOpen;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin && 'focus' in client) {
            return client.focus().then((focusedClient) => {
              if ('navigate' in focusedClient) {
                return focusedClient.navigate(target);
              }
              return focusedClient;
            });
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(target);
        }
        return null;
      }),
  );
});

// Notification close event - optional analytics/cleanup
self.addEventListener('notificationclose', (_event) => {
  console.log('[SW] Notification closed without interaction');
});

// Push subscription change event - handle subscription renewals
self.addEventListener('pushsubscriptionchange', (event) => {
  console.log('[SW] Push subscription changed');

  event.waitUntil(
    // Re-subscribe with the same options
    self.registration.pushManager.subscribe(event.oldSubscription?.options || {
      userVisibleOnly: true,
    })
      .then((subscription) => {
        // Notify the server about the new subscription
        // This requires the server endpoint to be available
        return fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            endpoint: subscription.endpoint,
            keys: {
              p256dh: btoa(String.fromCharCode.apply(null, new Uint8Array(subscription.getKey('p256dh')))),
              auth: btoa(String.fromCharCode.apply(null, new Uint8Array(subscription.getKey('auth')))),
            },
            expirationTime: subscription.expirationTime,
          }),
        });
      })
      .catch((error) => {
        console.error('[SW] Failed to re-subscribe:', error);
      }),
  );
});

// Message event - handle messages from the main thread
self.addEventListener('message', (event) => {
  console.log('[SW] Message received:', event.data);

  if (event.data && event.data.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }

  // Sent by the app on sign-out or account switch: drop cached pages and API
  // responses that belong to the previous user.
  if (event.data && event.data.type === 'CLEAR_USER_DATA') {
    event.waitUntil(clearUserData());
  }

  // Sent by the app once the signed-in user is confirmed.
  if (event.data && event.data.type === 'SAVE_APP') {
    event.waitUntil(saveApp().catch(() => {}));
  }
});
