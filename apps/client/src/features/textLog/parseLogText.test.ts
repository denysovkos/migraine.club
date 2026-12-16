import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isEmpty, parseLogText } from './parseLogText';

// A Tuesday afternoon, local time.
const NOW = new Date(2026, 11, 15, 15, 0, 0);
const MEDS = [
  { id: 'suma', label: 'Sumatriptan', isAcute: true },
  { id: 'ibu', label: 'Ibuprofen 400', isAcute: true },
  { id: 'top', label: 'Topiramate', isAcute: false },
];
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const parse = (text: string) => parseLogText(text, MEDS, NOW);

describe('parseLogText', () => {
  it('reads an attack with time, pain and a dose (English)', () => {
    const p = parse('Migraine since 2 hours, pain 7/10, took sumatriptan 50 mg 30 minutes ago');

    expect(p.attack).toEqual({ attackType: 'migraine', intensity: 4, onsetAt: ago(120), localDate: null });
    expect(p.doses).toEqual([{ medication: MEDS[0], customName: null, dose: '50', unit: 'mg', takenAt: ago(30) }]);
  });

  it('reads German, Ukrainian, Spanish and Polish', () => {
    expect(parse('Migräne seit 3 Stunden, stark').attack).toMatchObject({ intensity: 4, onsetAt: ago(180) });
    expect(parse('Ibuprofen genommen vor 1 Stunde').doses[0]).toMatchObject({ medication: MEDS[1], takenAt: ago(60) });

    const uk = parse('Мігрень 2 години тому, біль 8. Прийняла суматриптан');

    expect(uk.attack).toMatchObject({ attackType: 'migraine', intensity: 4, onsetAt: ago(120) });
    expect(uk.doses[0]).toMatchObject({ medication: null, customName: 'Суматриптан' });

    expect(parse('dolor de cabeza leve hace 45 minutos').attack).toEqual({ attackType: 'headache', intensity: 2, onsetAt: ago(45), localDate: null });
    expect(parse('atak migreny, ból 5/5').attack).toMatchObject({ attackType: 'migraine', intensity: 5 });
  });

  it('reads clock times, today or yesterday', () => {
    const at = parse('migraine at 13:30').attack!;

    expect(new Date(at.onsetAt!).getHours()).toBe(13);
    expect(new Date(at.onsetAt!).getDate()).toBe(15);

    // A time later than now means yesterday.
    expect(new Date(parse('migraine at 22:00').attack!.onsetAt!).getDate()).toBe(14);
    expect(new Date(parse('migraine yesterday at 9am').attack!.onsetAt!).getDate()).toBe(14);
    expect(parse('had a migraine yesterday').attack).toEqual({ attackType: 'migraine', intensity: null, onsetAt: null, localDate: '2026-12-14' });
  });

  it('logs a dose alone, with a matching or a new medication name', () => {
    const p = parse('took ibuprofen');

    expect(p.attack).toBeNull();
    expect(p.doses).toEqual([{ medication: MEDS[1], customName: null, dose: null, unit: null, takenAt: null }]);
    expect(parse('took 2 tablets of naproxen').doses[0]).toMatchObject({ customName: 'Naproxen', dose: '2', unit: 'tablet(s)' });
    expect(parse('took 1 paracetamol').doses[0]!.customName).toBe('Paracetamol');
    expect(parse('took sumatriptan 6 mg').doses[0]).toMatchObject({ dose: '6', unit: 'mg' });
    expect(parse('took sumatriptan nasal 1 spray').doses[0]).toMatchObject({ dose: '1', unit: 'spray(s)' });
  });

  it('maps pain words and scales to 1–5', () => {
    expect(parse('migraine, worst ever').attack!.intensity).toBe(5);
    expect(parse('migraine moderate').attack!.intensity).toBe(3);
    expect(parse('migraine pain 3').attack!.intensity).toBe(3);
    expect(parse('migraine 10/10').attack!.intensity).toBe(5);
    expect(parse('migraine 1/10').attack!.intensity).toBe(1);
    expect(parse('migraine').attack!.intensity).toBeNull();
  });

  it('keeps a medication name from being read as a medication twice, and ignores nonsense', () => {
    expect(parse('migraine, took sumatriptan').doses).toHaveLength(1);
    expect(isEmpty(parse('feeling fine today'))).toBe(true);
    expect(isEmpty(parse(''))).toBe(true);
    // "had a migraine" is an attack, not a medication called "Migraine".
    expect(parse('had a migraine 1 hour ago').doses).toEqual([]);
  });
});

describe('the example sentence of every language', () => {
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'uk']) {
    it(`parses the ${lang} placeholder`, () => {
      const messages = JSON.parse(readFileSync(new URL(`../../../../../packages/locales/${lang}.json`, import.meta.url), 'utf8'));
      const example = (messages.TextLog.placeholder as string).replace(/^[^:]*:\s*/, '');
      const p = parse(example);

      expect(p.attack).toEqual({ attackType: 'migraine', intensity: 4, onsetAt: ago(120), localDate: null });
      expect(p.doses).toHaveLength(1);
      expect(p.doses[0]).toMatchObject({ dose: '50', unit: 'mg' });
    });
  }
});
