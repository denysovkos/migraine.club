import { Buffer } from 'node:buffer';

/**
 * Packs square PNG images into one .ico file. Every browser that reads
 * favicon.ico accepts PNG entries, so no BMP conversion is needed.
 */
export function encodeIco(pngs: Uint8Array[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(pngs.length, 4);

  const entries: Buffer[] = [];
  let offset = 6 + 16 * pngs.length;
  for (const png of pngs) {
    const width = pngSize(png);
    const entry = Buffer.alloc(16);
    entry.writeUInt8(width >= 256 ? 0 : width, 0); // 0 means 256
    entry.writeUInt8(width >= 256 ? 0 : width, 1);
    entry.writeUInt8(0, 2); // no palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...pngs]);
}

/** The width from a PNG's IHDR chunk. */
export function pngSize(png: Uint8Array): number {
  const signature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
  if (!signature.every((b, i) => png[i] === b)) {
    throw new Error('not a PNG');
  }
  return Buffer.from(png).readUInt32BE(16);
}
