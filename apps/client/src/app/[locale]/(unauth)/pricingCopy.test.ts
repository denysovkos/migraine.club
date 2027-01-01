import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { AllLocales } from '@/utils/AppConfig';

// Migraine Club is free, all of it. No text may hint at a paid tier, a trial
// or a later price, in any language.
const LOCALES_DIR = path.join(__dirname, '../../../../../../packages/locales');
const HINTS = /migraine club plus|premium|upgrade (?!to migraine)|paywall|credit card|free trial|paid later|grandfather|free forever|kreditkarte|carte bancaire|carta di credito|cartão de crédito|преміум/i;
// What other trackers do is fair to name in the comparison table.
const ABOUT_OTHERS = new Set(['ProductPage.compare_row5_col1']);

function strings(node: unknown, at = ''): [string, string][] {
  return typeof node === 'string'
    ? [[at, node]]
    : Object.entries(node as object).flatMap(([k, v]) => strings(v, at ? `${at}.${k}` : k));
}

describe.each(AllLocales)('pricing copy in %s', (locale) => {
  const messages = JSON.parse(readFileSync(path.join(LOCALES_DIR, `${locale}.json`), 'utf8'));

  it('never hints at a cost', () => {
    const hits = strings(messages).filter(([key, text]) => !ABOUT_OTHERS.has(key) && HINTS.test(text));

    expect(hits).toEqual([]);
  });

  it('answers "Is it free?" with the same clear sentence everywhere', () => {
    const line: string = messages.Marketing.free_line;

    for (const answer of [messages.HomePage.faq_4_a, messages.ProductPage.faq_q2_answer, messages.Settings.help_faq.faq.q2.answer]) {
      expect(answer.startsWith(line)).toBe(true);
    }
  });

  it('calls the connector the same thing in the menu, the footer and on its page', () => {
    expect(messages.Navbar.mcp).toBe(messages.Footer.ai_connector);
    expect(messages.HelpAiConnector.eyebrow).toBe(messages.Footer.ai_connector);
    expect(messages.HelpAiConnector.mcp_explained).toContain('Model Context Protocol');
  });
});
