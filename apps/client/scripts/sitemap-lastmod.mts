/**
 * Writes src/app/sitemap-lastmod.json: each sitemap page's lastmod, the
 * committer date of the last commit that changed the page's source file.
 * History is followed across renames, and a pure rename (R100, such as the
 * move into apps/client) does not count as a change.
 * The Docker build has no .git, so the dates are committed with the code.
 *
 *   npm run sitemap:lastmod -w @migraine/client
 *
 * Run it after changing a page and commit the JSON with the change. A page
 * missing from the JSON gets no lastmod in the sitemap (never the build time).
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SITEMAP_PAGES } from '../src/app/sitemapPages';

const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The date of the newest commit that changed file's content. */
function lastChanged(file: string): string {
  const log = execFileSync('git', ['log', '--follow', '--format=@%cI', '--name-status', '--', file], { cwd: client, encoding: 'utf8' });
  for (const commit of log.split('@').filter(Boolean)) {
    const [date, ...lines] = commit.trim().split('\n');
    const status = lines.find(l => l.trim())?.split('\t')[0] ?? '';
    if (status !== 'R100') {
      return date!.trim();
    }
  }
  return '';
}

const dates: Record<string, string> = {};
for (const { pathname, file } of SITEMAP_PAGES) {
  const date = lastChanged(file);
  if (date) {
    dates[pathname] = date;
  }
  console.log(pathname, date || '(no commit yet, lastmod omitted)');
}
writeFileSync(path.join(client, 'src/app/sitemap-lastmod.json'), `${JSON.stringify(dates, null, 2)}\n`);
