import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SRC = resolve(ROOT, 'src');
const CSS_FILE = 'src/index.css';
const TEST_DIRS = new Set(['test', 'test-utils']);
const TYPE_SCALE_PX = [12, 14, 16, 20, 24, 32, 48];
const ALLOWED_WEIGHTS = new Set(['400', '600', '700', 'normal', 'bold', 'inherit', 'initial', 'unset']);
const LEGACY_NAME = /--(?:(?:md|color|brand|stadium|shadow-brand)-[\w-]+|radius-(?:brand|stat)(?![\w-]))/g;
const PRIMITIVE_NAME = /--primitive-[\w-]+/g;
const LEGACY_SIZE_NAME = /--font-(?!size-|family)[\w-]*-size(?![\w-])/g;
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const FIXED_LENGTH = /(?:^|[^\w.-])(-?\d*\.?\d+(?:px|rem|pt|vw|vh))\b/i;
const DEVIATION = /deviation:\s*[^\s*]/;
// Hex here is data, not styling: the official Google logo and the brand colour a trainer picks (<input type="color"> only takes hex).
const HEX_DATA_FILES = new Set([
  'src/components/GoogleIcon.jsx',
  'src/pages/trainer/TrainerBranding.jsx',
  'src/pages/trainer/BrandingColorPicker.jsx',
  'src/pages/trainer/BrandingPreview.jsx',
]);

// Same text with every non-newline character replaced, so offsets and line numbers stay valid.
const blank = (text) => text.replace(/[^\n]/g, ' ');

// Returns a function giving the 1-based line of an offset.
const lineFinder = (text) => {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (offset) => {
    let [low, high] = [0, starts.length - 1];
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (starts[middle] <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
};

/**
 * Lists every declaration of a stylesheet with its line and innermost selector.
 * @param {string} css stylesheet text
 * @returns {{ prop: string, value: string, selector: string, line: number, deviates: boolean }[]} declarations in source order
 */
const cssDeclarations = (css) => {
  const lineOf = lineFinder(css);
  const deviationLines = new Set();
  const text = css
    .replace(/\/\*[\s\S]*?\*\//g, (comment, offset) => {
      if (DEVIATION.test(comment)) deviationLines.add(lineOf(offset + comment.length - 1) + 1);
      return blank(comment);
    })
    .replace(/"[^"\n]*"|'[^'\n]*'|url\([^)]*\)/g, blank);

  const [declarations, blocks] = [[], []];
  let start = 0;
  for (const { 0: boundary, index } of text.matchAll(/[{};]/g)) {
    const chunk = text.slice(start, index);
    const body = chunk.trim();
    const colon = body.indexOf(':');
    if (boundary === '{') blocks.push(body.replace(/\s+/g, ' '));
    else if (blocks.length > 0 && colon > 0) {
      const line = lineOf(start + chunk.search(/\S/));
      declarations.push({
        prop: body.slice(0, colon).trim(),
        value: body.slice(colon + 1).replace(/!important/i, '').replace(/\s+/g, ' ').trim(),
        selector: blocks.at(-1),
        line,
        deviates: deviationLines.has(line),
      });
    }
    if (boundary === '}') blocks.pop();
    start = index + 1;
  }
  return declarations;
};

// Follows var() chains through the :root tokens until a plain value.
const resolveToken = (value, tokens, depth = 0) => {
  const name = /^var\(\s*(--[\w-]+)/.exec(value)?.[1];
  return name && tokens.has(name) && depth < 10 ? resolveToken(tokens.get(name), tokens, depth + 1) : value;
};

// True for a size written with a fixed unit, or with a variable outside the --font-size-* scale.
const isOffScaleSize = (value) => FIXED_LENGTH.test(value)
  || [...value.matchAll(/var\(\s*(--[\w-]+)/g)].some(([, name]) => !/^--font-size-\d+$/.test(name));

// Size and weight parts of a font-size, font-weight or font declaration.
const typeParts = ({ prop, value }) => {
  if (prop === 'font-size') return { size: value };
  if (prop === 'font-weight') return { weight: value };
  if (prop === 'font') return { size: value, weight: /(?:^|\s)([1-9]\d{0,3}|lighter|bolder)(?=\s)/.exec(value)?.[1] };
  return {};
};

/**
 * Offences of a stylesheet against AC9 (tokens) and AC10 (type scale).
 * @param {string} css stylesheet text
 * @returns {{ legacy: string[], hex: string[], sizes: string[], weights: string[] }} one line of text per offence
 */
const cssOffences = (css) => {
  const declarations = cssDeclarations(css);
  const tokens = new Map(declarations.filter(({ selector }) => selector === ':root').map(({ prop, value }) => [prop, value]));
  const offences = { legacy: [], hex: [], sizes: [], weights: [] };

  declarations.forEach((declaration) => {
    const { prop, value, selector, line, deviates } = declaration;
    const inRoot = selector === ':root';
    const text = `${prop}: ${value}`;
    const report = (kind, reason) => offences[kind].push(`${CSS_FILE}:${line}  ${selector.slice(0, 80)} { ${text.slice(0, 120)} }  (${reason})`);

    const legacy = [...text.matchAll(LEGACY_NAME), ...(inRoot ? [] : text.matchAll(PRIMITIVE_NAME))].map(([name]) => name);
    if (legacy.length > 0) report('legacy', [...new Set(legacy)].join(', '));
    if (!inRoot && value.search(HEX) !== -1) report('hex', 'hex colour outside :root');

    const { size, weight } = typeParts(declaration);
    if (prop.search(LEGACY_SIZE_NAME) !== -1) report('sizes', 'second family of size tokens');
    else if (size !== undefined && !deviates && isOffScaleSize(size)) report('sizes', 'use --font-size-* or a .type-* class');

    const scaleToken = inRoot && /^--font-size-(.+)$/.exec(prop);
    if (scaleToken && !TYPE_SCALE_PX.some((px) => scaleToken[1] === String(px) && value === `${px}px`)) report('sizes', `scale is ${TYPE_SCALE_PX.join('/')}`);

    if (weight !== undefined && !selector.startsWith('@font-face') && !ALLOWED_WEIGHTS.has(resolveToken(weight, tokens))) {
      report('weights', 'only 400, 600 and 700');
    }
  });
  return offences;
};

// Text of every `style={{ … }}` object with its offset.
const inlineStyles = (text) => [...text.matchAll(/style=\{\{/g)].map(({ 0: opening, index }) => {
  let [end, depth] = [index + opening.length, 2];
  while (end < text.length && depth > 0) {
    if (text[end] === '{') depth += 1;
    if (text[end] === '}') depth -= 1;
    end += 1;
  }
  return { start: index, end };
});

// True when an inline fontSize holds a bare number (React reads it as px) or a fixed unit; var(), em and % are fine.
const isFixedInlineSize = (value) => {
  const rest = value.replace(/var\([^)]*\)/g, '');
  return FIXED_LENGTH.test(rest) || /(?<![\w.])\d+(?:\.\d+)?(?![\w.%])/.test(rest);
};

/**
 * Offences of the inline styles of a component file, wherever the style value is declared.
 * @param {string} file path from the repository root
 * @param {string} source file contents
 * @returns {{ legacy: string[], hex: string[], sizes: string[], weights: string[] }} one line of text per offence
 */
const jsxOffences = (file, source) => {
  const lineOf = lineFinder(source);
  const rawLines = source.split('\n');
  const text = source.replace(/\/\*[\s\S]*?\*\/|(?<![:\w"'`])\/\/[^\n]*/g, blank);
  const styles = inlineStyles(text);
  const offences = { legacy: [], hex: [], sizes: [], weights: [] };
  const report = (kind, offset, reason) => {
    const line = lineOf(offset);
    offences[kind].push(`${file}:${line}  ${rawLines[line - 1].trim().slice(0, 140)}  (${reason})`);
  };
  const deviates = (offset) => DEVIATION.test(rawLines[lineOf(offset) - 2] ?? '');

  [LEGACY_NAME, PRIMITIVE_NAME].forEach((pattern) => {
    for (const { 0: name, index } of text.matchAll(pattern)) report('legacy', index, name);
  });
  for (const { 0: name, index } of text.matchAll(LEGACY_SIZE_NAME)) report('sizes', index, `${name}: second family of size tokens`);
  for (const { index } of text.matchAll(/(?<=["'`])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?=["'`])/gi)) {
    const inStyle = styles.some(({ start, end }) => index > start && index < end);
    if (inStyle || !HEX_DATA_FILES.has(file)) report('hex', index, 'hex colour, use a semantic token');
  }
  for (const { 1: value, index } of text.matchAll(/\bfontSize\s*:\s*([^,}\n]+\}?)/g)) {
    if (isFixedInlineSize(value) && !deviates(index)) report('sizes', index, 'use var(--font-size-*) or a .type-* class');
  }
  for (const { 1: value, index } of text.matchAll(/\bfontWeight\s*:\s*([^,}\n]+)/g)) {
    const weights = value.match(/\b(?:\d+|lighter|bolder)\b/g) ?? [];
    if (weights.some((weight) => !ALLOWED_WEIGHTS.has(weight))) report('weights', index, 'only 400, 600 and 700');
  }
  return offences;
};

// Absolute paths of the production .jsx files under `dir`.
const componentFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return TEST_DIRS.has(entry.name) ? [] : componentFiles(path);
  return entry.name.endsWith('.jsx') && !entry.name.includes('.test.') ? [path] : [];
});

// Fails with every offence, one per line.
const expectNone = (offences, rule) => {
  expect(offences.length, `${rule}\n${offences.length} offence(s):\n${offences.join('\n')}\n`).toBe(0);
};

// The stylesheet, read once for every test.
const css = readFileSync(resolve(ROOT, CSS_FILE), 'utf8');
const CSS_OFFENCES = cssOffences(css);
// Every production component, as a path from the repository root.
const COMPONENTS = componentFiles(SRC).map((path) => relative(ROOT, path).replaceAll('\\', '/'));
// Offences of each component, in the same order.
const JSX_OFFENCES = COMPONENTS.map((file) => jsxOffences(file, readFileSync(resolve(ROOT, file), 'utf8')));

// Offences of one kind in every component.
const inComponents = (kind) => JSX_OFFENCES.flatMap((offences) => offences[kind]);

describe('design tokens guard: src/index.css', () => {
  it('neither defines nor uses the legacy variables, and uses no primitive outside :root', () => {
    expectNone(CSS_OFFENCES.legacy, 'Use the semantic tokens of the apply-design skill (§2.3 to §2.6).');
  });

  it('has no hex colour outside :root', () => {
    expectNone(CSS_OFFENCES.hex, 'Define a semantic token in :root and use it.');
  });

  it('sizes text through the --font-size-* scale only', () => {
    expectNone(CSS_OFFENCES.sizes, 'An exception needs "/* deviation: reason */" on the line above.');
  });

  it('uses only the weights 400, 600 and 700', () => {
    expectNone(CSS_OFFENCES.weights, 'Nunito Sans is loaded in 400, 600 and 700 only.');
  });
});

describe('design tokens guard: inline styles of src/**/*.jsx', () => {
  it('uses no legacy or primitive variable', () => {
    expectNone(inComponents('legacy'), 'Use the semantic tokens of the apply-design skill (§2.3 to §2.6).');
  });

  it('has no hex colour', () => {
    expectNone(inComponents('hex'), 'Define a semantic token in :root and use it.');
  });

  it('sizes text through the --font-size-* scale only', () => {
    expectNone(inComponents('sizes'), 'An exception needs a "deviation: reason" comment on the line above.');
  });

  it('uses only the weights 400, 600 and 700', () => {
    expectNone(inComponents('weights'), 'Nunito Sans is loaded in 400, 600 and 700 only.');
  });
});

// Line numbers of each kind of offence.
const lineNumbers = (byKind) => Object.fromEntries(Object.entries(byKind)
  .map(([kind, offences]) => [kind, offences.map((offence) => Number(/:(\d+) /.exec(offence)[1]))]));

describe('design tokens guard: the scanner itself', () => {
  it('reads the real sources', () => {
    expect(cssDeclarations(css).length).toBeGreaterThan(3000);
    expect(COMPONENTS).toContain('src/components/Layout.jsx');
    expect(COMPONENTS.some((file) => file.includes('.test.'))).toBe(false);
  });

  it('reports each kind of offence at its line, also inside media queries', () => {
    expect(lineNumbers(cssOffences([
      ':root { --primitive-red-300: #E22828; --feedback-error: var(--primitive-red-300); }',
      ':root { --brand-ink: #000; }',
      '.a { color: var(--md-primary); }',
      '@media (min-width: 768px) {',
      '  .b { color: var(--primitive-red-300); border: 1px solid #fff; }',
      '  .c {',
      '    font-size: 13px;',
      '    font-weight: 800;',
      '  }',
      '}',
      '.d { font: 500 0.8rem/1.2 serif; border-radius: var(--radius-brand); }',
      '.e { font-size: var(--font-body-size); box-shadow: var(--shadow-brand-md); }',
      ':root { --font-size-13: 13px; }',
    ].join('\n')))).toEqual({ legacy: [2, 3, 5, 11, 12], hex: [5], sizes: [7, 11, 12, 13], weights: [8, 11] });
  });

  it('accepts semantic tokens, relative sizes, comments, urls and id selectors', () => {
    expect(lineNumbers(cssOffences([
      ':root { --font-size-14: 14px; --font-h3-weight: 600; --chart-fat: #F9AF27; }',
      '#add { font-size: var(--font-size-14); font-weight: var(--font-h3-weight); font: inherit; }',
      '/* was var(--md-primary), #fff, 13px */',
      '.a { background: url("data:image/svg+xml;utf8,<svg fill=\'#fff\'/>"); font-size: 0.6em; font-weight: 400 !important; }',
      '.b { border-radius: var(--radius-md); color: var(--text-primary); width: 13px; }',
    ].join('\n')))).toEqual({ legacy: [], hex: [], sizes: [], weights: [] });
  });

  it('accepts an off-scale size only with a reasoned deviation comment on the line above', () => {
    expect(lineNumbers(cssOffences([
      '.a {',
      '  /* deviation: text inside the scaled phone mockup */',
      '  font-size: 9px;',
      '}',
      '/* deviation: */',
      '.b { font-size: 9px; }',
      '/* deviation: decorative numeral */',
      '',
      '.c { font-size: 112px; }',
    ].join('\n'))).sizes).toEqual([6, 9]);
  });

  it('reports inline styles, and hex constants outside the files where hex is data', () => {
    const source = [
      "const MEDALS = ['#f0b400'];",
      "const a = <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--brand-ink)' }} />;",
      "const b = <p style={{ fontSize: 'var(--font-size-12)', fontWeight: 600, width: `${value}%` }} />;",
      '// #fff and var(--md-primary) in a comment',
      "const c = <p style={{ background: '#000000' }} />;",
      "const d = <p style={{ fontSize: big ? 18 : '1em', fontWeight: big ? 800 : 400 }} />;",
      "const e = <p style={{ fontSize: big ? '1.2em' : 'var(--font-size-12)' }} />;",
    ].join('\n');
    expect(lineNumbers(jsxOffences('src/components/Any.jsx', source))).toEqual({ legacy: [2], hex: [1, 5], sizes: [2, 6], weights: [2, 6] });
    expect(lineNumbers(jsxOffences('src/components/GoogleIcon.jsx', source)).hex).toEqual([5]);
  });
});
