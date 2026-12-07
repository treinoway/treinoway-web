import {
  specificity,
  mediaApplies,
  viewportOf,
  lengthPx,
  trackCount,
  autoRepeatMinPx,
  cascadedStyle,
  computedValue,
  breaksLongWords,
  mountFixture,
  unmountFixtures,
} from './cascade';

const MOBILE = viewportOf(375);
const DESKTOP = viewportOf(1280);

describe('cascade helper', () => {
  afterEach(() => unmountFixtures());

  it('computes selector specificity, including :is/:not/:has and ignoring :where', () => {
    expect(specificity('.a td:first-child')).toEqual([0, 2, 1]);
    expect(specificity('.a__editor > td')).toEqual([0, 1, 1]);
    expect(specificity('#x .y[data-z]::before')).toEqual([1, 2, 1]);
    expect(specificity('.a:not(:has(.b, #c)) .d')).toEqual([1, 2, 0]);
    expect(specificity(':where(.a) .b')).toEqual([0, 1, 0]);
  });

  it('evaluates width and pointer media queries, nested contexts and lists', () => {
    expect(mediaApplies(null, MOBILE)).toBe(true);
    expect(mediaApplies('(min-width: 768px)', MOBILE)).toBe(false);
    expect(mediaApplies('(min-width: 768px)', DESKTOP)).toBe(true);
    expect(mediaApplies('(max-width: 767px)', MOBILE)).toBe(true);
    expect(mediaApplies('screen and (max-width: 767px)', DESKTOP)).toBe(false);
    expect(mediaApplies('(min-width: 768px) and (hover: hover)', DESKTOP)).toBe(true);
    expect(mediaApplies('(pointer: coarse)', MOBILE)).toBe(true);
    expect(mediaApplies('(prefers-reduced-motion: reduce)', MOBILE)).toBe(false);
    expect(mediaApplies('@container (min-width: 480px)', DESKTOP)).toBe(false);
    expect(mediaApplies('(max-width: 380px), (min-width: 1024px)', DESKTOP)).toBe(true);
  });

  it('resolves lengths with tokens and calc()', () => {
    expect(lengthPx('12px')).toBe(12);
    expect(lengthPx('1.5rem')).toBe(24);
    expect(lengthPx('var(--spacing-lg)')).toBe(16);
    expect(lengthPx('calc(var(--spacing-5xl) * 2)')).toBe(128);
    expect(lengthPx('calc(var(--spacing-sm) * -1)')).toBe(-8);
    expect(lengthPx('calc(var(--spacing-5xl) * 2 - var(--spacing-md))')).toBe(116);
    expect(lengthPx('50%')).toBeNaN();
  });

  it('counts grid tracks and reads the auto-fit minimum', () => {
    expect(trackCount('repeat(3, minmax(0, 1fr))')).toBe(3);
    expect(trackCount('minmax(0, 1fr)')).toBe(1);
    expect(trackCount('1fr 2fr')).toBe(2);
    expect(trackCount(undefined)).toBe(0);
    expect(trackCount('repeat(auto-fit, minmax(96px, 1fr))')).toBeNaN();
    expect(autoRepeatMinPx('repeat(auto-fit, minmax(calc(var(--spacing-5xl) * 2), 1fr))')).toBe(128);
    expect(autoRepeatMinPx('repeat(3, 1fr)')).toBeNaN();
  });

  it('applies the cascade of src/index.css by media, specificity and order', () => {
    const segmented = mountFixture('<div class="segmented segmented--wrap"><button class="segmented-item">A</button></div>');

    expect(cascadedStyle(segmented, MOBILE)['flex-wrap']).toBe('wrap');
    expect(computedValue(segmented.firstElementChild, 'flex-wrap', MOBILE, segmented)).toBeUndefined();
  });

  it('follows inheritance of overflow-wrap up to the boundary', () => {
    const cell = mountFixture('<table class="admin-table"><tbody><tr><td class="admin-feedback__message"><span>x</span></td></tr></tbody></table>');
    const span = cell.querySelector('span');

    expect(breaksLongWords(span, MOBILE, cell)).toBe(true);
    expect(breaksLongWords(span, MOBILE, span)).toBe(false);
  });
});
