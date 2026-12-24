import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepare } from './index.mjs';

describe('release version plugin', () => {
  let cwd;

  beforeEach(async () => {
    cwd = await mkdtemp(path.join(tmpdir(), 'release-version-'));
  });

  afterEach(async () => {
    await rm(cwd, { recursive: true });
  });

  it('writes the new version to both files and leaves the rest alone', async () => {
    const pkg = { name: 'app', version: '1.0.0', private: true };
    const lock = {
      name: 'app',
      version: '1.0.0',
      lockfileVersion: 3,
      packages: { '': { name: 'app', version: '1.0.0' }, 'node_modules/dep': { version: '1.0.0' } },
    };
    await writeFile(path.join(cwd, 'package.json'), JSON.stringify(pkg));
    await writeFile(path.join(cwd, 'package-lock.json'), JSON.stringify(lock));

    await prepare({}, { cwd, nextRelease: { version: '1.1.0' }, logger: { log: vi.fn() } });

    const newPkg = await readFile(path.join(cwd, 'package.json'), 'utf8');
    const newLock = JSON.parse(await readFile(path.join(cwd, 'package-lock.json'), 'utf8'));

    expect(newPkg).toBe(`${JSON.stringify({ ...pkg, version: '1.1.0' }, null, 2)}\n`);
    expect(newLock.version).toBe('1.1.0');
    expect(newLock.packages[''].version).toBe('1.1.0');
    expect(newLock.packages['node_modules/dep'].version).toBe('1.0.0');
  });

  it('fails when package.json is missing', async () => {
    await expect(
      prepare({}, { cwd, nextRelease: { version: '1.1.0' }, logger: { log: vi.fn() } }),
    ).rejects.toThrow('package.json');
  });
});
