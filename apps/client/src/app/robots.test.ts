import { describe, expect, it } from 'vitest';

import robots, { AI_SEARCH_CRAWLERS, AI_TRAINING_CRAWLERS } from './robots';

const rules = robots().rules as { userAgent: string | string[]; allow: string[]; disallow: string[] }[];

describe('robots.txt', () => {
  it('lets crawlers fetch the blog data pages ask for, but no other API', () => {
    for (const rule of rules) {
      expect(rule.allow).toEqual(['/', '/api/blog/']);
      expect(rule.disallow).toContain('/api/');
    }
  });

  it('keeps the app and personal pages out for every crawler, AI ones included', () => {
    for (const rule of rules) {
      expect(rule.disallow).toEqual(expect.arrayContaining(['/dashboard', '/de/dashboard', '/uk/onboarding', '/admin', '/monitoring', '/share/']));
    }
  });

  it('names the AI crawlers', () => {
    expect(rules.map(r => r.userAgent)).toEqual(['*', AI_SEARCH_CRAWLERS, AI_TRAINING_CRAWLERS]);
    expect(AI_SEARCH_CRAWLERS).toEqual(expect.arrayContaining(['OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot']));
    expect(AI_TRAINING_CRAWLERS).toEqual(expect.arrayContaining(['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot']));
  });
});
