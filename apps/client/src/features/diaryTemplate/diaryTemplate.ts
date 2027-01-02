import { createHash } from 'node:crypto';

/** The strings of the DiaryTemplate namespace that are printed in the PDF. */
export type DiaryTemplateTexts = Record<`pdf_${string}`, string>;

/** The namespace's printed strings, in the order of the locale file. */
export function diaryTemplateTexts(namespace: Record<string, string>): DiaryTemplateTexts {
  return Object.fromEntries(Object.entries(namespace).filter(([key]) => key.startsWith('pdf_'))) as DiaryTemplateTexts;
}

/** Stored in the PDF's keywords, so a test can tell a file whose texts have changed since. */
export function textsFingerprint(texts: DiaryTemplateTexts): string {
  return `texts-${createHash('sha256').update(JSON.stringify(texts)).digest('hex').slice(0, 16)}`;
}
