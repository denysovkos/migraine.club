import { describe, expect, it } from 'vitest';
import { jsonLdHtml } from './jsonLd';

describe('jsonLdHtml', () => {
  it('cannot close the script element it is inlined in', () => {
    const separator = String.fromCharCode(0x2028);
    const value = { name: '</script><script>alert(1)</script>', note: `a & b > c${separator}d` };
    const html = jsonLdHtml(value);

    for (const ch of ['<', '>', '&', separator]) {
      expect(html).not.toContain(ch);
    }

    expect(JSON.parse(html)).toEqual(value);
  });
});
