import de from '@migraine/locales/de.json';
import en from '@migraine/locales/en.json';
import es from '@migraine/locales/es.json';
import fr from '@migraine/locales/fr.json';
import it_ from '@migraine/locales/it.json';
import pl from '@migraine/locales/pl.json';
import pt from '@migraine/locales/pt.json';
import uk from '@migraine/locales/uk.json';
import { describe, expect, it } from 'vitest';

// The marketing pages whose <title> and meta description come from these
// namespaces (Index is the home page, HelpAiConnector is /mcp).
const NAMESPACES = ['Index', 'ProductPage', 'HelpAiConnector', 'InstallPage', 'BlogPage', 'FreeTracker', 'AppointmentChecklist', 'DiaryTemplate'] as const;
// Pages that share another page's social image, so without a meta_og_alt.
const NO_IMAGE = ['Tour', 'HelpInstallNotifications', 'Testers'] as const;
const LOCALES = { de, en, es, fr, it: it_, pl, pt, uk } as unknown as Record<string, Record<string, unknown>>;

// Google truncates titles near 60 characters and descriptions near 155.
const MAX_TITLE = 60;
const MAX_DESCRIPTION = 155;

type Meta = { meta_title: string; meta_description: string; meta_og_alt?: string };

const entries = Object.entries(LOCALES).flatMap(([locale, messages]) =>
  [...NAMESPACES, ...NO_IMAGE].map(ns => ({ locale, ns, ...(messages[ns] as unknown as Meta) })),
);

describe('marketing page metadata', () => {
  it.each(entries)('$locale $ns title and description fit in search results', ({ meta_title, meta_description }) => {
    expect(meta_title.length).toBeGreaterThan(0);
    expect(meta_title.length).toBeLessThanOrEqual(MAX_TITLE);
    expect(meta_description.length).toBeGreaterThan(0);
    expect(meta_description.length).toBeLessThanOrEqual(MAX_DESCRIPTION);
  });

  it.each(entries.filter(e => (NAMESPACES as readonly string[]).includes(e.ns)))('$locale $ns describes its social image', ({ meta_og_alt }) => {
    expect(meta_og_alt?.length).toBeGreaterThan(0);
  });

  it.each(Object.entries(LOCALES))('%s promises no posting rhythm on the blog', (_, messages) => {
    const { meta_title, meta_description, meta_og_alt, subtitle } = messages.BlogPage as Record<string, string>;

    expect([meta_title, meta_description, meta_og_alt, subtitle].join(' ')).not.toMatch(/\bweek|Woche|wöchent|semana|semaine|hebdo|settiman|tydzień|tygod|тиж/i);
  });

  it('every title and description is unique across pages and locales', () => {
    const titles = entries.map(e => e.meta_title);
    const descriptions = entries.map(e => e.meta_description);

    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  // One pattern for every public page in every language: "Topic | Migraine Club".
  const ALL = { de, en, es, fr, it: it_, pl, pt, uk } as unknown as Record<string, Record<string, Record<string, string>>>;
  const titles = Object.entries(ALL).flatMap(([locale, m]) => [
    ...['Index', 'ProductPage', 'Tour', 'InstallPage', 'HelpAiConnector', 'HelpInstallNotifications', 'BlogPage', 'FreeTracker', 'AppointmentChecklist', 'DiaryTemplate', 'Testers', 'FirstEntry', 'NotFound'].map(ns => ({ locale, page: ns, title: m[ns]!.meta_title! })),
    ...['terms', 'privacy', 'impressum'].map(doc => ({ locale, page: doc, title: m.Legal![`${doc}_meta_title`]! })),
  ]);

  it.each(titles)('$locale $page title ends in the site name', ({ title }) => {
    expect(title).toMatch(/^[^|]{5,} \| Migraine Club$/);
  });

  it('the blog index heading says what the blog is about', () => {
    for (const m of Object.values(ALL)) {
      expect(m.BlogPage!.title!.length).toBeGreaterThan(30);
      expect(m.BlogPage!.title).not.toContain('|');
    }
  });

  it('no user-facing string uses the retired Migrennity name', () => {
    for (const messages of Object.values(LOCALES)) {
      const values = JSON.stringify(messages).replace(/"[\w.]+":/g, '');

      expect(values).not.toMatch(/migrennity/i);
    }
  });
});
