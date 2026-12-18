import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ALLOWLIST_ROOT_FILES = [
  '.env.example',
  '.gitignore',
  'index.html',
  'metadata.json',
  'package.json',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
];

const ALLOWLIST_DIRS = ['src', 'public'];

interface ZipEntry {
  name: string;
  data: Buffer;
}

function collectSafeFiles(rootDir: string): ZipEntry[] {
  const entries: ZipEntry[] = [];
  const normalizedRoot = path.resolve(rootDir);

  for (const relFile of ALLOWLIST_ROOT_FILES) {
    const absPath = path.resolve(normalizedRoot, relFile);
    if (!absPath.startsWith(normalizedRoot + path.sep)) continue;
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      entries.push({
        name: relFile.replace(/\\/g, '/'),
        data: fs.readFileSync(absPath),
      });
    }
  }

  const walk = (dirRel: string) => {
    const absDir = path.resolve(normalizedRoot, dirRel);
    if (!absDir.startsWith(normalizedRoot + path.sep)) return;
    if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) return;

    const dirItems = fs.readdirSync(absDir, { withFileTypes: true });
    for (const item of dirItems) {
      if (item.name.startsWith('.env') || item.name === 'node_modules' || item.name === '.git') {
        continue;
      }
      const nextRel = path.posix.join(dirRel.replace(/\\/g, '/'), item.name);
      const nextAbs = path.resolve(normalizedRoot, nextRel);
      if (!nextAbs.startsWith(normalizedRoot + path.sep)) continue;

      if (item.isDirectory()) {
        walk(nextRel);
      } else if (item.isFile()) {
        entries.push({
          name: nextRel,
          data: fs.readFileSync(nextAbs),
        });
      }
    }
  };

  for (const dir of ALLOWLIST_DIRS) {
    walk(dir);
  }

  return entries;
}

function buildZipBuffer(entries: ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = zlib.crc32(entry.data) >>> 0;
    const compressed = zlib.deflateRawSync(entry.data);
    const useDeflate = compressed.length < entry.data.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? compressed : entry.data;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra length

    localChunks.push(localHeader, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // local header offset

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuffer = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuffer, eocd]);
}

export function exportAppSourceZip(rootDir: string): Buffer {
  const files = collectSafeFiles(rootDir);
  return buildZipBuffer(files);
}
