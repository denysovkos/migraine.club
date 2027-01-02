/**
 * Generates the printable migraine diary, public/downloads/migraine-diary-
 * <locale>.pdf, from the DiaryTemplate strings in packages/locales.
 *
 *   npm run diary-template -w @migraine/client
 *
 * Run it after changing a pdf_ string or the layout and commit the PDFs
 * (src/features/diaryTemplate/diaryTemplate.test.tsx fails until then).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Font, renderToFile } from '@react-pdf/renderer';
import { createElement } from 'react';

import { diaryTemplateTexts, textsFingerprint } from '../src/features/diaryTemplate/diaryTemplate';
import { diaryTemplatePath } from '../src/features/diaryTemplate/diaryTemplatePath';
import { DiaryTemplatePdf } from '../src/features/diaryTemplate/DiaryTemplatePdf';
import { AllLocales } from '../src/utils/AppConfig';

const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = (name: string) => path.join(client, 'src/assets/fonts', name);

Font.register({ family: 'Inter', fonts: [{ src: font('Inter-Regular.ttf') }, { src: font('Inter-Bold.ttf'), fontWeight: 'bold' }] });

mkdirSync(path.join(client, 'public/downloads'), { recursive: true });
for (const locale of AllLocales) {
  const messages = JSON.parse(readFileSync(path.join(client, '../../packages/locales', `${locale}.json`), 'utf8'));
  const texts = diaryTemplateTexts(messages.DiaryTemplate);
  const file = path.join(client, 'public', diaryTemplatePath(locale));
  await renderToFile(createElement(DiaryTemplatePdf, { texts, locale, fingerprint: textsFingerprint(texts) }) as never, file);
  console.log(path.relative(client, file));
}
