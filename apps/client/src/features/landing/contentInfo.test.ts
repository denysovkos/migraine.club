import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONTENT_AUTHOR, PAGE_DATES } from './contentInfo';

describe('byline of the guides', () => {
  it.each(Object.entries(PAGE_DATES))('%s was updated on or after the day it was published', (_, { published, updated }) => {
    expect(published).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(updated >= published).toBe(true);
  });

  it('credits the same author and reviewer as the blog', () => {
    const go = readFileSync(path.resolve(__dirname, '../../../../server/internal/service/blog/author.go'), 'utf8');
    const value = (name: string) => new RegExp(`${name}\\s*=\\s*"?([^"\\n]*)"?`).exec(go)![1];

    expect(value('AuthorName')).toBe(CONTENT_AUTHOR.name);
    expect(value('AuthorIsPerson')).toBe(String(CONTENT_AUTHOR.isPerson));
    expect(value('ReviewerName')).toBe(CONTENT_AUTHOR.reviewer);
  });
});
