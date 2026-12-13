const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const asar = require('@electron/asar');
// Pinned ASAR version: its Pickle serializer is internal, not an exported subpath.
const { Pickle } = require(path.join(path.dirname(require.resolve('@electron/asar')), 'pickle.js'));
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function walk(tree, fn, prefix = '') {
  for (const [name, entry] of Object.entries(tree.files || {})) {
    const filename = prefix ? `${prefix}/${name}` : name;
    if (entry.files) walk(entry, fn, filename);
    else fn(entry, filename);
  }
}

function patchArchive(archive, entryName, transform) {
  return patchArchiveEntries(archive, [{ entry: entryName, transform }]);
}

function patchArchiveEntries(archive, edits) {
  asar.uncacheAll();
  const data = fs.readFileSync(archive);
  const { header, headerSize } = asar.getRawHeader(archive);
  const payloadStart = 8 + headerSize;
  const files = new Map();
  walk(header, (entry, name) => files.set(name, entry));
  const names = new Set();
  const patches = edits.map(({ entry, transform }) => {
    const name = entry.replaceAll('\\', '/');
    if (names.has(name)) throw new Error(`Duplicate ASAR target: ${name}`);
    names.add(name);
    const target = files.get(name);
    if (!target || target.unpacked || target.link) throw new Error('The target is not a packed file.');
    const offset = Number(target.offset), size = target.size;
    const start = payloadStart + offset, end = start + size;
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(size) || size <= 0 || end > data.length) {
      throw new Error('Unsupported ASAR offsets.');
    }
    const blockSize = target.integrity?.blockSize;
    if (target.integrity?.algorithm !== 'SHA256' || !Number.isSafeInteger(blockSize) || blockSize <= 0) {
      throw new Error('Unsupported ASAR integrity format.');
    }
    const original = data.subarray(start, end);
    if (sha256(original) !== target.integrity.hash) throw new Error('Source ASAR integrity mismatch.');
    const patched = transform(original);
    if (!Buffer.isBuffer(patched)) throw new Error('The archive transform must return a Buffer.');
    target.size = patched.length;
    target.integrity.hash = sha256(patched);
    target.integrity.blocks = [];
    for (let i = 0; i < patched.length; i += blockSize) target.integrity.blocks.push(sha256(patched.subarray(i, i + blockSize)));
    return { name, start, end, patched, growth: patched.length - size };
  }).sort((a, b) => a.start - b.start);
  let cursor = payloadStart;
  const payload = [];
  for (const patch of patches) {
    if (patch.start < cursor) throw new Error('Overlapping ASAR targets.');
    payload.push(data.subarray(cursor, patch.start), patch.patched);
    cursor = patch.end;
  }
  payload.push(data.subarray(cursor));
  walk(header, entry => {
    if (entry.offset === undefined) return;
    const offset = Number(entry.offset);
    let growth = 0;
    for (const patch of patches) {
      if (payloadStart + offset < patch.end) break;
      growth += patch.growth;
    }
    entry.offset = String(offset + growth);
  });
  const headerText = JSON.stringify(header);
  const headerPickle = Pickle.createEmpty();
  headerPickle.writeString(headerText);
  const headerBytes = headerPickle.toBuffer();
  const sizePickle = Pickle.createEmpty();
  sizePickle.writeUInt32(headerBytes.length);
  const result = Buffer.concat([sizePickle.toBuffer(), headerBytes, ...payload]);
  fs.writeFileSync(archive, result);
  asar.uncacheAll();
  for (const { name, patched } of patches) {
    if (!asar.extractFile(archive, path.normalize(name)).equals(patched)) throw new Error('ASAR verification failed.');
  }
  return { headerSha256: sha256(headerText), patchedArchiveSha256: sha256(result) };
}
function owlCodeCacheTarget(archive, targets) {
  const entry = '.owl-cjs-cache.json';
  if (!Object.hasOwn(asar.getRawHeader(archive).header.files, entry)) return null;
  const bytes = asar.extractFile(archive, entry);
  const manifest = JSON.parse(bytes);
  const stale = targets.map(target => target.entry.replaceAll('\\', '/')).filter(name => Object.hasOwn(manifest, name));
  if (!stale.length) return null;
  // The cached bytecode represents the original source of these modules.
  for (const name of stale) delete manifest[name];
  return { entry, sourceSha256: sha256(bytes), patched: Buffer.from(JSON.stringify(manifest)) };
}

module.exports = { sha256, walk, patchArchive, patchArchiveEntries, owlCodeCacheTarget };
