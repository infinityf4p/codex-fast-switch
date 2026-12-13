const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const platform = require('./platform.cjs');
const integrity = require('./integrity.cjs');
const updater = require('./updater.cjs');
const { planWindowsArchive: planArchive } = require('./plan.cjs');
const { patchArchiveEntries, owlCodeCacheTarget, sha256 } = require('../../core/archive.cjs');
const { saveJson, readJson, withLock } = require('../../core/state.cjs');

const PATCH_ID = 'codex-fast-switch-windows-v1';
const PATCH_REVISION = 17;
const newId = () => `${Date.now()}-${crypto.randomUUID()}`;
// A diagnostic report can carry a one-use plan only inside this process.
// Never deserialize staged edits from a ticket or from the state directory.
const preflights = new WeakMap();
const configPath = state => path.join(state, 'windows.json');
const activePath = state => path.join(state, 'windows-active.json');
const statusPath = state => path.join(state, 'windows-status.json');
const readOptional = file => fs.existsSync(file) ? readJson(file) : null;
function contained(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
function checkedActive(state) {
  state = path.resolve(state);
  const record = readOptional(activePath(state));
  if (!record) return null;
  if (record.patchId !== PATCH_ID || !/^\d+-[a-f0-9-]{36}$/.test(record.id) ||
      record.app !== path.join(state, 'versions', record.id, 'app') || !record.source || !record.patched || !record.original ||
      !Number.isSafeInteger(record.revision ?? 1) || (record.revision ?? 1) < 1) {
    throw new Error('Invalid Windows installation record.');
  }
  if (!fs.existsSync(record.app) || !contained(fs.realpathSync(state), fs.realpathSync(record.app))) {
    throw new Error('The installed copy is missing or points outside the state directory.');
  }
  return record;
}
function matchesMarker(record) {
  const file = path.join(record.app, 'resources/codex-fast-switch.json');
  if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ||
      !contained(fs.realpathSync(record.app), fs.realpathSync(file))) return false;
  const marker = readOptional(file);
  return marker?.patchId === PATCH_ID && marker.id === record.id && marker.revision === record.revision &&
    typeof marker.archiveSha256 === 'string' && marker.archiveSha256 === record.patched?.['resources/app.asar'] &&
    marker.webviewArchiveSha256 === record.patched['resources/webview.asar'];
}
function status(state) {
  return { state, configuration: readOptional(configPath(state)), active: checkedActive(state), lastCheck: readOptional(statusPath(state)) };
}
function resolveSource(state, explicit) {
  if (explicit) return platform.discoverApp(explicit);
  const config = readOptional(configPath(state));
  return platform.discoverApp(config?.autoDiscover === false ? config.source : undefined);
}
function assertSeparate(source, state) {
  const realSource = fs.realpathSync(source);
  let existing = path.resolve(state);
  while (!fs.existsSync(existing)) existing = path.dirname(existing);
  const realState = path.resolve(fs.realpathSync(existing), path.relative(existing, path.resolve(state)));
  if (realState.toLowerCase() === realSource.toLowerCase() || contained(realSource, realState) || contained(realState, realSource)) {
    throw new Error('The source app and --state directory must be separate directories.');
  }
}
function copyApp(source, target) {
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  function copy(from, to) {
    const info = fs.lstatSync(from);
    if (info.isSymbolicLink()) throw new Error('App symlinks and junctions are unsupported.');
    if (info.isDirectory()) {
      fs.mkdirSync(to);
      for (const name of fs.readdirSync(from)) copy(path.join(from, name), path.join(to, name));
      return;
    }
    if (!info.isFile()) throw new Error('Unsupported app file type.');
    // CopyFile can reject MSIX-backed files even when their content is readable.
    const input = fs.openSync(from, 'r');
    let output;
    try {
      output = fs.openSync(to, 'wx', info.mode);
      let size;
      while ((size = fs.readSync(input, buffer, 0, buffer.length, null)) > 0) {
        let written = 0;
        while (written < size) written += fs.writeSync(output, buffer, written, size - written);
      }
    } finally {
      fs.closeSync(input);
      if (output !== undefined) fs.closeSync(output);
    }
  }
  copy(source, target);
}

const webviewTarget = target => target.entry.replaceAll('\\', '/').startsWith('webview/');
async function prepareTargets(source, binding, plan, planUpdater) {
  const archive = platform.archivePath(source);
  const prepared = await plan(archive);
  const targets = [...prepared.targets, ...await planUpdater(archive, binding)];
  const cache = owlCodeCacheTarget(archive, prepared.splitWebview ? targets.filter(target => !webviewTarget(target)) : targets);
  if (cache) targets.push({ ...cache, kinds: ['owl-code-cache'] });
  const backendCatalog = targets.some(t => t.kinds?.includes('api-ultrafast-backend'))
    ? require('../../core/backend-catalog.cjs').prepare(source, 'win32') : undefined;
  return { ...prepared, targets, backendCatalog };
}

function patchTargets(archive, targets) {
  if (!targets.length) return;
  patchArchiveEntries(archive, targets.map(target => ({ entry: target.entry, transform: bytes => {
    if (sha256(bytes) !== target.sourceSha256) throw new Error('Source archive changed while patching.');
    return target.patched;
  } })));
}

// Each generation is immutable after publication. One JSON rename publishes it;
// interruption during copying or patching leaves the previous target available.
async function install(source, state, { onPhase = () => {}, verify = platform.verify, plan = planArchive,
  stopped = platform.assertStopped, copy = copyApp, planUpdater = updater.planArchive, preflight } = {}) {
  state = path.resolve(state);
  source = platform.normalizeApp(source);
  const prior = preflights.get(preflight);
  preflights.delete(preflight);
  assertSeparate(source, state);
  const current = checkedActive(state);
  if ((current?.revision ?? 1) > PATCH_REVISION) throw new Error('The installed copy requires a newer Fast Switch installer.');
  if (current) stopped([current.app]);
  if (fs.existsSync(path.join(source, 'resources/codex-fast-switch.json'))) throw new Error('Select the original app, not a patched copy.');
  onPhase('verifying-source');
  const info = verify(source);
  const original = platform.fingerprint(source);
  if (current && current.source === source && JSON.stringify(current.original) === JSON.stringify(original)) {
    if (!platform.same(current.app, current.patched)) throw new Error('The installed copy has changed. Restore it before applying again.');
    if ((current.revision ?? 1) === PATCH_REVISION) {
      return { status: 'already-installed', app: current.app, revision: PATCH_REVISION, ...info };
    }
  }
  onPhase('recognizing');
  // Verify the source again after Quit. A Store replacement at the same path
  // must never inherit the older archive edits, updater binding or catalog.
  const reusable = prior?.state === state && prior.source === source &&
    JSON.stringify(prior.original) === JSON.stringify(original);
  const id = reusable ? prior.id : newId();
  let prepared;
  try {
    prepared = reusable ? prior.prepared : await prepareTargets(source, { state, id }, plan, planUpdater);
  } catch (error) {
    if (!error.code) error.code = 'UNSUPPORTED_PATCH';
    throw error;
  }
  const directory = path.join(state, 'versions', id);
  const app = path.join(directory, 'app');
  fs.mkdirSync(directory, { recursive: true });
  if (!contained(fs.realpathSync(state), fs.realpathSync(directory))) throw new Error('The versions directory must stay inside the state directory.');
  const record = { patchId: PATCH_ID, revision: PATCH_REVISION, id, previousId: current?.id, app, source, original,
    ...(prepared.compatibility ? { compatibility: prepared.compatibility } : {}),
    sourceStamp: platform.stamp(source), ...info, phase: 'staging' };
  const journal = path.join(directory, 'record.json');
  saveJson(journal, record);
  try {
    onPhase('copying');
    copy(source, app);
    if (!platform.same(app, original)) throw new Error('Source changed while copying. The previous launch target is preserved.');
    const originalHeaders = integrity.headerHashes(app);
    onPhase('patching');
    patchTargets(platform.archivePath(app), prepared.splitWebview
      ? prepared.targets.filter(target => !webviewTarget(target)) : prepared.targets);
    if (prepared.splitWebview) patchTargets(platform.webviewArchivePath(app), prepared.targets.filter(webviewTarget));
    if (prepared.backendCatalog) {
      record.backendServiceTiers = require('../../core/backend-catalog.cjs').copy(source, app, 'win32', prepared.backendCatalog);
    }
    record.integrity = integrity.patch(app, originalHeaders);
    record.patched = platform.fingerprint(app);
    record.checks = prepared.checks.length;
    saveJson(path.join(app, 'resources/codex-fast-switch.json'), { patchId: PATCH_ID, revision: PATCH_REVISION, id,
      archiveSha256: record.patched['resources/app.asar'],
      ...(prepared.splitWebview ? { webviewArchiveSha256: record.patched['resources/webview.asar'] } : {}),
      checks: record.checks });
    verify(app, { patched: true });
    if (!platform.same(source, original)) throw new Error('The original app updated during preparation. Retry using the new version.');
    if (current) stopped([current.app]);
    record.phase = 'prepared';
    saveJson(journal, record);
    onPhase('prepared');
    if (current) stopped([current.app]);
    record.phase = 'installed';
    record.installedAt = new Date().toISOString();
    saveJson(journal, record);
    saveJson(activePath(state), record);
    return { status: 'installed', app, source, revision: PATCH_REVISION, ...info, checks: record.checks, originalUnchanged: true };
  } catch (error) {
    record.phase = 'failed';
    record.error = error.message;
    // Retryable copy failures must not retain gigabytes of incomplete application data.
    try {
      if (checkedActive(state)?.id !== id && fs.existsSync(app) && !fs.lstatSync(app).isSymbolicLink() &&
          contained(fs.realpathSync(directory), fs.realpathSync(app))) {
        fs.rmSync(app, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      }
    } catch (cleanupError) { record.cleanupError = cleanupError.message; }
    try { saveJson(journal, record); }
    catch (recordError) { error.message += ' Could not record failure: ' + recordError.message; }
    throw error;
  }
}
function restore(state, { stopped = platform.assertStopped } = {}) {
  const current = checkedActive(state);
  if (current) stopped([current.app]);
  if (fs.existsSync(activePath(state))) fs.unlinkSync(activePath(state));
  return { status: current ? 'restored' : 'already-original', originalUnchanged: true,
    nextStep: 'Open the original Codex / ChatGPT app from the Start menu. Local copies are retained in the state directory.' };
}
async function doctor(source, { state, verify = platform.verify, plan = planArchive, planUpdater = updater.planArchive } = {}) {
  const stamp = state && platform.stamp(source);
  const info = verify(source);
  const binding = state ? { state: path.resolve(state), id: newId() } : {};
  const original = state && platform.fingerprint(source);
  const prepared = await prepareTargets(source, binding, plan, planUpdater);
  const report = { status: 'recognized', app: source, ...info, mode: 'local-copy', originalUnchanged: true, gateCases: prepared.checks.length,
    compatibility: prepared.compatibility || { nativeAppearance: false },
    targets: prepared.targets.map(target => ({ entry: target.entry.replaceAll('\\', '/'), kinds: target.kinds })) };
  if (state) {
    if (platform.stamp(source) !== stamp && !platform.same(source, original)) {
      throw new Error('The official app changed during the compatibility check. Retry the update.');
    }
    preflights.set(report, { ...binding, source, original, prepared });
  }
  return report;
}
module.exports = { PATCH_ID, PATCH_REVISION, configPath, activePath, statusPath, readOptional, checkedActive, status, resolveSource,
  contained, matchesMarker, assertSeparate, copyApp, install, restore, doctor, saveJson, withLock };
