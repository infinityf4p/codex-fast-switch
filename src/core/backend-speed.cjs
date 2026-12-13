// Serialized into the native local-backend launch function. Read credentials
// only to select API-key mode; never copy, log or send their contents anywhere.
function withApiSpeedCatalog(plan, options, source) {
  if (!plan || options.hostConfig.kind !== 'local' || source === 'override' || options.startupCommand ||
      typeof options.resourcesPath !== 'string' || typeof process.getBuiltinModule !== 'function' ||
      !plan.args.includes('app-server') || plan.args.some(arg => arg.includes('model_catalog_json'))) return plan;
  const fs = process.getBuiltinModule('fs'), path = process.getBuiltinModule('path'), os = process.getBuiltinModule('os');
  const env = plan.env ?? process.env;
  const home = env.CODEX_HOME || path.join(env.HOME || env.USERPROFILE || os.homedir(), '.codex');
  const file = path.join(options.resourcesPath, 'codex-fast-service-tiers.json');
  try {
    let auth = {};
    const authFile = path.join(home, 'auth.json');
    if (fs.existsSync(authFile)) auth = JSON.parse(fs.readFileSync(authFile, 'utf8'));
    if (auth.tokens || (auth.auth_mode && auth.auth_mode !== 'apikey') ||
        ![auth.OPENAI_API_KEY, env.OPENAI_API_KEY].some(key => typeof key === 'string' && key.trim())) return plan;
    // Respect an explicit catalog, including one defined in a profile. Unknown
    // or unreadable local configuration uses the original backend unchanged.
    for (const config of [path.join(home, 'config.toml'),
      ...(plan.cwd ? [path.join(plan.cwd, '.codex/config.toml')] : [])]) {
      if (fs.existsSync(config) && /^\s*(?:model_catalog_json\s*=|force_login_method\s*=\s*["']chatgpt["'])/m
        .test(fs.readFileSync(config, 'utf8'))) return plan;
    }
    if (!fs.existsSync(file)) return plan;
    return { ...plan, args: [...plan.args, '-c', `model_catalog_json=${JSON.stringify(file)}`] };
  } catch { return plan; }
}

function inject(source, fn) {
  const statement = fn.body.body.at(-1);
  if (statement.type !== 'ReturnStatement' || statement.argument?.type !== 'ObjectExpression' ||
      fn.params[0]?.type !== 'Identifier') throw new Error('Unknown backend launch result.');
  const result = statement.argument;
  const executable = result.properties.find(p => p.key.name === 'executablePath')?.value;
  if (executable?.type !== 'MemberExpression' || executable.object.type !== 'Identifier') throw new Error('Unknown backend executable binding.');
  return source.slice(fn.start, result.start) + `(${withApiSpeedCatalog.toString()})(${source.slice(result.start, result.end)},` +
    `${fn.params[0].name},${executable.object.name}.source)` + source.slice(result.end, fn.end);
}

// The minifier can reuse the options name for the flatMap callback parameter.
// Both variants keep their own before/after checks.
const launchResults = new Map([
  ['b26a8cc6cdd68b54fe4ec69ca8ac73ce24a26024ea9aff5d7f9e4b4afc574a1e', '88cb912ac3e9a38acd2cf614c04004bb3362d4cf5065d7e241b983eb412ae59a'],
  ['fd3067865d0a69916f1db5411fb6c5be6d2c95c639745ce171243c8de05a97fb', '9b0e1cbe47e8c935ce8f63b5a55cb93b7e77e070ab4a0ca4f94f81539db26879'],
]);

// Windows 29803 through 40556 use the same launch result in the main and
// standalone hosts. Only this expression is wrapped. Environment preparation,
// logging and the resolver implementation can change independently.
function recognizeLaunch(fn, recipe, { shape, nodePath }) {
  const [options, extra] = fn.params, statements = fn.body.body;
  if (fn.async || fn.generator || fn.params.length !== 2 || options.type !== 'Identifier' ||
      extra.type !== 'AssignmentPattern' || extra.left.type !== 'Identifier' ||
      extra.right.type !== 'ArrayExpression' || extra.right.elements.length ||
      statements.at(-1)?.type !== 'ReturnStatement') return null;
  const result = statements.at(-1).argument;
  const fingerprint = shape(result).fingerprint, patchedFingerprint = launchResults.get(fingerprint);
  if (!patchedFingerprint) return null;
  const [executable, args, env] = result.properties.map(p => p.value);
  const cli = executable.object.name;
  const [, startup, config, sandbox] = args.elements.map(item => item.argument);
  if (startup.left.expression.object.object.name !== options.name ||
      config.callee.object.name !== extra.left.name) return null;
  const declarations = statements.filter(s => s.type === 'VariableDeclaration').flatMap(s => s.declarations);
  const binding = name => {
    const items = declarations.filter(d => d.id.type === 'Identifier' && d.id.name === name);
    return items.length === 1 ? items[0].init : null;
  };
  const call = binding(cli);
  if (call?.type !== 'CallExpression' || call.arguments.length !== 1 ||
      !['Identifier', 'FunctionExpression'].includes(call.callee.type)) return null;
  const input = call.arguments[0], [spread, relocation] = input.properties || [];
  if (input.type !== 'ObjectExpression' || input.properties.length !== 2 ||
      spread.type !== 'SpreadElement' || spread.argument.type !== 'Identifier' || spread.argument.name !== options.name ||
      relocation.type !== 'Property' || relocation.computed || relocation.key.name !== 'allowRelocation' ||
      relocation.value.type !== 'Identifier') return null;
  const allowed = binding(relocation.value.name);
  if (allowed?.operator !== '==' || allowed.left.type !== 'Literal' || allowed.left.value !== null ||
      allowed.right.type !== 'MemberExpression' || allowed.right.computed || allowed.right.property.name !== 'startupCommand' ||
      allowed.right.object.name !== options.name || !binding(env.arguments[0].name) || !binding(sandbox.test.name)) return null;
  const walk = require('acorn-walk');
  const protectedNames = new Set([cli, options.name, extra.left.name, relocation.value.name]);
  let unsafe = false, checksSource = false;
  const changed = (node, ancestors) => {
    if (!['Identifier', 'MemberExpression'].includes(node.type)) return true;
    const name = node.type === 'Identifier' ? node.name : node.object.name;
    // Bundled helpers often reuse the parameter name in an inner block.
    return protectedNames.has(name) && !ancestors.some(block => block.type === 'BlockStatement' &&
      block !== fn.body && block.body.some(s => s.type === 'VariableDeclaration' && s.kind !== 'var' &&
        s.declarations.some(d => d.id.name === name)));
  };
  walk.ancestor(fn.body, {
    BinaryExpression(node) {
      if (node.operator === '!==' && node.left.value === 'override' && node.right.type === 'MemberExpression' &&
          !node.right.computed && node.right.object.name === cli && node.right.property.name === 'source') checksSource = true;
    },
    AssignmentExpression(node, ancestors) { if (changed(node.left, ancestors)) unsafe = true; },
    UpdateExpression(node, ancestors) { if (changed(node.argument, ancestors)) unsafe = true; },
    UnaryExpression(node, ancestors) { if (node.operator === 'delete' && changed(node.argument, ancestors)) unsafe = true; },
  }, { ...walk.base, Function() {} });
  if (unsafe || !checksSource) return null;
  return { ...recipe, fingerprint, fingerprintPath: nodePath(fn, result), patchedFingerprint };
}

module.exports = { withApiSpeedCatalog, inject, recognizeLaunch };
