import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { UMAMI_SRC, umamiBeforeSend } from './umami';

const sent = (url: string, referrer?: string) => umamiBeforeSend('event', { url, referrer, name: 'x' });

describe('umamiBeforeSend', () => {
  it.each([
    ['/de/dashboard/episodes/138', '/de/dashboard/episodes/:id'],
    ['/dashboard/clinician/0b9f4a52-6f0e-4b7e-9d52-0a1b2c3d4e5f', '/dashboard/clinician/:id'],
    ['/share/AbCdEfGhIjKlMnOpQrStUvWx12', '/share/:id'],
    ['/unsubscribe?token=secret', '/unsubscribe'],
    ['/?utm_source=reddit&email=a%40b.c#part', '/?utm_source=reddit'],
    ['/blog/7-things-a-headache-diary-tells-you', '/blog/7-things-a-headache-diary-tells-you'],
  ])('sends %s as %s', (from, to) => {
    expect(sent(window.location.origin + from).url).toBe(to);
    expect(sent(from, from).referrer).toBe(to);
  });

  it('names only the site a visitor came from', () => {
    expect(sent('/', 'https://search.example/find?q=migraine').referrer).toBe('https://search.example');
  });

  it('leaves the rest of the event alone', () => {
    expect(sent('/')).toMatchObject({ name: 'x' });
    expect(umamiBeforeSend('event', { name: 'x' })).toEqual({ name: 'x' });
  });
});

it('the served copy of the tracker supports what we rely on', () => {
  const script = readFileSync(path.join(process.cwd(), 'public', UMAMI_SRC), 'utf8');

  expect(script).toContain('MIT License');
  expect(script).toContain('before-send');
  expect(script).toContain('https://gateway.umami.is');
});
