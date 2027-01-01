import type { SwBuild } from './swBuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AllLocales } from '../../utils/AppConfig';
import { injectBuild } from './swBuild';

/**
 * Runs the real public/sw.js inside a VM sandbox with in-memory fakes for
 * IndexedDB, Cache Storage, fetch and BroadcastChannel, then drives its
 * event handlers the way the browser would.
 */

const SW_SOURCE = readFileSync(path.resolve(__dirname, '../../../public/sw.js'), 'utf8');
const ORIGIN = 'https://app.test';

// ---------------------------------------------------------------------------
// Fakes

type Row = Record<string, any> & { id: string };

function createFakeIndexedDb(rows: Map<string, Row>) {
  function request<T>(compute: () => T) {
    const req: any = { onsuccess: null, onerror: null, result: undefined, error: null };
    queueMicrotask(() => {
      try {
        req.result = compute();
        req.onsuccess?.();
      } catch (e) {
        req.error = e;
        req.onerror?.();
      }
    });
    return req;
  }

  let created = false;
  const db = {
    objectStoreNames: { contains: () => created },
    createObjectStore: () => {
      created = true;
    },
    close: () => {},
    transaction: () => {
      const tx: any = { oncomplete: null, onerror: null };
      const store = {
        getAll: () => request(() => [...rows.values()].map(r => structuredClone(r))),
        put: (value: Row) => request(() => {
          rows.set(value.id, structuredClone(value));
          return value.id;
        }),
        delete: (id: string) => request(() => {
          rows.delete(id);
        }),
      };
      // Complete after the request callbacks have run.
      setTimeout(() => tx.oncomplete?.(), 0);
      tx.objectStore = () => store;
      return tx;
    },
  };

  return {
    open: () => {
      const req: any = { result: db, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (!created) {
          req.onupgradeneeded?.();
        }
        req.onsuccess?.();
      });
      return req;
    },
  };
}

function keyOf(input: string | Request): string {
  const url = typeof input === 'string' ? input : input.url;
  return new URL(url, ORIGIN).toString();
}

function createFakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const open = async (name: string) => {
    if (!stores.has(name)) {
      stores.set(name, new Map());
    }
    const m = stores.get(name)!;
    return {
      match: async (req: string | Request) => m.get(keyOf(req))?.clone(),
      put: async (req: string | Request, res: Response) => {
        m.set(keyOf(req), res);
      },
      delete: async (req: string | Request) => m.delete(keyOf(req)),
      addAll: async (urls: string[]) => {
        for (const u of urls) {
          m.set(keyOf(u), new Response(`asset ${u}`));
        }
      },
      keys: async () => [...m.keys()].map(u => new Request(u)),
    };
  };
  return {
    stores,
    api: {
      open,
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      match: async (req: string | Request) => {
        for (const m of stores.values()) {
          const hit = m.get(keyOf(req));
          if (hit) {
            return hit.clone();
          }
        }
        return undefined;
      },
    },
  };
}

function json(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function outboxRow(overrides: Partial<Row>): Row {
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    userId: 'user_a',
    kind: 'attack',
    label: null,
    url: '/api/quick-add/episode',
    method: 'POST',
    body: '{"attackType":"migraine"}',
    createdAt: 1,
    attempts: 0,
    status: 'pending',
    lastError: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Harness

const PAGES = 'migrennity-user-pages-dev';

// Makes a stored API copy older than the minute in which it is served
// without a background refresh.
async function age(sw: { caches: { api: { open: (n: string) => Promise<any> } } }, path: string) {
  const cache = await sw.caches.api.open('migrennity-user-api');
  const stored = await cache.match(path);
  await cache.put(path, new Response(await stored.text(), { headers: { 'Content-Type': 'application/json', 'X-Mc-Stored-At': String(Date.now() - 61_000) } }));
}

function loadSw(opts: { rows?: Row[]; build?: SwBuild; active?: boolean; caches?: ReturnType<typeof createFakeCaches> } = {}) {
  const rows = new Map((opts.rows ?? []).map(r => [r.id, r]));
  const caches = opts.caches ?? createFakeCaches();
  const listeners = new Map<string, (event: any) => void>();
  const fetchMock = vi.fn<(input: any, init?: any) => Promise<Response>>();
  const broadcasts: unknown[] = [];

  class FakeBroadcastChannel {
    postMessage(msg: unknown) {
      broadcasts.push(msg);
    }

    close() {}
  }

  const windows = [
    { url: `${ORIGIN}/dashboard`, postMessage: vi.fn(), navigate: vi.fn(async () => null) },
    { url: `${ORIGIN}/uk/dashboard/diary`, postMessage: vi.fn(), navigate: vi.fn(async () => null) },
  ];
  const self: any = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener: (type: string, fn: (event: any) => void) => listeners.set(type, fn),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}), matchAll: vi.fn(async () => windows) },
    registration: { showNotification: vi.fn(), active: opts.active ? {} : null },
    navigator: {},
  };

  const sandbox: any = {
    self,
    caches: caches.api,
    indexedDB: createFakeIndexedDb(rows),
    fetch: fetchMock,
    BroadcastChannel: FakeBroadcastChannel,
    Response,
    Headers,
    Request,
    URL,
    console: { log: () => {}, error: () => {} },
    clients: self.clients,
    setTimeout,
    clearTimeout,
    AbortController,
    queueMicrotask,
  };
  vm.createContext(sandbox);
  vm.runInContext(opts.build ? injectBuild(SW_SOURCE, opts.build) : SW_SOURCE, sandbox);

  async function dispatch(type: string, event: any) {
    let pending: Promise<unknown> | undefined;
    const background: Promise<unknown>[] = [];
    let responded: Promise<Response> | undefined;
    const fn = listeners.get(type);
    if (!fn) {
      throw new Error(`no ${type} listener`);
    }
    fn({
      ...event,
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
        background.push(p);
      },
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
    });
    return { pending, responded, background };
  }

  // Work a handler left running after it answered (event.waitUntil). The
  // worker may call waitUntil later, after awaiting, so the lists are read
  // only when a test waits for them.
  const settled: Promise<unknown>[][] = [];

  async function fetchEvent(url: string, init: { method?: string; mode?: string } = {}) {
    const request = new Request(new URL(url, ORIGIN), { method: init.method ?? 'GET' });
    Object.defineProperty(request, 'mode', { value: init.mode ?? 'cors' });
    const { responded, background } = await dispatch('fetch', { request });
    settled.push(background);
    return responded;
  }

  async function idle() {
    await responsesSettled();
    await Promise.allSettled(settled.splice(0).flat());
  }

  // Lets the handlers reach their waitUntil calls.
  async function responsesSettled() {
    for (let i = 0; i < 10; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  async function sync(tag = 'mc-outbox-sync') {
    const { pending } = await dispatch('sync', { tag });
    return pending;
  }

  return { rows, caches, fetchMock, broadcasts, dispatch, fetchEvent, idle, sync, self, windows };
}

// ---------------------------------------------------------------------------

describe('service worker: outbox replay (Background Sync)', () => {
  let sw: ReturnType<typeof loadSw>;

  beforeEach(() => {
    sw = loadSw({
      rows: [
        outboxRow({ id: 'b', createdAt: 2, url: '/api/quick-add/medication-intake', kind: 'dose' }),
        outboxRow({ id: 'a', createdAt: 1 }),
      ],
    });
  });

  it('ignores other sync tags', async () => {
    expect(await sw.sync('something-else')).toBeUndefined();
    expect(sw.fetchMock).not.toHaveBeenCalled();
  });

  it('replays in capture order with the idempotency key and capturing user, then clears the queue', async () => {
    sw.fetchMock.mockResolvedValue(json(201));

    await sw.sync();

    expect(sw.fetchMock.mock.calls.map(c => c[0])).toEqual(['/api/quick-add/episode', '/api/quick-add/medication-intake']);

    const init = sw.fetchMock.mock.calls[0]![1];

    expect(init).toMatchObject({ method: 'POST', credentials: 'include', body: '{"attackType":"migraine"}' });
    expect(init.headers).toMatchObject({ 'Idempotency-Key': 'a', 'X-Offline-User': 'user_a' });
    expect(sw.rows.size).toBe(0);
    expect(sw.broadcasts).toEqual([{ type: 'changed' }]);
  });

  it('stops at a transient failure, keeps order, and asks the browser to retry later', async () => {
    sw.fetchMock.mockResolvedValue(json(503, { error: 'busy' }));

    await expect(sw.sync()).rejects.toThrow('Outbox not fully synced');

    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
    expect(sw.rows.get('a')).toMatchObject({ status: 'pending', attempts: 1, lastError: 'busy' });
    expect(sw.rows.get('b')).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('stops without touching entries while the network is down', async () => {
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));

    await expect(sw.sync()).rejects.toThrow();

    expect(sw.rows.get('a')).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('gives up on a request that hangs so the lock is released and the browser retries', async () => {
    vi.useFakeTimers();
    try {
      // Load after faking timers so the worker's setTimeout is the fake one.
      sw = loadSw({ rows: [outboxRow({ id: 'a' })] });
      sw.fetchMock.mockImplementation(() => new Promise<Response>(() => {}));

      const run = sw.sync()!;
      const settled = expect(run).rejects.toThrow('Outbox not fully synced');
      await vi.advanceTimersByTimeAsync(15_000);
      await settled;

      expect(sw.fetchMock.mock.calls[0]![1].signal.aborted).toBe(true);
      expect(sw.rows.get('a')).toMatchObject({ status: 'pending', attempts: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('parks a rejected entry and continues with the next one', async () => {
    sw.fetchMock
      .mockResolvedValueOnce(json(409, { error: 'An attack is already in progress.', code: 'ONGOING_EXISTS' }))
      .mockResolvedValueOnce(json(201));

    await sw.sync();

    expect(sw.rows.get('a')).toMatchObject({ status: 'failed', attempts: 1, lastError: 'An attack is already in progress.' });
    expect(sw.rows.has('b')).toBe(false);
  });

  it('marks an entry failed after the maximum number of transient failures', async () => {
    sw.rows.set('a', outboxRow({ id: 'a', createdAt: 1, attempts: 7 }));
    sw.fetchMock.mockResolvedValueOnce(json(500)).mockResolvedValueOnce(json(201));

    await sw.sync();

    expect(sw.rows.get('a')).toMatchObject({ status: 'failed', attempts: 8, lastError: 'HTTP 500' });
    expect(sw.rows.has('b')).toBe(false);
  });

  it('skips entries already marked failed', async () => {
    sw.rows.set('a', outboxRow({ id: 'a', createdAt: 1, status: 'failed' }));
    sw.fetchMock.mockResolvedValue(json(201));

    await sw.sync();

    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
    expect(sw.rows.get('a')).toMatchObject({ status: 'failed' });
  });

  it('holds back only the affected user when the session belongs to someone else', async () => {
    sw = loadSw({
      rows: [
        outboxRow({ id: 'a1', userId: 'user_a', createdAt: 1 }),
        outboxRow({ id: 'b1', userId: 'user_b', createdAt: 2 }),
        outboxRow({ id: 'a2', userId: 'user_a', createdAt: 3 }),
      ],
    });
    sw.fetchMock.mockImplementation(async (_url, init) =>
      init.headers['X-Offline-User'] === 'user_a'
        ? json(409, { code: 'OFFLINE_USER_MISMATCH' })
        : json(201));

    await expect(sw.sync()).rejects.toThrow();

    // a1 tried once, a2 never sent ahead of it, b1 synced.
    expect(sw.fetchMock.mock.calls.map(c => c[1].headers['Idempotency-Key'])).toEqual(['a1', 'b1']);
    expect([...sw.rows.keys()].sort()).toEqual(['a1', 'a2']);
    expect(sw.rows.get('a1')).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('keeps everything when the session has expired', async () => {
    sw.fetchMock.mockResolvedValue(json(401));

    await expect(sw.sync()).rejects.toThrow();

    expect(sw.rows.get('a')).toMatchObject({ status: 'pending', attempts: 0 });
    expect(sw.rows.get('b')).toMatchObject({ status: 'pending', attempts: 0 });
  });

  it('serialises replays through a Web Lock when available', async () => {
    const request = vi.fn(async (_name: string, fn: () => Promise<unknown>) => fn());
    sw.self.navigator.locks = { request };
    sw.fetchMock.mockResolvedValue(json(201));

    await sw.sync();

    expect(request).toHaveBeenCalledWith('mc-outbox', expect.any(Function));
    expect(sw.rows.size).toBe(0);
  });
});

describe('service worker: caching', () => {
  it('never intercepts writes', async () => {
    const sw = loadSw();

    expect(await sw.fetchEvent('/api/quick-add/episode', { method: 'POST' })).toBeUndefined();
    expect(await sw.fetchEvent('/api/diary/entry', { method: 'PUT' })).toBeUndefined();
  });

  it('leaves cross-origin, auth and uncached API requests alone', async () => {
    const sw = loadSw();

    expect(await sw.fetchEvent('https://clerk.example.com/v1/client')).toBeUndefined();
    expect(await sw.fetchEvent('/api/insights')).toBeUndefined();
    expect(await sw.fetchEvent('/sign-in', { mode: 'navigate' })).toBeUndefined();
    expect(await sw.fetchEvent('/', { mode: 'navigate' })).toBeUndefined();
  });

  it('serves hashed build assets cache-first', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('chunk-v1'));

    const first = await sw.fetchEvent('/_next/static/chunks/app.js');
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));
    const second = await sw.fetchEvent('/_next/static/chunks/app.js');

    expect(await first!.text()).toBe('chunk-v1');
    expect(await second!.text()).toBe('chunk-v1');
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('serves the frontend build\'s hashed assets cache-first too', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('bundle-v1'));

    const first = await sw.fetchEvent('/assets/index-AbC123.js');
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));
    const second = await sw.fetchEvent('/assets/index-AbC123.js');

    expect(await first!.text()).toBe('bundle-v1');
    expect(await second!.text()).toBe('bundle-v1');
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('opens a visited dashboard page from the cache at once and refreshes it in the background', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('<html>diary v1</html>'));
    const first = await sw.fetchEvent('/fr/dashboard/diary', { mode: 'navigate' });
    await sw.idle();

    // The network now never answers: the cached page still comes back.
    let answer!: (r: Response) => void;
    sw.fetchMock.mockReturnValue(new Promise<Response>((resolve) => {
      answer = resolve;
    }));
    const cached = await sw.fetchEvent('/fr/dashboard/diary', { mode: 'navigate' });

    expect(await first!.text()).toBe('<html>diary v1</html>');
    expect(await cached!.text()).toBe('<html>diary v1</html>');

    answer(new Response('<html>diary v2</html>'));
    await sw.idle();
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));
    const offline = await sw.fetchEvent('/fr/dashboard/diary', { mode: 'navigate' });

    expect(await offline!.text()).toBe('<html>diary v2</html>');
  });

  it('caches attack mode network-first so it opens offline, but not other quick pages', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('<html>attack mode</html>'));

    await sw.fetchEvent('/uk/quick/attack', { mode: 'navigate' });
    const sleep = await sw.fetchEvent('/quick/sleep', { mode: 'navigate' });
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));
    const offline = await sw.fetchEvent('/uk/quick/attack', { mode: 'navigate' });

    expect(await offline!.text()).toBe('<html>attack mode</html>');
    // Not intercepted: the browser handles it directly.
    expect(sleep).toBeUndefined();
  });

  it('falls back to the dashboard home in the same locale for an unvisited page', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('<html>uk home</html>'));
    await sw.fetchEvent('/uk/dashboard', { mode: 'navigate' });
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));

    const res = await sw.fetchEvent('/uk/dashboard/insights', { mode: 'navigate' });

    expect(await res!.text()).toBe('<html>uk home</html>');
  });

  it('knows every app locale as a path prefix', () => {
    const prefix = /const LOCALE_PREFIX = '\(\?:([a-z|]+)\)';/.exec(SW_SOURCE)?.[1];

    expect(prefix?.split('|').sort()).toEqual(AllLocales.filter(l => l !== 'en').sort());
  });

  it('keeps pages of every locale for offline use, falling back to that locale’s home', async () => {
    for (const locale of AllLocales.filter(l => l !== 'en')) {
      const sw = loadSw();
      sw.fetchMock.mockResolvedValue(new Response(`<html>${locale} home</html>`));
      await sw.fetchEvent(`/${locale}/dashboard`, { mode: 'navigate' });
      sw.fetchMock.mockRejectedValue(new TypeError('offline'));

      const res = await sw.fetchEvent(`/${locale}/dashboard/diary`, { mode: 'navigate' });

      expect(await res!.text()).toBe(`<html>${locale} home</html>`);
    }
  });

  it('shows an offline page when nothing was cached yet', async () => {
    const sw = loadSw();
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));

    const res = await sw.fetchEvent('/dashboard', { mode: 'navigate' });

    expect(res!.status).toBe(503);
    expect(await res!.text()).toContain('You\'re offline');
  });

  it('does not cache redirects or errors', async () => {
    const sw = loadSw();
    const redirected = new Response('<html>sign in</html>');
    Object.defineProperty(redirected, 'redirected', { value: true });
    sw.fetchMock.mockResolvedValueOnce(redirected).mockResolvedValueOnce(new Response('oops', { status: 500 }));

    await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    await sw.fetchEvent('/dashboard/diary', { mode: 'navigate' });

    expect(sw.caches.stores.get(PAGES)?.size ?? 0).toBe(0);
  });

  it('answers the forms\' read APIs from the device at once and refreshes them in the background', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(json(200, { day: 'v1' }));
    const first = await sw.fetchEvent('/api/diary/today');
    await sw.idle();
    await age(sw, '/api/diary/today');
    let answer!: (r: Response) => void;
    sw.fetchMock.mockReturnValue(new Promise<Response>((resolve) => {
      answer = resolve;
    }));

    const local = await sw.fetchEvent('/api/diary/today');

    expect(await first!.json()).toEqual({ day: 'v1' });
    expect(await local!.json()).toEqual({ day: 'v1' });

    answer(json(200, { day: 'v2' }));
    await sw.idle();

    expect(sw.windows[0]!.postMessage).toHaveBeenCalledWith({ type: 'DATA_UPDATED', path: '/api/diary/today' });

    sw.fetchMock.mockRejectedValue(new TypeError('offline'));
    const offline = await sw.fetchEvent('/api/diary/today');

    expect(await offline!.json()).toEqual({ day: 'v2' });
  });

  it('cannot loop when a read changes on every request: a copy fetched in the last minute is not refreshed again', async () => {
    const sw = loadSw();
    let n = 0;
    sw.fetchMock.mockImplementation(async () => json(200, { computedAt: ++n }));
    await sw.fetchEvent('/api/moh-status');
    await sw.idle();
    // A minute later the copy is refreshed once in the background...
    await age(sw, '/api/moh-status');
    await sw.fetchEvent('/api/moh-status');
    await sw.idle();

    expect(sw.windows[0]!.postMessage).toHaveBeenCalledTimes(1);

    // ...and the components fetching it again on DATA_UPDATED get that copy
    // without another refresh, so nothing tells them to fetch once more.
    for (let i = 0; i < 5; i++) {
      const again = await sw.fetchEvent('/api/moh-status');
      await sw.idle();

      expect(await again!.json()).toEqual({ computedAt: 2 });
    }

    expect(sw.fetchMock).toHaveBeenCalledTimes(2);
    expect(sw.windows[0]!.postMessage).toHaveBeenCalledTimes(1);
  });

  it('tells no one when the refreshed copy is the same', async () => {
    const sw = loadSw();
    sw.fetchMock.mockImplementation(async () => json(200, { day: 'same' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();
    await age(sw, '/api/diary/today');
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();

    expect(sw.fetchMock).toHaveBeenCalledTimes(2);
    expect(sw.windows[0]!.postMessage).not.toHaveBeenCalled();
  });

  it('after any write asks the server first, so a saved entry never shows the old copy', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValueOnce(json(200, { day: 'before' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();

    expect(await sw.fetchEvent('/api/diary/entry', { method: 'PUT' })).toBeUndefined();

    await sw.idle();
    sw.fetchMock.mockResolvedValueOnce(json(200, { day: 'after' }));
    const read = await sw.fetchEvent('/api/diary/today');

    expect(await read!.json()).toEqual({ day: 'after' });
  });

  it('does not take the browser\'s security reports for a write: they change nothing the user sees', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValueOnce(json(200, { day: 'saved' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();

    expect(await sw.fetchEvent('/api/csp-report', { method: 'POST' })).toBeUndefined();

    await sw.idle();
    const read = await sw.fetchEvent('/api/diary/today');

    expect(await read!.json()).toEqual({ day: 'saved' });
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('remembers the write across a restart of the service worker', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValueOnce(json(200, { day: 'before' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();
    await sw.fetchEvent('/api/episodes', { method: 'POST' });
    await sw.idle();

    const restarted = loadSw({ caches: sw.caches });
    restarted.fetchMock.mockResolvedValueOnce(json(200, { day: 'after' }));
    const read = await restarted.fetchEvent('/api/diary/today');

    expect(await read!.json()).toEqual({ day: 'after' });
  });

  it('counts the entries it syncs in the background as writes too', async () => {
    const sw = loadSw({ rows: [outboxRow({ id: 'a' })] });
    sw.fetchMock.mockResolvedValueOnce(json(200, { day: 'before' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();
    sw.fetchMock.mockResolvedValueOnce(json(201));
    await sw.sync();

    sw.fetchMock.mockResolvedValueOnce(json(200, { day: 'after' }));
    const read = await sw.fetchEvent('/api/diary/today');

    expect(await read!.json()).toEqual({ day: 'after' });
  });

  it('still answers from the device after a write when the network is down', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValueOnce(json(200, { day: 'before' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();
    await sw.fetchEvent('/api/diary/entry', { method: 'PUT' });
    await sw.idle();
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));

    const read = await sw.fetchEvent('/api/diary/today');

    expect(await read!.json()).toEqual({ day: 'before' });
  });

  it('keeps the other dashboard reads network-first, with the last copy offline', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValueOnce(json(200, { days: ['v1'] }));
    await sw.fetchEvent('/api/diary/range?from=2026-11-01&to=2026-11-30');
    sw.fetchMock.mockResolvedValueOnce(json(200, { days: ['v2'] }));
    const online = await sw.fetchEvent('/api/diary/range?from=2026-11-01&to=2026-11-30');
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));
    const offline = await sw.fetchEvent('/api/diary/range?from=2026-11-01&to=2026-11-30');
    const otherMonth = sw.fetchEvent('/api/diary/range?from=2026-10-01&to=2026-10-31');

    expect(await online!.json()).toEqual({ days: ['v2'] });
    expect(await offline!.json()).toEqual({ days: ['v2'] });
    await expect(otherMonth).rejects.toThrow('offline');
  });

  it('caches the reads the dashboard home and the diary make, and nothing else', async () => {
    const sw = loadSw();
    sw.fetchMock.mockImplementation(async () => json(200, {}));
    for (const path of ['/api/programs/settings', '/api/intake', '/api/action-plan', '/api/medication-supply', '/api/episodes/42', '/api/episodes/42/pain-readings', '/api/preventives/7/summary', '/api/weather-pain-index/current', '/api/diary/day?date=2026-11-29']) {
      expect(await sw.fetchEvent(path), path).toBeDefined();
    }
    for (const path of ['/api/user/export', '/api/share', '/api/reports/clinician/preview', '/api/admin/feature-requests']) {
      expect(await sw.fetchEvent(path), path).toBeUndefined();
    }
  });

  it('propagates the network error for a read API that was never cached', async () => {
    const sw = loadSw();
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));

    await expect(sw.fetchEvent('/api/diary/today')).rejects.toThrow('offline');
  });

  it('wipes the previous user\'s pages and data as soon as sign-in or sign-up opens', async () => {
    for (const path of ['/sign-in', '/uk/sign-up', '/fr/sign-in/factor-one']) {
      const sw = loadSw();
      sw.fetchMock.mockResolvedValue(json(200, { displayName: 'Previous user' }));
      await sw.fetchEvent('/api/user/profile');
      await sw.fetchEvent('/dashboard', { mode: 'navigate' });
      await sw.idle();

      const res = await sw.fetchEvent(path, { mode: 'navigate' });
      await sw.idle();

      expect(res, 'the page itself goes to the network untouched').toBeUndefined();
      expect([...sw.caches.stores.keys()].filter(n => n.startsWith('migrennity-user-')), path).toEqual([]);
    }
  });

  it('wipes cached user data on CLEAR_USER_DATA but keeps build assets', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('x'));
    await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    await sw.fetchEvent('/api/diary/today');
    await sw.fetchEvent('/_next/static/chunks/app.js');

    const { pending } = await sw.dispatch('message', { data: { type: 'CLEAR_USER_DATA' } });
    await pending;

    expect([...sw.caches.stores.keys()]).toEqual(['migrennity-next-static']);
  });

  it('removes caches from older versions on activate', async () => {
    const sw = loadSw();
    await sw.caches.api.open('migrennity-sw-v1.0.0');
    await sw.caches.api.open('migrennity-next-static');
    await sw.caches.api.open('unrelated-cache');

    const { pending } = await sw.dispatch('activate', {});
    await pending;

    expect([...sw.caches.stores.keys()].sort()).toEqual(['migrennity-next-static', 'unrelated-cache']);
  });
});

describe('service worker: install and updates', () => {
  const build = { id: 'b2', assets: ['/assets/index-B2.js', '/assets/DiaryPage-B2.js', '/assets/index-B2.css'], urgent: 0 };

  it('caches every file of the build when it installs, so the whole app opens offline', async () => {
    const sw = loadSw({ build });
    sw.fetchMock.mockImplementation(async (input: any) => new Response(`body of ${typeof input === 'string' ? input : input.url}`));

    const { pending } = await sw.dispatch('install', {});
    await pending;

    const assets = sw.caches.stores.get('migrennity-next-static')!;

    expect([...assets.keys()].sort()).toEqual(build.assets.map(a => `${ORIGIN}${a}`).sort());
  });

  it('downloads only the files it does not have yet', async () => {
    const sw = loadSw({ build });
    const assets = await sw.caches.api.open('migrennity-next-static');
    await assets.put('/assets/index-B2.css', new Response('kept'));
    sw.fetchMock.mockImplementation(async () => new Response('new'));

    const { pending } = await sw.dispatch('install', {});
    await pending;

    expect(sw.fetchMock.mock.calls.map(c => new URL(typeof c[0] === 'string' ? c[0] : c[0].url, ORIGIN).pathname).filter(p => p.startsWith('/assets/')).sort())
      .toEqual(['/assets/DiaryPage-B2.js', '/assets/index-B2.js']);
  });

  it('does not install half a build: a file that fails to download fails the install', async () => {
    const sw = loadSw({ build });
    sw.fetchMock.mockImplementation(async (input: any) =>
      String(typeof input === 'string' ? input : input.url).includes('DiaryPage') ? new Response('', { status: 500 }) : new Response('ok'));

    const { pending } = await sw.dispatch('install', {});

    await expect(pending).rejects.toThrow();
  });

  it('caches the dashboard for a signed-in user on install, so the app opens offline after a single visit', async () => {
    const signedIn = loadSw({ build });
    signedIn.fetchMock.mockImplementation(async (input: any) =>
      String(typeof input === 'string' ? input : input.url).endsWith('/dashboard') ? new Response('<html>shell</html>') : new Response('asset'));
    await (await signedIn.dispatch('install', {})).pending;

    const signedOut = loadSw({ build });
    signedOut.fetchMock.mockImplementation(async (input: any) => {
      if (String(typeof input === 'string' ? input : input.url).endsWith('/dashboard')) {
        const res = new Response('<html>sign in</html>');
        Object.defineProperty(res, 'redirected', { value: true });
        return res;
      }
      return new Response('asset');
    });
    await (await signedOut.dispatch('install', {})).pending;

    expect(await signedIn.caches.stores.get('migrennity-user-pages-b2')!.get(`${ORIGIN}/dashboard`)!.text()).toBe('<html>shell</html>');
    expect(signedOut.caches.stores.get('migrennity-user-pages-b2')?.size ?? 0).toBe(0);
  });

  it('keeps the locale dashboard a non-English user is redirected to on install, and nothing for any other redirect', async () => {
    const redirectTo = (url: string) => async (input: any) => {
      if (String(typeof input === 'string' ? input : input.url).endsWith('/dashboard')) {
        const res = new Response('<html>pl shell</html>');
        Object.defineProperty(res, 'redirected', { value: true });
        Object.defineProperty(res, 'url', { value: url });
        return res;
      }
      return new Response('asset');
    };
    const polish = loadSw({ build });
    polish.fetchMock.mockImplementation(redirectTo(`${ORIGIN}/pl/dashboard`));
    await (await polish.dispatch('install', {})).pending;

    const elsewhere = loadSw({ build });
    elsewhere.fetchMock.mockImplementation(redirectTo('https://evil.example/pl/dashboard'));
    await (await elsewhere.dispatch('install', {})).pending;

    const kept = polish.caches.stores.get('migrennity-user-pages-b2')!.get(`${ORIGIN}/pl/dashboard`)!;

    expect(await kept.text()).toBe('<html>pl shell</html>');
    expect(kept.redirected).toBe(false);
    expect(polish.caches.stores.get('migrennity-user-pages-b2')!.has(`${ORIGIN}/dashboard`)).toBe(false);
    expect(elsewhere.caches.stores.get('migrennity-user-pages-b2')?.size ?? 0).toBe(0);
  });

  it('saves the page and the reads that open it when the app reports a confirmed user', async () => {
    const sw = loadSw({ build });
    sw.fetchMock.mockImplementation(async (input: any) =>
      String(typeof input === 'string' ? input : input.url).includes('/api/') ? json(200, { ok: true }) : new Response('<html>shell</html>'));
    await (await sw.dispatch('message', { data: { type: 'SAVE_APP' } })).pending;
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));

    for (const path of ['/api/user/consent', '/api/user/profile', '/api/diary/today', '/api/episodes/recent', '/api/quick-add/suggestions']) {
      expect((await sw.fetchEvent(path))!.status, path).toBe(200);
    }

    expect(await (await sw.fetchEvent('/dashboard', { mode: 'navigate' }))!.text()).toBe('<html>shell</html>');
  });

  it('saves for the next user only after the previous one is wiped, and fetches nothing it already has', async () => {
    const sw = loadSw({ build });
    sw.fetchMock.mockImplementation(async () => json(200, { user: 'a' }));
    await (await sw.dispatch('message', { data: { type: 'SAVE_APP' } })).pending;
    sw.fetchMock.mockClear();
    await (await sw.dispatch('message', { data: { type: 'SAVE_APP' } })).pending;

    expect(sw.fetchMock).not.toHaveBeenCalled();

    sw.fetchMock.mockImplementation(async () => json(200, { user: 'b' }));
    const wipe = await sw.dispatch('message', { data: { type: 'CLEAR_USER_DATA' } });
    const save = await sw.dispatch('message', { data: { type: 'SAVE_APP' } });
    await Promise.all([wipe.pending, save.pending]);

    expect(await sw.caches.stores.get('migrennity-user-api')!.get(`${ORIGIN}/api/user/consent`)!.json()).toEqual({ user: 'b' });
  });

  it('sends the installed app on to the saved dashboard in the user\'s language when it opens offline', async () => {
    const sw = loadSw({ build });
    await (await sw.caches.api.open('migrennity-user-pages-b2')).put('/uk/dashboard', new Response('<html>uk</html>'));
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));
    const response = (await sw.fetchEvent('/dashboard', { mode: 'navigate' }))!;

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(`${ORIGIN}/uk/dashboard`);
  });

  it('takes over at once on the first install, but waits for the user when it replaces a running version', async () => {
    const fresh = loadSw({ build });
    fresh.fetchMock.mockResolvedValue(new Response('ok'));
    await (await fresh.dispatch('install', {})).pending;

    const update = loadSw({ build, active: true });
    update.fetchMock.mockResolvedValue(new Response('ok'));
    await (await update.dispatch('install', {})).pending;

    expect(fresh.self.skipWaiting).toHaveBeenCalled();
    expect(update.self.skipWaiting).not.toHaveBeenCalled();

    const { pending } = await update.dispatch('message', { data: { type: 'SKIP_WAITING' } });
    await pending;

    expect(update.self.skipWaiting).toHaveBeenCalled();
  });

  it('brings the pages the user had opened into the new version, fetched again', async () => {
    const sw = loadSw({ build, active: true });
    const old = await sw.caches.api.open('migrennity-user-pages-b1');
    await old.put('/dashboard', new Response('<html>old shell</html>'));
    await old.put('/uk/dashboard/diary', new Response('<html>old diary</html>'));
    sw.fetchMock.mockImplementation(async (input: any) => {
      const url = String(typeof input === 'string' ? input : input.url);
      return url.endsWith('.js') || url.endsWith('.css') ? new Response('asset') : new Response(`<html>new ${new URL(url, ORIGIN).pathname}</html>`);
    });

    await (await sw.dispatch('install', {})).pending;

    const pages = sw.caches.stores.get('migrennity-user-pages-b2')!;

    expect(await pages.get(`${ORIGIN}/dashboard`)!.text()).toBe('<html>new /dashboard</html>');
    expect(await pages.get(`${ORIGIN}/uk/dashboard/diary`)!.text()).toBe('<html>new /uk/dashboard/diary</html>');
  });

  it('on activate drops the old version\'s pages and the build files no version uses any more', async () => {
    const sw = loadSw({ build });
    await sw.caches.api.open('migrennity-user-pages-b1');
    await sw.caches.api.open('migrennity-user-pages-b2');
    const assets = await sw.caches.api.open('migrennity-next-static');
    await assets.put('/assets/index-B2.js', new Response('new'));
    await assets.put('/assets/index-B1.js', new Response('old'));
    await assets.put('/_next/static/chunks/app.js', new Response('next'));

    await (await sw.dispatch('activate', {})).pending;

    expect([...sw.caches.stores.keys()].filter(n => n.startsWith('migrennity-user-pages'))).toEqual(['migrennity-user-pages-b2']);
    expect([...sw.caches.stores.get('migrennity-next-static')!.keys()]).toEqual([`${ORIGIN}/assets/index-B2.js`]);
    expect(sw.self.clients.claim).toHaveBeenCalled();
  });

  it('wipes the user\'s pages and tells the open windows when the background refresh finds the session over', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValueOnce(new Response('<html>dashboard</html>'));
    await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    await sw.idle();
    const signIn = new Response('<html>sign in</html>');
    Object.defineProperty(signIn, 'redirected', { value: true });
    Object.defineProperty(signIn, 'url', { value: `${ORIGIN}/sign-in?redirect_url=%2Fdashboard` });
    sw.fetchMock.mockResolvedValueOnce(signIn);

    const cached = await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    await sw.idle();

    expect(await cached!.text()).toBe('<html>dashboard</html>');
    expect(sw.caches.stores.has(PAGES)).toBe(false);
    expect(sw.windows[0]!.postMessage).toHaveBeenCalledWith({ type: 'SESSION_ENDED' });
    expect(sw.windows[1]!.postMessage).toHaveBeenCalledWith({ type: 'SESSION_ENDED' });
  });

  it('keeps the cached page when the refresh is only redirected to another locale', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValueOnce(new Response('<html>dashboard</html>'));
    await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    await sw.idle();
    const moved = new Response('<html>fr</html>');
    Object.defineProperty(moved, 'redirected', { value: true });
    Object.defineProperty(moved, 'url', { value: `${ORIGIN}/fr/dashboard` });
    sw.fetchMock.mockResolvedValueOnce(moved);

    await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    await sw.idle();

    expect(await sw.caches.stores.get(PAGES)!.get(`${ORIGIN}/dashboard`)!.text()).toBe('<html>dashboard</html>');
    expect(sw.windows[0]!.postMessage).not.toHaveBeenCalled();
  });
});

describe('service worker: how long data stays on the device', () => {
  const DAY = 24 * 60 * 60 * 1000;

  async function lastSeen(sw: ReturnType<typeof loadSw>, at: number) {
    const cache = await sw.caches.api.open('migrennity-user-api');
    await cache.put('/__mc/session-seen', new Response(String(at)));
  }

  it('wipes pages and data the account has not confirmed online for 30 days, instead of showing them offline', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('<html>dashboard</html>'));
    await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    sw.fetchMock.mockResolvedValue(json(200, { day: 'x' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();
    await lastSeen(sw, Date.now() - 31 * DAY);
    // A month later the browser starts the worker afresh.
    const later = loadSw({ caches: sw.caches });
    later.fetchMock.mockRejectedValue(new TypeError('offline'));

    const page = await later.fetchEvent('/dashboard', { mode: 'navigate' });

    expect(page!.status).toBe(503);
    expect(await page!.text()).toContain('You\'re offline');
    await expect(later.fetchEvent('/api/diary/today')).rejects.toThrow('offline');
  });

  it('keeps them while the account was confirmed recently', async () => {
    const sw = loadSw();
    sw.fetchMock.mockResolvedValue(new Response('<html>dashboard</html>'));
    await sw.fetchEvent('/dashboard', { mode: 'navigate' });
    await sw.idle();
    await lastSeen(sw, Date.now() - 29 * DAY);
    const later = loadSw({ caches: sw.caches });
    later.fetchMock.mockRejectedValue(new TypeError('offline'));

    const page = await later.fetchEvent('/dashboard', { mode: 'navigate' });

    expect(await page!.text()).toBe('<html>dashboard</html>');
  });

  it('counts every page or read the server answers as a confirmation', async () => {
    const sw = loadSw();
    await lastSeen(sw, Date.now() - 31 * DAY);
    sw.fetchMock.mockResolvedValue(json(200, { day: 'fresh' }));
    await sw.fetchEvent('/api/diary/today');
    await sw.idle();
    sw.fetchMock.mockRejectedValue(new TypeError('offline'));

    const offline = await sw.fetchEvent('/api/diary/today');

    expect(await offline!.json()).toEqual({ day: 'fresh' });
  });
});

describe('service worker: urgent updates', () => {
  const build = { id: 'b3', assets: ['/assets/index-B3.js'], urgent: 1 };

  async function storedLevel(sw: ReturnType<typeof loadSw>, level: number) {
    const cache = await sw.caches.api.open('migrennity-sw-meta');
    await cache.put('/__mc/urgent-level', new Response(String(level)));
  }

  it('takes over at once, without waiting for the user, when the build raises the urgent level', async () => {
    const sw = loadSw({ build, active: true });
    sw.fetchMock.mockResolvedValue(new Response('ok'));

    await (await sw.dispatch('install', {})).pending;

    expect(sw.self.skipWaiting).toHaveBeenCalled();
  });

  it('waits as usual when the running version already had this urgent level', async () => {
    const sw = loadSw({ build, active: true });
    await storedLevel(sw, 1);
    sw.fetchMock.mockResolvedValue(new Response('ok'));

    await (await sw.dispatch('install', {})).pending;

    expect(sw.self.skipWaiting).not.toHaveBeenCalled();
  });

  it('reloads every open window once it has taken over, whatever code the page runs, and remembers the level', async () => {
    const sw = loadSw({ build, active: true });
    sw.fetchMock.mockResolvedValue(new Response('ok'));
    await (await sw.dispatch('install', {})).pending;

    await (await sw.dispatch('activate', {})).pending;

    expect(sw.windows[0]!.navigate).toHaveBeenCalledWith(`${ORIGIN}/dashboard`);
    expect(sw.windows[1]!.navigate).toHaveBeenCalledWith(`${ORIGIN}/uk/dashboard/diary`);

    const level = await (await sw.caches.api.open('migrennity-sw-meta')).match('/__mc/urgent-level');

    expect(await level!.text()).toBe('1');
  });

  it('does not reload windows on an ordinary update or on the first install', async () => {
    for (const opts of [{ build: { ...build, urgent: 0 }, active: true }, { build, active: false }]) {
      const sw = loadSw(opts);
      sw.fetchMock.mockResolvedValue(new Response('ok'));
      await (await sw.dispatch('install', {})).pending;
      await (await sw.dispatch('activate', {})).pending;

      expect(sw.windows[0]!.navigate).not.toHaveBeenCalled();
    }
  });
});

describe('service worker: push notifications', () => {
  function pushEvent(payload: unknown) {
    return { data: { json: () => payload, text: () => JSON.stringify(payload) } };
  }

  async function shownData(sw: ReturnType<typeof loadSw>, payload: unknown) {
    await (await sw.dispatch('push', pushEvent(payload))).pending;
    return sw.self.registration.showNotification.mock.calls.at(-1)[1].data;
  }

  it('keeps the program action and deep link so action buttons can log without opening the app', async () => {
    const sw = loadSw();
    const data = await shownData(sw, {
      title: 'How did you sleep?',
      body: 'Tap to log.',
      data: {
        url: '/quick/sleep?d=2026-12-13&v=on_target',
        deepLink: '/quick/sleep?d=2026-12-13&v=on_target',
        programAction: { endpoint: '/api/programs/sleep-regularity/log', body: { localDate: '2026-12-13' } },
      },
    });

    expect(data.programAction).toEqual({ endpoint: '/api/programs/sleep-regularity/log', body: { localDate: '2026-12-13' } });
    expect(data.deepLink).toBe('/quick/sleep?d=2026-12-13&v=on_target');

    sw.fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    const close = vi.fn();
    await (await sw.dispatch('notificationclick', { action: 'on_target', notification: { data, close } })).pending;

    expect(sw.fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = sw.fetchMock.mock.calls[0]!;

    expect(url).toBe('/api/programs/sleep-regularity/log');
    expect(JSON.parse(init.body)).toEqual({ localDate: '2026-12-13', action: 'on_target' });
  });

  it('drops links and actions that leave the app', async () => {
    const sw = loadSw();
    for (const bad of ['https://evil.test/x', '//evil.test/x', '/\\evil.test/x', 'javascript:alert(1)']) {
      const data = await shownData(sw, {
        title: 't',
        body: 'b',
        url: bad,
        data: { deepLink: bad, programAction: { endpoint: bad, body: {} } },
      });

      expect(data.url, bad).toBe('/');
      expect(data.deepLink, bad).toBeUndefined();
      expect(data.programAction, bad).toBeUndefined();
    }
    const data = await shownData(sw, { title: 't', body: 'b', data: { programAction: { endpoint: '/dashboard', body: {} } } });

    expect(data.programAction, 'only the API can be posted to').toBeUndefined();
  });
});
