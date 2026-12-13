const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { parse, shape, nodePath } = require('../../src/core/adaptive.cjs');
const { modules, collect, plan, validate } = require('../../src/core/rspack.cjs');

const source = 'function(name,{stripGptPrefix=false}={}){return stripGptPrefix?name.replace(/^GPT-/,""):name;}';
const patched = 'function(name,{stripGptPrefix=false}={}){return name;}';
const fingerprint = text => shape(parse(`(${text})`).body[0].expression).fingerprint;
const recipe = { kind: 'model-name', module: 'Label', scope: 'webview',
  fingerprint: fingerprint(source), patchedFingerprint: fingerprint(patched), path: ['body', 'body', 0, 'argument'] };
const chunk = (name, implementation = source) => ({ entry: `webview/assets/async/${name}.js`, scope: 'webview',
  source: `export const __rspack_esm_ids=[1];export const __webpack_modules__={Label(module,exports,require){exports.format=${implementation};},Other(){return 42;}};` });

test('Rspack applies every lazy copy and retains unrelated modules and native exports', async () => {
  const entries = [chunk('first'), chunk('second')];
  const result = await plan(entries, [recipe]);
  assert.equal(result.targets.length, 2);
  for (const target of result.targets) {
    const text = target.patched.toString();
    assert.equal(text, entries.find(e => e.entry === target.entry).source.replace(source, patched));
    const exported = {};
    const factory = modules(text).get('Label');
    vm.runInNewContext(`(function${text.slice(factory.start, factory.end)})(null,exports,null)`, { exports: exported });
    assert.equal(exported.format('GPT-6 Astra', { stripGptPrefix: true }), 'GPT-6 Astra');
  }
});

test('Rspack module IDs survive quote, binding and whitespace changes without using chunk names', () => {
  const entry = chunk('renamed');
  entry.source = entry.source.replace('Label(module', '"Label" ( module').replaceAll('name', 'modelName');
  assert.equal(collect([entry], [recipe]).length, 1);
  const table = modules('"use strict";exports.ids=[1],exports.modules={123(m){m.exports=42;}};');
  assert.equal(table.size, 1);
  assert.ok(table.has('123'));
});

test('Rspack rejects an unknown lazy copy, missing module, ambiguous target and duplicate registry key', async () => {
  await assert.rejects(plan([chunk('good'), chunk('changed', source.replace('replace(', 'replaceAll('))], [recipe]), /Cannot recognize/);
  await assert.rejects(plan([{ ...chunk('missing'), source: 'export const __webpack_modules__={};' }], [recipe]), /Missing Rspack/);
  const duplicate = chunk('ambiguous');
  duplicate.source = duplicate.source.replace('exports.format=', `exports.second=${source};exports.format=`);
  assert.throws(() => collect([duplicate], [recipe]), /Cannot recognize/);
  assert.throws(() => modules('export const __webpack_modules__={Label(){},Label(){}}'), /Duplicate Rspack/);
  assert.throws(() => modules('export const __webpack_modules__={["Label"](){}}'), /Unsupported Rspack/);
});

test('Rspack checks main and renderer independently and verifies the resulting function', async () => {
  const both = [recipe, { ...recipe, scope: 'main' }];
  await assert.rejects(plan([chunk('renderer')], both), /Missing Rspack.*main/);
  const main = { ...chunk('main'), entry: '.vite/build/chunk.js', scope: 'main' };
  assert.equal((await plan([main, chunk('renderer')], both)).targets.length, 2);
  await assert.rejects(plan([chunk('invalid')], [{ ...recipe, patchedFingerprint: 'invalid' }]), /Unexpected Rspack/);
});

test('Rspack accepts reviewed module variants without ignoring an unknown copy of either variant', async () => {
  const variants = [{ ...recipe, compatibleVariants: [{ module: 'OlderLabel' }] }];
  const older = { ...chunk('older'), source: chunk('older').source.replace('Label(', 'OlderLabel(') };
  assert.equal((await plan([older], variants)).targets.length, 1);
  assert.equal((await plan([older, chunk('newer')], variants)).targets.length, 2);
  const changed = { ...older, source: older.source.replace('replace(', 'replaceAll(') };
  await assert.rejects(plan([changed, chunk('good')], variants), /Cannot recognize/);
  await assert.rejects(plan([older, chunk('bad', source.replace('replace(', 'replaceAll('))], variants), /Cannot recognize/);
});

test('a shipped standalone app-server host must receive the speed adapter', async () => {
  const launcher = 'function launch(options){const cli=options.cli;return {executablePath:cli.executablePath,args:options.args,env:options.env}}';
  const fn = parse(launcher).body[0];
  const { inject } = require('../../src/core/backend-speed.cjs');
  const edited = inject(launcher, fn);
  const host = { entry: '.vite\\build\\app-server-host.js', scope: 'main', source: `${launcher};exports.launch=launch;` };
  const utility = { kind: 'api-ultrafast-backend', entry: '.vite/build/app-server-host.js', scope: 'main',
    fingerprint: shape(fn).fingerprint, patchedFingerprint: fingerprint(edited) };
  const recipes = [recipe, utility];
  const renderer = chunk('renderer');
  const other = { ...host, entry: '.vite/build/other.js' };
  assert.deepEqual((await plan([renderer, other], recipes)).targets.map(t => t.entry), [renderer.entry]);
  const result = await plan([renderer, host], recipes);
  assert.deepEqual(result.targets.map(t => t.entry), [renderer.entry, host.entry]);
  assert.equal(result.targets[1].patched.toString(), `${edited};exports.launch=launch;`);
  await assert.rejects(plan([renderer, { ...host, source: host.source.replace('options.env', 'options.other') }], recipes),
    /Cannot recognize Rspack api-ultrafast-backend in standalone entry/);
});

const launchPlan = `function launch(options, extra = []) {
  if (options.spawnInsideWsl) return null;
  let relocate = null == options.startupCommand;
  let cli = resolve({ ...options, allowRelocation: relocate });
  if (!cli) return null;
  let sandbox = "override" !== cli.source && options.hostConfig.kind === "local";
  let env = prepareEnvironment(options.hostConfig.codex_cli_command);
  if (options.optional) { let extra; extra = "inner"; env.channel = extra; }
  return {executablePath: cli.executablePath,
    args: [...cli.args, ...options.startupCommand?.args ?? [], ...extra.flatMap(v => ["-c", v]),
      ...sandbox ? ["-c", "features.windows_sandbox_service=true"] : []],
    env: (0, helpers.I)(env), cwd: "local" === options.hostConfig.kind ? cli.cwd : void 0};
}`;
const backends = require('../../src/core/rspack-recipes.json').filter(r => r.kind === 'api-ultrafast-backend');
const backendEntry = (body, rule) => ({ scope: 'main', entry: rule.entry ?? '.vite/build/startup.js',
  source: rule.entry ? body : `exports.modules={876543(m){${body};m.exports=launch;}};` });

test('the two backend launchers accept independent environment changes and wrap only the reviewed result', async () => {
  for (const rule of backends) {
    const body = launchPlan.replace('return {executablePath:', 'env.newSetting = readSetting(); return {executablePath:');
    const entry = backendEntry(body, rule);
    const result = await plan([entry], [rule]);
    const expected = require('../../src/core/backend-speed.cjs').inject(body, parse(body).body[0]);
    assert.equal(result.targets[0].patched.toString(), entry.source.replace(body, expected));
  }
});

test('launch compatibility requires matching options, override checks, executable and unmodified arguments', async () => {
  for (const body of [
    launchPlan.replace('...options,', '...other,'),
    launchPlan.replace('allowRelocation: relocate', 'allowRelocation: true'),
    launchPlan.replace('null == options.startupCommand', 'null != options.startupCommand'),
    launchPlan.replace('cli.source', 'other.source'),
    launchPlan.replace('...cli.args', '...other.args'),
    launchPlan.replace('...extra.flatMap', '...other.flatMap'),
    launchPlan.replace('options.startupCommand?.args', 'other.startupCommand?.args'),
    launchPlan.replace('env: (0, helpers.I)(env)', 'env: process.env'),
    launchPlan.replace('return {executablePath:', 'cli.source = "bundled"; return {executablePath:'),
    launchPlan.replace('return {executablePath:', 'extra = []; return {executablePath:'),
  ]) {
    for (const rule of backends) {
      await assert.rejects(plan([backendEntry(body, rule)], [rule]), /Cannot recognize Rspack api-ultrafast-backend/);
    }
  }
});

test('module discovery validates every relocated copy irrespective of order and rejects ambiguity', async () => {
  const rule = { ...recipe, anchors: ['stripGptPrefix', 'replace'] };
  const moved = name => ({ ...chunk(name), source: chunk(name).source.replace('Label(', 'Relocated(') });
  const good = moved('good');
  assert.equal((await plan([good, moved('second')], [rule])).targets.length, 2);
  const damaged = moved('damaged');
  damaged.source = damaged.source.replace('replace(', 'slice(');
  for (const entries of [[damaged, good], [good, damaged]]) {
    await assert.rejects(plan(entries, [rule]), /Cannot recognize.*Relocated/);
  }
  const ambiguous = { ...good, source: good.source.replace('Other(){return 42;}', `Other(m){m.format=${source};}`) };
  await assert.rejects(plan([ambiguous], [rule]), /Ambiguous Rspack/);
});

test('changed appearance falls back across all chunks without skipping required edits', async () => {
  const visual = { ...recipe, module: 'Style', appearance: 'model-name' };
  const first = chunk('first'), second = chunk('second');
  first.source = first.source.replace('Other(){return 42;}', `Style(m){m.style=${source};}`);
  second.source = second.source.replace('Other()', 'Style()');
  const result = await plan([first, second], [recipe, visual]);
  assert.deepEqual(result.compatibility.nativeAppearanceFeatures, ['model-name']);
  assert.equal(result.targets.length, 2);
  assert.ok(result.targets[0].patched.toString().includes(`m.style=${source}`));
  assert.ok(result.targets.every(t => t.patched.toString().includes(`exports.format=${patched}`)));
  await assert.rejects(plan([first, { ...second, source: second.source.replace('replace(', 'slice(') }], [recipe, visual]),
    /Cannot recognize.*Label/);
});

const submissionRule = require('../../src/core/rspack-recipes.json').find(r => r.kind === 'request' && r.scope === 'main');
const submission = require('../support/request-preparer.cjs')
  .replace('options == null', 'null == options')
  .replace('options.serviceTier == null', 'null == options.serviceTier')
  .replace("identity?.type === 'chatgpt'", "identity?.type === 'chatgpt' || identity?.type === 'amazonBedrock'");
const movedHost = body => ({ scope: 'main', entry: '.vite/build/host-new.js',
  source: `exports.modules={999991(m){${body};m.exports=prepareSubmission;}};` });

test('Rspack recognizes both saved lookup shapes despite new IDs, statement offsets and metadata', async () => {
  for (const byConversation of [false, true]) {
    const body = (byConversation ? submission.replace('conversation?.latestModel || null', 'threadId') : submission)
      .replace('let options', 'let extra = message.metadata; let options')
      .replace('rootTurnId: message.rootTurnId', 'extra, rootTurnId: message.rootTurnId');
    const entry = movedHost(body), result = await plan([entry], [submissionRule]);
    assert.equal(result.checks.length, 23);
    assert.equal(result.targets[0].patched.toString().replace(
      "(identity?.type === 'chatgpt' || identity?.type === 'amazonBedrock'||identity?.type===\"apiKey\")",
      "identity?.type === 'chatgpt' || identity?.type === 'amazonBedrock'"), entry.source);
  }
});

test('independent permission work may move ahead of the speed lookup in either process', async () => {
  const changed = submission.replace('conversation?.latestModel || null', 'threadId')
    .replace('let conversation = client.getConversation(threadId);', '')
    .replace('tier, permissions', 'permissions, tier')
    .replace('Promise.all([', 'Promise.all([settings.readNewSettings(), ')
    .replace('(), settings.readPermissionRefreshEnabled()', '()');
  for (const rule of require('../../src/core/rspack-recipes.json').filter(r => r.kind === 'request')) {
    const host = body => ({ ...movedHost(body), scope: rule.scope });
    const out = await plan([host(changed)], [rule]);
    assert.equal(out.checks.length, 23);
    assert.match(out.targets[0].patched.toString(), /settings\.readNewSettings\(\)/);
    for (const invalid of [
      changed.replace('permissions, tier', 'tier, permissions'),
      changed.replace('settings.readNewSettings()', '...settings.readNewSettings()'),
      changed.replace('settings.readNewSettings()', '...[]'),
      changed.replace('getAccount', 'getOtherAccount'),
    ]) await assert.rejects(plan([host(invalid)], [rule]), /Cannot recognize|Missing Rspack/);
  }
});

test('Rspack refuses changed selectors, input bindings and inconsistent submission routes', async () => {
  for (const changed of [
    submission.replace('amazonBedrock', 'unknown'),
    submission.replace('critical', 'background'),
    submission.replace('message.submissionOptions', 'other.submissionOptions'),
    submission.replace('client.getAccount', 'other.getAccount'),
    submission.replace('conversation?.latestModel || null', 'otherThread'),
    submission.replace('let resume', 'tier = null; let resume'),
    submission.replace('serviceTier: tier, input:', 'serviceTier: other, input:'),
    submission.replace('steer: {serviceTier: tier', 'steer: {serviceTier: different'),
    submission.replace('conversationId: threadId', 'conversationId: other'),
  ]) await assert.rejects(plan([movedHost(changed)], [submissionRule]), /Cannot recognize Rspack request/);
});

test('a required main module can move into the standalone app-server host registry', async () => {
  const requirement = { ...recipe, scope: 'main', module: '123', compatibleVariants: [{ module: '456' }] };
  const entry = { entry: '.vite/build/app-server-host.js', scope: 'main',
    source: `!function(){globalThis.debugId='fixture'}();(()=>{ var factories={456(m){m.exports=${source};}},cache={};module.exports=factories; })();` };
  const result = await plan([entry], [requirement]);
  assert.equal(result.targets.length, 1);
  assert.equal(result.targets[0].patched.toString(), entry.source.replace(source, patched));
  await assert.rejects(plan([{ ...entry, source: entry.source.replace('replace(', 'replaceAll(') }], [requirement]),
    /Cannot recognize Rspack model-name in module 456/);
  await assert.rejects(plan([{ ...entry, source: entry.source.replace('456(', '789(') }], [requirement]),
    /Missing Rspack model-name module 123 in main/);
});

test('a scope-hoisted app-server host replaces an absent required module', async () => {
  const declaration = source.replace('function(', 'function format(');
  const patchedDeclaration = patched.replace('function(', 'function format(');
  const host = { entry: '.vite\\build\\app-server-host.js', scope: 'main', source: `${declaration};exports.format=format;` };
  const main = { ...chunk('main'), entry: '.vite/build/chunk.js', scope: 'main' };
  const rule = { ...recipe, scope: 'main', standaloneFallback: { entry: '.vite/build/app-server-host.js',
    fingerprint: shape(parse(declaration).body[0]).fingerprint,
    patchedFingerprint: fingerprint(patchedDeclaration) } };
  const result = await plan([host], [rule]);
  assert.equal(result.targets[0].patched.toString(), `${patchedDeclaration};exports.format=format;`);
  assert.deepEqual((await plan([main, host], [rule])).targets.map(t => t.entry), [main.entry]);
  const broken = entry => ({ ...entry, source: entry.source.replace('replace(', 'replaceAll(') });
  await assert.rejects(plan([host, broken(main)], [rule]), /Cannot recognize Rspack model-name in module Label/);
  await assert.rejects(plan([broken(host)], [rule]), /Cannot recognize Rspack model-name in standalone entry/);
});

test('a reviewed native model query is retained byte for byte while other lazy modules are patched', async () => {
  const native = 'function(config){return {models:config.models,provider:config.provider};}';
  const query = { kind: 'api-configured-model', module: 'Catalog', scope: 'webview', fingerprint: 'older-query',
    compatibleVariants: [{ fingerprint: fingerprint(native), native: true, patchedFingerprint: fingerprint(native) }] };
  const entry = chunk('native-catalog');
  entry.source = entry.source.replace('Other(){return 42;}', `Catalog(m){m.exports=${native};}`);
  const result = await plan([entry], [recipe, query]);
  assert.equal(result.targets.length, 1);
  assert.equal(result.targets[0].patched.toString(), entry.source.replace(source, patched));
  await assert.rejects(plan([{ ...entry, source: entry.source.replace('config.provider', 'config.otherProvider') }],
    [recipe, query]), /Cannot recognize Rspack api-configured-model/);
});

test('request validation preserves conversation-based saved speed and explicit Standard/Fast/Ultrafast selections', async () => {
  const source = `function(client,saved){return async(conversationId,message)=>{
    const options=message.submissionOptions;
    const tier=await (async()=>{
      if(null==options)return saved(conversationId);
      if(null==options.serviceTier)return null;
      const {account}=await client.getAccount({priority:'critical'});
      return account?.type==='chatgpt'||account?.type==='amazonBedrock'||account?.type==='apiKey'?options.serviceTier:null;
    })();
    return {resume:{serviceTier:tier},start:{serviceTier:tier},steer:{serviceTier:tier}};
  }}`;
  const fn = parse(`(${source})`).body[0].expression;
  let condition;
  require('acorn-walk').simple(fn, { ConditionalExpression(node) { condition = node.test; } });
  const recipe = { kind: 'request', savedScope: 'conversation', path: nodePath(fn, condition) };
  const checks = await validate({ recipe, patchedFunction: source });
  assert.equal(checks.length, 23);
  assert.ok(checks.every(check => check.passed));
  await assert.rejects(validate({ recipe, patchedFunction: source.replace('saved(conversationId)', 'saved("wrong")') }),
    /Unknown saved-tier conversation argument/);
  await assert.rejects(validate({ recipe, patchedFunction: source.replace('||account?.type===\'apiKey\'', '') }),
    /request gate verification failed/);
});
