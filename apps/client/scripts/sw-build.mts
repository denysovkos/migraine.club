/**
 * Writes the build into the service worker: dist/sw.js gets the list of
 * files to cache when it installs and a version derived from the build's
 * content (src/libs/offline/swBuild.ts). A new deploy is then a new service
 * worker, which the app offers to load (ServiceWorkerRegister).
 *
 * Run after `vite build` and prerender, before compress (npm run build).
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { injectBuild, precacheManifest, urgentLevel } from '../src/libs/offline/swBuild';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      yield* files(full);
    } else {
      yield full;
    }
  }
}

const all = [...files(dist)]
  .map(full => path.relative(dist, full).split(path.sep).join('/'))
  .filter(name => name !== 'sw.js' && !name.endsWith('.br'))
  .map(name => ({ name, body: readFileSync(path.join(dist, name)) }));

const urgent = urgentLevel(readFileSync(path.resolve(dist, '../sw-urgent.json'), 'utf8'));
const build = precacheManifest(all, readFileSync(path.join(dist, 'index.html'), 'utf8'), urgent);
const swPath = path.join(dist, 'sw.js');
writeFileSync(swPath, injectBuild(readFileSync(swPath, 'utf8'), build));
console.log(`sw.js: build ${build.id}, urgent level ${build.urgent}, ${build.assets.length} files to precache`);
