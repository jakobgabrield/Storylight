import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { deflateSync } from "node:zlib";
import { crc32 } from "node:zlib";

export function storageRoot() {
  return resolve(process.env.STORAGE_DIR ?? "./storage");
}

export function resolveStorageKey(key: string) {
  const root = storageRoot();
  const abs = resolve(root, key);

  if (abs !== root && !abs.startsWith(`${root}${sep}`)) {
    throw new Error("Storage key escapes the storage directory.");
  }

  return abs;
}

export async function writeStorage(key: string, bytes: Uint8Array) {
  const abs = resolveStorageKey(key);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, bytes);
  return abs;
}

export async function readStorage(key: string) {
  return readFile(resolveStorageKey(key));
}

function pngChunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData) >>> 0, 0);
  return Buffer.concat([length, typeAndData, crc]);
}

export function solidPng(
  width: number,
  height: number,
  rgb: [number, number, number],
  mark = 0,
) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  const [r, g, b] = rgb;

  for (let y = 0; y < height; y++) {
    const row = y * stride;
    raw[row] = 0;

    for (let x = 0; x < width; x++) {
      const i = row + 1 + x * 3;
      const stripe = x < 8 + (mark % 5);
      raw[i] = stripe ? 255 : r;
      raw[i + 1] = stripe ? 255 : g;
      raw[i + 2] = stripe ? 255 : b;
    }
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}
