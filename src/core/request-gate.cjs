// Fingerprint only the reviewed service-tier selector. Changes to unrelated
// request metadata or bundled imports must not invalidate this auth edit.
const original = 'bf7cd7ba0318341b2fda688a3e1a84b3452dd6ae58aab8f515df997906a36453';
const patched = 'f2c596b6ec39138cfc62f3af609697d605a1fa3028829929e0f206a172824b2a';
// Rspack has two reviewed selectors. The saved lookup takes either the last
// model or the conversation ID. The enclosing request often gains other fields.
const rspackSelectors = [
  { fingerprint: 'dcde90a56b7b27e7fa2d3565ab76ca004d313ec0a872233e2a0cf6ded50e4ea1',
    patchedFingerprint: '0032dc904c047ea3755be925b99dc48d2123bd2cce08c485114265c61ccffc47' },
  { fingerprint: '98142a20320cb328eb2501298abbe6ca530aeee7559f996ae5db563b5270873a',
    patchedFingerprint: '416d8a99df1ab54cae79153c4eef264607f2a969d697f75e4993eda329fb849f', savedScope: 'conversation' },
];
// Pin the whole read method, including policy, model lookup and Copilot handling.
// The surrounding factory also contains independent write and settings methods.
const savedMethods = new Map([
  // The merged Windows main bundle calls its policy helpers directly.
  ['a58c8705d593c1bea892ed215464a27d05876c8b025b413f0881c6aafabf6b2e', '6365c822f770dc0cf8eaba7c621c222ee49dd9999ac9453f92f03d2cb765bb73'],
  ['e99a0ddfdf435806e2364b07f839040cee142df27743b463411f38e5e50144d8', '15e2ae121bc3f75b252fdf4adb78b7f26a0d450ee470d60cf7a0a9503477a714'],
  ['450914f49186f51307e0fd5663834b3c81929a6be8b0d3573a10e7e088c99112', 'b0a4e7b973c7690f5abc944c245d157eada117c9da2bc0ad96a4b515b43b0d18'],
  ['a6542139c06a583f89466550135b69d7cddf80896af4ad3fd703780fe7965b3f', 'eff7ee280cadc67de80caff84fd7749091f374b81fa48c472363f8aec6c1138c'],
]);
const member = (node, name) => node?.type === 'MemberExpression' && !node.computed && node.property.name === name;
const property = (node, name) => {
  const matches = node?.properties?.filter(p => p.type === 'Property' && !p.computed && (p.key.name || p.key.value) === name);
  return matches?.length === 1 ? matches[0].value : null;
};
const same = (node, name) => node?.type === 'Identifier' && node.name === name;
const literal = node => node?.type === 'Literal' ? node.value :
  node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : undefined;

function recognize(fn, recipe, { shape, nodePath }) {
  if (fn.params.length !== 5 || fn.params[0].type !== 'Identifier' || fn.params[2].type !== 'Identifier' ||
      fn.body.body?.length !== 1 || fn.body.body[0].type !== 'ReturnStatement') return null;
  const prepare = fn.body.body[0].argument;
  if (prepare?.type !== 'ArrowFunctionExpression' || !prepare.async || prepare.params.length !== 2 ||
      prepare.params.some(p => p.type !== 'Identifier') || prepare.body.type !== 'BlockStatement') return null;
  const declarations = prepare.body.body.filter(s => s.type === 'VariableDeclaration').flatMap(s => s.declarations);
  const binding = name => {
    const found = declarations.filter(d => same(d.id, name));
    return found.length === 1 ? found[0].init : null;
  };
  const selectors = [];
  const rspack = recipe.contract === 'rspack-submission';
  const selectorVariants = rspack ? rspackSelectors :
    [{ fingerprint: original, patchedFingerprint: patched }, ...(recipe.selectorVariants || [])];
  for (const declaration of declarations) {
    const all = declaration.init?.type === 'AwaitExpression' ? declaration.init.argument : null;
    if (declaration.id.type !== 'ArrayPattern' ||
        all?.type !== 'CallExpression' || !member(all.callee, 'all') || !same(all.callee.object, 'Promise') ||
        all.arguments.length !== 1 || all.arguments[0].type !== 'ArrayExpression') continue;
    // New independent async work may precede the tier lookup. Pair each call
    // with the destructured result in that exact slot. A spread breaks this mapping.
    const items = all.arguments[0].elements, candidates = [];
    for (let i = 0; i < (rspack ? items.length : 1); i++) {
      const call = items[i];
      if (call?.type !== 'CallExpression' || call.arguments.length || call.callee.type !== 'ArrowFunctionExpression') continue;
      const fingerprint = shape(call.callee).fingerprint;
      const variant = selectorVariants.find(v => v.fingerprint === fingerprint);
      if (variant) candidates.push({ index: i, selector: call.callee, selectorVariant: variant });
    }
    if (candidates.length > 1) throw new Error('Cannot uniquely recognize the request service-tier selector.');
    if (!candidates.length) continue;
    const { index, selector, selectorVariant } = candidates[0];
    if (declaration.id.elements[index]?.type !== 'Identifier' || items.slice(0, index).some(n => n?.type === 'SpreadElement')) continue;
    const statements = selector.body.body;
    const options = statements[0].test[rspack ? 'right' : 'left'].name;
    const saved = statements[0].consequent.argument;
    const account = statements[2].declarations[0].init.argument;
    const optionInput = binding(options);
    if (!same(account.callee.object, fn.params[0].name) || !same(saved.callee, fn.params[2].name) ||
        !member(optionInput, 'submissionOptions') || !same(optionInput.object, prepare.params[1].name)) continue;
    if (selectorVariant.savedScope === 'conversation') {
      if (!same(saved.arguments[0], prepare.params[0].name)) continue;
    } else {
      const conversationInput = binding(saved.arguments[0].left.expression.object.name);
      if (conversationInput?.type !== 'CallExpression' || !member(conversationInput.callee, 'getConversation') ||
          !same(conversationInput.callee.object, fn.params[0].name) || conversationInput.arguments.length !== 1 ||
          !same(conversationInput.arguments[0], prepare.params[0].name)) continue;
    }
    const result = prepare.body.body.at(-1);
    const submission = result?.type === 'ReturnStatement' ? property(result.argument, 'submission') : null;
    if (literal(property(result?.argument, 'status')) !== 'ready' || submission?.type !== 'ObjectExpression') continue;
    const resume = property(submission, 'resume'), start = property(submission, 'start'), steer = property(submission, 'steer');
    if (resume?.type !== 'Identifier' || start?.type !== 'Identifier') continue;
    const resumeInput = binding(resume.name), request = property(binding(start.name), 'request');
    const tier = declaration.id.elements[index].name;
    if (![resumeInput, request, steer].every(object => same(property(object, 'serviceTier'), tier)) ||
        !same(property(resumeInput, 'conversationId'), prepare.params[0].name) ||
        !same(property(request, 'threadId'), prepare.params[0].name)) continue;
    if (rspack) {
      // A matching return object is insufficient if its tier or source was
      // reassigned between selection and submission.
      const bindings = new Set([tier, options, resume.name, start.name, fn.params[0].name, fn.params[2].name,
        prepare.params[0].name, prepare.params[1].name]);
      const mutable = target => target.type === 'Identifier' ? bindings.has(target.name) :
        target.type !== 'MemberExpression' || member(target, 'serviceTier');
      let changed = false;
      const walk = require('acorn-walk');
      walk.simple(prepare.body, {
        AssignmentExpression(node) { if (mutable(node.left)) changed = true; },
        UpdateExpression(node) { if (mutable(node.argument)) changed = true; },
      }, { ...walk.base, Function() {} });
      if (changed) continue;
      selectors.push({ ...recipe, ...selectorVariant, fingerprintPath: nodePath(fn, selector),
        path: nodePath(fn, statements[3].argument.test) });
      continue;
    }
    selectors.push({ ...recipe, anyScope: false, scopes: ['webview', 'main'], allowValues: ['apiKey'],
      fingerprint: selectorVariant.fingerprint, patchedFingerprint: selectorVariant.patchedFingerprint,
      fingerprintPath: nodePath(fn, selector),
      allowsSingleScope: Boolean(recipe.anyScope && [recipe, ...(recipe.compatibleFingerprints || [])]
        .some(candidate => candidate.fingerprint === shape(fn).fingerprint)),
      path: nodePath(fn, statements[3].argument.test), validation: 'submission-service-tier', skipValidation: false, environment: [] });
  }
  if (selectors.length > 1) throw new Error('Cannot uniquely recognize the request service-tier selector.');
  return selectors[0] || null;
}

function recognizeSaved(fn, recipe, { shape, nodePath }) {
  const [client, context] = fn.params;
  const result = fn.body.body?.at(-1);
  if (fn.params.length !== 4 || client.type !== 'Identifier' || context.type !== 'ObjectPattern' ||
      context.properties[0]?.key?.name !== 'runtime' || result?.type !== 'ReturnStatement') return null;
  const read = property(result.argument, 'readServiceTier');
  if (read?.type !== 'FunctionExpression') return null;
  const fingerprint = shape(read).fingerprint, patchedFingerprint = savedMethods.get(fingerprint);
  if (!patchedFingerprint) return null;
  const call = read.body.body[1].argument.expressions[1];
  const [local, lookup, allowed] = call.arguments[3].body.body;
  if (!same(call.arguments[0].object, client.name) ||
      !same(local.test.right.argument.callee.object, property(context, 'runtime')?.name) ||
      !same(lookup.declarations[0].init.argument.callee.object, client.name)) return null;
  return { ...recipe, fingerprint, patchedFingerprint, fingerprintPath: nodePath(fn, read),
    path: nodePath(fn, allowed.argument) };
}

async function validate(match, { parse, at }) {
  const vm = require('node:vm');
  const selector = at(parse(match.patchedFunction).body[0], match.recipe.fingerprintPath);
  const statements = selector.body.body;
  const options = statements[0].test.left.name;
  const savedCall = statements[0].consequent.argument;
  const saved = savedCall.callee.name, conversation = savedCall.arguments[0].left.expression.object.name;
  const client = statements[2].declarations[0].init.argument.callee.object.name;
  const source = match.patchedFunction.slice(selector.start, selector.end);
  const results = [];
  for (const auth of ['apiKey', 'chatgpt', 'other', null]) for (const tier of ['priority', null, undefined]) {
    let queried = false;
    const context = { [options]: { serviceTier: tier }, [conversation]: { latestModel: 'configured-model' },
      [saved]: async () => { throw new Error('Unexpected saved-speed lookup.'); },
      [client]: { getAccount: async () => { queried = true; return { account: auth == null ? null : { type: auth } }; } } };
    const result = await vm.runInNewContext(`(${source})()`, context, { timeout: 1000 });
    const expected = tier != null && ['apiKey', 'chatgpt'].includes(auth) ? tier : null;
    if (result !== expected || queried !== (tier != null)) throw new Error('Request service-tier verification failed.');
    results.push({ kind: 'request', scope: match.scope, auth, tier: tier ?? null, passed: true });
  }
  for (const tier of ['priority', null]) {
    const result = await vm.runInNewContext(`(${source})()`, {
      [options]: null, [conversation]: { latestModel: 'configured-model' },
      [saved]: async model => { if (model !== 'configured-model') throw new Error('Saved model changed.'); return tier; },
      [client]: { getAccount: async () => { throw new Error('Saved-speed policy must remain authoritative.'); } },
    }, { timeout: 1000 });
    if (result !== tier) throw new Error('Saved service-tier delegation changed.');
    results.push({ kind: 'request', scope: match.scope, saved: true, tier, passed: true });
  }
  return results;
}

module.exports = { recognize, recognizeSaved, validate };
