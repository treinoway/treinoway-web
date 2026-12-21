import { cssRules, declsFor } from '../cssContract';

// Properties whose computed value is inherited from the parent when no rule sets them.
const INHERITED = new Set(['overflow-wrap', 'word-break', 'white-space', 'hyphens']);
const BOX_SIDES = ['top', 'right', 'bottom', 'left'];
const FLEX_WRAP_KEYWORDS = new Set(['wrap', 'nowrap', 'wrap-reverse']);
const ROOT_FONT_SIZE_PX = 16;

// Splits `text` on whitespace that is outside parentheses.
function splitSpaces(text) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of text.trim()) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (/\s/.test(ch) && depth === 0) {
      if (current) parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

// Splits `text` on commas that are outside parentheses.
function splitCommas(text) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current.trim());
  return parts.filter(Boolean);
}

// Expands the 1-4 value box shorthand (padding/margin) into its four longhands.
function expandBox(prefix, value) {
  const parts = splitSpaces(value);
  const [top, right = top, bottom = top, left = right] = parts;
  return Object.fromEntries(BOX_SIDES.map((side, index) => [`${prefix}-${side}`, [top, right, bottom, left][index]]));
}

// Expands the shorthands the responsive contracts read into longhands; other properties pass through.
function expandDeclaration(prop, value) {
  const important = /!important\s*$/i.test(value);
  const clean = value.replace(/!important\s*$/i, '').trim();
  let longhands;
  if (prop === 'padding' || prop === 'margin') longhands = expandBox(prop, clean);
  else if (prop === 'overflow') {
    const [x, y = x] = splitSpaces(clean);
    longhands = { 'overflow-x': x, 'overflow-y': y };
  } else if (prop === 'flex-flow') {
    longhands = {};
    for (const token of splitSpaces(clean)) longhands[FLEX_WRAP_KEYWORDS.has(token) ? 'flex-wrap' : 'flex-direction'] = token;
  } else if (prop === 'word-wrap') longhands = { 'overflow-wrap': clean };
  else longhands = { [prop]: clean };
  return Object.entries(longhands).map(([name, longValue]) => ({ name, value: longValue, important }));
}

// Finds the index of the `)` closing the `(` at `open`.
function closingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return text.length;
}

// Adds two [a, b, c] specificity triples.
function addSpecificity(left, right) {
  return [left[0] + right[0], left[1] + right[1], left[2] + right[2]];
}

// Returns the larger of two [a, b, c] specificity triples.
function maxSpecificity(left, right) {
  return compareSpecificity(left, right) >= 0 ? left : right;
}

// Orders two [a, b, c] specificity triples (negative, zero or positive).
function compareSpecificity(left, right) {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

// Specificity of a pseudo-class with arguments (:is/:not/:has take their most specific argument, :where none).
function functionalPseudoSpecificity(name, args) {
  if (name === 'where') return [0, 0, 0];
  if (['is', 'not', 'has', 'matches'].includes(name)) {
    return splitCommas(args).map(specificity).reduce(maxSpecificity, [0, 0, 0]);
  }
  return [0, 1, 0];
}

// CSS specificity [ids, classes/attributes/pseudo-classes, types/pseudo-elements] of one complex selector.
export function specificity(selector) {
  let total = [0, 0, 0];
  let i = 0;
  const ident = (start) => {
    let end = start;
    while (end < selector.length && /[\w-]/.test(selector[end])) end += 1;
    return end;
  };
  while (i < selector.length) {
    const ch = selector[i];
    if (ch === '#') {
      total = addSpecificity(total, [1, 0, 0]);
      i = ident(i + 1);
    } else if (ch === '.') {
      total = addSpecificity(total, [0, 1, 0]);
      i = ident(i + 1);
    } else if (ch === '[') {
      total = addSpecificity(total, [0, 1, 0]);
      i = selector.indexOf(']', i) + 1 || selector.length;
    } else if (ch === ':' && selector[i + 1] === ':') {
      total = addSpecificity(total, [0, 0, 1]);
      i = ident(i + 2);
      if (selector[i] === '(') i = closingParen(selector, i) + 1;
    } else if (ch === ':') {
      const end = ident(i + 1);
      const name = selector.slice(i + 1, end).toLowerCase();
      if (selector[end] === '(') {
        const close = closingParen(selector, end);
        total = addSpecificity(total, functionalPseudoSpecificity(name, selector.slice(end + 1, close)));
        i = close + 1;
      } else {
        total = addSpecificity(total, [0, 1, 0]);
        i = end;
      }
    } else if (/[a-zA-Z]/.test(ch)) {
      total = addSpecificity(total, [0, 0, 1]);
      i = ident(i);
    } else {
      i += 1;
    }
  }
  return total;
}

// True when one media feature such as `(min-width: 768px)` holds for the viewport.
function featureHolds(feature, viewport) {
  const match = /^\(\s*([\w-]+)\s*:\s*([^)]+?)\s*\)$/.exec(feature);
  if (!match) return false;
  const [, name, rawValue] = match;
  const value = rawValue.toLowerCase();
  if (name === 'min-width' || name === 'max-width') {
    const px = lengthPx(value);
    if (Number.isNaN(px)) return false;
    return name === 'min-width' ? viewport.width >= px : viewport.width <= px;
  }
  if (name === 'pointer' || name === 'any-pointer') return value === viewport.pointer;
  if (name === 'hover' || name === 'any-hover') return value === (viewport.pointer === 'fine' ? 'hover' : 'none');
  return false;
}

// True when a (possibly nested, `and`-joined) media context applies to the viewport; container and unknown queries never apply.
export function mediaApplies(media, viewport) {
  if (media === null || media === undefined) return true;
  if (media.startsWith('@container')) return false;
  return splitCommas(media).some((query) =>
    query
      .split(/\s+and\s+/i)
      .map((part) => part.trim().replace(/^(only\s+)?(screen|all)$/i, ''))
      .filter(Boolean)
      .every((part) => featureHolds(part, viewport))
  );
}

// Viewport description used to resolve media queries: width in px and primary pointer.
export function viewportOf(width, pointer = width < 768 ? 'coarse' : 'fine') {
  return { width, pointer };
}

// True when `element` matches `selector`; pseudo-elements and selectors jsdom cannot parse never match.
function safeMatches(element, selector) {
  if (selector.includes('::')) return false;
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

const applicableByViewport = new Map();

// Style rules whose media context applies to the viewport, memoised per viewport.
function applicableRules(viewport) {
  const key = `${viewport.width}|${viewport.pointer}`;
  if (!applicableByViewport.has(key)) {
    const rules = cssRules().filter((rule) => mediaApplies(rule.media, viewport));
    applicableByViewport.set(key, rules.map((rule) => ({ ...rule, selectors: rule.selectors.filter((selector) => !selector.includes('::')) })));
  }
  return applicableByViewport.get(key);
}

/**
 * Cascaded (not inherited) declarations of src/index.css for `element` at the viewport, by specificity, importance and order.
 * @param {Element} element element attached to a document
 * @param {{ width: number, pointer: string }} viewport see viewportOf
 * @returns {Record<string, string>} longhand property → winning value
 */
export function cascadedStyle(element, viewport) {
  const winners = {};
  for (const rule of applicableRules(viewport)) {
    const matching = rule.selectors.filter((selector) => safeMatches(element, selector));
    if (matching.length === 0) continue;
    const ruleSpecificity = matching.map(specificity).reduce(maxSpecificity, [0, 0, 0]);
    for (const [prop, value] of Object.entries(rule.decls)) {
      for (const longhand of expandDeclaration(prop, value)) {
        const current = winners[longhand.name];
        const beats =
          !current ||
          (longhand.important && !current.important) ||
          (longhand.important === current.important && compareSpecificity(ruleSpecificity, current.specificity) >= 0);
        if (beats) winners[longhand.name] = { ...longhand, specificity: ruleSpecificity };
      }
    }
  }
  return Object.fromEntries(Object.entries(winners).map(([name, winner]) => [name, winner.value]));
}

/**
 * Computed value of `prop` for `element`, following inheritance for inherited properties up to (and including) `boundary`.
 * @param {Element} element element attached to a document
 * @param {string} prop longhand property name
 * @param {{ width: number, pointer: string }} viewport see viewportOf
 * @param {Element} [boundary] last ancestor consulted for inherited properties
 * @returns {string|undefined} the value, or undefined when no rule sets it
 */
export function computedValue(element, prop, viewport, boundary) {
  let node = element;
  while (node) {
    const value = cascadedStyle(node, viewport)[prop];
    if (value !== undefined && value !== 'inherit' && value !== 'unset') return value;
    if (!INHERITED.has(prop) && value !== 'inherit') return undefined;
    if (node === boundary) return undefined;
    node = node.parentElement;
  }
  return undefined;
}

// True when long unbroken words (emails, URLs) can break inside `element` and also shrink its min-content width.
export function breaksLongWords(element, viewport, boundary) {
  const overflowWrap = computedValue(element, 'overflow-wrap', viewport, boundary);
  const wordBreak = computedValue(element, 'word-break', viewport, boundary);
  return overflowWrap === 'anywhere' || wordBreak === 'break-word' || wordBreak === 'break-all';
}

// Resolves a length (px, rem, unitless 0, var() of :root tokens, calc() with + - * /) to pixels; NaN when unresolvable.
export function lengthPx(value) {
  if (typeof value !== 'string') return NaN;
  const parser = { text: value.trim().replace(/!important$/i, '').trim(), pos: 0, vars: declsFor(':root'), depth: 0 };
  const result = parseSum(parser);
  skipSpaces(parser);
  return parser.pos === parser.text.length ? result : NaN;
}

// Advances the parser past whitespace.
function skipSpaces(parser) {
  while (parser.pos < parser.text.length && /\s/.test(parser.text[parser.pos])) parser.pos += 1;
}

// Parses `a + b - c` of products.
function parseSum(parser) {
  let total = parseProduct(parser);
  for (;;) {
    skipSpaces(parser);
    const op = parser.text[parser.pos];
    if (op !== '+' && op !== '-') return total;
    parser.pos += 1;
    const next = parseProduct(parser);
    total = op === '+' ? total + next : total - next;
  }
}

// Parses `a * b / c` of factors.
function parseProduct(parser) {
  let total = parseFactor(parser);
  for (;;) {
    skipSpaces(parser);
    const op = parser.text[parser.pos];
    if (op !== '*' && op !== '/') return total;
    parser.pos += 1;
    const next = parseFactor(parser);
    total = op === '*' ? total * next : total / next;
  }
}

// Parses a number with optional px/rem unit, a parenthesised sum, calc() or var().
function parseFactor(parser) {
  skipSpaces(parser);
  const rest = parser.text.slice(parser.pos);
  const number = /^(-?\d*\.?\d+)(px|rem)?/i.exec(rest);
  if (number) {
    parser.pos += number[0].length;
    const amount = parseFloat(number[1]);
    return number[2] && number[2].toLowerCase() === 'rem' ? amount * ROOT_FONT_SIZE_PX : amount;
  }
  const fn = /^(calc|var)?\(/i.exec(rest);
  if (!fn) {
    parser.pos = parser.text.length + 1;
    return NaN;
  }
  const open = parser.pos + fn[0].length - 1;
  const close = closingParen(parser.text, open);
  const inner = parser.text.slice(open + 1, close);
  parser.pos = close + 1;
  if (fn[1] && fn[1].toLowerCase() === 'var') return resolveVar(inner, parser);
  return nestedLength(inner, parser);
}

// Resolves `--token[, fallback]` against the :root custom properties.
function resolveVar(inner, parser) {
  const [name, ...fallback] = splitCommas(inner);
  if (parser.depth > 20) return NaN;
  const value = name in parser.vars ? parser.vars[name] : fallback.join(', ');
  return nestedLength(value, parser);
}

// Evaluates a nested expression with the same :root variables.
function nestedLength(text, parser) {
  const nested = { text: text.trim(), pos: 0, vars: parser.vars, depth: parser.depth + 1 };
  if (!nested.text) return NaN;
  const result = parseSum(nested);
  skipSpaces(nested);
  return nested.pos === nested.text.length ? result : NaN;
}

// Number of columns of a grid-template-columns value (repeat(N, …) counted; auto-fit/auto-fill → NaN).
export function trackCount(value) {
  if (value === undefined || value === 'none') return 0;
  return splitSpaces(value).reduce((count, token) => {
    const repeat = /^repeat\(\s*([^,]+),/i.exec(token);
    if (!repeat) return count + 1;
    const times = Number(repeat[1]);
    return Number.isInteger(times) ? count + times : NaN;
  }, 0);
}

// Minimum track size of an auto-fit/auto-fill `repeat(auto-…, minmax(min, …))` value, in px; NaN otherwise.
export function autoRepeatMinPx(value) {
  const match = /repeat\(\s*auto-(?:fit|fill)\s*,\s*(.*)\)\s*$/i.exec(value || '');
  if (!match) return NaN;
  const track = match[1].trim();
  const minmax = /^minmax\((.*)\)$/i.exec(track);
  if (!minmax) return lengthPx(track);
  return lengthPx(splitCommas(minmax[1])[0]);
}

// Mounts an HTML fixture in the document and returns its first element (call unmountFixtures afterwards).
export function mountFixture(html) {
  const host = document.createElement('div');
  host.setAttribute('data-css-fixture', '');
  host.innerHTML = html.trim();
  document.body.appendChild(host);
  return host.firstElementChild;
}

// Removes every fixture mounted by mountFixture.
export function unmountFixtures() {
  document.querySelectorAll('[data-css-fixture]').forEach((host) => host.remove());
}
