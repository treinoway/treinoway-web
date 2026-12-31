import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cssRules, declsFor } from './test/cssContract';
import { cascadedStyle, mountFixture, unmountFixtures, viewportOf } from './test/responsive/cascade';

// why: matching every selector of index.css is slow while the full suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const NEXT = ':root[data-ui="next"]';
const DESKTOP = viewportOf(1280);
const PHONE = viewportOf(375);
const INVISIBLE = /^(none|0|0px)\b|\btransparent\b/;

// Background of a style, whichever property sets it.
const backgroundOf = (style) => style['background-color'] ?? style.background;

// Cascaded style of the element (or of `target` inside it) for the current data-ui.
const styleOf = (html, target, viewport = DESKTOP) => {
  const element = mountFixture(html);
  return cascadedStyle(target ? element.querySelector(target) : element, viewport);
};

// Rules of the next section that match the element, ignoring the given state pseudo-class.
const nextRulesFor = (element, state = '') => cssRules().filter(({ selectors }) => selectors.some((selector) => (
  selector.startsWith(NEXT) && selector.includes(state) && element.matches(state ? selector.replaceAll(state, '') : selector)
)));

// Last border declaration (shorthand, colour, width or style) the next section gives the element.
const nextBorderOf = (element) => nextRulesFor(element)
  .flatMap(({ decls }) => Object.entries(decls))
  .filter(([prop]) => /^border(-(color|width|style))?$/.test(prop))
  .at(-1)?.[1];

// True when no line shows on that side of the element.
const hasNoLine = (style, side) => ['border', `border-${side}`, `border-${side}-color`, `border-${side}-width`, `border-${side}-style`, 'border-color', 'border-width', 'border-style']
  .some((prop) => INVISIBLE.test(style[prop] ?? ''))
  || !Object.keys(style).some((prop) => prop === 'border' || prop.startsWith(`border-${side}`));

describe('index.css: UI next', () => {
  beforeEach(() => {
    document.documentElement.setAttribute('data-ui', 'next');
  });

  afterEach(() => {
    unmountFixtures();
    document.documentElement.removeAttribute('data-ui');
  });

  it('scopes every next rule under :root[data-ui="next"]', () => {
    const selectors = cssRules().flatMap((rule) => rule.selectors).filter((selector) => selector.includes('data-ui'));

    expect(selectors.length).toBeGreaterThan(0);
    expect(selectors.filter((selector) => !selector.startsWith(NEXT))).toEqual([]);
  });

  it('declares the support tokens in :root and uses them only in next', () => {
    expect(declsFor(':root')).toMatchObject({
      '--action-support-default': 'var(--primitive-neutral-100)',
      '--action-support-hover': 'var(--primitive-neutral-200)',
    });
    const users = cssRules().filter(({ decls }) => Object.values(decls).some((value) => value.includes('--action-support-')));
    expect(users.length).toBeGreaterThan(0);
    expect(users.flatMap((rule) => rule.selectors).filter((selector) => !selector.startsWith(NEXT))).toEqual([]);
  });

  it('overrides the page ground and the control radius in next, not in classic', () => {
    expect(declsFor(NEXT)).toMatchObject({ '--background-default': 'var(--background-surface)', '--radius-md': '10px' });
    expect(declsFor(':root')).toMatchObject({ '--background-default': 'var(--primitive-neutral-100)', '--radius-md': '8px' });
  });

  it.each(['secondary', 'neutral'])('draws the %s button as a gray support button without a visible border', (variant) => {
    const button = mountFixture(`<button class="btn btn--${variant}">Editar</button>`);
    const style = cascadedStyle(button, DESKTOP);
    const hovers = nextRulesFor(button, ':hover').map(({ decls }) => backgroundOf(decls));

    expect(backgroundOf(style)).toBe('var(--action-support-default)');
    expect(style.color).toBe('var(--text-primary)');
    expect(nextBorderOf(button)).toMatch(INVISIBLE);
    expect(hovers).toContain('var(--action-support-hover)');
  });

  it.each(['secondary', 'neutral'])('keeps a disabled %s button apart from an enabled one, with gray text', (variant) => {
    const enabled = styleOf(`<button class="btn btn--${variant}">Editar</button>`);
    const disabled = styleOf(`<button class="btn btn--${variant}" disabled>Editar</button>`);

    expect(enabled.color).toBe('var(--text-primary)');
    expect(disabled.color).toBe('var(--text-disabled)');
  });

  it.each([
    ['primary', 'var(--action-primary-default)'],
    ['conversion', 'var(--action-secondary-default)'],
    ['danger', 'var(--feedback-error)'],
    ['ghost', 'transparent'],
  ])('keeps the colour of the %s button', (variant, background) => {
    expect(backgroundOf(styleOf(`<button class="btn btn--${variant}">Salvar</button>`))).toBe(background);
  });

  it('leaves the classic secondary button as it was', () => {
    document.documentElement.removeAttribute('data-ui');

    expect(styleOf('<button class="btn btn--secondary">Editar</button>')).toMatchObject({
      background: 'var(--background-surface)',
      'border-color': 'var(--border-default)',
      color: 'var(--text-brand)',
    });
  });

  it('puts the sidebar on light gray without lines, with a white active item', () => {
    const html = `<aside class="sidebar sidebar--open">
      <div class="sidebar-header"></div>
      <div class="sidebar-section"></div>
      <a class="sidebar-link sidebar-link--active" href="/">Painel</a>
      <div class="sidebar-footer"></div>
    </aside>`;
    const sidebar = styleOf(html);
    const active = styleOf(html, '.sidebar-link--active');

    expect(backgroundOf(sidebar)).toBe('var(--background-surface-elevated)');
    expect(hasNoLine(sidebar, 'right')).toBe(true);
    expect(hasNoLine(styleOf(html, '.sidebar-header'), 'bottom')).toBe(true);
    expect(hasNoLine(styleOf(html, '.sidebar-section'), 'top')).toBe(true);
    expect(hasNoLine(styleOf(html, '.sidebar-footer'), 'top')).toBe(true);
    expect(backgroundOf(active)).toBe('var(--background-surface)');
    expect(active.color).toBe('var(--text-brand)');
    expect(active['font-weight']).toBe('600');
  });

  it('keeps the bottom nav white with a thin top line', () => {
    const style = styleOf('<nav class="bottom-nav"></nav>', null, PHONE);

    expect(backgroundOf(style)).toBe('var(--background-surface)');
    expect(style['border-top']).toBe('1px solid var(--border-default)');
  });

  it.each(['section-card', 'card', 'table-card', 'accordion', 'training-card', 'control-tower', 'dossier-shell'])(
    'outlines .%s, which no longer stands out from a gray page, without a shadow',
    (name) => {
      const style = styleOf(`<section class="${name}"></section>`);

      expect(style.border).toBe('1px solid var(--border-default)');
      expect(style['box-shadow'] ?? 'none').toBe('none');
    },
  );

  it('does not outline a card nested in an outlined card', () => {
    const html = '<section class="section-card"><div class="card"></div></section>';

    expect(styleOf(html).border).toBe('1px solid var(--border-default)');
    expect(styleOf(html, '.card').border ?? 'none').toMatch(INVISIBLE);
  });

  it.each([
    ['skeleton', '<div class="skeleton"></div>', null],
    ['disabled weight icon', '<div class="weight-row weight-row--off"><span class="weight-row__icon"></span></div>', '.weight-row__icon'],
    ['pinned ranking row', '<div class="ranking-pinned-row"></div>', null],
    ['photo frame', '<div class="photo-frame__media"></div>', null],
  ])('gives the %s a gray that is visible on the white page', (_name, html, target) => {
    expect(backgroundOf(styleOf(html, target))).not.toMatch(/--background-(default|surface)\)/);
  });
});
