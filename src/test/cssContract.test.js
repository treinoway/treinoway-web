import {
  parseCss,
  cssRules,
  declsFor,
  hasSelector,
  mediaQueries,
  pxValue,
  loadCss,
  loadIndexHtml,
} from './cssContract';

const FIXTURE = `
/* header comment { not a rule } */
:root {
  --font-size-14: 14px;
  --alias: var(--font-size-14);
  --gap: 1.5rem;
}
.a, .b  >  .c,
.d:is(.e, .f) { color: red; padding: 4px 8px; }
.a { color: blue !important; background: url("data:image/svg+xml;utf8,<svg/>"); }
@media (min-width: 768px) {
  .a { color: green; }
  @media (hover: hover) { .a { cursor: pointer; } }
}
@supports (display: grid) { .a { display: grid; } }
@container (min-width: 480px) { .a { gap: 2px; } }
@keyframes spin { from { opacity: 0; } to { opacity: 1; } }
@font-face { font-family: X; src: url(x.woff2); }
.q::before { content: "/* } */"; }
`;

describe('parseCss', () => {
  it('splits selectors on top-level commas and normalises whitespace', () => {
    const { rules } = parseCss(FIXTURE);

    expect(rules[1].selectors).toEqual(['.a', '.b > .c', '.d:is(.e, .f)']);
  });

  it('records the media context of each rule and skips keyframes and font-face', () => {
    const { rules } = parseCss(FIXTURE);

    expect(rules.map((rule) => rule.media)).toEqual([
      null,
      null,
      null,
      '(min-width: 768px)',
      '(min-width: 768px) and (hover: hover)',
      null,
      '@container (min-width: 480px)',
      null,
    ]);
    expect(rules.map((rule) => rule.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('keeps semicolons inside url() and braces inside strings', () => {
    const { rules } = parseCss(FIXTURE);

    expect(rules[2].decls.background).toBe('url("data:image/svg+xml;utf8,<svg/>")');
    expect(rules[7].decls.content).toBe('"/* } */"');
  });

  it('lists @media params in source order including nested ones', () => {
    expect(parseCss(FIXTURE).media).toEqual(['(min-width: 768px)', '(hover: hover)']);
  });
});

describe('declsFor', () => {
  it('merges top-level rules only by default, later rule winning', () => {
    expect(declsFor('.a', { css: FIXTURE })).toEqual({
      color: 'blue !important',
      padding: '4px 8px',
      background: 'url("data:image/svg+xml;utf8,<svg/>")',
      display: 'grid',
    });
  });

  it('filters by media substring regardless of spacing', () => {
    expect(declsFor('.a', { media: 'min-width:768px', css: FIXTURE })).toEqual({
      color: 'green',
      cursor: 'pointer',
    });
    expect(declsFor('.a', { media: '@container', css: FIXTURE })).toEqual({ gap: '2px' });
  });

  it('matches selectors exactly and returns an empty object when nothing matches', () => {
    expect(declsFor('.b  > .c', { css: FIXTURE })).toEqual({ color: 'red', padding: '4px 8px' });
    expect(declsFor('.b', { css: FIXTURE })).toEqual({});
    expect(declsFor('from', { css: FIXTURE })).toEqual({});
  });
});

describe('hasSelector and pxValue on fixtures', () => {
  it('finds selectors in any media context', () => {
    expect(hasSelector('.d:is(.e, .f)', { css: FIXTURE })).toBe(true);
    expect(hasSelector('.missing', { css: FIXTURE })).toBe(false);
  });

  it('resolves px, rem, unitless zero and var() chains', () => {
    expect(pxValue('16px')).toBe(16);
    expect(pxValue('1rem')).toBe(16);
    expect(pxValue('0')).toBe(0);
    expect(pxValue('var(--alias)', { css: FIXTURE })).toBe(14);
    expect(pxValue('var(--gap)', { css: FIXTURE })).toBe(24);
    expect(pxValue('var(--nope, 3px)', { css: FIXTURE })).toBe(3);
    expect(pxValue('var(--nope)', { css: FIXTURE })).toBeNaN();
    expect(pxValue('calc(1px + 2px)', { css: FIXTURE })).toBeNaN();
  });
});

describe('real index.css and index.html', () => {
  it('loads both files from disk', () => {
    expect(loadCss().length).toBeGreaterThan(0);
    expect(loadIndexHtml()).toContain('<meta name="viewport"');
  });

  it('parses the stylesheet into rules and media queries', () => {
    expect(cssRules().length).toBeGreaterThan(100);
    expect(hasSelector('.input')).toBe(true);
    expect(mediaQueries()).toContain('(min-width: 768px)');
  });

  it('resolves font-size tokens from :root', () => {
    expect(pxValue('var(--font-size-14)')).toBe(14);
    expect(pxValue('var(--font-size-16)')).toBe(16);
  });
});
