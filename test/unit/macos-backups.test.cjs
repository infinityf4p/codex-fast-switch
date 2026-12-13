const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { pruneAppBackups, pruneAgentBackups } = require('../../src/platforms/macos/backups.cjs');

function fixture(t) {
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-backups-'));
  t.after(() => fs.rmSync(state, { recursive: true, force: true }));
  const root = path.join(state, 'automatic-backups');
  let next = 1700000000000;
  function create(phase = 'installed', app = 'ChatGPT.app') {
    const id = `${next++}-${randomUUID()}`;
    const directory = path.join(root, id);
    const backup = path.join(directory, 'Original.app');
    const retired = phase === 'restored' ? path.join(directory, 'Removed patched 1700000000000.app') : undefined;
    const record = { app, id, directory, backup, phase, retired };
    fs.mkdirSync(retired ?? backup, { recursive: true });
    fs.writeFileSync(path.join(directory, 'record.json'), JSON.stringify(record));
    return record;
  }
  return { state, root, create };
}

test('only a successful install with a present backup retires earlier completed versions', t => {
  const { state, root, create } = fixture(t);
  create();
  create('restored');
  const current = create();
  pruneAppBackups(state, { ...current, phase: 'activated' }, '');
  assert.equal(fs.readdirSync(root).length, 3);
  fs.rmdirSync(current.backup);
  pruneAppBackups(state, current, '');
  assert.equal(fs.readdirSync(root).length, 3);
  fs.mkdirSync(current.backup);
  pruneAppBackups(state, current, '');
  assert.deepEqual(fs.readdirSync(root), [current.id]);
});

test('running, unresolved, foreign, linked and unrecognized backup directories are preserved', t => {
  const { state, root, create } = fixture(t);
  const running = create('restored');
  create('rollback-pending');
  create('installed', 'Other.app');
  const unknown = create();
  fs.writeFileSync(path.join(unknown.directory, 'notes'), 'keep');
  const linked = create();
  fs.rmdirSync(linked.backup);
  fs.symlinkSync(unknown.directory, linked.backup, 'junction');
  const current = create();
  create();
  const before = fs.readdirSync(root).sort();
  pruneAppBackups(state, current, path.join(running.retired, 'Contents/MacOS/ChatGPT'));
  assert.deepEqual(fs.readdirSync(root).sort(), before);
});

test('worker rotation keeps one prior runtime and ignores unrelated or live directories', t => {
  const { state } = fixture(t);
  const names = [0, 1, 2, 3].map(i => `previous-agent-${1700000000000 + i}`);
  for (const name of names) {
    const dir = path.join(state, name);
    fs.mkdirSync(path.join(dir, 'runtime'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'runtime/node'), '');
    fs.writeFileSync(path.join(dir, 'cli.cjs'), '');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'codex-fast-switch' }));
  }
  fs.writeFileSync(path.join(state, names[2], 'personal.txt'), '');
  pruneAgentBackups(state, names[3], path.join(state, names[1], 'runtime/node'));
  assert.deepEqual(fs.readdirSync(state).sort(), names.slice(1));
});
