const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const asar = require('@electron/asar');
const { sha256, patchArchiveEntries } = require('../../core/archive.cjs');
const { assertStopped, identityFiles, discoverApp, webviewArchivePath } = require('./platform.cjs');
const { planArchive } = require('../../core/adaptive.cjs');
const signing = require('./signing.cjs');
const updateHook = require('./update-hook.cjs');
const storage = require('./storage.cjs');
const electronIntegrity = require('./electron-integrity.cjs');
const { saveJson, readJson, withLock } = require('../../core/state.cjs');

const DEFAULT_STATE = path.join(os.homedir(), 'Library/Application Support/Codex Fast Switch');
const PATCH_ID = 'codex-fast-switch-v1';
const PATCH_REVISION = 15;
const MARKER = 'Contents/Resources/codex-fast-switch.json';
const archivePath = app => path.join(app, 'Contents/Resources/app.asar');
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fingerprint = app => Object.fromEntries(identityFiles(app).map(file => [file, sha256(fs.readFileSync(path.join(app, file)))]));
function verify(app, official = false) {
  const args = ['--verify', '--deep', '--strict'];
  if (official) args.push('-R', '=identifier "com.openai.codex" and anchor apple generic and certificate leaf[subject.OU] = "2DC432GLL2"');
  execFileSync('/usr/bin/codesign', [...args, app], { stdio: 'pipe' });
}
function version(app) {
  asar.uncacheAll();
  const pkg = JSON.parse(asar.extractFile(archivePath(app), 'package.json'));
  return { version: pkg.version, build: String(pkg.codexBuildNumber) };
}
function swap(left, right) {
  execFileSync(path.join(__dirname, '../../../build/macos/native-helper'), ['swap', left, right], { stdio: 'pipe' });
}
function clearFinderInfo(destination) {
  try {
    execFileSync('/usr/bin/xattr', ['-dr', 'com.apple.FinderInfo', destination], { stdio: 'pipe' });
  } catch (error) {
    const details = `${error.stderr || ''}\n${error.stdout || ''}\n${error.message || ''}`;
    // Some current bundles contain read-only files without FinderInfo. macOS
    // reports EPERM while trying to remove the absent cosmetic attribute.
    // Keep the staged bundle; signing and the integrity checks remain strict.
    if (!/Permission denied|Operation not permitted/.test(details)) throw error;
  }
}
function marker(app) {
  if (fs.existsSync(path.join(app, 'Contents/Resources/codex-fast-local-patch.json'))) {
    throw new Error('Restore the earlier Codex Fast Patch using its original installer before using Codex Fast Switch.');
  }
  const file = path.join(app, MARKER);
  return fs.existsSync(file) ? readJson(file) : null;
}
function same(app, expected) {
  try { return fs.existsSync(app) && equal(fingerprint(app), expected); } catch { return false; }
}
function recordPath(state) { return path.join(state, 'automatic-active.json'); }
function recordSave(state, record) {
  saveJson(path.join(record.directory, 'record.json'), record);
  saveJson(recordPath(state), record);
}
function checkedRecord(state, app) {
  state = path.resolve(state);
  app = fs.realpathSync(app);
  const file = recordPath(state);
  if (!fs.existsSync(file)) return null;
  const record = readJson(file);
  const directory = path.join(state, 'automatic-backups', record.id);
  if (!/^[0-9]+-[a-f0-9-]+$/.test(record.id) || record.app !== app || record.directory !== directory ||
      record.backup !== path.join(directory, 'Original.app') ||
      path.dirname(record.stageDir) !== path.dirname(app) || !path.basename(record.stageDir).startsWith('.codex-fast-auto-') ||
      record.stage !== path.join(record.stageDir, 'Candidate.app')) throw new Error('Invalid recovery record.');
  return record;
}

async function stage(app, destination, plan, metadata, state) {
  const identity = signing.ensureIdentity(state);
  const mainArchive = archivePath(app);
  const update = updateHook.plan(mainArchive);
  const targets = mergeTargets(plan.targets, update);
  const split = plan.splitWebview;
  const isWebview = target => target.entry.replaceAll('\\', '/').startsWith('webview/');
  const mainTargets = split ? targets.filter(target => !isWebview(target)) : targets;
  const cache = split && invalidateCodeCache(mainArchive, mainTargets);
  if (cache) mainTargets.push(cache);
  execFileSync('/bin/cp', ['-cR', app, destination]);
  const plist = path.join(destination, 'Contents/Info.plist');
  const readIntegrity = () => JSON.parse(execFileSync('/usr/bin/plutil', ['-extract', 'ElectronAsarIntegrity', 'json', '-o', '-', plist]));
  const originalIntegrity = split ? readIntegrity() : null;
  const patch = (archive, edits) => {
    const key = `Resources/${path.basename(archive)}`;
    if (originalIntegrity && originalIntegrity[key]?.hash !== sha256(asar.getRawHeader(archive).headerString)) {
      throw new Error(`Original ASAR header hash did not match: ${key}.`);
    }
    const hashes = patchArchiveEntries(archive, edits.map(target => ({ entry: target.entry, transform: bytes => {
      if (sha256(bytes) !== target.sourceSha256) throw new Error('Source changed during staging.');
      return target.patched;
    } })));
    execFileSync('/usr/libexec/PlistBuddy', ['-c',
      `Set :ElectronAsarIntegrity:${key}:hash ${hashes.headerSha256}`, plist]);
    return hashes.patchedArchiveSha256;
  };
  const archiveSha256 = patch(archivePath(destination), mainTargets);
  const webviewArchiveSha256 = split ? patch(webviewArchivePath(destination), targets.filter(isWebview)) : null;
  updateHook.copyResources(destination, app, state);
  const backendServiceTiers = plan.targets.some(t => t.kinds?.includes('api-ultrafast-backend'))
    ? require('../../core/backend-catalog.cjs').copy(app, destination, 'darwin') : null;
  const storageHelper = storage.copyBridge(destination, app, state);
  const integrity = split ? electronIntegrity.updateDictionary(destination, originalIntegrity, readIntegrity()) :
    electronIntegrity.disableForApp(destination);
  if (integrity.changed) {
    signing.signFramework(integrity.framework, state, { identity, expectedCertificateSha256: identity.certificateSha256 });
  }
  saveJson(path.join(destination, MARKER), { patchId: PATCH_ID, revision: PATCH_REVISION, ...metadata,
    ...(backendServiceTiers ? { backendServiceTiers } : {}),
    ...(storageHelper ? { storageHelper } : {}),
    signingCertificateSha256: identity.certificateSha256,
    archiveSha256, ...(webviewArchiveSha256 ? { webviewArchiveSha256 } : {}),
    entries: (cache ? [...targets, cache] : targets).map(target => ({ entry: target.entry, sha256: sha256(target.patched) })) });
  clearFinderInfo(destination);
  signing.sign(destination, state, { entitlements: path.join(__dirname, 'local-entitlements.plist'),
    identity, expectedCertificateSha256: identity.certificateSha256 });
  return identity.certificateSha256;
}

function invalidateCodeCache(archive, targets) {
  const entry = '.owl-cjs-cache.json';
  if (!Object.hasOwn(asar.getRawHeader(archive).header.files, entry)) return null;
  const bytes = asar.extractFile(archive, entry);
  const manifest = JSON.parse(bytes);
  const stale = targets.filter(target => Object.hasOwn(manifest, target.entry));
  if (!stale.length) return null;
  for (const target of stale) delete manifest[target.entry];
  return { entry, sourceSha256: sha256(bytes), patched: Buffer.from(JSON.stringify(manifest)) };
}

async function planApp(app) {
  const main = archivePath(app), webview = webviewArchivePath(app);
  if (!fs.existsSync(webview)) return planArchive(main);
  const plan = await require('../../core/rspack.cjs').planSplitArchives(main, webview);
  return { ...plan, splitWebview: true };
}

function mergeTargets(targets, extra) {
  const merged = targets.map(target => ({ ...target, kinds: [...(target.kinds || [])] }));
  const index = merged.findIndex(target => target.entry === extra.entry);
  if (index === -1) return [...merged, extra];
  const target = merged[index];
  if (target.sourceSha256 !== extra.sourceSha256) {
    throw new Error(`Conflicting source hashes for ASAR target ${extra.entry}.`);
  }
  // The updater and feature transforms can share one chunk. Reapply the
  // updater transform to the already transformed bytes so staging patches the
  // entry once against its original hash.
  const patched = updateHook.adapt(target.patched.toString('utf8'));
  merged[index] = { ...target, patched: Buffer.from(patched), kinds: [...target.kinds, ...(extra.kinds || [])] };
  return merged;
}

function rollback(state, record, phase = 'rolled-back') {
  assertStopped(record.app);
  const current = marker(record.app);
  if (current?.patchId !== PATCH_ID || current.id !== record.id) throw new Error('App changed after installation; automatic rollback refused.');
  const original = [record.backup, record.stage].find(candidate => same(candidate, record.original));
  if (!original) throw new Error('Verified original backup is unavailable.');
  verify(original, true);
  record.phase = 'rollback-pending';
  recordSave(state, record);
  // Exchange complete bundles, so the original app path is never absent.
  swap(record.app, original);
  if (!same(record.app, record.original)) {
    swap(record.app, original);
    throw new Error('Restoration integrity check failed.');
  }
  const retired = path.join(record.directory, `Removed patched ${Date.now()}.app`);
  fs.renameSync(original, retired);
  record.phase = phase;
  record.restoredAt = new Date().toISOString();
  record.retired = retired;
  recordSave(state, record);
  if (fs.existsSync(record.stageDir) && !fs.readdirSync(record.stageDir).length) fs.rmdirSync(record.stageDir);
  return { status: phase, app: record.app, originalVersion: record.version };
}

function recover(app, state) {
  const record = checkedRecord(state, app);
  if (!record || !['prepared', 'activated', 'rollback-pending'].includes(record.phase)) return null;
  assertStopped(app);
  if (same(app, record.original)) {
    record.phase = 'aborted';
    recordSave(state, record);
    if (fs.existsSync(record.stageDir)) fs.rmSync(record.stageDir, { recursive: true });
    return { status: 'aborted', app };
  }
  if (marker(app)?.id !== record.id) throw new Error('An interrupted transaction found a newer app. No app was overwritten.');
  return rollback(state, record);
}

async function install(app = discoverApp(), state = DEFAULT_STATE, { check, onPhase = () => {}, model, beforeActivate } = {}) {
  app = fs.realpathSync(app);
  state = path.resolve(state);
  // Official updates can be prepared while running; restoring an older patch still requires an exit first.
  if (!beforeActivate || marker(app) || ['prepared', 'activated', 'rollback-pending'].includes(checkedRecord(state, app)?.phase)) {
    await beforeActivate?.();
    assertStopped(app);
  }
  const recovery = recover(app, state);
  if (recovery) return recovery;
  const current = marker(app);
  if (current) {
    const record = checkedRecord(state, app);
    if (current.patchId === PATCH_ID && record?.phase === 'installed' && same(app, record.patched)) {
      if (current.revision !== PATCH_REVISION || !storage.matchesMarker(state, app, current)) {
        const revision = current.revision ?? 1;
        if (!Number.isSafeInteger(revision) || revision < 1 || revision > PATCH_REVISION) {
          throw new Error('This installed patch requires a newer version of Codex Fast Switch.');
        }
        rollback(state, record, 'restored');
        return install(app, state, { check, onPhase, model, beforeActivate });
      }
      verify(app);
      return { status: 'already-installed', ...version(app) };
    }
    throw new Error('An existing patch or unrecognized edit is present. Restore it before enabling automatic patches.');
  }
  verify(app, true);
  const original = fingerprint(app);
  const appVersion = version(app);
  onPhase('recognizing');
  const plan = await planApp(app);
  fs.mkdirSync(state, { recursive: true, mode: 0o700 });
  signing.ensureIdentity(state, { expectedCertificateSha256: checkedRecord(state, app)?.signingCertificateSha256 });
  if (fs.statSync(state).dev !== fs.statSync(app).dev) throw new Error('App and backup must be on the same filesystem.');
  const id = `${Date.now()}-${crypto.randomUUID()}`;
  const directory = path.join(state, 'automatic-backups', id);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const stageDir = fs.mkdtempSync(path.join(path.dirname(app), '.codex-fast-auto-'));
  const destination = path.join(stageDir, 'Candidate.app');
  const record = { id, directory, app, backup: path.join(directory, 'Original.app'), stageDir,
    stage: destination, original, ...appVersion, phase: 'staging' };
  let exchanged = false;
  try {
    onPhase('staging');
    record.signingCertificateSha256 = await stage(app, destination, plan, { id, ...appVersion }, state);
    record.patched = fingerprint(destination);
    if (check) {
      onPhase('health-check');
      record.health = await check(destination, { model, onProgress: event => onPhase('health-progress', event) });
      if (!record.health?.passed) throw new Error('Patched app did not pass the health check.');
    }
    if (!same(app, original)) {
      throw Object.assign(new Error('Official app changed during preparation. No update was overwritten.'), { code: 'UPDATE_IN_PROGRESS' });
    }
    await beforeActivate?.();
    assertStopped(app);
    if (!same(app, original)) throw new Error('Official app changed during patching. No update was overwritten.');
    record.phase = 'prepared';
    recordSave(state, record);
    onPhase('prepared');
    assertStopped(app);
    swap(app, destination);
    exchanged = true;
    if (!same(destination, original)) {
      swap(app, destination);
      exchanged = false;
      throw new Error('App changed at activation; the displaced app was put back.');
    }
    onPhase('exchanged');
    fs.renameSync(destination, record.backup);
    record.phase = 'activated';
    recordSave(state, record);
    onPhase('activated');
    if (!same(app, record.patched)) throw new Error('Activated app failed integrity verification.');
    record.phase = 'installed';
    record.installedAt = new Date().toISOString();
    recordSave(state, record);
    return { status: 'installed', ...appVersion, backup: record.backup, checks: plan.checks.length, health: record.health };
  } catch (error) {
    if (exchanged) {
      try { rollback(state, record); }
      catch (restoreError) {
        record.phase = 'rollback-pending';
        record.error = error.message;
        record.rollbackError = restoreError.message;
        recordSave(state, record);
        throw new Error(`${error.message} Rollback is pending: ${restoreError.message}`);
      }
    } else {
      record.phase = 'failed-before-activation';
      record.error = error.message;
      saveJson(path.join(directory, 'record.json'), record);
      if (fs.existsSync(recordPath(state)) && readJson(recordPath(state)).id === id) recordSave(state, record);
    }
    throw error;
  } finally {
    if (!exchanged && fs.existsSync(stageDir)) fs.rmSync(stageDir, { recursive: true, force: true });
    else if (fs.existsSync(stageDir) && !fs.readdirSync(stageDir).length) fs.rmdirSync(stageDir);
  }
}

function restore(app = discoverApp(), state = DEFAULT_STATE) {
  app = fs.realpathSync(app);
  state = path.resolve(state);
  assertStopped(app);
  const recovery = recover(app, state);
  if (recovery) return recovery;
  const record = checkedRecord(state, app);
  if (!record) throw new Error('No automatic patch backup exists.');
  if (['restored', 'rolled-back', 'aborted', 'failed-before-activation'].includes(record.phase)) return { status: 'already-restored' };
  if (!same(app, record.patched)) throw new Error('App changed since patching. The newer app will not be overwritten.');
  verify(app);
  return rollback(state, record, 'restored');
}
module.exports = { DEFAULT_STATE, PATCH_ID, PATCH_REVISION, MARKER, archivePath, fingerprint, same, saveJson,
  readJson, verify, version, marker, withLock, stage, mergeTargets, swap, recover, install, restore, checkedRecord, recordPath, planApp };
