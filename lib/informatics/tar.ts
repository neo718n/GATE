// Minimal deterministic ustar writer (flat directory, regular files only),
// gzipped. Deterministic (mtime 0, uid/gid 0, sorted input) so the same
// tests always produce the same sha256 and re-imports skip the upload.

import { createHash } from "crypto";
import { createWriteStream } from "fs";
import { readFile } from "fs/promises";
import { createGzip } from "zlib";

function octal(value: number, width: number): string {
  return value.toString(8).padStart(width - 1, "0") + "\0";
}

export function tarHeader(name: string, size: number): Buffer {
  if (Buffer.byteLength(name) > 99 || name.includes("/")) throw new Error(`Bad tar member name: ${name}`);
  const h = Buffer.alloc(512, 0);
  h.write(name, 0, "utf8");
  h.write(octal(0o644, 8), 100, "ascii"); // mode
  h.write(octal(0, 8), 108, "ascii"); // uid
  h.write(octal(0, 8), 116, "ascii"); // gid
  h.write(octal(size, 12), 124, "ascii"); // size
  h.write(octal(0, 12), 136, "ascii"); // mtime
  h.write("        ", 148, "ascii"); // checksum placeholder
  h.write("0", 156, "ascii"); // typeflag: regular file
  h.write("ustar\0", 257, "ascii");
  h.write("00", 263, "ascii");
  let sum = 0;
  for (const b of h) sum += b;
  h.write(octal(sum, 7) + " ", 148, "ascii");
  return h;
}

export interface TarEntry {
  /** Name inside the archive (no directories). */
  name: string;
  /** Absolute path on disk. */
  path: string;
}

/** Writes entries (in the given order) to a .tar.gz; returns its sha256 and size. */
export async function writeTarGz(entries: TarEntry[], dest: string): Promise<{ sha256: string; bytes: number }> {
  const gzip = createGzip({ level: 9 });
  const file = createWriteStream(dest);
  const hash = createHash("sha256");
  let bytes = 0;
  gzip.on("data", (chunk: Buffer) => {
    hash.update(chunk);
    bytes += chunk.length;
  });
  gzip.pipe(file);
  const done = new Promise<void>((resolve, reject) => {
    file.on("finish", resolve);
    file.on("error", reject);
    gzip.on("error", reject);
  });

  const write = (buf: Buffer) =>
    new Promise<void>((resolve) => {
      if (gzip.write(buf)) resolve();
      else gzip.once("drain", resolve);
    });

  for (const e of entries) {
    const data = await readFile(e.path);
    await write(tarHeader(e.name, data.length));
    await write(data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad) await write(Buffer.alloc(pad, 0));
  }
  await write(Buffer.alloc(1024, 0)); // two zero blocks end the archive
  gzip.end();
  await done;
  return { sha256: hash.digest("hex"), bytes };
}
