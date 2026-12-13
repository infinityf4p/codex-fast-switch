const walk = require('acorn-walk');
const { parse, shape } = require('../../core/adaptive.cjs');
const signatures = require('./updater-interfaces.json');
const fragment = text => shape(parse(text).body[0].expression).fingerprint;
const idleCallback = fragment('()=>this.onIdleWindowsInstallRegistered?.()');
const macAbort = fragment('this.options.macIdleUpdateRecords?.finish("aborted")');
const callbacks = new Set(['onBeforeInstall', 'onInstallUpdatesAborted', 'onInstallReadinessChanged',
  'onDownloadProgressChanged', 'onInstallProgressChanged', 'onUpdateLifecycleStateChanged']);

const member = (node, key) => node?.type === 'MemberExpression' && !node.computed && node.property.name === key;
const own = (node, key) => member(node, key) && node.object.type === 'ThisExpression';
function some(root, type, predicate) {
  let found = false;
  walk.simple(root, { [type](node) { if (predicate(node)) found = true; } });
  return found;
}

// Rspack can reassign short export names when the dependency graph changes.
// Only canonicalize the three import positions in the reviewed initializer.
// Their arguments, receivers, store method and all other members stay pinned.
function normalizeWindowsImports(method) {
  const alias = (access, key) => {
    if (access?.type === 'MemberExpression' && !access.computed && access.object.type === 'Identifier' &&
        access.property.type === 'Identifier' && /^[a-zA-Z_$][\w$]{0,2}$/.test(access.property.name)) {
      access.property.name = key;
    }
  };
  const load = method.value.body.body[0]?.declarations?.[0]?.init;
  if (load?.type === 'CallExpression') alias(load.callee.expressions?.[1], 'w');
  walk.simple(method, { CallExpression(node) {
    if (node.arguments[0]?.value === 'codexWindowsPackageIdentity') alias(node.callee.expressions?.[1], 'C');
    if (member(node.callee, 'getWindowsStoreConfig')) alias(node.callee.object, 'x');
  } });
}

// Compare copies of the methods. Keep all policy checks, callback bodies,
// updater bindings, argument forwarding and failure paths in the fingerprint.
function signature(definition) {
  const method = structuredClone(definition);
  const name = method.key.name;
  if (name === 'initializeWindowsUpdater') {
    normalizeWindowsImports(method);
    const constructors = [];
    walk.simple(method, { NewExpression(node) {
      if (node.arguments[0]?.type === 'ObjectExpression' &&
          node.arguments[0].properties.some(p => p.key?.name === 'onInstallReadinessChanged')) constructors.push(node);
    } });
    if (constructors.length !== 1) return null;
    const options = constructors[0].arguments[0], fields = options.properties;
    if (!fields.every(p => p.type === 'Property' && p.kind === 'init' && !p.computed && p.key.type === 'Identifier') ||
        new Set(fields.map(p => p.key.name)).size !== fields.length) return null;
    const idle = fields.find(p => p.key.name === 'onIdleInstallRegistered');
    if (idle && shape(idle.value).fingerprint !== idleCallback) return null;
    // These callbacks only use their own parameters and this. Keep each full
    // body, but do not tie a local parameter name to an outer variable name.
    for (const field of fields) {
      if (callbacks.has(field.key.name)) field.value = { callbackFingerprint: shape(field.value).fingerprint };
    }
    options.properties = fields.filter(p => p !== idle)
      .sort((a, b) => a.key.name < b.key.name ? -1 : a.key.name > b.key.name ? 1 : 0);
    return shape(method).fingerprint;
  }
  if (name === 'installUpdatesIfAvailable') {
    const failure = method.value.body.body.at(-1)?.argument?.expressions;
    if (failure?.length === 4 && shape(failure[1]).fingerprint === macAbort) failure.splice(1, 1);
  }
  // Only the literal message may change. Keep the receiver, log arguments
  // and expressions with side effects in the comparison.
  walk.simple(method, { CallExpression(node) {
    const message = node.arguments[0];
    if (member(node.callee, 'error') && own(node.callee.object, 'logger') &&
        (message?.type === 'Literal' && typeof message.value === 'string' ||
         message?.type === 'TemplateLiteral' && !message.expressions.length)) {
      node.arguments[0] = { type: 'Literal', value: '' };
    }
  } });
  return shape(method).fingerprint;
}

function supportsContract(body) {
  const definitions = body.body.filter(node => node.type === 'MethodDefinition' && !node.computed);
  const names = ['initializeWindowsUpdater', 'setUpdateReady', 'setUpdateLifecycleState',
    'getIsUpdateReady', 'checkForUpdates', 'installUpdatesIfAvailable'];
  if (names.some(name => definitions.filter(node => node.key.name === name).length !== 1)) return false;
  if (definitions.some(node => names.includes(node.key.name) && (node.static || node.kind !== 'method'))) return false;
  // Keep initialization and install parameters paired. A changed modern
  // interface must never fall through to the legacy, zero-argument adapter.
  if (definitions.some(d => ['installUpdatesIfAvailable', 'checkForUpdates'].includes(d.key.name) && d.value.params.length)) {
    const actual = Object.fromEntries(definitions.filter(d => names.includes(d.key.name)).map(d => [d.key.name, signature(d)]));
    const matches = contract => Object.entries(contract).every(([key, value]) => actual[key] === value);
    return matches(signatures.common) && signatures.operations.some(matches);
  }
  const methods = Object.fromEntries(definitions.map(node => [node.key.name, node.value]));
  const ready = methods.setUpdateReady.params[0], lifecycle = methods.setUpdateLifecycleState.params[0];
  if (ready?.type !== 'Identifier' || lifecycle?.type !== 'Identifier' ||
      methods.setUpdateReady.params.length !== 1 || methods.setUpdateLifecycleState.params.length !== 1) return false;

  const storesValue = (fn, parameter) => some(fn, 'AssignmentExpression', node => node.operator === '=' &&
    node.left.type === 'MemberExpression' && node.left.object.type === 'ThisExpression' &&
    node.right.type === 'Identifier' && node.right.name === parameter.name);
  const notifies = (fn, callback, parameter) => some(fn, 'CallExpression', node => member(node.callee, callback) &&
    own(node.callee.object, 'options') && node.arguments.length === 1 &&
    node.arguments[0].type === 'Identifier' && node.arguments[0].name === parameter.name);
  if (!storesValue(methods.setUpdateReady, ready) || !storesValue(methods.setUpdateLifecycleState, lifecycle) ||
      !notifies(methods.setUpdateReady, 'onUpdateReadyChanged', ready) ||
      !notifies(methods.setUpdateLifecycleState, 'onUpdateLifecycleStateChanged', lifecycle)) return false;
  const returned = methods.getIsUpdateReady.body.body;
  if (returned.length !== 1 || returned[0].type !== 'ReturnStatement' ||
      returned[0].argument?.type !== 'MemberExpression' || returned[0].argument.object.type !== 'ThisExpression') return false;
  const readyField = returned[0].argument;
  if (!some(methods.setUpdateReady, 'AssignmentExpression', node => node.operator === '=' &&
    own(node.left, readyField.property.name) && node.right.type === 'Identifier' && node.right.name === ready.name)) return false;

  for (const name of ['checkForUpdates', 'installUpdatesIfAvailable']) {
    if (methods[name].params.length || !some(methods[name], 'CallExpression', node => member(node.callee, name) &&
      own(node.callee.object, 'updater') && node.arguments.length === 0)) return false;
  }
  const initializer = methods.initializeWindowsUpdater;
  if (!initializer.async || initializer.params.length !== 0) return false;
  for (const [callback, setter] of [['onUpdateReadyChanged', 'setUpdateReady'],
    ['onUpdateLifecycleStateChanged', 'setUpdateLifecycleState']]) {
    if (!some(initializer, 'Property', node => !node.computed && (node.key.name || node.key.value) === callback &&
      node.value.params?.length === 1 && node.value.params[0].type === 'Identifier' &&
      some(node.value, 'CallExpression', call => own(call.callee, setter) && call.arguments.length === 1 &&
        call.arguments[0].type === 'Identifier' && call.arguments[0].name === node.value.params[0].name))) return false;
  }
  const bindings = [];
  walk.simple(initializer, { AssignmentExpression(node) {
    if (node.operator === '=' && own(node.left, 'updater') && node.right.type === 'Identifier') bindings.push(node.right.name);
  } });
  if (new Set(bindings).size !== 1) return false;
  return ['initialize', 'hasUpdater', 'getIsUpdateReady'].every(name => some(initializer, 'CallExpression', node =>
    member(node.callee, name) && node.callee.object.type === 'Identifier' &&
    node.callee.object.name === bindings[0] && node.arguments.length === 0));
}

module.exports = { supportsContract };
