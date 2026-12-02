import en from '@migraine/locales/en.json';
import fr from '@migraine/locales/fr.json';
import uk from '@migraine/locales/uk.json';
import { describe, expect, it } from 'vitest';

// The marketing pages whose <title> and meta description come from these
// namespaces (Index is the home page, HelpAiConnector is /mcp).
const NAMESPACES = ['Index', 'ProductPage', 'CommunityPage', 'HelpAiConnector', 'InstallPage', 'BlogPage'] as const;
const LOCALES = { en, fr, uk } as unknown as Record<string, Record<string, unknown>>;

// Google truncates titles near 60 characters and descriptions near 155.
const MAX_TITLE = 60;
const MAX_DESCRIPTION = 155;

type Meta = { meta_title: string; meta_description: string; meta_og_alt: string };

const entries = Object.entries(LOCALES).flatMap(([locale, messages]) =>
  NAMESPACES.map(ns => ({ locale, ns, ...(messages[ns] as unknown as Meta) })),
);

describe('marketing page metadata', () => {
  it.each(entries)('$locale $ns title and description fit in search results', ({ meta_title, meta_description, meta_og_alt }) => {
    expect(meta_title.length).toBeGreaterThan(0);
    expect(meta_title.length).toBeLessThanOrEqual(MAX_TITLE);
    expect(meta_description.length).toBeGreaterThan(0);
    expect(meta_description.length).toBeLessThanOrEqual(MAX_DESCRIPTION);
    expect(meta_og_alt.length).toBeGreaterThan(0);
  });

  it('every title and description is unique across pages and locales', () => {
    const titles = entries.map(e => e.meta_title);
    const descriptions = entries.map(e => e.meta_description);

    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it('no user-facing string uses the retired Migrennity name', () => {
    for (const messages of Object.values(LOCALES)) {
      const values = JSON.stringify(messages).replace(/"[\w.]+":/g, '');

      expect(values).not.toMatch(/migrennity/i);
    }
  });
});
