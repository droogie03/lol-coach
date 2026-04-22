#!/usr/bin/env node
/**
 * Generates placeholder PNG icons for Tauri packaging.
 * Run: node scripts/generate-icons.mjs
 * For production, replace with your real icon via: pnpm --filter @lol-coach/desktop tauri icon <source.png>
 */
import { writeFileSync, mkdirSync } from 'fs';
import { deflateSync } from 'zlib';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = join(__dirname, '../apps/desktop/src-tauri/icons');

mkdirSync(ICONS_DIR, { recursive: true });

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = (crcTable[(c ^ buf[i]) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u32be(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([t, data]);
  return Buffer.concat([u32be(data.length), t, data, u32be(crc32(crcData))]);
}

function makePng(size, r, g, b) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.concat([u32be(size), u32be(size), Buffer.from([8, 2, 0, 0, 0])]);
  const rowSize = 1 + size * 3;
  const raw = Buffer.alloc(size * rowSize);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      raw[y * rowSize + 1 + x * 3] = r;
      raw[y * rowSize + 1 + x * 3 + 1] = g;
      raw[y * rowSize + 1 + x * 3 + 2] = b;
    }
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Purple accent #a78bfa
const png32 = makePng(32, 0xa7, 0x8b, 0xfa);
const png128 = makePng(128, 0xa7, 0x8b, 0xfa);
const png256 = makePng(256, 0xa7, 0x8b, 0xfa);

writeFileSync(join(ICONS_DIR, '32x32.png'), png32);
writeFileSync(join(ICONS_DIR, '128x128.png'), png128);
writeFileSync(join(ICONS_DIR, '128x128@2x.png'), png256);
writeFileSync(join(ICONS_DIR, 'icon.icns'), png32);
writeFileSync(join(ICONS_DIR, 'icon.ico'), png32);

console.log('Icons generated in apps/desktop/src-tauri/icons/');
console.log('For production: pnpm --filter @lol-coach/desktop tauri icon <source-512x512.png>');
