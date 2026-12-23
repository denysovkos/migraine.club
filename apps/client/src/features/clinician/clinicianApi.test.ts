import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaimError, claimSharedPatient, clinicianPatientUrl, fetchClinicianPatients, fetchIsClinician, removeClinicianPatient } from './clinicianApi';

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('clinicianApi', () => {
  it('reports a verified doctor', async () => {
    respond(200, { verified: true });

    await expect(fetchIsClinician()).resolves.toBe(true);
  });

  it('treats signed out, unverified and failing as not a clinician', async () => {
    respond(401, { error: 'Unauthorized' });

    await expect(fetchIsClinician()).resolves.toBe(false);

    respond(200, { verified: false });

    await expect(fetchIsClinician()).resolves.toBe(false);

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('offline');
    }));

    await expect(fetchIsClinician()).resolves.toBe(false);
  });

  it('claims a link by its token', async () => {
    const fetchMock = respond(200, { id: 'link-1' });

    await expect(claimSharedPatient('tok/en')).resolves.toBe('link-1');
    expect(fetchMock).toHaveBeenCalledWith('/api/share/tok%2Fen/claim', { method: 'POST' });

    await claimSharedPatient('tok', '123456').catch(() => {});

    expect(fetchMock).toHaveBeenLastCalledWith('/api/share/tok/claim', { method: 'POST', headers: { 'X-Share-Pin': '123456' } });
  });

  it.each(['ALREADY_CLAIMED', 'OWN_LINK', 'REVOKED', 'EXPIRED', 'CONSENT_WITHDRAWN', 'NOT_VERIFIED_CLINICIAN'])(
    'passes on the %s refusal',
    async (code) => {
      respond(409, { code });

      await expect(claimSharedPatient('t')).rejects.toEqual(new ClaimError(code as never));
    },
  );

  it('reports any other claim failure as FAILED', async () => {
    respond(500, { code: 'SERVER_ERROR' });

    await expect(claimSharedPatient('t')).rejects.toMatchObject({ code: 'FAILED' });
  });

  it('lists and removes patients', async () => {
    const rows = [{ id: 'a', status: 'active' }];
    respond(200, rows);

    await expect(fetchClinicianPatients()).resolves.toEqual(rows);

    const fetchMock = respond(200, { success: true });
    await removeClinicianPatient('a b');

    expect(fetchMock).toHaveBeenCalledWith('/api/clinician/patients/a%20b', { method: 'DELETE' });

    respond(404, {});

    await expect(removeClinicianPatient('x')).rejects.toThrow('404');

    respond(500, {});

    await expect(fetchClinicianPatients()).rejects.toThrow('500');
    expect(clinicianPatientUrl('id-1')).toBe('/api/clinician/patients/id-1');
  });
});
