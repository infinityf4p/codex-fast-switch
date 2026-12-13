const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { readJson } = require('../../core/state.cjs');

// Keep the bundle intact for atomic restore without advertising another app.
const originalName = 'Original.app.noindex';
const originalPath = (dir, file) => [originalName, 'Original.app'].some(name => file === path.join(dir, name));
const transactionId = /^\d{13}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const complete = new Set(['installed', 'restored', 'rolled-back', 'failed-before-activation', 'aborted']);

// The caller holds the state lock. A cleanup error must never roll back a successful install.
function prune(root, keep, pattern, owned, running, required) {
  try {
    if (!pattern.test(keep) || !fs.lstatSync(root).isDirectory() ||
        !fs.lstatSync(path.join(root, keep)).isDirectory()) return;
    if (required && !fs.lstatSync(required, { throwIfNoEntry: false })?.isDirectory()) return;
    const candidates = fs.readdirSync(root, { withFileTypes: true })
      .filter(e => e.isDirectory() && pattern.test(e.name) && e.name < keep);
    if (!candidates.length) return;
    const processes = running ?? execFileSync('/bin/ps', ['-wwaxo', 'comm='], { encoding: 'utf8' });
    for (const entry of candidates) {
      const dir = path.join(root, entry.name);
      try {
        if (!processes.includes(dir + path.sep) && owned(dir, entry.name)) fs.rmSync(dir, { recursive: true });
      } catch (error) { console.warn('Skipped backup cleanup:', error.message); }
    }
  } catch (error) { console.warn('Skipped backup cleanup:', error.message); }
}

function pruneAppBackups(state, active, running) {
  const root = path.join(state, 'automatic-backups');
  if (active.phase !== 'installed' || active.directory !== path.join(root, active.id) ||
      !originalPath(active.directory, active.backup)) return;
  prune(root, active.id, transactionId, (dir, id) => {
    const files = fs.readdirSync(dir, { withFileTypes: true });
    if (!files.length) return true;
    if (!files.some(e => e.name === 'record.json' && e.isFile())) return false;
    const record = readJson(path.join(dir, 'record.json'));
    if (record.id !== id || record.directory !== dir || record.app !== active.app ||
        !complete.has(record.phase) || !originalPath(dir, record.backup)) return false;
    return files.every(e => e.name === 'record.json' || (e.isDirectory() && (
      (record.phase === 'installed' && path.join(dir, e.name) === record.backup) ||
      (['restored', 'rolled-back'].includes(record.phase) && /^Removed patched \d{13}\.app(?:\.noindex)?$/.test(e.name) &&
        path.join(dir, e.name) === record.retired))));
  }, running, active.backup);
}

function pruneAgentBackups(state, keep, running) {
  const names = new Set(['LICENSE', 'THIRD_PARTY_NOTICES.md', 'build', 'build-info.json', 'cli.cjs',
    'node_modules', 'package-lock.json', 'package.json', 'runtime', 'src']);
  prune(state, keep, /^previous-agent-\d{13}$/, dir => {
    const files = fs.readdirSync(dir, { withFileTypes: true });
    return files.every(e => names.has(e.name) && !e.isSymbolicLink()) &&
      files.some(e => e.name === 'package.json' && e.isFile()) &&
      readJson(path.join(dir, 'package.json')).name === 'codex-fast-switch' &&
      fs.existsSync(path.join(dir, 'runtime/node')) && fs.existsSync(path.join(dir, 'cli.cjs'));
  }, running);
}

module.exports = { originalName, originalPath, pruneAppBackups, pruneAgentBackups };
