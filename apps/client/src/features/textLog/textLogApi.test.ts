import { beforeEach, describe, expect, it, vi } from 'vitest';

const startMock = vi.fn();
const intakeMock = vi.fn();
vi.mock('@/features/quickAdd/quickAddApi', () => ({
  quickAddStartEpisodeNow: startMock,
  quickAddCreateIntake: intakeMock,
}));

const { fetchKnownMedications, saveParsedLog } = await import('./textLogApi');

const suma = { id: 'suma', label: 'Sumatriptan', isAcute: true };

beforeEach(() => {
  startMock.mockReset();
  intakeMock.mockReset();
  vi.stubGlobal('fetch', vi.fn());
});

describe('saveParsedLog', () => {
  it('starts the attack, then logs each dose', async () => {
    startMock.mockResolvedValue({ queued: false, episodeId: 1 });
    intakeMock.mockResolvedValue({ queued: false });
    const res = await saveParsedLog({
      attack: { attackType: 'migraine', intensity: 4, onsetAt: '2026-12-15T13:00:00.000Z', localDate: null },
      doses: [
        { medication: suma, customName: null, dose: '50', unit: 'mg', takenAt: '2026-12-15T14:30:00.000Z' },
        { medication: null, customName: 'Naproxen', dose: null, unit: null, takenAt: null },
      ],
    });

    expect(res).toEqual({ attack: 'saved', doses: 2, queued: false });
    expect(startMock).toHaveBeenCalledWith({ attackType: 'migraine', intensity: 4, onsetAt: '2026-12-15T13:00:00.000Z', localDate: undefined });
    expect(intakeMock.mock.calls[0]![0]).toEqual({ userMedicationId: 'suma', dose: '50', unit: 'mg', takenAt: '2026-12-15T14:30:00.000Z', recordAcuteDose: true });
    expect(intakeMock.mock.calls[1]![0]).toEqual({ customName: 'Naproxen', recordAcuteDose: true });
  });

  it('adds the dose to an attack already in progress, and reports offline queueing', async () => {
    startMock.mockRejectedValue(Object.assign(new Error('An attack is already in progress.'), { code: 'ONGOING_EXISTS' }));
    intakeMock.mockResolvedValue({ queued: true, outboxId: 'x' });
    const res = await saveParsedLog({ attack: { attackType: 'migraine', intensity: null, onsetAt: null, localDate: null }, doses: [{ medication: { ...suma, isAcute: false }, customName: null, dose: null, unit: null, takenAt: null }] });

    expect(res).toEqual({ attack: 'already_ongoing', doses: 1, queued: true });
    expect(intakeMock.mock.calls[0]![0].recordAcuteDose).toBe(false);
  });

  it('stops on any other failure', async () => {
    startMock.mockRejectedValue(new Error('boom'));

    await expect(saveParsedLog({ attack: { attackType: 'headache', intensity: 2, onsetAt: null, localDate: null }, doses: [] })).rejects.toThrow('boom');
    expect(intakeMock).not.toHaveBeenCalled();
  });
});

describe('fetchKnownMedications', () => {
  it('merges pinned, recent and all, once each, with acute flags', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({
      pinned: [{ id: 'a', label: 'Suma', isAcute: true }],
      recentlyUsed: [{ id: 'a', label: 'Suma', isAcute: true }, { id: 'b', label: 'Topi', isAcute: false }],
      all: [{ id: 'a', label: 'Suma' }, { id: 'c', label: 'Other' }],
    })));

    expect(await fetchKnownMedications()).toEqual([
      { id: 'a', label: 'Suma', isAcute: true },
      { id: 'b', label: 'Topi', isAcute: false },
      { id: 'c', label: 'Other', isAcute: undefined },
    ]);
  });
});
