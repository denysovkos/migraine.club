/**
 * Submits the live site's changed pages to IndexNow (.github/workflows/indexnow.yml).
 * Runs on plain Node (type stripping), so it needs no install.
 *
 *   node scripts/indexnow.mts [--all]
 */
import process from 'node:process';

import { submitSitemap } from '../src/utils/indexNow.ts';

const sent = await submitSitemap('https://www.migraine.club', fetch, {
  now: new Date(),
  all: process.argv.includes('--all'),
});
console.log(`IndexNow: submitted ${sent} page(s)`);
