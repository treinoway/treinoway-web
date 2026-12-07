import { cssRules, declsFor, loadIndexHtml, pxValue } from '../cssContract';

const DESKTOP = 'min-width: 768px';
const ROOT = declsFor(':root');
const SCROLLERS = ['auto', 'scroll', 'hidden'];
const NUMBER_TOKEN = /\s*(?:(\d*\.?\d+)(px|rem)?(?![\w%])|([a-z][a-z-]*)\(|([-+*/(),]))/iy;

// Index of the `)` that closes the `(` at `open`.
function matchingParen(text, open) {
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

// Index of the first comma of `text` that is not nested in parentheses, or -1.
function topLevelComma(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    if (text[i] === ')') depth -= 1;
    if (text[i] === ',' && depth === 0) return i;
  }
  return -1;
}

// Replaces every var() with its :root value (or fallback) and every env() with 0px.
function substituteVars(text, depth = 0) {
  if (depth > 20) return 'NaN';
  let out = '';
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('var(', i);
    if (start === -1) {
      out += text.slice(i);
      break;
    }
    out += text.slice(i, start);
    const end = matchingParen(text, start + 3);
    const inner = text.slice(start + 4, end);
    const comma = topLevelComma(inner);
    const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
    const replacement = name in ROOT ? ROOT[name] : comma === -1 ? undefined : inner.slice(comma + 1);
    out += replacement === undefined ? 'NaN' : `(${substituteVars(replacement, depth + 1)})`;
    i = end + 1;
  }
  return out.replace(/env\([^()]*\)/g, '0px');
}

// Splits an expanded CSS value into number, function, operator and paren tokens; null when something is not numeric.
function tokenize(text) {
  const tokens = [];
  const source = text.replace(/!important/i, '').trim();
  NUMBER_TOKEN.lastIndex = 0;
  while (NUMBER_TOKEN.lastIndex < source.length) {
    const match = NUMBER_TOKEN.exec(source);
    if (!match) return null;
    if (match[1] !== undefined) {
      const amount = parseFloat(match[1]);
      tokens.push({ type: 'num', value: (match[2] || '').toLowerCase() === 'rem' ? amount * 16 : amount });
    } else if (match[3] !== undefined) {
      tokens.push({ type: 'fn', value: match[3].toLowerCase() });
    } else {
      tokens.push({ type: 'op', value: match[4] });
    }
    if (/^\s*$/.test(source.slice(NUMBER_TOKEN.lastIndex))) break;
  }
  return tokens;
}

// Evaluates a token list (calc/min/max/clamp arithmetic) with a recursive-descent parser.
function evaluateTokens(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];
  const parseArgs = () => {
    const args = [parseExpr()];
    while (peek()?.value === ',') {
      take();
      args.push(parseExpr());
    }
    take();
    return args;
  };
  const parseFactor = () => {
    const token = take();
    if (!token) return NaN;
    if (token.type === 'num') return token.value;
    if (token.value === '-') return -parseFactor();
    if (token.value === '(') {
      const value = parseExpr();
      take();
      return value;
    }
    if (token.type === 'fn') {
      const args = parseArgs();
      if (token.value === 'calc') return args[0];
      if (token.value === 'max') return Math.max(...args);
      if (token.value === 'min') return Math.min(...args);
      if (token.value === 'clamp') return Math.max(args[0], Math.min(args[1], args[2]));
    }
    return NaN;
  };
  const parseTerm = () => {
    let value = parseFactor();
    while (peek()?.value === '*' || peek()?.value === '/') {
      value = take().value === '*' ? value * parseFactor() : value / parseFactor();
    }
    return value;
  };
  const parseExpr = () => {
    let value = parseTerm();
    while (peek()?.value === '+' || peek()?.value === '-') {
      value = take().value === '+' ? value + parseTerm() : value - parseTerm();
    }
    return value;
  };
  const result = parseExpr();
  return pos === tokens.length ? result : NaN;
}

// Numeric value of a CSS length or z-index, resolving :root tokens, calc/min/max and env() (as 0); NaN when unresolvable.
function numeric(value) {
  if (typeof value !== 'string') return NaN;
  const tokens = tokenize(substituteVars(value));
  return tokens ? evaluateTokens(tokens) : NaN;
}

// The value plus the transitive :root expansion of every token it references, so indirection through new tokens still counts.
function deepText(value, depth = 0) {
  if (typeof value !== 'string' || depth > 20) return '';
  const names = [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]);
  return [value, ...names.filter((name) => name in ROOT).map((name) => deepText(ROOT[name], depth + 1))].join(' ');
}

// Base (mobile) rules whose selector list contains a selector matching `pattern`.
function baseRulesMatching(pattern) {
  return cssRules().filter((rule) => rule.media === null && rule.selectors.some((selector) => pattern.test(selector)));
}

// Whether a declaration block grows from a zero flex basis (`flex: 1`, `flex: 1 1 0`, or `flex-basis: 0`).
function growsFromZeroBasis(decls) {
  const zero = (token) => /^0(px|%)?$/.test(token);
  if (decls['flex-basis'] !== undefined) return zero(decls['flex-basis']) && Number(decls['flex-grow'] ?? decls.flex?.split(' ')[0]) >= 1;
  const parts = (decls.flex ?? '').split(' ').filter(Boolean);
  if (parts.length === 0 || !(Number(parts[0]) >= 1)) return false;
  if (parts.length === 1) return true;
  const basis = parts.length === 3 ? parts[2] : parts[1];
  return parts.length === 2 && /^\d*\.?\d+$/.test(basis) ? true : zero(basis);
}

// [ids, classes/attributes/pseudo-classes, types] specificity of a simple selector (no :is/:where weighting).
function specificity(selector) {
  const ids = (selector.match(/#[\w-]+/g) || []).length;
  const classes = (selector.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) || []).length;
  const types = (selector.match(/(^|[\s>+~])[a-z][\w-]*/gi) || []).length;
  return [ids, classes, types];
}

// Positive when specificity `a` beats `b`, negative when it loses, 0 when equal.
function compareSpecificity(a, b) {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

// Font size in px that a base rule set gives `selector`, falling back to `fallbackSelector` when it declares none.
function baseFontSize(selector, fallbackSelector) {
  const own = declsFor(selector)['font-size'];
  const value = own ?? (fallbackSelector ? declsFor(fallbackSelector)['font-size'] : undefined);
  return pxValue(value);
}

// The content attribute of the viewport meta tag of index.html.
function viewportContent() {
  const doc = new DOMParser().parseFromString(loadIndexHtml(), 'text/html');
  return doc.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
}

describe('S1 AC1: the window is the only scroller on mobile', () => {
  it('declares no overflow on the base .main-content so position: sticky works against the window', () => {
    const base = declsFor('.main-content');
    expect(base).not.toHaveProperty('overflow');
    expect(base).not.toHaveProperty('overflow-y');
    expect(base).not.toHaveProperty('overflow-x');
  });

  it('keeps .main-content as the vertical scroll container from 768px', () => {
    const desktop = declsFor('.main-content', { media: DESKTOP });
    expect(['auto', 'scroll']).toContain(desktop['overflow-y'] ?? desktop.overflow);
  });

  it('moves the horizontal clip to .main-content-inner without making it a scroller', () => {
    const inner = declsFor('.main-content-inner');
    expect(inner['overflow-x']).toBe('clip');
    expect(SCROLLERS).not.toContain(inner['overflow-y']);
    expect(SCROLLERS).not.toContain(inner.overflow);
  });
});

describe('S1 AC3: the top bar stacks above page sticky layers and below overlays', () => {
  const PAGE_LAYERS = ['.activity-period-bar', '.profile-form-actions', '.assign-footer', '.iarnold-fab', '.ai-chat__composer-wrap', '.row-menu-dropdown'];

  it('resolves the .top-app-bar z-index above every sticky layer a page can scroll under it', () => {
    const bar = numeric(declsFor('.top-app-bar')['z-index']);
    const layers = PAGE_LAYERS.map((selector) => numeric(declsFor(selector)['z-index'])).filter(Number.isFinite);
    expect(Math.max(...layers)).toBeGreaterThanOrEqual(200);
    expect(bar).toBeGreaterThan(Math.max(...layers));
  });

  it.each(['.ds-overlay', '.overlay'])('keeps the .top-app-bar below %s', (overlay) => {
    expect(numeric(declsFor('.top-app-bar')['z-index'])).toBeLessThan(numeric(declsFor(overlay)['z-index']));
  });
});

describe('S1 AC4: viewport meta, safe areas and the bottom nav token', () => {
  it('opts the viewport into the safe area and keyboard resizing', () => {
    const content = viewportContent();
    expect(content).toMatch(/width\s*=\s*device-width/);
    expect(content).toMatch(/viewport-fit\s*=\s*cover/);
    expect(content).toMatch(/interactive-widget\s*=\s*resizes-content/);
  });

  it('defines --bottom-nav-height in :root', () => {
    expect(pxValue('var(--bottom-nav-height)')).toBeGreaterThan(0);
  });

  it('grows the .bottom-nav by the bottom inset instead of squeezing its icons', () => {
    const nav = declsFor('.bottom-nav');
    const sizing = deepText([nav.height, nav['min-height']].filter(Boolean).join(' '));
    const contentBox = nav['box-sizing'] === 'content-box' && sizing.includes('--bottom-nav-height');
    const grows = sizing.includes('--bottom-nav-height') && sizing.includes('safe-area-inset-bottom');
    expect(contentBox || grows).toBe(true);
    expect(deepText(nav['padding-bottom'] ?? nav.padding)).toContain('safe-area-inset-bottom');
  });

  it('pads the .top-app-bar by the top inset without shrinking its content', () => {
    const bar = declsFor('.top-app-bar');
    expect(deepText([bar['padding-top'], bar.padding].filter(Boolean).join(' '))).toContain('safe-area-inset-top');
    const fixedHeight = bar.height !== undefined && bar['box-sizing'] !== 'content-box';
    expect(!fixedHeight || deepText(bar.height).includes('safe-area-inset-top')).toBe(true);
  });

  it.each(['.bottom-nav', '.main-content-inner', '.main-content--fullscreen', '.ai-fab', '.feedback-widget', '.profile-form-actions'])(
    'leaves no hard-coded 72px in the base %s',
    (selector) => {
      expect(Object.values(declsFor(selector)).join(' ')).not.toMatch(/(^|[^\d.])72px/);
    }
  );

  it.each([
    ['.main-content-inner', 'padding-bottom'],
    ['.main-content--fullscreen', 'padding-bottom'],
    ['.ai-fab', 'bottom'],
    ['.iarnold-fab', 'bottom'],
    ['.feedback-widget', 'bottom'],
    ['.profile-form-actions', 'bottom'],
    ['.assign-footer', 'bottom'],
    ['.branding-sticky-footer', 'bottom'],
  ])('offsets the base %s %s by --bottom-nav-height plus the bottom inset', (selector, property) => {
    const text = deepText(declsFor(selector)[property]);
    expect(text).toContain('--bottom-nav-height');
    expect(text).toContain('safe-area-inset-bottom');
  });

  it('lifts the feedback bubble and the iArnold FAB from the bottom nav height when other FABs are present', () => {
    const lifts = baseRulesMatching(/:has\(.*\.(feedback-widget|iarnold-fab)$/).filter((rule) => rule.decls.bottom);
    lifts.forEach((rule) => expect(deepText(rule.decls.bottom)).toContain('--bottom-nav-height'));
  });
});

describe('S1 AC5: bottom nav items share the bar width', () => {
  it.each(['.bottom-nav-item', '.bottom-nav-popover-wrapper'])('lets %s grow from a zero basis and shrink to zero', (selector) => {
    const decls = declsFor(selector);
    expect(growsFromZeroBasis(decls)).toBe(true);
    expect(pxValue(decls['min-width'])).toBe(0);
  });

  it('does not let the icon pill force a fixed width on the item', () => {
    const icon = declsFor('.bottom-nav-item-icon');
    expect(Number.isNaN(pxValue(icon.width)) || icon['max-width'] === '100%').toBe(true);
    expect(pxValue(icon['min-width'] ?? '0')).toBe(0);
  });
});

describe('S1 AC7: the mobile top bar logo is inverted to white', () => {
  it('gives .top-app-bar-logo--inverse a filter that renders the blue F white', () => {
    const decls = Object.assign({}, ...baseRulesMatching(/\.top-app-bar-logo--inverse$/).map((rule) => rule.decls));
    expect(decls.filter).toMatch(/brightness\(\s*0%?\s*\)/);
    expect(decls.filter).toMatch(/invert\(\s*(1|100%)\s*\)/);
  });
});

describe('S1 AC8: text fields do not trigger the iOS focus zoom', () => {
  it('sizes the base .input at 16px or more', () => {
    expect(baseFontSize('.input')).toBeGreaterThanOrEqual(16);
  });

  it('brings .input back to 14px from 768px', () => {
    expect(pxValue(declsFor('.input', { media: DESKTOP })['font-size'])).toBe(14);
  });

  it.each([
    ['.ai-chat__composer .ai-chat__input', '.input'],
    ['.identity-chip-date-input', undefined],
    ['.goals-card .macro-table__input', '.goals-card .input'],
  ])('sizes the base %s at 16px or more', (selector, fallbackSelector) => {
    expect(baseFontSize(selector, fallbackSelector)).toBeGreaterThanOrEqual(16);
  });

  it('keeps .invite-code at 18px over the .input font size', () => {
    const inputRules = cssRules().filter((rule) => rule.selectors.includes('.input') && rule.decls['font-size']);
    const lastInputRule = Math.max(...inputRules.map((rule) => rule.order));
    const wins = cssRules().some((rule) => rule.media === null
      && pxValue(rule.decls['font-size']) === 18
      && rule.selectors.some((selector) => /\.invite-code(?![\w-])/.test(selector)
        && !selector.includes(':')
        && (compareSpecificity(specificity(selector), specificity('.input')) > 0 || rule.order > lastInputRule)));
    expect(wins).toBe(true);
  });
});

describe('S1 AC9: sheets keep scrolling inside themselves', () => {
  it.each(['.bottom-sheet', '.bottom-sheet--large'])('caps the legacy %s height with dvh', (selector) => {
    expect(declsFor(selector)['max-height']).toMatch(/\d+dvh/);
  });

  it.each(['.ds-modal__body', '.ds-drawer__body', '.ds-popover__body'])('contains overscroll in %s', (selector) => {
    const decls = declsFor(selector);
    expect(decls['overscroll-behavior'] ?? decls['overscroll-behavior-y']).toBe('contain');
  });
});

describe('S1 AC12: the iArnold FAB never covers the builder save FAB or the last row', () => {
  it('hides .ai-fab where the builder save FAB is shown, or stacks the save FAB above it', () => {
    const hidden = baseRulesMatching(/:has\([^)]*\.builder-edit-fab[^)]*\).*\.ai-fab$/).some((rule) => rule.decls.display === 'none');
    const aiFab = declsFor('.ai-fab');
    const saveFab = declsFor('.btn.builder-edit-fab');
    const stacked = numeric(saveFab.bottom) >= numeric(aiFab.bottom) + numeric(aiFab.height);
    expect(hidden || stacked).toBe(true);
  });

  it('reserves room under the page content for the .ai-fab', () => {
    const aiFab = declsFor('.ai-fab');
    const reserves = baseRulesMatching(/(^|:has\(\.(feedback-widget|ai-fab)\) )\.main-content-inner$/)
      .map((rule) => numeric(rule.decls['padding-bottom']))
      .filter(Number.isFinite);
    expect(Math.max(...reserves)).toBeGreaterThanOrEqual(numeric(aiFab.bottom) + numeric(aiFab.height));
  });
});
