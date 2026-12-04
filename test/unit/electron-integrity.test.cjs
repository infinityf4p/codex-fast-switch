const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const {
  SENTINEL,
  readSlot,
  disableSlot,
  inspectApp,
  updateDictionary,
} = require('../../src/platforms/macos/electron-integrity.cjs');

function fixture(t, used = 1) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-fast-integrity-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const binary = path.join(root, 'framework');
  const data = Buffer.alloc(128, 0x5a);
  const offset = 19;
  SENTINEL.copy(data, offset);
  data[offset + SENTINEL.length] = used;
  data[offset + SENTINEL.length + 1] = 1;
  fs.writeFileSync(binary, data);
  return { binary, usedOffset: offset + SENTINEL.length };
}

test('disabling an Electron integrity slot is byte-local and idempotent', t => {
  const { binary, usedOffset } = fixture(t);
  assert.equal(readSlot(binary).used, 1);
  const changed = disableSlot(binary);
  assert.equal(changed.changed, true);
  assert.equal(changed.previousUsed, 1);
  assert.equal(readSlot(binary).used, 0);
  assert.equal(fs.readFileSync(binary)[usedOffset], 0);
  assert.equal(disableSlot(binary).changed, false);
});

test('malformed or ambiguous integrity slots fail closed', t => {
  const { binary } = fixture(t, 2);
  assert.throws(() => readSlot(binary), /unsupported used value/);

  const duplicate = fixture(t).binary;
  const data = fs.readFileSync(duplicate);
  SENTINEL.copy(data, 80);
  fs.writeFileSync(duplicate, data);
  assert.throws(() => readSlot(duplicate), /ambiguous/);
});

test('apps without the Electron slot remain supported', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-fast-integrity-app-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(inspectApp(root), { supported: false, changed: false });
});

test('updating the split archive dictionary preserves an enabled slot and validates the old digest', t => {
  const { binary, usedOffset } = fixture(t);
  const root = path.dirname(binary);
  const framework = path.join(root, 'Contents/Frameworks/Codex Framework.framework/Versions/1/Codex Framework');
  fs.mkdirSync(path.dirname(framework), { recursive: true });
  const main = 'Resources/app.asar', webview = 'Resources/webview.asar';
  const original = { [webview]: { algorithm: 'SHA256', hash: 'b'.repeat(64) }, [main]: { algorithm: 'SHA256', hash: 'a'.repeat(64) } };
  const updated = { ...original, [webview]: { algorithm: 'SHA256', hash: 'c'.repeat(64) } };
  const digest = viewHash => createHash('sha256').update(`${main}SHA256${'a'.repeat(64)}${webview}SHA256${viewHash}`).digest();
  const data = fs.readFileSync(binary);
  fs.writeFileSync(framework, data);
  assert.throws(() => updateDictionary(root, original, updated), /digest did not match/);
  assert.deepEqual(fs.readFileSync(framework), data);
  digest(original[webview].hash).copy(data, usedOffset + 2);
  fs.writeFileSync(framework, data);
  assert.equal(updateDictionary(root, original, updated).changed, true);
  digest(updated[webview].hash).copy(data, usedOffset + 2);
  assert.deepEqual(fs.readFileSync(framework), data);
  assert.equal(readSlot(framework).used, 1);
});
