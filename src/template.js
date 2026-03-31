// template.js — Template engine with variables, conditionals, loops, and filters
//
// Syntax:
//   {{ variable }}           — output variable (HTML-escaped)
//   {{ variable | filter }}  — apply filter
//   {{{ variable }}}         — raw output (no escaping)
//   {% if condition %}...{% endif %}
//   {% for item in list %}...{% endfor %}
//   {% include "partial" %}

const FILTERS = {
  upper: s => String(s).toUpperCase(),
  lower: s => String(s).toLowerCase(),
  capitalize: s => String(s).charAt(0).toUpperCase() + String(s).slice(1),
  trim: s => String(s).trim(),
  length: s => (Array.isArray(s) ? s : String(s)).length,
  reverse: s => Array.isArray(s) ? [...s].reverse() : String(s).split('').reverse().join(''),
  json: s => JSON.stringify(s),
  default: (s, args) => s == null || s === '' ? args[0] : s,
};

export class Template {
  constructor(source, { partials = {} } = {}) {
    this.source = source;
    this.partials = partials;
    this.tokens = tokenize(source);
  }

  render(data = {}) {
    return renderTokens(this.tokens, data, this.partials);
  }

  static registerFilter(name, fn) {
    FILTERS[name] = fn;
  }
}

// Tokenizer
function tokenize(source) {
  const tokens = [];
  let pos = 0;

  while (pos < source.length) {
    // Raw output {{{ }}}
    if (source.startsWith('{{{', pos)) {
      const end = source.indexOf('}}}', pos + 3);
      if (end === -1) throw new Error('Unclosed {{{ at ' + pos);
      tokens.push({ type: 'raw', expr: source.slice(pos + 3, end).trim() });
      pos = end + 3;
      continue;
    }

    // Tag {% %}
    if (source.startsWith('{%', pos)) {
      const end = source.indexOf('%}', pos + 2);
      if (end === -1) throw new Error('Unclosed {% at ' + pos);
      const tag = source.slice(pos + 2, end).trim();
      tokens.push(parseTag(tag));
      pos = end + 2;
      continue;
    }

    // Expression {{ }}
    if (source.startsWith('{{', pos)) {
      const end = source.indexOf('}}', pos + 2);
      if (end === -1) throw new Error('Unclosed {{ at ' + pos);
      tokens.push({ type: 'expr', expr: source.slice(pos + 2, end).trim() });
      pos = end + 2;
      continue;
    }

    // Text
    let nextTag = source.length;
    for (const marker of ['{{{', '{%', '{{']) {
      const idx = source.indexOf(marker, pos);
      if (idx >= 0 && idx < nextTag) nextTag = idx;
    }
    tokens.push({ type: 'text', value: source.slice(pos, nextTag) });
    pos = nextTag;
  }

  return tokens;
}

function parseTag(tag) {
  if (tag.startsWith('if ')) return { type: 'if', condition: tag.slice(3).trim() };
  if (tag === 'else') return { type: 'else' };
  if (tag === 'endif') return { type: 'endif' };
  if (tag.startsWith('for ')) {
    const match = tag.match(/^for\s+(\w+)\s+in\s+(.+)$/);
    if (!match) throw new Error(`Invalid for: ${tag}`);
    return { type: 'for', variable: match[1], iterable: match[2].trim() };
  }
  if (tag === 'endfor') return { type: 'endfor' };
  if (tag.startsWith('include ')) {
    const name = tag.slice(8).trim().replace(/^["']|["']$/g, '');
    return { type: 'include', name };
  }
  throw new Error(`Unknown tag: ${tag}`);
}

// Renderer
function renderTokens(tokens, data, partials) {
  let output = '';
  let i = 0;

  while (i < tokens.length) {
    const token = tokens[i];

    if (token.type === 'text') {
      output += token.value;
      i++;
    } else if (token.type === 'expr') {
      output += escape(evaluateExpr(token.expr, data));
      i++;
    } else if (token.type === 'raw') {
      output += String(evaluateExpr(token.expr, data));
      i++;
    } else if (token.type === 'if') {
      const { body, elseBody, endIndex } = collectBlock(tokens, i, 'endif');
      const condition = evaluateExpr(token.condition, data);
      if (condition) {
        output += renderTokens(body, data, partials);
      } else if (elseBody) {
        output += renderTokens(elseBody, data, partials);
      }
      i = endIndex + 1;
    } else if (token.type === 'for') {
      const { body, endIndex } = collectBlock(tokens, i, 'endfor');
      const list = evaluateExpr(token.iterable, data);
      if (Array.isArray(list)) {
        for (let idx = 0; idx < list.length; idx++) {
          const loopData = { ...data, [token.variable]: list[idx], loop: { index: idx, first: idx === 0, last: idx === list.length - 1, length: list.length } };
          output += renderTokens(body, loopData, partials);
        }
      }
      i = endIndex + 1;
    } else if (token.type === 'include') {
      const partial = partials[token.name];
      if (partial) {
        const tmpl = new Template(partial, { partials });
        output += tmpl.render(data);
      }
      i++;
    } else {
      i++;
    }
  }

  return output;
}

function collectBlock(tokens, startIndex, endTag) {
  let depth = 1;
  let i = startIndex + 1;
  const bodyTokens = [];
  let elseTokens = null;
  let inElse = false;

  while (i < tokens.length && depth > 0) {
    const t = tokens[i];
    if (t.type === 'if' || t.type === 'for') depth++;
    if (t.type === endTag && depth === 1) { depth--; break; }
    if (t.type === endTag) depth--;
    if (t.type === 'else' && depth === 1) {
      inElse = true;
      elseTokens = [];
      i++;
      continue;
    }

    if (inElse) elseTokens.push(t);
    else bodyTokens.push(t);
    i++;
  }

  return { body: bodyTokens, elseBody: elseTokens, endIndex: i };
}

function evaluateExpr(expr, data) {
  // Handle filters: variable | filter1 | filter2
  const parts = expr.split('|').map(s => s.trim());
  let value = resolve(parts[0], data);

  for (let i = 1; i < parts.length; i++) {
    const filterExpr = parts[i];
    const match = filterExpr.match(/^(\w+)(?:\((.+)\))?$/);
    if (!match) continue;
    const [, filterName, argsStr] = match;
    const filter = FILTERS[filterName];
    if (filter) {
      const args = argsStr ? argsStr.split(',').map(s => s.trim().replace(/^["']|["']$/g, '')) : [];
      value = filter(value, args);
    }
  }

  return value ?? '';
}

function resolve(path, data) {
  if (path === 'true') return true;
  if (path === 'false') return false;
  if (path === 'null') return null;
  if (/^\d+$/.test(path)) return parseInt(path);
  if (/^["'].*["']$/.test(path)) return path.slice(1, -1);

  // Handle comparisons
  for (const op of ['===', '!==', '==', '!=', '>=', '<=', '>', '<']) {
    if (path.includes(` ${op} `)) {
      const [left, right] = path.split(` ${op} `).map(s => resolve(s.trim(), data));
      switch (op) {
        case '===': case '==': return left == right;
        case '!==': case '!=': return left != right;
        case '>': return left > right;
        case '<': return left < right;
        case '>=': return left >= right;
        case '<=': return left <= right;
      }
    }
  }

  // Dot notation
  const parts = path.split('.');
  let value = data;
  for (const part of parts) {
    if (value == null) return undefined;
    value = value[part];
  }
  return value;
}

function escape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
