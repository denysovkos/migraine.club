import { describe, expect, it } from 'vitest';

import { AllLocales } from '../../utils/AppConfig';
import { injectBuild, isOtherLocaleChunk, precacheManifest, SW_BUILD_MARKER, urgentLevel } from './swBuild';

describe('urgentLevel', () => {
  it('reads the level from sw-urgent.json and refuses anything but a whole number', () => {
    expect(urgentLevel('{ "level": 3 }')).toBe(3);
    expect(() => urgentLevel('{ "level": "high" }')).toThrow(/sw-urgent.json/);
    expect(() => urgentLevel('{ "level": -1 }')).toThrow(/sw-urgent.json/);
  });
});

describe('precacheManifest', () => {
  const files = [
    { name: 'assets/index-AbC123.js', body: 'main' },
    { name: 'assets/index-AbC123.js.br', body: 'br' },
    { name: 'assets/index-Zz9.css', body: 'css' },
    { name: 'assets/DiaryPage-q1.js', body: 'lazy' },
    { name: 'assets/inter-latin-400.woff2', body: 'font' },
    { name: 'assets/react-pdf.browser-Cqby.js', body: 'pdf' },
    { name: 'assets/logo-x1.png', body: 'png' },
    { name: 'favicon.ico', body: 'ico' },
  ];

  it('lists the hashed scripts, styles and fonts of the build, not compressed copies or the PDF renderer', () => {
    const { assets } = precacheManifest(files, '<html>shell</html>');

    expect(assets).toEqual([
      '/assets/DiaryPage-q1.js',
      '/assets/index-AbC123.js',
      '/assets/index-Zz9.css',
      '/assets/inter-latin-400.woff2',
    ]);
  });

  it('derives the version from the content, so it changes with any file and only then', () => {
    const a = precacheManifest(files, '<html>shell</html>');
    const same = precacheManifest([...files].reverse(), '<html>shell</html>');
    const otherShell = precacheManifest(files, '<html>shell v2</html>');
    const otherChunk = precacheManifest(files.map(f => f.name === 'assets/DiaryPage-q1.js' ? { ...f, body: 'lazy v2' } : f), '<html>shell</html>');

    expect(a.id).toMatch(/^[0-9a-f]{12}$/);
    expect(same.id).toBe(a.id);
    expect(otherShell.id).not.toBe(a.id);
    expect(otherChunk.id).not.toBe(a.id);
  });
});

describe('isOtherLocaleChunk', () => {
  it('matches the messages and Clerk chunks of every language but English', () => {
    for (const locale of AllLocales.filter(l => l !== 'en')) {
      expect(isOtherLocaleChunk(`assets/${locale}-lQJXjTYM.js`)).toBe(true);
    }

    expect(isOtherLocaleChunk('assets/de-DE-CByjkKi5.js')).toBe(true);
    expect(isOtherLocaleChunk('assets/pt-BR-Da1JJz_a.js')).toBe(true);
    expect(isOtherLocaleChunk('assets/fr-CWEABl-2.js')).toBe(true);
  });

  it('keeps English and chunks that only start like a language code', () => {
    expect(isOtherLocaleChunk('assets/en-BTYC9orr.js')).toBe(false);
    expect(isOtherLocaleChunk('assets/en-US-BxppuEc2.js')).toBe(false);
    expect(isOtherLocaleChunk('assets/DiaryPage-q1234567.js')).toBe(false);
    expect(isOtherLocaleChunk('assets/de-tail-view-AbCdEfGh.js')).toBe(false);
    expect(isOtherLocaleChunk('assets/uk-CiNoiTF9.js.br')).toBe(false);
  });

  it('leaves other languages out of the install cache', () => {
    const { assets } = precacheManifest(
      [{ name: 'assets/en-BTYC9orr.js', body: 'en' }, { name: 'assets/pl-m3H0H5bj.js', body: 'pl' }],
      '<html>shell</html>',
    );

    expect(assets).toEqual(['/assets/en-BTYC9orr.js']);
  });
});

describe('injectBuild', () => {
  it('replaces the placeholder build in the service worker source', () => {
    const source = `const A = 1;\nconst BUILD = ${SW_BUILD_MARKER} { id: 'dev', assets: [] };\nconst B = 2;`;

    const out = injectBuild(source, { id: 'abc123def456', assets: ['/assets/a.js'], urgent: 2 });

    expect(out).toBe('const A = 1;\nconst BUILD = {"id":"abc123def456","assets":["/assets/a.js"],"urgent":2};\nconst B = 2;');
  });

  it('fails the build when the placeholder is missing', () => {
    expect(() => injectBuild('const BUILD = {};', { id: 'x', assets: [], urgent: 0 })).toThrow(/placeholder/);
  });
});
