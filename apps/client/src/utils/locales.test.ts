import type { MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';

import { describe, expect, it } from 'vitest';

import { AllLocales } from '@/utils/AppConfig';

type Messages = { [key: string]: string | Messages };

function flatten(obj: Messages, prefix = '', out: Record<string, string> = {}) {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      out[path] = value;
    } else {
      flatten(value, path, out);
    }
  }
  return out;
}

function collectArguments(elements: MessageFormatElement[], names: Set<string>) {
  for (const el of elements) {
    if (el.type === TYPE.literal || el.type === TYPE.pound) {
      continue;
    }
    if (el.type === TYPE.tag) {
      names.add(`<${el.value}>`);
      collectArguments(el.children, names);
      continue;
    }
    names.add(el.value);
    if (el.type === TYPE.plural || el.type === TYPE.select) {
      for (const option of Object.values(el.options)) {
        collectArguments(option.value, names);
      }
    }
  }
  return names;
}

/** The ICU arguments and rich-text tags a message uses, e.g. "{count, plural, one {# day} other {# days}}" uses count. */
function argumentNames(message: string) {
  return [...collectArguments(parse(message), new Set())].sort().join();
}

/** Words that would need translating: brand names and placeholders don't count. */
function translatableWords(message: string) {
  return message
    .replace(/Migraine Club/g, '')
    .replace(/\{[^}]*\}/g, '')
    .match(/\p{L}{3,}/gu) ?? [];
}

// Values that are legitimately the same in English and the translation.
const SAME_AS_ENGLISH = new Set([
  'HelpInstallNotifications.tabs.desktop.subtitle', // browser names
  'Questionnaires.msq_get_official_link_label', // organisation name
  'DoctorVerification.clinic_email_placeholder', // an email address
  'ProductPage.hit6_full', // questionnaire names, published in English
  'ProductPage.midas_full',
  'ProductPage.msq_full',
]);

const localesDir = path.resolve(__dirname, '../../../../packages/locales');
const read = (name: string) => flatten(JSON.parse(readFileSync(path.join(localesDir, `${name}.json`), 'utf8')) as Messages);

const english = read('en');
const translations = Object.fromEntries(
  readdirSync(localesDir)
    .filter(f => f.endsWith('.json') && f !== 'package.json' && f !== 'en.json')
    .map(f => [f.slice(0, -'.json'.length), read(f.slice(0, -'.json'.length))]),
);

it('covers every app locale', () => {
  expect(Object.keys(translations).sort()).toEqual(AllLocales.filter(l => l !== 'en').sort());
});

describe.each(Object.entries(translations))('%s.json', (_locale, messages) => {
  it('has exactly the English keys, in the same order', () => {
    expect(Object.keys(messages)).toEqual(Object.keys(english));
  });

  it('uses the same ICU arguments and tags as English', () => {
    const mismatched = Object.keys(english).filter(
      key => key in messages && argumentNames(messages[key]!) !== argumentNames(english[key]!),
    );

    expect(mismatched).toEqual([]);
  });

  it('has no sentence left in English', () => {
    const untranslated = Object.keys(english).filter(
      key => !SAME_AS_ENGLISH.has(key)
        && messages[key] === english[key]
        && translatableWords(english[key]!).length >= 3,
    );

    expect(untranslated).toEqual([]);
  });
});
