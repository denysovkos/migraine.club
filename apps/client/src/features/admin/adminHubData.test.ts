import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchAdminCounts } from './adminHubData';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('fetchAdminCounts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('counts open reports, pending applications and new requests', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('/api/moderation/reports')) {
        return json({ reports: [{}, {}] });
      }
      if (url.startsWith('/api/admin/doctor-verification')) {
        return json({ applications: [{}] });
      }
      return json({ requests: [{ resolution: 'SENT' }, { resolution: 'ACCEPTED' }, { resolution: 'SENT' }] });
    }));

    await expect(fetchAdminCounts()).resolves.toEqual({ open_reports: 2, pending_verifications: 1, new_requests: 2 });
  });

  it('gives null for a queue it cannot read, instead of a wrong zero', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('/api/moderation/reports')) {
        return json({}, 403);
      }
      if (url.startsWith('/api/admin/doctor-verification')) {
        throw new Error('offline');
      }
      return json({ requests: [] });
    }));

    await expect(fetchAdminCounts()).resolves.toEqual({ open_reports: null, pending_verifications: null, new_requests: 0 });
  });
});
