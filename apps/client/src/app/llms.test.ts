import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PUBLIC_PAGES } from '../../spa/shims/locale-state';

const text = readFileSync(path.resolve(import.meta.dirname, '../../public/llms.txt'), 'utf8');

describe('llms.txt', () => {
  it('promises no posting rhythm', () => {
    expect(text).not.toMatch(/weekly/i);
  });

  it('starts with the name and a summary, as the format asks', () => {
    expect(text).toMatch(/^# Migraine Club\n\n> .+\n/);
  });

  it('states the facts an answer needs', () => {
    expect(text).toContain('no paid tier');
    expect(text).toContain('never sold');
    expect(text).toContain('not a medical device');
  });

  it('links only pages and files that exist', () => {
    const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map(m => new URL(m[1]!));
    const files = ['/blog/feed.xml', '/sitemap.xml'];

    expect(links.length).toBeGreaterThan(8);

    for (const link of links) {
      expect(link.origin).toBe('https://www.migraine.club');
      expect([...PUBLIC_PAGES, ...files]).toContain(link.pathname);
    }

    expect(links.map(l => l.pathname)).toEqual(expect.arrayContaining(['/', '/product', '/tour', '/install', '/mcp', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/blog', '/privacy']));
  });
});
