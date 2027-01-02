import type { ReactNode } from 'react';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isValidElement } from 'react';

import { describe, expect, it } from 'vitest';

import { AllLocales } from '@/utils/AppConfig';

import { diaryTemplateTexts, textsFingerprint } from './diaryTemplate';
import { diaryTemplatePath } from './diaryTemplatePath';
import { DiaryTemplatePdf } from './DiaryTemplatePdf';

const client = path.resolve(__dirname, '../../..');
const namespace = (locale: string) =>
  JSON.parse(readFileSync(path.join(client, '../../packages/locales', `${locale}.json`), 'utf8')).DiaryTemplate as Record<string, string>;

function text(node: ReactNode): string[] {
  if (typeof node === 'string' || typeof node === 'number') {
    return [String(node)];
  }
  if (Array.isArray(node)) {
    return node.flatMap(text);
  }
  if (!isValidElement(node)) {
    return [];
  }
  const { type, props } = node as { type: unknown; props: { children?: ReactNode } };
  return typeof type === 'function' && !(type as { prototype?: { isReactComponent?: unknown } }).prototype?.isReactComponent
    ? text((type as (p: unknown) => ReactNode)(props))
    : text(props.children);
}

describe.each(AllLocales)('the printable diary in %s', (locale) => {
  const texts = diaryTemplateTexts(namespace(locale));
  const file = path.join(client, 'public', diaryTemplatePath(locale));

  it('has a PDF of two A4 pages, made from the current texts', () => {
    expect(existsSync(file)).toBe(true);

    const pdf = readFileSync(file, 'latin1');

    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(2);
    expect(pdf.match(/\/MediaBox \[0 0 595\.28\d* 841\.89\d*\]/g)).toHaveLength(2);
    // Out of date? Run `npm run diary-template -w @migraine/client`.
    expect(pdf).toContain(textsFingerprint(texts));
  });

  it('opens no link and runs no script', () => {
    expect(readFileSync(file, 'latin1')).not.toMatch(/\/URI|\/JavaScript|\/Launch/);
  });

  it('prints its headings, 31 days, 4 attacks and the disclaimer', () => {
    const printed = text(<DiaryTemplatePdf texts={texts} locale={locale} fingerprint="x" />);

    for (const key of ['pdf_month_title', 'pdf_free', 'pdf_headache', 'pdf_migraine', 'pdf_medicine', 'pdf_total_headache', 'pdf_total_migraine', 'pdf_total_medicine', 'pdf_attack_title', 'pdf_relief'] as const) {
      expect(printed).toContain(texts[key]);
    }

    expect(printed).toContain('31');
    expect(printed).not.toContain('32');
    expect(printed).toContain(`${texts.pdf_attack} 4`);
    expect(printed.filter(s => s === texts.pdf_disclaimer)).toHaveLength(2);
    expect(printed).toContain('migraine.club');
  });
});

it('has different texts in every language', () => {
  expect(new Set(AllLocales.map(l => textsFingerprint(diaryTemplateTexts(namespace(l))))).size).toBe(AllLocales.length);
});
