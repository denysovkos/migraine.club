import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';

import { encodeIco, pngSize } from './ico';

/** The smallest bytes pngSize reads: signature, IHDR length and type, width. */
function fakePng(width: number): Buffer {
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(png);
  png.writeUInt32BE(13, 8);
  png.write('IHDR', 12, 'ascii');
  png.writeUInt32BE(width, 16);
  return png;
}

describe('encodeIco', () => {
  it('writes a directory entry per image and appends the PNGs', () => {
    const pngs = [fakePng(16), fakePng(32)];
    const ico = encodeIco(pngs);

    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(2);
    expect(ico.readUInt8(6)).toBe(16);
    expect(ico.readUInt8(22)).toBe(32);
    expect(ico.readUInt32LE(6 + 12)).toBe(6 + 32);
    expect(ico.readUInt32LE(22 + 12)).toBe(6 + 32 + 24);
    expect(ico.subarray(6 + 32, 6 + 32 + 24).equals(pngs[0]!)).toBe(true);
  });

  it('stores 256 pixel images as 0, as the format requires', () => {
    expect(encodeIco([fakePng(256)]).readUInt8(6)).toBe(0);
  });
});

describe('pngSize', () => {
  it('rejects data that is not a PNG', () => {
    expect(() => pngSize(Buffer.from('not a png at all, really'))).toThrow('not a PNG');
  });
});
