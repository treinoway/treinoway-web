import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// why: `new URL(rel, import.meta.url)` is rewritten by Vite into an asset URL, so resolve with node:path.
const HERE = dirname(fileURLToPath(import.meta.url));
const CSS_PATH = resolve(HERE, '../index.css');
const INDEX_HTML_PATH = resolve(HERE, '../../index.html');
const ROOT_FONT_SIZE_PX = 16;
const SKIPPED_AT_RULES = new Set(['keyframes', '-webkit-keyframes', 'font-face', 'page', 'property', 'counter-style', 'font-feature-values']);

let cachedCss = null;
let cachedParsed = null;

// Returns the contents of src/index.css, read once per test file.
export function loadCss() {
  if (cachedCss === null) cachedCss = readFileSync(CSS_PATH, 'utf8');
  return cachedCss;
}

// Returns the contents of index.html at the repository root.
export function loadIndexHtml() {
  return readFileSync(INDEX_HTML_PATH, 'utf8');
}

// Collapses runs of whitespace to one space and trims.
function collapse(text) {
  return text.replace(/\s+/g, ' ').trim();
}

// Normalises a selector so callers can match regardless of spacing.
function normaliseSelector(selector) {
  return collapse(selector);
}

// Loose form of a media condition for substring matching (no whitespace, lower case).
function looseMedia(text) {
  return text.replace(/\s+/g, '').toLowerCase();
}

// Removes /* */ comments while leaving string literals untouched.
function stripComments(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      const end = skipString(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (ch === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      i = close === -1 ? text.length : close + 2;
      out += ' ';
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

// Returns the index just past the string literal that starts at `start`.
function skipString(text, start) {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length && text[i] !== quote) {
    i += text[i] === '\\' ? 2 : 1;
  }
  return Math.min(i + 1, text.length);
}

// Splits `text` on `separator` only where it is outside strings, parens and brackets.
function splitTopLevel(text, separator) {
  const parts = [];
  let depth = 0;
  let current = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      const end = skipString(text, i);
      current += text.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '(' || ch === '[') depth += 1;
    if ((ch === ')' || ch === ']') && depth > 0) depth -= 1;
    if (ch === separator && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
    i += 1;
  }
  parts.push(current);
  return parts;
}

// Finds the next top-level `{`, `;` or `}` from `start`, skipping strings and parens.
function findBoundary(text, start) {
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipString(text, i);
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (depth === 0 && (ch === '{' || ch === ';' || ch === '}')) return i;
    i += 1;
  }
  return text.length;
}

// Returns the index of the `}` that closes the block opened at `open`.
function findBlockEnd(text, open) {
  let depth = 0;
  let i = open;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipString(text, i);
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return text.length;
}

// Parses a declaration block body into a { prop: value } map (nested blocks ignored).
function parseDecls(body) {
  const decls = {};
  const flat = removeNestedBlocks(body);
  for (const chunk of splitTopLevel(flat, ';')) {
    const colon = chunk.indexOf(':');
    if (colon === -1) continue;
    const rawProp = chunk.slice(0, colon).trim();
    const value = collapse(chunk.slice(colon + 1));
    if (!rawProp || !value) continue;
    const prop = rawProp.startsWith('--') ? rawProp : rawProp.toLowerCase();
    decls[prop] = value;
  }
  return decls;
}

// Drops any `{ ... }` sub-blocks from a declaration body.
function removeNestedBlocks(body) {
  let out = '';
  let i = 0;
  while (i < body.length) {
    const ch = body[i];
    if (ch === '"' || ch === "'") {
      const end = skipString(body, i);
      out += body.slice(i, end);
      i = end;
    } else if (ch === '{') {
      i = findBlockEnd(body, i) + 1;
      out += ';';
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

// Combines an outer media context with a nested @media condition.
function combineMedia(outer, inner) {
  if (outer === null || outer === undefined) return inner;
  return `${outer} and ${inner}`;
}

// Recursively walks a block of CSS, pushing rules and @media params into `state`.
function walk(text, media, state) {
  let i = 0;
  while (i < text.length) {
    const boundary = findBoundary(text, i);
    const prelude = collapse(text.slice(i, boundary));
    if (boundary >= text.length) return;
    if (text[boundary] !== '{') {
      i = boundary + 1;
      continue;
    }
    const close = findBlockEnd(text, boundary);
    const body = text.slice(boundary + 1, close);
    handleBlock(prelude, body, media, state);
    i = close + 1;
  }
}

// Dispatches one `prelude { body }` block to the right handling.
function handleBlock(prelude, body, media, state) {
  if (!prelude.startsWith('@')) {
    const selectors = splitTopLevel(prelude, ',').map(normaliseSelector).filter(Boolean);
    if (selectors.length === 0) return;
    state.rules.push({ selectors, decls: parseDecls(body), media, order: state.rules.length });
    return;
  }
  const match = /^@([\w-]+)\s*(.*)$/.exec(prelude);
  const name = match[1].toLowerCase();
  const params = collapse(match[2]);
  if (SKIPPED_AT_RULES.has(name)) return;
  if (name === 'media') {
    state.media.push(params);
    walk(body, combineMedia(media, params), state);
  } else if (name === 'container') {
    walk(body, `@container ${params}`, state);
  } else {
    walk(body, media, state);
  }
}

// Parses CSS text into rules ({ selectors, decls, media, order }) and @media params.
export function parseCss(text) {
  const state = { rules: [], media: [] };
  walk(stripComments(text), null, state);
  return state;
}

// Returns the parse of `opts.css` when given, else the cached parse of src/index.css.
function parsed(opts = {}) {
  if (typeof opts.css === 'string') return parseCss(opts.css);
  if (cachedParsed === null) cachedParsed = parseCss(loadCss());
  return cachedParsed;
}

// Lists every style rule of src/index.css (or `opts.css`) in source order.
export function cssRules(opts = {}) {
  return parsed(opts).rules;
}

// Merges the declarations of every rule listing exactly `selector` in the given media context.
export function declsFor(selector, { media, css } = {}) {
  const wanted = normaliseSelector(selector);
  const mediaNeedle = typeof media === 'string' ? looseMedia(media) : null;
  const merged = {};
  for (const rule of cssRules({ css })) {
    if (!rule.selectors.includes(wanted)) continue;
    if (mediaNeedle === null && rule.media !== null) continue;
    if (mediaNeedle !== null && (rule.media === null || !looseMedia(rule.media).includes(mediaNeedle))) continue;
    Object.assign(merged, rule.decls);
  }
  return merged;
}

// True when any rule, in any media context, lists exactly `selector`.
export function hasSelector(selector, { css } = {}) {
  const wanted = normaliseSelector(selector);
  return cssRules({ css }).some((rule) => rule.selectors.includes(wanted));
}

// Lists every @media params string in source order.
export function mediaQueries({ css } = {}) {
  return parsed({ css }).media;
}

// Converts a CSS length (px, rem, unitless 0 or var() of :root tokens) to pixels; NaN when unresolvable.
export function pxValue(value, { css } = {}) {
  return resolvePx(value, declsFor(':root', { css }), 0);
}

// Resolves one value against the :root custom properties, following var() chains.
function resolvePx(value, rootVars, depth) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || depth > 20) return NaN;
  const text = value.replace(/!important/i, '').trim();
  const number = /^(-?\d*\.?\d+)(px|rem)?$/i.exec(text);
  if (number) {
    const amount = parseFloat(number[1]);
    const unit = (number[2] || '').toLowerCase();
    if (unit === 'px') return amount;
    if (unit === 'rem') return amount * ROOT_FONT_SIZE_PX;
    return amount === 0 ? 0 : NaN;
  }
  const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.*))?\)$/.exec(text);
  if (!ref) return NaN;
  if (ref[1] in rootVars) return resolvePx(rootVars[ref[1]], rootVars, depth + 1);
  return ref[2] === undefined ? NaN : resolvePx(ref[2], rootVars, depth + 1);
}
