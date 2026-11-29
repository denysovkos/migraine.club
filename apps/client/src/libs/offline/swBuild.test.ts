import { describe, expect, it } from 'vitest';

import { injectBuild, precacheManifest, SW_BUILD_MARKER, urgentLevel } from './swBuild';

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
