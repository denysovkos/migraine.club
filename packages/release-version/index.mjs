import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

async function updateJson(file, update) {
  const data = JSON.parse(await readFile(file, 'utf8'));
  update(data);
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
}

/** The semantic-release `prepare` step: what `npm version --no-git-tag-version` did. */
export async function prepare(_pluginConfig, { cwd, nextRelease: { version }, logger }) {
  logger.log('Write version %s to package.json and package-lock.json', version);
  await updateJson(path.join(cwd, 'package.json'), (pkg) => {
    pkg.version = version;
  });
  await updateJson(path.join(cwd, 'package-lock.json'), (lock) => {
    lock.version = version;
    lock.packages[''].version = version;
  });
}
