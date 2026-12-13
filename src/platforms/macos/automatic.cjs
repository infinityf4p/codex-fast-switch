const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const transaction = require('./transaction.cjs');
const backups = require('./backups.cjs');
const { restart: performRestart, alreadyInstalled } = require('./restart.cjs');
const signing = require('./signing.cjs');
const storage = require('./storage.cjs');
const { copyRuntime } = require('../../core/runtime.cjs');
const { assertStopped, identityFiles, discoverApp, requireMac, assertRuntime, sparkleBusy } = require('./platform.cjs');
const { DEFAULT_STATE, saveJson, readJson, withLock, marker, PATCH_ID } = transaction;
const LABEL = 'io.github.infinityf4p.codex-fast-switch';
const service = () => `gui/${process.getuid()}/${LABEL}`;
function strayRestartLabels(labels) {
  const prefix = `${LABEL}.restart-now`;
  return labels.filter(label => label === prefix || label.startsWith(`${prefix}-`));
}
function guiLabels() {
  return execFileSync('/bin/launchctl', ['list'], { encoding: 'utf8' }).split('\n')
    .map(line => line.trim().split(/\s+/).pop()).filter(label => label && label !== 'Label');
}
function stopStrayRestartJobs() {
  if (process.platform !== 'darwin') return [];
  const stopped = [];
  try {
    for (const label of strayRestartLabels(guiLabels())) {
      try {
        execFileSync('/bin/launchctl', ['bootout', `gui/${process.getuid()}/${label}`], { stdio: 'pipe' });
        stopped.push(label);
      } catch {}
    }
  } catch {}
  return stopped;
}
const configPath = state => path.join(state, 'automatic.json');
const statusPath = state => path.join(state, 'automatic-status.json');
const readOptional = file => fs.existsSync(file) ? readJson(file) : {};
function stamp(app) {
  return identityFiles(app).map(file => {
    const stat = fs.statSync(path.join(app, file));
    return [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs];
  });
}
function timestampsOnly(before, after) {
  if (!before || before === after) return false;
  try {
    const a = JSON.parse(before), b = JSON.parse(after);
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.length > 0 &&
      a.every((file, i) => Array.isArray(file) && file.length === 5 && Array.isArray(b[i]) && b[i].length === 5 &&
        file.slice(0, 3).every((value, j) => value === b[i][j]));
  } catch { return false; }
}
function notify(message) {
  execFileSync(path.join(__dirname, '../../../build/macos/native-helper'), ['notify', message], { stdio: 'ignore', timeout: 35000 });
}
async function tick(state = DEFAULT_STATE, { now = Date.now, install = transaction.install, recover = transaction.recover,
  stopped = assertStopped, notifyUser = notify, getStamp = stamp, updaterBusy = sparkleBusy,
  restartApp = performRestart, installed = alreadyInstalled } = {}) {
  state = path.resolve(state);
  return withLock(state, async () => {
    const config = readOptional(configPath(state));
    if (!config.enabled) return { status: 'disabled' };
    const app = config.app;
    const previous = readOptional(statusPath(state));
    let latest = previous;
    const finish = (status, extra = {}) => {
      const value = { ...latest, status, checkedAt: new Date(typeof now === 'function' ? now() : now).toISOString(), ...extra };
      saveJson(statusPath(state), value);
      latest = value;
      return value;
    };
    if (!fs.existsSync(app)) return finish('waiting-for-app');
    let currentStamp;
    try { currentStamp = JSON.stringify(getStamp(app)); } catch { return finish('waiting-for-update'); }
    if (previous.successStamp === currentStamp && !previous.needsApply) return { status: 'idle' };
    let record;
    try { record = transaction.checkedRecord(state, app); }
    catch (error) {
      const result = finish('recovery-record-error', { error: error.message, rejectedStamp: currentStamp });
      if (previous.error !== error.message || previous.rejectedStamp !== currentStamp) {
        try { notifyUser(`Fast patch recovery needs attention. The app was not replaced.\n\n${error.message}`); } catch {}
      }
      return result;
    }
    const pendingRecovery = ['prepared', 'activated', 'rollback-pending'].includes(record?.phase);
    if (!pendingRecovery && previous.rejectedStamp === currentStamp) return { status: 'rejected-until-next-update' };
    if (updaterBusy(app)) return finish('waiting-for-update');
    // Finder can touch Info.plist after launch. Refresh the baseline only after
    // checking the marker, storage helper and content hashes, once per change.
    if (record?.phase === 'installed' && !previous.needsApply && previous.waitingStamp !== currentStamp &&
        timestampsOnly(previous.successStamp, currentStamp) && installed(app, state)) {
      try {
        if (JSON.stringify(getStamp(app)) !== currentStamp || updaterBusy(app)) return finish('waiting-for-update');
      } catch { return finish('waiting-for-update'); }
      return finish('installed', { successStamp: currentStamp, waitingStamp: null, attemptedStamp: null,
        rejectedStamp: null, needsApply: false, adoptUpdate: false, phase: null, error: null });
    }
    let adoptUpdate = false;
    try { stopped(app); } catch (error) {
      if (error.code === 'APP_RUNNING') {
        if (!pendingRecovery && previous.attemptedStamp !== currentStamp && !marker(app)) {
          adoptUpdate = Boolean(previous.successStamp);
          // Older worker upgrades discarded the status file; the durable installation record still identifies the previous build.
          if (!adoptUpdate && record?.phase === 'installed' && record.version && record.build) {
            try {
              const current = transaction.version(app);
              adoptUpdate = current.version !== record.version || current.build !== record.build;
            } catch { return finish('waiting-for-update', { error: null }); }
          }
        }
        if (!adoptUpdate) return finish('waiting-for-exit', { adoptUpdate: false, waitingStamp: currentStamp });
      } else {
        return finish('process-check-failed', { error: error.message });
      }
    }
    try {
      if (pendingRecovery) {
        const result = recover(app, state);
        const restoredStamp = JSON.stringify(getStamp(app));
        finish('recovered', { result, rejectedStamp: restoredStamp });
        try { notifyUser('An interrupted Fast patch was rolled back. The unmodified app for that version is available. Automatic retries are paused until the next update.'); } catch {}
        return { status: 'recovered', result };
      }
      let result;
      if (adoptUpdate) {
        result = await restartApp(app, state, {
          install: (app, state, options) => install(app, state, { ...options, model: config.model }),
          beforeQuit: () => {
            let changed = true;
            try { changed = JSON.stringify(getStamp(app)) !== currentStamp; } catch {}
            if (changed || updaterBusy(app)) {
              throw Object.assign(new Error('The official updater is still replacing the app.'), { code: 'UPDATE_IN_PROGRESS' });
            }
            finish('restarting', { attemptedStamp: currentStamp, adoptUpdate: false });
          },
          onPhase: phase => finish('restarting', { phase, error: null }),
        });
      } else {
        result = await install(app, state, { model: config.model });
      }
      if (!['installed', 'already-installed'].includes(result.status)) throw new Error(`Patch was not activated: ${result.status}`);
      return finish('installed', { result, successStamp: JSON.stringify(getStamp(app)), rejectedStamp: null,
        attemptedStamp: null, waitingStamp: null, adoptUpdate: false, needsApply: false, phase: null, error: null });
    } catch (error) {
      if (error.code === 'UPDATE_IN_PROGRESS') return finish('waiting-for-update');
      if (['APP_RUNNING', 'QUIT_TIMEOUT'].includes(error.code)) return finish('waiting-for-exit', { error: error.message });
      let failedStamp = currentStamp;
      try { failedStamp = JSON.stringify(getStamp(app)); } catch {}
      let pending = false;
      try { pending = transaction.checkedRecord(state, app)?.phase === 'rollback-pending'; } catch {}
      const result = finish(pending ? 'rollback-pending' : 'failed', { error: error.message, rejectedStamp: pending ? null : failedStamp });
      try {
        notifyUser(pending ? `Fast patch could not complete. Quit the app so recovery can finish.\n\n${error.message}` :
          `Fast could not be enabled for this version. The app update has been preserved or restored. This build will not be retried automatically.\n\n${error.message}`);
      } catch (notificationError) {
        result.notificationError = notificationError.message;
        saveJson(statusPath(state), result);
      }
      return result;
    }
  });
}

const servicePlist = () => path.join(os.homedir(), 'Library/LaunchAgents', `${LABEL}.plist`);
function assertServiceOwner(state) {
  if (!fs.existsSync(servicePlist())) return;
  const plist = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', servicePlist()], { encoding: 'utf8' }));
  if (plist.ProgramArguments?.at(-1) !== path.resolve(state)) throw new Error('The automatic service belongs to a different --state directory. Disable it using that directory first.');
}
function stopService(state) {
  assertServiceOwner(state);
  try { execFileSync('/bin/launchctl', ['print', service()], { stdio: 'ignore' }); }
  catch { return; }
  execFileSync('/bin/launchctl', ['bootout', service()], { stdio: 'pipe' });
}
function plistDefinition(node, worker, state) {
  return { Label: LABEL, ProgramArguments: [node, worker, 'watch', state], RunAtLoad: true,
    KeepAlive: { SuccessfulExit: false }, ThrottleInterval: 10,
    // Preparation gates Fast availability after updates; idle work is timer-driven.
    ProcessType: 'Interactive', LimitLoadToSessionType: 'Aqua',
    StandardOutPath: path.join(state, 'automatic.log'), StandardErrorPath: path.join(state, 'automatic-error.log'),
    EnvironmentVariables: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' } };
}
async function enable(state = DEFAULT_STATE, app = discoverApp(), { model } = {}) {
  requireMac();
  state = path.resolve(state);
  app = fs.realpathSync(app);
  const previous = readOptional(configPath(state));
  if (previous.app && previous.app !== app) throw new Error('Restore the previous app before selecting another app with a fresh --state directory.');
  const current = marker(app);
  if (current && current.patchId !== PATCH_ID) throw new Error('Restore the earlier fixed-version patch before enabling automatic patching.');
  if (!current) transaction.verify(app, true);
  fs.mkdirSync(state, { recursive: true, mode: 0o700 });
  return withLock(state, () => {
    const record = transaction.checkedRecord(state, app);
    signing.ensureIdentity(state, { expectedCertificateSha256: current?.signingCertificateSha256 ||
      record?.signingCertificateSha256 });
    const result = installAgent(state, app, model);
    // Setup may skip the entire install transaction on an already patched app.
    if (record?.phase === 'installed' && current?.id === record.id && transaction.same(record.backup, record.original)) {
      backups.pruneAppBackups(state, record);
    }
    return result;
  });
}
function installAgent(state, app, model) {
  stopStrayRestartJobs();
  stopService(state);
  const agent = path.join(state, 'agent');
  const staged = path.join(state, `.agent-${crypto.randomUUID()}`);
  fs.mkdirSync(staged, { mode: 0o700 });
  try {
    copyRuntime(staged, 'darwin');
    fs.mkdirSync(path.join(staged, 'runtime'));
    const bundledNode = path.join(app, 'Contents/Resources/cua_node/bin/node');
    const runtime = assertRuntime(fs.existsSync(bundledNode) ? bundledNode : process.execPath);
    fs.copyFileSync(runtime, path.join(staged, 'runtime/node'));
    fs.chmodSync(path.join(staged, 'runtime/node'), 0o755);
    assertRuntime(path.join(staged, 'runtime/node'));
    execFileSync(path.join(staged, 'runtime/node'), ['--check', path.join(staged, 'src/platforms/macos/automatic.cjs')]);
    const previousAgent = fs.existsSync(agent) ? `previous-agent-${Date.now()}` : null;
    if (previousAgent) fs.renameSync(agent, path.join(state, previousAgent));
    fs.renameSync(staged, agent);
    const dir = path.join(os.homedir(), 'Library/LaunchAgents');
    fs.mkdirSync(dir, { recursive: true });
    const plist = servicePlist();
    saveJson(plist, plistDefinition(path.join(agent, 'runtime/node'), path.join(agent, 'src/platforms/macos/automatic.cjs'), state));
    execFileSync('/usr/bin/plutil', ['-convert', 'xml1', plist]);
    execFileSync('/usr/bin/plutil', ['-lint', plist]);
    saveJson(configPath(state), { enabled: true, app, model, enabledAt: new Date().toISOString() });
    const previousStatus = readOptional(statusPath(state));
    saveJson(statusPath(state), { status: 'enabled', checkedAt: new Date().toISOString(),
      needsApply: marker(app)?.revision !== transaction.PATCH_REVISION || !storage.matchesMarker(state, app, marker(app)),
      ...(previousStatus.successStamp ? { successStamp: previousStatus.successStamp } : {}) });
    execFileSync('/bin/launchctl', ['bootstrap', `gui/${process.getuid()}`, plist]);
    if (previousAgent) backups.pruneAgentBackups(state, previousAgent);
    return { status: 'enabled', app, appliesOnExit: true,
      nextStep: 'Run launchers/macos/Apply and Restart.command to apply now and reopen the app automatically.' };
  } catch (error) {
    saveJson(configPath(state), { enabled: false, app, error: error.message });
    throw error;
  } finally { fs.rmSync(staged, { recursive: true, force: true }); }
}
function disableUnlocked(state) {
  requireMac();
  state = path.resolve(state);
  assertServiceOwner(state);
  const config = readOptional(configPath(state));
  fs.mkdirSync(state, { recursive: true, mode: 0o700 });
  saveJson(configPath(state), { ...config, enabled: false });
  stopStrayRestartJobs();
  stopService(state);
  const plist = servicePlist();
  if (fs.existsSync(plist)) fs.rmSync(plist);
  return { status: 'disabled' };
}
async function disable(state = DEFAULT_STATE) {
  requireMac();
  return withLock(path.resolve(state), () => disableUnlocked(state));
}
function status(state = DEFAULT_STATE) {
  return { configuration: readOptional(configPath(state)), lastCheck: readOptional(statusPath(state)),
    updateHook: readOptional(path.join(state, 'update-hook-status.json')),
    storageHelper: storage.configuration(state), storageAccess: readOptional(path.join(state, 'storage-status.json')),
    transaction: readOptional(transaction.recordPath(state)) };
}
async function restart(state = DEFAULT_STATE, app = discoverApp(), { getStamp = stamp, ensureIdentity = signing.ensureIdentity,
  stopJobs = stopStrayRestartJobs, ...options } = {}) {
  stopJobs();
  return withLock(state, async () => {
    ensureIdentity(state, { expectedCertificateSha256: marker(app)?.signingCertificateSha256 ||
      transaction.checkedRecord(state, app)?.signingCertificateSha256 });
    const previous = readOptional(statusPath(state));
    let attemptedStamp = previous.attemptedStamp;
    const onPhase = phase => {
      saveJson(statusPath(state), { ...previous, attemptedStamp, status: 'restarting', phase, checkedAt: new Date().toISOString() });
      options.onPhase?.(phase);
    };
    try {
      attemptedStamp = JSON.stringify(getStamp(app));
      const result = await performRestart(app, state, { ...options, onPhase });
      saveJson(statusPath(state), { status: 'installed', checkedAt: new Date().toISOString(),
        successStamp: JSON.stringify(getStamp(app)), result });
      return result;
    } catch (error) {
      let rejectedStamp;
      const waitingForExit = ['QUIT_TIMEOUT', 'APP_RUNNING'].includes(error.code);
      if (!waitingForExit) try { rejectedStamp = JSON.stringify(getStamp(app)); } catch {}
      saveJson(statusPath(state), { ...previous, attemptedStamp, status: waitingForExit ? 'waiting-for-exit' : 'failed', checkedAt: new Date().toISOString(),
        error: error.message, rejectedStamp, reopenedAfterFailure: error.reopenedAfterFailure });
      throw error;
    }
  });
}
async function restore(state = DEFAULT_STATE, app = discoverApp()) {
  return withLock(state, async () => {
    disableUnlocked(state);
    if (!marker(app) && !fs.existsSync(transaction.recordPath(state))) return { status: 'already-original' };
    return transaction.restore(app, state);
  });
}
module.exports = { tick, enable, disable, restore, status, stamp, configPath, statusPath, plistDefinition,
  restart, strayRestartLabels, stopStrayRestartJobs };
if (require.main === module) {
  const [command = 'status', state = DEFAULT_STATE] = process.argv.slice(2);
  Promise.resolve().then(() => {
    requireMac();
    if (command === 'watch') return require('./watch.cjs').watch(state);
    if (command === 'tick') return tick(state);
    throw new Error('Use cli.cjs for interactive commands.');
  }).then(result => { if (command !== 'tick') console.log(JSON.stringify(result, null, 2)); })
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
