/**
 * Turns a short sentence ("migraine since 2 hours, pain 7/10, took
 * sumatriptan 50 mg") into what quick add would log. Deterministic and
 * local: no AI, nothing leaves the device until the user confirms. It
 * understands the eight app languages plus English, and leaves out what it
 * cannot read rather than guessing.
 */

export type KnownMedication = { id: string; label: string; isAcute?: boolean };

export type ParsedAttack = {
  attackType: 'migraine' | 'headache';
  intensity: number | null;
  /** When the pain began, if the text says it was earlier than now. */
  onsetAt: string | null;
  /** "Yesterday" without a time: a finished attack on that local day. */
  localDate: string | null;
};

export type ParsedDose = {
  medication: KnownMedication | null;
  /** A name after "took" that matches none of the user's medications. */
  customName: string | null;
  dose: string | null;
  unit: string | null;
  takenAt: string | null;
};

export type ParsedLog = { attack: ParsedAttack | null; doses: ParsedDose[] };

const words = (...w: string[]) => w;

// Stems and phrases, lower case. A stem matches the start of a word.
const MIGRAINE = words('migrain', 'migrän', 'attack', 'anfall', 'мігрен', 'напад', 'мигрен', 'migraña', 'migrana', 'ataque', 'crise', 'crisis', 'emicrania', 'attacco', 'migren', 'atak', 'napad', 'enxaqueca', 'aura');
const HEADACHE = words('headache', 'head ache', 'kopfschmerz', 'kopfweh', 'головний біль', 'голова болить', 'голова болит', 'головная боль', 'dolor de cabeza', 'mal de tête', 'mal de tete', 'céphalée', 'mal di testa', 'ból głowy', 'bol glowy', 'dor de cabeça', 'dor de cabeca');
const TOOK = words('took', 'taken', 'genommen', 'nahm', 'eingenommen', 'прийня', 'випи', 'выпи', 'приня', 'tomé', 'tome', 'tomado', 'tomei', 'pris', 'prise', 'preso', 'presa', 'wziąłem', 'wzięłam', 'wziął', 'wzięła', 'wzialem', 'wzielam', 'przyję', 'przyje');
const HOUR = words('hour', 'hours', 'hr', 'hrs', 'h', 'std', 'stunde', 'stunden', 'годин', 'година', 'годину', 'годины', 'час', 'часа', 'часов', 'hora', 'horas', 'heure', 'heures', 'ora', 'ore', 'godzin', 'godzina', 'godziny', 'godzinę');
const MINUTE = words('min', 'mins', 'minute', 'minutes', 'minuten', 'хв', 'хвилин', 'хвилину', 'хвилини', 'мин', 'минут', 'minuto', 'minutos', 'minuti', 'minut', 'minuty', 'minutę');
const ONE = words('an', 'a', 'one', 'eine', 'einer', 'годину', 'una', 'une', 'un', 'uma', 'jedną', 'jedna');
const HALF = words('half', 'halbe', 'halben', 'півгодини', 'пів', 'media', 'demi', 'mezz', 'pół', 'meia');
const YESTERDAY = words('yesterday', 'gestern', 'вчора', 'вчера', 'ayer', 'hier', 'ieri', 'wczoraj', 'ontem');
const PAIN = words('pain', 'intensity', 'level', 'schmerz', 'stärke', 'біль', 'боль', 'dolor', 'douleur', 'dolore', 'ból', 'bol', 'dor', 'intensität', 'інтенсивн', 'intensidad', 'intensité', 'intensità', 'intensywn', 'intensidade');
const LEVELS: Array<[number, string[]]> = [
  [5, words('worst', 'unbearable', 'excruciating', 'unerträglich', 'нестерпн', 'невыносим', 'insoportable', 'insupportable', 'insopportabile', 'nie do zniesienia', 'insuportável', 'very severe', 'sehr stark', 'дуже сильн', 'очень сильн', 'muy fuerte', 'très fort', 'molto forte', 'bardzo silny', 'muito forte')],
  [4, words('severe', 'bad', 'strong', 'stark', 'starke', 'starker', 'сильн', 'fuerte', 'intensa', 'fort', 'forte', 'silny', 'silna', 'mocny')],
  [3, words('moderate', 'medium', 'mittel', 'mittelstark', 'помірн', 'средн', 'moderado', 'moderada', 'modéré', 'moderato', 'umiarkowan', 'moderado')],
  [2, words('mild', 'light', 'slight', 'leicht', 'leichte', 'легк', 'слабк', 'leve', 'léger', 'légère', 'lieve', 'lekki', 'lekka')],
];
const UNITS = words('mg', 'g', 'mcg', 'µg', 'ug', 'ml', 'мг', 'мл', 'мкг', 'tablet', 'tablets', 'tab', 'tabs', 'pill', 'pills', 'tablette', 'tabletten', 'таблетк', 'таблетки', 'таблетку', 'comprimido', 'comprimidos', 'comprimé', 'comprimés', 'compressa', 'compresse', 'tabletka', 'tabletki', 'drops', 'puff', 'spray');

const normalize = (s: string) => s.toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();

/** Words of the text, kept with their positions so phrases can be matched. */
function tokens(s: string): string[] {
  return s.split(/[^\p{L}\p{N}.,:/]+/u).filter(Boolean);
}

function hasStem(text: string, toks: string[], list: string[]): boolean {
  return list.some(w => (w.includes(' ') ? text.includes(w) : toks.some(t => t.startsWith(w))));
}

const isUnit = (tok: string, list: string[]) => list.some(u => tok === u || (u.length >= 3 && tok.startsWith(u)));

function toNumber(tok: string | undefined): number | null {
  if (!tok) {
    return null;
  }
  const n = Number(tok.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const localYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

type TimeHint = { at: Date } | { yesterday: true };

/** A time in one clause: "2 hours ago", "half an hour", "at 14:30", "yesterday at 9". */
function findTime(clause: string, toks: string[], now: Date): TimeHint | null {
  const yesterday = toks.some(t => YESTERDAY.includes(t));
  const clock = clause.match(/(?:^|\D)(\d{1,2})[:h.](\d{2})(?!\d)/) ?? clause.match(/(?:^|\s)(\d{1,2})\s?(am|pm)\b/);
  if (clock) {
    let hours = Number(clock[1]);
    const minutes = clock[2] && /^\d+$/.test(clock[2]) ? Number(clock[2]) : 0;
    if (clock[2] === 'pm' && hours < 12) {
      hours += 12;
    }
    if (clock[2] === 'am' && hours === 12) {
      hours = 0;
    }
    if (hours < 24 && minutes < 60) {
      const at = new Date(now);
      at.setHours(hours, minutes, 0, 0);
      if (yesterday || at > now) {
        at.setDate(at.getDate() - 1);
      }
      return { at };
    }
  }
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    const next = toks[i + 1];
    let amount = toNumber(tok);
    let unit = next;
    // "2h", "30min"
    const glued = tok.match(/^(\d+(?:[.,]\d+)?)(\p{L}+)$/u);
    if (glued) {
      amount = toNumber(glued[1]);
      unit = glued[2];
    }
    if (amount == null && ONE.includes(tok)) {
      amount = 1;
    }
    if (HALF.some(h => tok.startsWith(h)) && (tok.includes('годин') || (next && HOUR.includes(next)) || toks[i + 2] === 'hour' || toks[i + 2] === 'stunde')) {
      return { at: new Date(now.getTime() - 30 * 60_000) };
    }
    if (amount == null || !unit) {
      continue;
    }
    if (isUnit(unit, HOUR) && amount > 0 && amount <= 168) {
      return { at: new Date(now.getTime() - amount * 3_600_000) };
    }
    if (isUnit(unit, MINUTE) && amount > 0 && amount <= 600) {
      return { at: new Date(now.getTime() - amount * 60_000) };
    }
  }
  return yesterday ? { yesterday: true } : null;
}

const toFive = (n: number) => Math.min(5, Math.max(1, n <= 5 ? Math.round(n) : Math.ceil(n / 2)));

function findIntensity(clause: string, toks: string[]): number | null {
  const ratio = clause.match(/(\d+(?:[.,]\d+)?)\s?\/\s?(10|5)\b/);
  if (ratio) {
    const n = toNumber(ratio[1])!;
    const of = Number(ratio[2]);
    if (n >= 0 && n <= of) {
      return of === 10 ? toFive(Math.max(1, n)) : toFive(Math.max(1, n));
    }
  }
  for (let i = 0; i < toks.length; i++) {
    if (!PAIN.some(p => toks[i]!.startsWith(p))) {
      continue;
    }
    for (const tok of toks.slice(i + 1, i + 4)) {
      const n = toNumber(tok);
      if (n != null && n >= 1 && n <= 10 && !tok.includes(':')) {
        return toFive(n);
      }
    }
  }
  for (const [level, list] of LEVELS) {
    if (hasStem(clause, toks, list)) {
      return level;
    }
  }
  return null;
}

/** The app's dose unit (DoseUnit) for a unit word. */
function unitValue(word: string): string {
  if (['mg', 'g', 'ml', 'mcg'].includes(word)) {
    return word;
  }
  if (word === 'µg' || word === 'ug' || word === 'мкг') {
    return 'mcg';
  }
  if (word === 'мг') {
    return 'mg';
  }
  if (word === 'мл') {
    return 'ml';
  }
  if (word === 'spray') {
    return 'spray(s)';
  }
  if (word === 'puff') {
    return 'puff(s)';
  }
  if (word === 'drops') {
    return 'drop(s)';
  }
  return 'tablet(s)';
}

function findDose(clause: string): { dose: string; unit: string } | null {
  const m = clause.match(/(\d+(?:[.,]\d+)?)\s?(\p{L}+)/gu);
  for (const part of m ?? []) {
    const parts = part.match(/(\d+(?:[.,]\d+)?)\s?(\p{L}+)/u)!;
    const unit = parts[2]!;
    const known = UNITS.find(u => unit === u || (u.length > 4 && unit.startsWith(u)));
    if (known) {
      return { dose: parts[1]!.replace(',', '.'), unit: unitValue(known) };
    }
  }
  return null;
}

const strip = (s: string) => normalize(s).replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();

/** The user's medication named in the clause, longest name first. */
function findMedication(clause: string, meds: KnownMedication[]): KnownMedication | null {
  const text = ` ${strip(clause)} `;
  const scored = meds
    .map((m) => {
      const name = strip(m.label);
      if (!name) {
        return null;
      }
      if (text.includes(` ${name} `)) {
        return { m, score: name.length + 100 };
      }
      const first = name.split(' ')[0]!;
      if (first.length >= 4 && text.split(' ').some(w => w.length >= 4 && (w.startsWith(first) || first.startsWith(w)))) {
        return { m, score: first.length };
      }
      return null;
    })
    .filter((x): x is { m: KnownMedication; score: number } => !!x)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.m ?? null;
}

const STOP = new Set([...ONE, ...HALF, ...YESTERDAY, ...HOUR, ...MINUTE, 'at', 'um', 'о', 'a', 'à', 'alle', 'o', 'às', 'the', 'my', 'meine', 'mein', 'some', 'ago', 'vor', 'тому', 'hace', 'fa', 'temu', 'há', 'and', 'und', 'і', 'й', 'и', 'y', 'et', 'e', 'i', 'of', 'von', 'de', 'du', 'des', 'di', 'del', 'do', 'da', 'z', 'ze', 'tablet', 'tablets', 'pill', 'pills']);

/** The word after "took" when it is no unit, number or filler: an unknown medication name. */
function customNameAfterTook(toks: string[]): string | null {
  const i = toks.findIndex(t => TOOK.some(w => t.startsWith(w)));
  if (i < 0) {
    return null;
  }
  for (const tok of toks.slice(i + 1, i + 6)) {
    const symptomWord = [...MIGRAINE, ...PAIN].some(w => tok.startsWith(w));
    if (STOP.has(tok) || symptomWord || toNumber(tok) != null || /\d/.test(tok) || UNITS.includes(tok) || tok.length < 3) {
      continue;
    }
    return tok.charAt(0).toUpperCase() + tok.slice(1);
  }
  return null;
}

/** Splits on punctuation and "and": each part is read on its own, so a time stays with its event. */
function clauses(text: string): string[] {
  return text
    .split(/[;!?\n]|,(?!\d)|\.(?!\d)|\s(?:and|und|та|[іиy]|et|[ei]|a potem|then|dann|потім|затем|luego|puis|poi|potem|depois)\s/u)
    .map(s => s.trim())
    .filter(Boolean);
}

export function parseLogText(input: string, meds: KnownMedication[], now: Date): ParsedLog {
  const text = normalize(input);
  let attack: ParsedAttack | null = null;
  const doses: ParsedDose[] = [];
  let attackTime: TimeHint | null = null;
  const allToks = tokens(text);

  for (const clause of clauses(text)) {
    const toks = tokens(clause);
    const time = findTime(clause, toks, now);
    const med = findMedication(clause, meds);
    const took = toks.some(t => TOOK.some(w => t.startsWith(w)));
    const custom = !med && took ? customNameAfterTook(toks) : null;
    const isAttack = hasStem(clause, toks, MIGRAINE) || hasStem(clause, toks, HEADACHE);

    if (med || custom) {
      const dose = findDose(clause);
      doses.push({
        medication: med,
        customName: med ? null : custom,
        dose: dose?.dose ?? null,
        unit: dose?.unit ?? null,
        takenAt: time && 'at' in time ? time.at.toISOString() : null,
      });
    }
    if (isAttack || (!med && !custom && attack && (findIntensity(clause, toks) != null))) {
      const intensity = findIntensity(clause, toks);
      if (!attack) {
        attack = {
          attackType: hasStem(text, allToks, MIGRAINE) || !hasStem(clause, toks, HEADACHE) ? 'migraine' : 'headache',
          intensity,
          onsetAt: null,
          localDate: null,
        };
      } else if (intensity != null && attack.intensity == null) {
        attack.intensity = intensity;
      }
      if (time && !attackTime && !(med || custom)) {
        attackTime = time;
      }
    }
  }

  if (attack) {
    attack.intensity ??= findIntensity(text, allToks);
    if (!attackTime && doses.length === 0) {
      attackTime = findTime(text, allToks, now);
    }
    if (attackTime && 'at' in attackTime) {
      attack.onsetAt = attackTime.at.toISOString();
    } else if (attackTime) {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      attack.localDate = localYmd(y);
    }
  }
  return { attack, doses };
}

export const isEmpty = (p: ParsedLog) => !p.attack && p.doses.length === 0;
