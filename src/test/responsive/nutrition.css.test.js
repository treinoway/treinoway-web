import { cssRules } from '../cssContract';
import {
  autoRepeatMinPx,
  computedValue,
  lengthPx,
  mountFixture,
  trackCount,
  unmountFixtures,
  viewportOf,
} from './cascade';

const MOBILE = viewportOf(375);
const DESKTOP = viewportOf(1280);
const PHONE_CONTENT_WIDTH_PX = 343;
const MULTI_COLUMN_DISPLAYS = new Set(['grid', 'inline-grid']);

// App shell with a page body and the feedback bubble, as Layout.jsx renders them; `page` is the page markup.
const shellFixture = (page, widgetInner = '<button class="feedback-widget__trigger" type="button">Feedback</button>') =>
  mountFixture(
    `<div class="app-layout">
      <main class="main-content"><div class="main-content-inner">${page}</div></main>
      <div class="feedback-widget feedback-widget--right">${widgetInner}</div>
    </div>`
  ).querySelector('.feedback-widget');

// True when the element lays its children out in a single column at the viewport.
const isSingleColumn = (element, viewport) => {
  const display = computedValue(element, 'display', viewport);
  if (MULTI_COLUMN_DISPLAYS.has(display)) return trackCount(computedValue(element, 'grid-template-columns', viewport)) <= 1;
  if (display === 'flex' || display === 'inline-flex') return computedValue(element, 'flex-direction', viewport) === 'column';
  return true;
};

// Rules that live inside a max-width media query and target a nutrition (.nutri-*) selector.
const nutritionMaxWidthRules = () =>
  cssRules().filter(
    (rule) => rule.media !== null && /max-width/i.test(rule.media) && rule.selectors.some((selector) => /\.nutri-/.test(selector))
  );

// Effective horizontal padding (px) of an element at the viewport.
const horizontalPadding = (element, viewport) => ({
  left: lengthPx(computedValue(element, 'padding-left', viewport) ?? '0'),
  right: lengthPx(computedValue(element, 'padding-right', viewport) ?? '0'),
});

// True when three tracks of the grid fit the phone content width at the viewport.
const fitsThreeTiles = (grid, viewport) => {
  const columns = computedValue(grid, 'grid-template-columns', viewport);
  if (trackCount(columns) === 3) return true;
  const gap = lengthPx(computedValue(grid, 'column-gap', viewport) ?? computedValue(grid, 'gap', viewport)?.split(' ').pop() ?? '0');
  const minimum = autoRepeatMinPx(columns);
  return Number.isFinite(minimum) && minimum * 3 + (Number.isFinite(gap) ? gap : 0) * 2 <= PHONE_CONTENT_WIDTH_PX;
};

describe('prescription footer and the feedback bubble (AC25)', () => {
  afterEach(() => unmountFixtures());

  it('hides the feedback bubble on a phone while a prescription footer is on the page', () => {
    const widget = shellFixture('<div class="prescription-footer"></div>');

    expect(computedValue(widget, 'display', MOBILE)).toBe('none');
  });

  it('keeps the bubble visible on pages without a bottom action bar', () => {
    const widget = shellFixture('<div class="nutri-card"></div>');

    expect(computedValue(widget, 'display', MOBILE)).not.toBe('none');
  });

  it('keeps the bubble visible while its own sheet is open, even with a prescription footer', () => {
    const widget = shellFixture('<div class="prescription-footer"></div>', '<div class="ds-popover"></div>');

    expect(computedValue(widget, 'display', MOBILE)).not.toBe('none');
  });
});

describe('nutrition layout at 375px (AC26)', () => {
  afterEach(() => unmountFixtures());

  it('stacks the add-activity form one field per row below 768px', () => {
    const form = mountFixture(
      '<div class="activity-form"><div class="prescription-field activity-form__name"></div><div class="prescription-field"></div><div class="prescription-field"></div><div class="prescription-field"></div><div class="activity-form__actions"></div></div>'
    );

    expect(isSingleColumn(form, MOBILE)).toBe(true);
  });

  it('keeps the add-activity form on several columns from 768px', () => {
    const form = mountFixture('<div class="activity-form"><div class="prescription-field"></div></div>');

    expect(computedValue(form, 'display', DESKTOP)).toMatch(/grid/);
    expect(trackCount(computedValue(form, 'grid-template-columns', DESKTOP))).toBeGreaterThanOrEqual(2);
  });

  it('has no nutrition rule inside a max-width media query (mobile-first min-width only)', () => {
    const offenders = nutritionMaxWidthRules().map((rule) => `${rule.media} { ${rule.selectors.join(', ')} }`);

    expect(offenders).toEqual([]);
  });

  it('keeps the stacked card rows of nutrition tables on phones and real table rows from 768px', () => {
    const table = mountFixture('<table class="data-table data-table--nutrition nutri-table"><tbody><tr><td>Ana</td><td>x</td></tr></tbody></table>');
    const row = table.querySelector('tr');

    expect(computedValue(row, 'display', MOBILE)).toBe('grid');
    expect(['table-row', 'revert', 'revert-layer', undefined]).toContain(computedValue(row, 'display', DESKTOP));
  });

  it('gives the PlanSummary swap editor cell symmetric horizontal padding', () => {
    const table = mountFixture(
      '<table class="nutri-items"><tbody><tr class="nutri-items__editor"><td colspan="6"><div>editor</div></td></tr></tbody></table>'
    );
    const cell = table.querySelector('td');

    const mobile = horizontalPadding(cell, MOBILE);
    const desktop = horizontalPadding(cell, DESKTOP);
    expect(mobile.left).toBe(mobile.right);
    expect(desktop.left).toBe(desktop.right);
  });

  it('fits the three patient KPI tiles on one row of a 375px phone', () => {
    const grid = mountFixture(
      '<div class="nutri-stats" role="group"><div class="nutri-kpi"></div><div class="nutri-kpi"></div><div class="nutri-kpi"></div></div>'
    );

    expect(fitsThreeTiles(grid, MOBILE)).toBe(true);
  });
});
