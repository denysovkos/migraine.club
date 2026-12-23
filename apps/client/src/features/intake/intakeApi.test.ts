import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchIntake, IntakeConsentError, skipIntake } from './intakeApi';

describe('skipIntake', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn() as typeof fetch;
  });

  it('throws when the server responds with a non-ok status', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 500,
    } as Response);

    await expect(skipIntake()).rejects.toThrow();
  });

  it('resolves when the server responds ok', async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
    } as Response);

    await expect(skipIntake()).resolves.toBeUndefined();
  });
});

describe('fetchIntake', () => {
  it.each([
    [403, { code: 'CONSENT_REQUIRED' }, true],
    [403, { code: 'OTHER' }, false],
    [500, {}, false],
  ])('status %s with %j is a missing consent: %s', async (status, body, isConsent) => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
    const error = await fetchIntake().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error instanceof IntakeConsentError).toBe(isConsent);
  });
});
