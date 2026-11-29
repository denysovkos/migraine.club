/**
 * Fails the build when the app grows past its budget (src/libs/offline/
 * bundleBudget.ts). Run last in npm run build, after compress, since it
 * measures the Brotli copies.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { initialFiles, overBudget } from '../src/libs/offline/bundleBudget';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const brotliKb = (url: string) => {
  const file = path.join(dist, url);
  return statSync(existsSync(`${file}.br`) ? `${file}.br` : file).size / 1024;
};
const sum = (urls: string[]) => Math.round(urls.reduce((n, u) => n + brotliKb(u), 0));

const initialKb = sum(initialFiles(readFileSync(path.join(dist, 'index.html'), 'utf8')));
const assets: string[] = JSON.parse(/const BUILD = (\{.*?\});/.exec(readFileSync(path.join(dist, 'sw.js'), 'utf8'))![1]!).assets;
const precacheKb = sum(assets);

console.log(`bundle: first load ${initialKb} KB, offline cache ${precacheKb} KB (Brotli)`);
const over = overBudget({ initialKb, precacheKb });
if (over.length > 0) {
  console.error(`Over the bundle budget:\n  ${over.join('\n  ')}`);
  process.exit(1);
}
