const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { finished } = require('node:stream/promises');
const asar = require('@electron/asar');
const { NtExecutable, NtExecutableResource } = require('resedit');
const integrity = require('../../src/platforms/windows/integrity.cjs');
const platform = require('../../src/platforms/windows/platform.cjs');
const store = require('../../src/platforms/windows/store.cjs');
const cleanup = require('../../src/platforms/windows/cleanup.cjs');
const automatic = require('../../src/platforms/windows/automatic.cjs');
const { launch } = require('../../src/platforms/windows/cli.cjs');
const { planArchive } = require('../../src/core/adaptive.cjs');
const { snippets, recipes } = require('../support/fixtures.cjs');
const { sha256, patchArchive } = require('../../src/core/archive.cjs');

test('Windows PowerShell launcher resolves Node and runs the real CLI', { skip: process.platform !== 'win32' }, t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-fast-launcher-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const powershell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const result = spawnSync(powershell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
    path.join(__dirname, '../../launchers/windows/run.ps1'), 'status', '--state', path.join(root, 'State with spaces')],
  { input: '\n', encoding: 'utf8', windowsHide: true, timeout: 30000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const status = JSON.parse(result.stdout.trim());
  assert.equal(status.configuration, null);
  assert.equal(status.active, null);
  assert.equal(fs.existsSync(path.join(root, 'State with spaces')), false);
});

test('Windows tray activation preserves explicit profile paths without forwarding other arguments', { skip: process.platform !== 'win32' }, () => {
  const cases = [
    { line: '"C:\\Program Files\\Codex\\ChatGPT.exe" --lang=en-US', expected: '' },
    { line: 'ChatGPT.exe --user-data-dir="C:\\Profiles\\A & B" --lang=en-US', expected: '"--user-data-dir=C:\\Profiles\\A & B"' },
    { line: 'ChatGPT.exe --user-data-dir "C:\\Profiles\\Name With Spaces"', expected: '"--user-data-dir=C:\\Profiles\\Name With Spaces"' },
    { line: 'ChatGPT.exe "--user-data-dir=C:\\Profiles\\Name\\\\"', expected: '"--user-data-dir=C:\\Profiles\\Name\\\\"' },
    { line: 'ChatGPT.exe --user-data-dir=relative', rejected: true },
    { line: 'ChatGPT.exe --user-data-dir="C:\\Profiles\\bad\u001f"', rejected: true },
    { line: '', rejected: true },
  ];
  const encoded = Buffer.from(JSON.stringify(cases)).toString('base64');
  const source = path.join(__dirname, '../../src/platforms/windows/quit.cs').replaceAll("'", "''");
  const script = `$ErrorActionPreference='Stop'; Add-Type -Path '${source}';
    $cases=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}')) | ConvertFrom-Json;
    foreach($case in $cases) {
      if($case.rejected) {
        $rejected=$false;
        try { [void][CodexFastQuit]::ActivationArguments($case.line) } catch { $rejected=$true }
        if(-not $rejected) { throw 'Unsafe profile was accepted.' }
      } elseif([CodexFastQuit]::ActivationArguments($case.line) -cne $case.expected) { throw 'Profile arguments changed.' }
    }`;
  const powershell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const result = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { encoding: 'utf8', timeout: 30000, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

async function fixture(t, { split = false } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-fast-windows-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const source = path.join(root, 'Original app');
  const state = path.join(root, 'State with spaces');
  const unpacked = path.join(root, 'archive-source');
  const renderer = split ? path.join(root, 'webview-source') : unpacked;
  fs.mkdirSync(path.join(source, 'resources'), { recursive: true });
  fs.mkdirSync(unpacked, { recursive: true });
  fs.mkdirSync(path.join(renderer, 'webview/assets'), { recursive: true });
  fs.writeFileSync(path.join(renderer, 'webview/assets/main.js'), snippets.join('\n'));
  fs.writeFileSync(path.join(unpacked, 'untouched.txt'), 'preserve this content');
  async function build(version = '1') {
    fs.writeFileSync(path.join(unpacked, 'package.json'), JSON.stringify({ name: 'openai-codex-electron',
      version, codexBuildNumber: version, codexBuildFlavor: 'prod', codexWindowsPackageIdentity: 'OpenAI.Codex',
      codexWindowsPackagePublisher: 'CN=50BDFD77-8903-4850-9FFE-6E8522F64D5B' }));
    // ASAR returns its output stream before the final writes have finished.
    await finished(await asar.createPackage(unpacked, platform.archivePath(source)));
    if (split) await finished(await asar.createPackage(renderer, platform.webviewArchivePath(source)));
    const executable = NtExecutable.createEmpty(false, false);
    const resources = NtExecutableResource.from(executable);
    resources.replaceResourceEntryFromString('INTEGRITY', 'ELECTRONASAR', 1033,
      JSON.stringify(Object.entries(integrity.headerHashes(source)).map(([name, value]) =>
        ({ file: name.replaceAll('/', '\\'), alg: 'SHA256', value }))));
    resources.replaceResourceEntryFromString('UNRELATED', 'TEST', 1033, 'preserve this resource');
    resources.outputResource(executable);
    fs.writeFileSync(path.join(source, 'ChatGPT.exe'), Buffer.from(executable.generate()));
  }
  await build();
  for (const file of ['chrome.dll', 'resources/codex.exe', 'resources/owl-app.ini']) {
    fs.writeFileSync(path.join(source, file), `synthetic fixture: ${file}`);
  }
  fs.writeFileSync(path.join(source, 'owl-shell-runtime.json'), JSON.stringify({ schemaVersion: 1,
    platform: 'win32', arch: 'x64', msixPackageDependencies: [] }));
  const options = { verify: platform.metadata, stopped: () => {}, plan: archive => planArchive(archive, recipes), planUpdater: () => [] };
  const install = extra => store.withLock(state, () => store.install(source, state, { ...options, ...extra }));
  return { root, source, state, unpacked, build, options, install };
}

test('Windows install publishes a verified copy, preserves the source, and restores the original launch target', async t => {
  const f = await fixture(t);
  const original = platform.fingerprint(f.source);
  const result = await f.install();
  assert.equal(result.status, 'installed');
  assert.equal(result.checks, 12);
  assert.equal(platform.same(f.source, original), true);
  assert.notEqual(result.app, f.source);
  integrity.verify(result.app);
  assert.notDeepEqual(fs.readFileSync(path.join(result.app, 'ChatGPT.exe')), fs.readFileSync(path.join(f.source, 'ChatGPT.exe')));
  assert.equal(asar.extractFile(platform.archivePath(result.app), 'untouched.txt').toString(), 'preserve this content');
  assert.equal((await f.install()).status, 'already-installed');
  assert.equal(store.restore(f.state, f.options).status, 'restored');
  assert.equal(store.checkedActive(f.state), null);
  assert.equal(platform.same(f.source, original), true);
  assert.equal(fs.existsSync(result.app), true);
  assert.equal(store.restore(f.state, f.options).status, 'already-original');
});

test('Windows restart reuses the verified plan once and binds the updater to the published copy', async t => {
  const f = await fixture(t);
  let running = true, binding, report, scans = 0;
  const result = await launch(f.state, f.source, {
    restart: true, verify: f.options.verify,
    preflight: async (source, options) => {
      report = await store.doctor(source, { ...options, plan: file => { scans++; return f.options.plan(file); },
        planUpdater: (file, target) => { binding = target; return []; } });
      return report;
    },
    processes: () => running ? [{ path: platform.binaryPath(f.source) }] : [],
    quit: () => { assert.equal(scans, 1); running = false; },
    install: (source, state, options) => f.install({ ...options, plan: () => assert.fail('second scan after Quit') }),
    open: app => integrity.verify(app),
  });
  assert.equal(result.status, 'installed');
  assert.deepEqual(binding, { id: store.checkedActive(f.state).id, state: f.state });
  assert.equal(JSON.stringify(report).includes('patched'), false);
  store.restore(f.state, f.options);
  const next = await f.install({ preflight: report });
  assert.notEqual(next.app, result.app);
});

test('Windows preflight cannot be replayed from JSON, across states, or after a source replacement', async t => {
  const f = await fixture(t);
  for (const change of ['json', 'state', 'source']) {
    const state = change === 'state' ? path.join(f.root, 'Other') : f.state;
    let preflight = await store.doctor(f.source, { ...f.options, state });
    if (change === 'json') preflight = JSON.parse(JSON.stringify(preflight));
    if (change === 'source') await f.build('2');
    await assert.rejects(f.install({ preflight, plan: () => { throw new Error('fresh analysis'); } }), /fresh analysis/);
    assert.equal(store.checkedActive(f.state), null);
  }
  await assert.rejects(store.doctor(f.source, { ...f.options, state: f.state, plan: async archive => {
    fs.appendFileSync(path.join(f.source, 'chrome.dll'), 'replacement');
    return f.options.plan(archive);
  } }), /changed during the compatibility check/);
});

test('Windows rejects unknown backend speed metadata before copying or publishing an app', async t => {
  const f = await fixture(t);
  let copied = false;
  await assert.rejects(f.install({
    plan: async () => ({ targets: [{ kinds: ['api-ultrafast-backend'] }], checks: [] }),
    copy: () => { copied = true; },
  }), error => error.code === 'UNSUPPORTED_PATCH' && /bundled model metadata/.test(error.message));
  assert.equal(copied, false);
  assert.equal(store.checkedActive(f.state), null);
  assert.equal(fs.existsSync(path.join(f.state, 'versions')), false);
});

test('Windows archive hashes must match the executable resource and duplicate resources fail closed', async t => {
  const f = await fixture(t);
  integrity.verify(f.source);
  const executableFile = path.join(f.source, 'ChatGPT.exe');
  const parsed = integrity.read(fs.readFileSync(executableFile));
  parsed.resources.replaceResourceEntryFromString('INTEGRITY', 'ELECTRONASAR', 1033,
    JSON.stringify([{ file: 'resources\\app.asar', alg: 'SHA256', value: '0'.repeat(64) }]));
  parsed.resources.outputResource(parsed.executable);
  fs.writeFileSync(executableFile, Buffer.from(parsed.executable.generate()));
  assert.throws(() => integrity.verify(f.source), /does not match/);
  await assert.rejects(f.install(), /original Windows archive hash changed/);
  assert.equal(store.checkedActive(f.state), null);
  parsed.resources.replaceResourceEntryFromString('INTEGRITY', 'ELECTRONASAR', 0, '[]');
  parsed.resources.outputResource(parsed.executable);
  assert.throws(() => integrity.read(Buffer.from(parsed.executable.generate())), /uniquely identify/);
});

test('Windows split archives are patched and verified together, with stale main bytecode removed', async t => {
  const f = await fixture(t, { split: true });
  const main = '.vite/build/updater.js';
  const webview = 'webview/assets/main.js';
  const cache = '.owl-cjs-cache.json';
  fs.mkdirSync(path.join(f.unpacked, '.vite/build'), { recursive: true });
  fs.writeFileSync(path.join(f.unpacked, main), 'original updater');
  fs.writeFileSync(path.join(f.unpacked, cache), JSON.stringify({ [main]: 'stale', 'untouched.txt': 'keep' }));
  await f.build();
  const original = platform.fingerprint(f.source);
  const before = integrity.verify(f.source);
  const edit = (archive, entry, text) => ({ entry: path.normalize(entry),
    sourceSha256: sha256(asar.extractFile(archive, path.normalize(entry))), patched: Buffer.from(text) });
  const installed = await f.install({
    plan: async () => ({ splitWebview: true, targets: [edit(platform.webviewArchivePath(f.source), webview, 'patched UI')], checks: [] }),
    planUpdater: archive => [edit(archive, main, 'patched updater')],
  });
  const appArchive = platform.archivePath(installed.app);
  const webviewArchive = platform.webviewArchivePath(installed.app);
  const after = integrity.verify(installed.app);
  assert.notEqual(after.headerSha256, before.headerSha256);
  assert.notEqual(after.webviewHeaderSha256, before.webviewHeaderSha256);
  assert.equal(asar.extractFile(appArchive, path.normalize(main)).toString(), 'patched updater');
  assert.equal(asar.extractFile(webviewArchive, path.normalize(webview)).toString(), 'patched UI');
  assert.deepEqual(JSON.parse(asar.extractFile(appArchive, cache)), { 'untouched.txt': 'keep' });
  assert.equal(platform.same(f.source, original), true);
  const active = store.checkedActive(f.state);
  assert.equal(active.patched['resources/webview.asar'], sha256(fs.readFileSync(webviewArchive)));
  const parsed = integrity.read(fs.readFileSync(platform.binaryPath(installed.app)));
  parsed.manifest.push({ ...parsed.targets['resources/webview.asar'], file: 'Resources/WebView.asar' });
  parsed.resources.replaceResourceEntryFromString('INTEGRITY', 'ELECTRONASAR', 1033, JSON.stringify(parsed.manifest));
  parsed.resources.outputResource(parsed.executable);
  assert.throws(() => integrity.read(Buffer.from(parsed.executable.generate())), /ambiguous.*webview\.asar/);
  patchArchive(webviewArchive, webview, () => Buffer.from('tampered UI'));
  assert.throws(() => integrity.verify(installed.app), /does not match.*webview\.asar/);
  assert.equal(platform.same(installed.app, active.patched), false);
});

test('Windows CLI preserves the failure phase and message for diagnosis', { skip: process.platform !== 'win32' }, async t => {
  const f = await fixture(t);
  const original = platform.fingerprint(f.source);
  const result = spawnSync(process.execPath, [path.join(__dirname, '../../cli.cjs'), 'install', '--app', f.source, '--state', f.state],
    { encoding: 'utf8', timeout: 30000, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const recorded = store.readOptional(store.statusPath(f.state));
  assert.equal(recorded.status, 'failed');
  assert.equal(recorded.phase, 'verifying-source');
  assert.ok(recorded.message);
  assert.ok(recorded.checkedAt);
  assert.equal(store.checkedActive(f.state), null);
  assert.equal(platform.same(f.source, original), true);
  assert.throws(() => platform.native('signature', { files: [path.join(f.root, 'missing.exe')] }),
    error => error.code === 'WINDOWS_NATIVE_FAILED' && !error.message.includes('-Payload'));
});

test('Owl runtimes without an embedded manifest require signature verification and preserve executable bytes', async t => {
  const f = await fixture(t);
  const executableFile = path.join(f.source, 'ChatGPT.exe');
  const parsed = integrity.read(fs.readFileSync(executableFile));
  parsed.resources.entries.splice(parsed.resources.entries.indexOf(parsed.entry), 1);
  parsed.resources.outputResource(parsed.executable);
  fs.writeFileSync(executableFile, Buffer.from(parsed.executable.generate()));
  const original = fs.readFileSync(executableFile);
  let verified = 0;
  const options = { verifyRuntime: app => { assert.equal(app, f.source); verified++; } };
  const rejected = { verifyRuntime: () => { throw new Error('Invalid signature or mismatched runtime'); } };
  assert.throws(() => integrity.verify(f.source, rejected), { code: 'UNSUPPORTED_INTEGRITY' });
  const before = integrity.verify(f.source, options);
  assert.equal(before.mode, 'owl-runtime');
  patchArchive(platform.archivePath(f.source), 'untouched.txt', () => Buffer.from('patched resource'));
  const result = integrity.patch(f.source, before.headerSha256, options);
  assert.equal(result.mode, 'owl-runtime');
  assert.equal(result.executableSignature, 'valid-openai');
  assert.notEqual(result.headerSha256, before.headerSha256);
  assert.deepEqual(fs.readFileSync(executableFile), original);
  assert.equal(verified, 2);
  assert.throws(() => integrity.patch(f.source, before.headerSha256, rejected), { code: 'UNSUPPORTED_INTEGRITY' });
  assert.deepEqual(fs.readFileSync(executableFile), original);
});

test('a new official version gets a new generation without modifying the previous copy', async t => {
  const f = await fixture(t);
  const first = await f.install();
  const old = platform.fingerprint(first.app);
  await f.build('2');
  const second = await f.install();
  assert.notEqual(first.app, second.app);
  assert.equal(store.checkedActive(f.state).version, '2');
  assert.equal(platform.same(first.app, old), true);
  assert.equal(platform.metadata(f.source).version, '2');
});

test('recognition and copy failures leave the existing launch pointer unchanged', async t => {
  const f = await fixture(t);
  await f.install();
  const before = fs.readFileSync(store.activePath(f.state));
  await f.build('2');
  await assert.rejects(f.install({ plan: async () => { throw new Error('unsupported build'); } }), /unsupported build/);
  assert.deepEqual(fs.readFileSync(store.activePath(f.state)), before);
  await assert.rejects(f.install({ copy: () => { throw new Error('disk full'); } }), /disk full/);
  assert.deepEqual(fs.readFileSync(store.activePath(f.state)), before);
});

test('a source update or manual reopen during staging prevents publication', async t => {
  const f = await fixture(t);
  await f.install();
  const before = fs.readFileSync(store.activePath(f.state));
  await f.build('2');
  await assert.rejects(f.install({ onPhase: phase => {
    if (phase === 'patching') fs.appendFileSync(path.join(f.source, 'resources/owl-app.ini'), '\nupdated');
  } }), /updated during preparation/);
  assert.deepEqual(fs.readFileSync(store.activePath(f.state)), before);
  let checks = 0;
  await assert.rejects(f.install({ stopped: () => {
    if (++checks > 1) throw Object.assign(new Error('reopened'), { code: 'APP_RUNNING' });
  } }), { code: 'APP_RUNNING' });
  assert.deepEqual(fs.readFileSync(store.activePath(f.state)), before);
});

test('process exit immediately before publication leaves the previous generation recoverable', async t => {
  const f = await fixture(t);
  await f.install();
  const before = fs.readFileSync(store.activePath(f.state));
  await f.build('2');
  const child = spawnSync(process.execPath, ['-e', `
    const store = require('./src/platforms/windows/store.cjs');
    const platform = require('./src/platforms/windows/platform.cjs');
    const { planArchive } = require('./src/core/adaptive.cjs');
    const { recipes } = require('./test/support/fixtures.cjs');
    store.withLock(process.argv[2], () => store.install(process.argv[1], process.argv[2], {
      verify: platform.metadata, stopped: () => {}, plan: archive => planArchive(archive, recipes), planUpdater: () => [],
      onPhase: phase => { if (phase === 'prepared') process.exit(73); }
    })).catch(() => process.exit(1));
  `, f.source, f.state], { cwd: path.join(__dirname, '../..'), encoding: 'utf8', windowsHide: true });
  assert.equal(child.status, 73, child.stderr);
  assert.deepEqual(fs.readFileSync(store.activePath(f.state)), before);
  assert.equal((await f.install()).status, 'installed');
  assert.equal(store.checkedActive(f.state).version, '2');
});

test('unsupported runtime layouts, nested state, and path traversal records are rejected', async t => {
  const f = await fixture(t);
  assert.equal(platform.normalizeApp(path.join(f.source, 'ChatGPT.exe')), f.source);
  assert.throws(() => store.assertSeparate(f.source, path.join(f.source, 'state')), /separate/);
  assert.throws(() => store.assertSeparate(f.source, f.root), /separate/);
  fs.mkdirSync(f.state);
  store.saveJson(store.activePath(f.state), { patchId: store.PATCH_ID, id: '../escape', app: f.source });
  assert.throws(() => store.checkedActive(f.state), /Invalid/);
  fs.unlinkSync(path.join(f.source, 'owl-shell-runtime.json'));
  assert.throws(() => platform.metadata(f.source), /Owl desktop runtime only/);
});

test('tampered local copies cannot be reused or launched', async t => {
  const f = await fixture(t);
  const result = await f.install();
  fs.appendFileSync(path.join(result.app, 'ChatGPT.exe'), 'changed');
  await assert.rejects(f.install(), /copy has changed/);
  await assert.rejects(launch(f.state, f.source, { processes: () => [], open: () => assert.fail('must not launch') }), /copy has changed/);
});

test('Windows monitor adopts healthy copies and timestamp changes without a quit or another generation', async t => {
  const f = await fixture(t);
  await f.install();
  const active = store.checkedActive(f.state);
  store.saveJson(store.configPath(f.state), { enabled: true });
  const options = { resolve: () => f.source, stopped: () => assert.fail('must not wait for exit'),
    install: () => assert.fail('must not install again') };
  const check = async () => {
    const result = await automatic.tick(f.state, options);
    assert.equal(result.result.status, 'already-installed');
    assert.equal(result.successStamp, platform.stamp(f.source));
    assert.equal(result.activeId, active.id);
    assert.equal((await automatic.tick(f.state, options)).status, 'idle');
  };
  await check();
  const file = platform.archivePath(f.source), modified = fs.statSync(file).mtimeMs + 5000;
  fs.utimesSync(file, new Date(modified), new Date(modified));
  await check();
  assert.deepEqual(fs.readdirSync(path.join(f.state, 'versions')), [active.id]);
});

test('Windows monitor rejects racing updates, same-size replacements and invalid installed copies', async t => {
  const f = await fixture(t);
  await f.install();
  const active = store.checkedActive(f.state);
  store.saveJson(store.configPath(f.state), { enabled: true });
  const options = { resolve: () => f.source,
    stopped: () => { throw Object.assign(new Error('open'), { code: 'APP_RUNNING' }); },
    install: () => assert.fail('must not install while running') };
  let reads = 0;
  const race = await automatic.tick(f.state, { ...options, getStamp: app => reads++ ? 'changed' : platform.stamp(app) });
  assert.equal(race.status, 'waiting-for-update');
  assert.equal(race.successStamp, undefined);
  for (const file of [path.join(f.source, 'chrome.dll'), path.join(active.app, 'resources/codex-fast-switch.json'),
    path.join(active.app, 'resources/app.asar')]) {
    const original = fs.readFileSync(file);
    if (file.endsWith('.json')) store.saveJson(file, { ...store.readOptional(file), id: 'other' });
    else fs.writeFileSync(file, Buffer.alloc(original.length));
    const later = Date.now() + 5000;
    fs.utimesSync(file, new Date(later), new Date(later));
    store.saveJson(store.statusPath(f.state), { status: 'enabled' });
    assert.equal((await automatic.tick(f.state, options)).status, 'waiting-for-exit');
    assert.equal((await automatic.tick(f.state, options)).status, 'waiting-for-exit');
    assert.equal(store.readOptional(store.statusPath(f.state)).successStamp, undefined);
    fs.writeFileSync(file, original);
  }
});

test('Windows retains the previous working generation until the next copy is running and verified', async t => {
  const f = await fixture(t);
  const copies = [];
  for (const version of ['1', '2', '3']) {
    if (version !== '1') await f.build(version);
    await f.install();
    copies.push(store.checkedActive(f.state));
  }
  const [old, previous, active] = copies;
  const prune = (...running) => cleanup.prune(f.state, active, {
    processes: () => running.map(r => ({ path: platform.binaryPath(r.app) })),
  });
  assert.equal(active.previousId, previous.id);
  assert.equal(prune(), 'pending');
  assert.equal(prune(old, active), 'pending');
  const update = path.join(f.state, 'windows-update.json');
  store.saveJson(update, { status: 'reopening', fromId: old.id });
  assert.equal(prune(active), 'pending');
  fs.unlinkSync(update);
  const token = require('node:crypto').randomUUID();
  const ticket = require('../../src/platforms/windows/update-handoff.cjs').ticketPath(f.state, token);
  const now = Date.now();
  const tryCleanup = () => cleanup.prune(f.state, active, {
    processes: () => [{ path: platform.binaryPath(active.app) }], now: () => now,
  });
  const stale = { id: old.id, token, status: 'install', createdAt: now - 300001 };
  for (const invalid of [{ createdAt: null }, { createdAt: 0 }, { token: 'other' }, { id: 'invalid' },
    { status: 'unknown' }, { createdAt: now - 300000 }, { createdAt: now + 1 }]) {
    store.saveJson(ticket, { ...stale, ...invalid });
    assert.equal(tryCleanup(), 'pending');
  }
  fs.writeFileSync(ticket, '{');
  assert.equal(tryCleanup(), 'pending');
  store.saveJson(ticket, stale);
  const oldRoot = path.dirname(old.app);
  const extra = path.join(oldRoot, 'personal.txt');
  fs.writeFileSync(extra, 'not owned');
  prune(active);
  assert.ok(fs.existsSync(extra));
  fs.unlinkSync(extra);
  const file = path.join(previous.app, 'chrome.dll'), bytes = fs.readFileSync(file);
  fs.appendFileSync(file, 'changed');
  prune(active);
  assert.ok(fs.existsSync(old.app));
  fs.writeFileSync(file, bytes);
  const marker = path.join(old.app, 'resources/codex-fast-switch.json');
  const original = store.readOptional(marker);
  store.saveJson(marker, { ...original, id: active.id });
  prune(active);
  assert.ok(fs.existsSync(old.app));
  store.saveJson(marker, original);
  tryCleanup();
  assert.ok(fs.existsSync(ticket));
  assert.equal(fs.existsSync(oldRoot), false);
  assert.ok(platform.same(previous.app, previous.patched));
  assert.ok(platform.same(active.app, active.patched));
  assert.equal(store.checkedActive(f.state).id, active.id);
  assert.ok(platform.same(f.source, active.original));
});

test('Windows monitoring waits for exit and retries rejected builds only when the source changes', async t => {
  const f = await fixture(t);
  await f.install();
  store.saveJson(store.configPath(f.state), { enabled: true, source: f.source });
  let generation = 1;
  let calls = 0;
  const options = { resolve: () => f.source, getStamp: () => generation, stopped: () => {},
    install: async () => { calls++; throw Object.assign(new Error('unrecognized build'), { code: 'UNSUPPORTED_PATCH' }); } };
  assert.equal((await automatic.tick(f.state, { ...options, stopped: () => {
    throw Object.assign(new Error('running'), { code: 'APP_RUNNING' });
  } })).status, 'waiting-for-exit');
  assert.equal(calls, 0);
  assert.equal((await automatic.tick(f.state, options)).status, 'failed');
  assert.equal((await automatic.tick(f.state, options)).status, 'rejected-until-next-update');
  assert.equal(calls, 1);
  generation++;
  const success = { ...options, install: async () => { calls++; return { status: 'already-installed' }; } };
  assert.equal((await automatic.tick(f.state, success)).status, 'installed');
  assert.equal((await automatic.tick(f.state, success)).status, 'idle');
  assert.equal(calls, 2);
});

test('Windows restart cancellation never patches or force terminates the app', async t => {
  const f = await fixture(t);
  let time = 0;
  let quits = 0;
  await assert.rejects(launch(f.state, f.source, { restart: true, timeoutMs: 500,
    preflight: async () => {},
    processes: () => [{ path: platform.binaryPath(f.source) }], quit: () => { quits++; },
    now: () => time, wait: async ms => { time += ms; },
    install: () => assert.fail('must not install'), open: () => assert.fail('must not launch') }), { code: 'QUIT_TIMEOUT' });
  assert.equal(quits, 1);
  assert.equal(store.checkedActive(f.state), null);
});

test('Windows restart reopens the previous target after a failed installation', async t => {
  const f = await fixture(t);
  let running = true;
  const opened = [];
  await assert.rejects(launch(f.state, f.source, { restart: true,
    preflight: async () => {},
    processes: () => running ? [{ path: platform.binaryPath(f.source) }] : [],
    quit: () => { running = false; }, open: app => opened.push(app),
    install: async () => { throw new Error('unsupported update'); } }), /unsupported update/);
  assert.deepEqual(opened, [f.source]);
});
