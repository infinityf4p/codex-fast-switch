// Native queries already support explicitly selected hidden models. Include
// the configured API-key model in that same set so settings and the composer
// see consistent speed metadata. This does not synthesize model list entries.
function includeConfigured(additional, authMethod, config) {
  const models = new Set(additional);
  if (authMethod === 'apikey' && typeof config?.model === 'string') models.add(config.model);
  return models;
}

function inject(source, fn) {
  const auth = fn.params[0]?.properties?.find(p => p.key.name === 'authMethod')?.value;
  const additions = [], configs = new Set();
  require('acorn-walk').simple(fn, {
    Property(node) {
      if (node.key.name === 'additionalAvailableModels' && node.value.type === 'NewExpression' &&
          node.value.callee.name === 'Set' && node.value.arguments.length === 1) additions.push(node.value);
    },
    MemberExpression(node) {
      if (node.property.name === 'model_catalog_json' && node.object.type === 'Identifier') configs.add(node.object.name);
    },
  });
  if (auth?.type !== 'Identifier' || additions.length !== 1 || configs.size !== 1) throw new Error('Unknown configured model query.');
  const set = additions[0], argument = set.arguments[0];
  return source.slice(fn.start, set.start) + `(${includeConfigured.toString()})(${source.slice(argument.start, argument.end)},` +
    `${auth.name},${[...configs][0]})` + source.slice(set.end, fn.end);
}

// Recent apps already supply provider-aware pagination. Keep this code native
// when only the surrounding query key, preferences or cache settings change.
function nativeQuery(fn, { shape }) {
  const get = (node, name) => {
    const fields = node?.properties?.filter(p => p.type === 'Property' && !p.computed && p.key.name === name);
    return fields?.length === 1 ? fields[0].value : null;
  };
  const options = fn.params[0], result = fn.body.body?.at(-1);
  if (options?.type !== 'ObjectPattern' || result?.type !== 'ReturnStatement') return false;
  const query = get(result.argument, 'queryFn'), select = get(result.argument, 'select');
  if (!query || !select || shape(query).fingerprint !== '6f9d0fac8ea08f5afb5b7153d5f9847b5c5e459734e9fb59bc2d4bd7343e4c00' ||
      !['1680434775cccdd29399f68ad257cadec5bc2db18ef184ce8e25f18f0fb6d365',
        '47c11964d4262fbff8f280b8187eb7ab4e91ef243c4e50adf94cc90ff4a25fc2'].includes(shape(select).fingerprint)) return false;
  const selection = select.body.properties[0].argument.arguments[0];
  const additional = get(selection, 'additionalAvailableModels').arguments[0];
  return additional.name === get(options, 'additionalAvailableModels')?.name &&
    get(selection, 'authMethod').name === get(options, 'authMethod')?.name;
}

module.exports = { includeConfigured, inject, nativeQuery };
