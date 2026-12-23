import { afterEach, describe, expect, it } from 'vitest';

import { captureSignupSource, signupMetadata } from './signupSource';

afterEach(() => captureSignupSource(''));

describe('sign-up source', () => {
  it('keeps the UTM tags in lower case', () => {
    captureSignupSource('?utm_source=Reddit&utm_medium=post&utm_campaign=launch-2027&gclid=abc');

    expect(signupMetadata()).toEqual({ signup: { source: 'reddit', medium: 'post', campaign: 'launch-2027' } });
  });

  it('works with the source alone', () => {
    captureSignupSource('?utm_source=newsletter');

    expect(signupMetadata()).toEqual({ signup: { source: 'newsletter' } });
  });

  it.each([
    '',
    '?utm_medium=post',
    '?utm_source=',
    '?utm_source=jane@example.com',
    '?utm_source=<script>',
    `?utm_source=${'a'.repeat(65)}`,
  ])('keeps nothing for %s', (search) => {
    captureSignupSource(search);

    expect(signupMetadata()).toBeUndefined();
  });

  it('drops only the tag that is not a short label', () => {
    captureSignupSource('?utm_source=forum&utm_campaign=jane@example.com');

    expect(signupMetadata()).toEqual({ signup: { source: 'forum' } });
  });
});
