import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cssRules } from './test/cssContract';
import { cascadedStyle, mountFixture, specificity, unmountFixtures, viewportOf } from './test/responsive/cascade';

// why: matching every selector of index.css is slow while the full suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const NEXT = ':root[data-ui="next"]';
const DESKTOP = viewportOf(1280);
const SURFACE = 'var(--background-surface)';
const SUPPORT = 'var(--action-support-default)';
const FLOATING = ['iarnold-fab', 'scroll-pill__btn'];
const VARIANTS = ['secondary', 'neutral'];
const SCOPED_BOXES = [['subscription-card', 'charge-row'], ['billing-usage', 'metric-card']];
const BOXES = [
  ...SCOPED_BOXES,
  ...[
    'ds-banner', 'ds-app-banner--warning', 'ds-app-banner--danger', 'ds-app-banner--promo', 'cockpit-card__error', 'nutri-swap',
    'admin-result', 'outline-section-edit', 'picked-exercise', 'plan-card', 'scoring-section__summary', 'set-log-form',
    'student-feedback-reply', 'technique-inline-form',
  ].map((box) => ['', box]),
];

// Background of a style, whichever property sets it.
const backgroundOf = (style) => style['background-color'] ?? style.background;

// Mounts a support button inside the box (and its outer scope) and returns the button.
const mountButton = ([scope, box], variant, attrs = '') => mountFixture(
  `<div class="${scope}"><div class="${box}"><button class="btn btn--${variant}" ${attrs}>Editar</button></div></div>`,
).querySelector('button');

// Rules of the next section that set the background of the element, as if it were hovered.
const hoveredBackgrounds = (element) => cssRules().flatMap(({ selectors, decls }) => selectors
  .filter((selector) => selector.startsWith(NEXT) && !selector.includes(':active') && backgroundOf(decls)
    && element.matches(selector.replaceAll(':hover', '')))
  .map((selector) => ({ weight: specificity(selector), value: backgroundOf(decls) })));

// Value that wins the cascade: highest specificity, then the last in source order.
const winnerOf = (rules) => rules.reduce((best, rule) => {
  const diff = rule.weight.map((part, index) => part - best.weight[index]).find((part) => part !== 0) ?? 0;
  return diff >= 0 ? rule : best;
}).value;

describe('index.css: UI next support buttons on gray and floating', () => {
  beforeEach(() => {
    document.documentElement.setAttribute('data-ui', 'next');
  });

  afterEach(() => {
    unmountFixtures();
    document.documentElement.removeAttribute('data-ui');
  });

  it.each(FLOATING)('draws the floating .%s white with a strong line and no shadow', (name) => {
    const style = cascadedStyle(mountFixture(`<button class="btn btn--secondary ${name}">Abrir</button>`), DESKTOP);

    expect(backgroundOf(style)).toBe(SURFACE);
    expect(style['border-color']).toBe('var(--border-strong)');
    expect(style['box-shadow'] ?? 'none').toBe('none');
  });

  it.each(BOXES)('turns enabled support buttons white, not disabled ones, in %s .%s', (...box) => {
    VARIANTS.forEach((variant) => {
      expect(backgroundOf(cascadedStyle(mountButton(box, variant), DESKTOP))).toBe(SURFACE);
      expect(backgroundOf(cascadedStyle(mountButton(box, variant, 'disabled'), DESKTOP))).toBe(SUPPORT);
    });
  });

  it.each(SCOPED_BOXES)('keeps .%s in :where() so hover still wins in .%s', (scope, box) => {
    const selectors = cssRules().flatMap((rule) => rule.selectors)
      .filter((selector) => selector.startsWith(NEXT) && selector.includes(`.${box}`) && selector.includes('.btn--secondary'));

    expect(selectors).toHaveLength(1);
    expect(selectors[0]).toContain(`:where(.${scope}) .${box}`);
    VARIANTS.forEach((variant) => {
      expect(winnerOf(hoveredBackgrounds(mountButton([scope, box], variant)))).toBe('var(--action-support-hover)');
      expect(backgroundOf(cascadedStyle(mountButton(['', box], variant), DESKTOP))).toBe(SUPPORT);
    });
  });

  it('has no such rule outside next', () => {
    const names = [...FLOATING, ...BOXES.map(([, box]) => box)];
    const selectors = cssRules().flatMap((rule) => rule.selectors)
      .filter((selector) => /\.btn--(secondary|neutral)\b/.test(selector) && names.some((name) => selector.includes(`.${name}`)));

    expect(selectors.length).toBeGreaterThan(0);
    expect(selectors.filter((selector) => !selector.startsWith(NEXT))).toEqual([]);
  });
});
