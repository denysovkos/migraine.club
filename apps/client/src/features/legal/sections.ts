import type { LegalDoc, LegalSection } from './LegalDocument';

/** Ordered list helper: `items('li', 3)` is ['li1', 'li2', 'li3']. */
export function items(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`);
}

/** The Privacy Policy, in order. Strings: `privacy_${id}_${suffix}` in the Legal namespace. */
export const PRIVACY_SECTIONS: LegalSection[] = [
  { id: 'summary', blocks: [{ p: 'p1' }, { p: 'p2' }, { p: 'p3' }, { p: 'p4' }] },
  { id: 'controller', blocks: [{ p: 'p1' }, { operator: true }, { p: 'p2' }] },
  { id: 'data', blocks: [{ p: 'p1' }, { ul: items('li', 9) }, { p: 'p2' }] },
  { id: 'legal', blocks: [{ ul: items('li', 6) }, { p: 'p1' }] },
  { id: 'use', blocks: [{ ul: items('li', 4) }] },
  { id: 'processors', blocks: [{ p: 'p1' }, { ul: items('li', 11) }, { p: 'p2' }, { p: 'p3' }] },
  { id: 'transfers', blocks: [{ p: 'p1' }] },
  { id: 'ai', blocks: [{ p: 'p1' }, { p: 'p2' }, { p: 'p3' }] },
  { id: 'community', blocks: [{ ul: items('li', 5) }] },
  { id: 'cookies', blocks: [{ ul: items('li', 2) }, { p: 'p1' }, { cookieSettings: 'button' }] },
  { id: 'security', blocks: [{ p: 'p1' }, { ul: items('li', 8) }, { p: 'p2' }] },
  { id: 'retention', blocks: [{ ul: items('li', 5) }] },
  { id: 'rights', blocks: [{ p: 'p1' }, { ul: items('li', 8) }, { p: 'p2' }] },
  { id: 'breach', blocks: [{ p: 'p1' }] },
  { id: 'children', blocks: [{ p: 'p1' }] },
  { id: 'changes', blocks: [{ p: 'p1' }] },
  { id: 'contact', blocks: [{ p: 'p1' }] },
];

/** The Terms of Use, in order. Strings: `terms_${id}_${suffix}` in the Legal namespace. */
export const TERMS_SECTIONS: LegalSection[] = [
  { id: 'about', blocks: [{ p: 'p1' }, { p: 'p2' }, { p: 'p3' }, { operator: true }, { p: 'p4' }] },
  { id: 'medical', highlight: true, blocks: [{ p: 'p1' }, { ul: items('li', 4) }, { p: 'p2' }] },
  { id: 'risk', highlight: true, blocks: [{ p: 'p1' }, { p: 'p2' }] },
  { id: 'availability', blocks: [{ p: 'p1' }, { p: 'p2' }] },
  { id: 'eligibility', blocks: [{ p: 'p1' }] },
  { id: 'accounts', blocks: [{ ul: items('li', 3) }] },
  { id: 'use', blocks: [{ p: 'p1' }, { ul: items('li', 7) }, { p: 'p2' }] },
  { id: 'community', blocks: [{ ul: items('li', 5) }, { p: 'p1' }, { p: 'p2' }] },
  { id: 'doctors', blocks: [{ p: 'p1' }] },
  { id: 'content', blocks: [{ p: 'p1' }] },
  { id: 'third', blocks: [{ p: 'p1' }, { p: 'p2' }] },
  { id: 'liability', blocks: [{ p: 'p1' }, { ul: items('li', 4) }, { p: 'p2' }] },
  { id: 'termination', blocks: [{ p: 'p1' }] },
  { id: 'changes', blocks: [{ p: 'p1' }] },
  { id: 'law', blocks: [{ p: 'p1' }, { p: 'p2' }, { p: 'p3' }] },
  { id: 'contact', blocks: [{ p: 'p1' }] },
];

/** The Impressum (legal notice). Strings: `impressum_${id}_${suffix}` in the Legal namespace. */
export const IMPRESSUM_SECTIONS: LegalSection[] = [
  { id: 'operator', blocks: [{ p: 'p1' }, { operator: true }] },
  { id: 'content', blocks: [{ p: 'p1' }] },
  { id: 'contact', blocks: [{ p: 'p1' }, { p: 'p2' }] },
];

/** Every Legal key a document reads, for checking the locale files. */
export function legalKeys(doc: LegalDoc, sections: LegalSection[]): string[] {
  const keys = [`${doc}_title`, `${doc}_last_updated`, `${doc}_meta_title`, `${doc}_meta_description`, `${doc}_meta_og_alt`, 'last_updated', 'translation_notice', 'toc_title'];
  for (const s of sections) {
    const k = (suffix: string) => `${doc}_${s.id}_${suffix}`;
    keys.push(k('title'));
    for (const b of s.blocks) {
      if ('p' in b) {
        keys.push(k(b.p));
      } else if ('ul' in b) {
        keys.push(...b.ul.map(k));
      } else if ('cookieSettings' in b) {
        keys.push(k(b.cookieSettings));
      }
    }
  }
  return keys;
}
