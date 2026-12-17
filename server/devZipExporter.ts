import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ALLOWED_ROOT_FILES = new Set([
  '.env.example',
  '.gitignore',
  'eslint.config.mjs',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
  'index.html',
  'metadata.json',
  'package-lock.json',
  'package.json',
  'security_spec.md',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
  'wrangler.toml',
]);

const ALLOWED_ROOT_DIRS = ['docs', 'public', 'server', 'src'];

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectProjectFiles(rootDir: string): Array<{ relPath: string; absPath: string }> {
  const collected: Array<{ relPath: string; absPath: string }> = [];
  const resolvedRoot = path.resolve(rootDir);

  for (const name of ALLOWED_ROOT_FILES) {
    const absPath = path.resolve(resolvedRoot, name);
    if (!absPath.startsWith(resolvedRoot + path.sep)) continue;
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      collected.push({ relPath: name, absPath });
    }
  }

  const walk = (dirAbs: string, dirRel: string) => {
    if (!fs.existsSync(dirAbs)) return;
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '.git' ||
        entry.name === 'package-lock.template.json' ||
        entry.name.startsWith('.env') ||
        (dirRel === 'public/assets' && entry.name === 'aistudio')
      ) {
        continue;
      }
      const nextAbs = path.resolve(dirAbs, entry.name);
      if (!nextAbs.startsWith(resolvedRoot + path.sep)) continue;
      const nextRel = `${dirRel}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(nextAbs, nextRel);
      } else if (entry.isFile()) {
        collected.push({ relPath: nextRel, absPath: nextAbs });
      }
    }
  };

  for (const dirName of ALLOWED_ROOT_DIRS) {
    const dirAbs = path.resolve(resolvedRoot, dirName);
    if (dirAbs.startsWith(resolvedRoot + path.sep)) {
      walk(dirAbs, dirName);
    }
  }

  const hasRootLock = collected.some((item) => item.relPath === 'package-lock.json');
  const lockTemplateAbs = path.resolve(resolvedRoot, 'server', 'package-lock.template.json');
  if (
    !hasRootLock &&
    lockTemplateAbs.startsWith(resolvedRoot + path.sep) &&
    fs.existsSync(lockTemplateAbs) &&
    fs.statSync(lockTemplateAbs).isFile()
  ) {
    collected.push({ relPath: 'package-lock.json', absPath: lockTemplateAbs });
  }

  collected.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return collected;
}

export function buildProjectZipBuffer(rootDir: string): Buffer {
  const files = collectProjectFiles(rootDir);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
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

  for (const file of files) {
    const rawData = fs.readFileSync(file.absPath);
    const compressed = zlib.deflateRawSync(rawData, { level: 6 });
    const useDeflate = compressed.length < rawData.length;
    const payload = useDeflate ? compressed : rawData;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(rawData);
    const nameBuf = Buffer.from(file.relPath.replace(/\\/g, '/'), 'utf8');

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, payload);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}
