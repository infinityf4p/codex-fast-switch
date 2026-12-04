const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

function requireMac() {
  if (process.platform !== 'darwin') throw new Error('App patching and automatic monitoring currently support macOS only.');
}
function metadata(app) {
  requireMac();
  const plist = path.join(app, 'Contents/Info.plist');
  const read = key => execFileSync('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', plist], { encoding: 'utf8', stdio: 'pipe' }).trim();
  if (read('CFBundleIdentifier') !== 'com.openai.codex') throw new Error('The selected app is not the Codex desktop bundle (com.openai.codex).');
  const executable = read('CFBundleExecutable');
  if (!executable || executable === '.' || executable === '..' || path.basename(executable) !== executable) throw new Error('Invalid bundle executable.');
  return { executable };
}
function discoverApp(explicit) {
  requireMac();
  if (explicit) {
    const app = fs.realpathSync(path.resolve(explicit));
    metadata(app);
    return app;
  }
  const candidates = [];
  for (const dir of ['/Applications', path.join(os.homedir(), 'Applications')]) {
    for (const name of ['Codex.app', 'ChatGPT.app']) {
      const app = path.join(dir, name);
      if (!fs.existsSync(app)) continue;
      try { metadata(app); candidates.push(fs.realpathSync(app)); } catch {}
    }
  }
  const unique = [...new Set(candidates)];
  if (unique.length !== 1) throw new Error('Specify the Codex desktop bundle with --app "/path/to/Codex.app".');
  return unique[0];
}
const binaryPath = app => path.join(app, 'Contents/MacOS', metadata(app).executable);
const webviewArchivePath = app => path.join(app, 'Contents/Resources/webview.asar');
const identityFiles = app => ['Contents/Info.plist', `Contents/MacOS/${metadata(app).executable}`,
  'Contents/_CodeSignature/CodeResources', 'Contents/Resources/app.asar',
  ...fs.existsSync(webviewArchivePath(app)) ? ['Contents/Resources/webview.asar'] : [],
  ...fs.existsSync(path.join(app, 'Contents/Resources/codex-fast-service-tiers.json'))
    ? ['Contents/Resources/codex-fast-service-tiers.json'] : []];
function assertStopped(app) {
  const binary = binaryPath(app);
  const output = execFileSync('/bin/ps', ['-axo', 'command='], { encoding: 'utf8' });
  if (output.split('\n').some(line => line.trim() === binary || line.trim().startsWith(binary + ' '))) {
    throw Object.assign(new Error('The selected app is running. Fully quit it with Command-Q before applying or restoring the patch.'), { code: 'APP_RUNNING' });
  }
}
function isRunning(app) {
  try { assertStopped(app); return false; }
  catch (error) { if (error.code === 'APP_RUNNING') return true; throw error; }
}
function runningPids(app) {
  const binary = binaryPath(app);
  const output = execFileSync('/bin/ps', ['-axo', 'pid=,command='], { encoding: 'utf8' });
  return output.split('\n').flatMap(line => {
    const match = line.match(/^\s*(\d+)\s+(.*)$/);
    if (!match) return [];
    const command = match[2].trim();
    return command === binary || command.startsWith(binary + ' ') ? [Number(match[1])] : [];
  });
}
function forceQuit(app) {
  let signalled = 0;
  for (const pid of runningPids(app)) {
    try { process.kill(pid, 'SIGTERM'); signalled++; } catch (error) {
      if (!['ESRCH', 'EPERM'].includes(error.code)) throw error;
    }
  }
  return signalled;
}
function isSparkleUpdater(app, command) {
  const match = command.trim().match(/^(.*\/(?:Autoupdate|Updater\.app\/Contents\/MacOS\/Updater))(?:\s+(.*))?$/);
  if (!match) return false;
  const [, executable, args = ''] = match;
  if (executable.startsWith(path.posix.join(app, 'Contents/Frameworks/Sparkle.framework') + '/')) return true;
  // Sparkle copies Updater.app into its cache and passes the host app as its first argument.
  return executable.endsWith('/Updater.app/Contents/MacOS/Updater') && (args === app || args.startsWith(app + ' '));
}
function sparkleBusy(app) {
  if (process.platform !== 'darwin') return false;
  const output = execFileSync('/bin/ps', ['-wwaxo', 'command='], { encoding: 'utf8' });
  return output.split('\n').some(line => isSparkleUpdater(app, line));
}
function requestQuit(app) {
  execFileSync(path.join(__dirname, '../../../build/macos/native-helper'), ['quit', app], { stdio: 'pipe', timeout: 10000 });
}
function openApp(app) {
  execFileSync('/usr/bin/open', ['-a', app], { stdio: 'pipe', timeout: 30000 });
}
function assertRuntime(node) {
  const version = execFileSync(node, ['--version'], { encoding: 'utf8', timeout: 10000, env: { PATH: '/usr/bin:/bin' } }).trim();
  const [major, minor] = version.replace(/^v/, '').split('.').map(Number);
  if (!(major > 22 || (major === 22 && minor >= 12))) throw new Error('Node.js 22.12 or newer is required.');
  return node;
}
module.exports = { requireMac, metadata, discoverApp, binaryPath, webviewArchivePath, identityFiles, assertStopped, assertRuntime,
  isRunning, runningPids, forceQuit, isSparkleUpdater, sparkleBusy, requestQuit, openApp };
