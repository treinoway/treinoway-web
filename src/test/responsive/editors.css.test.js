import { afterEach, describe, expect, it } from 'vitest';
import { declsFor, pxValue } from '../cssContract';
import { TOUCH_TARGET_PX, mobileStyle, mountHtml, tapHeight, tapWidth } from './mobileCascade';

const SCROLLING_OVERFLOW = /^(auto|scroll|overlay)$/;

// Mounts one RoutineBuilder exercise row (sortable entry > row > drag handle) and returns the handle.
const mountDragHandle = () => mountHtml(
  `<div class="exercise-list-wide"><div class="exercise-sortable-entry">
     <div class="exercise-row-wide exercise-row-wide--interactive" role="button">
       <span class="exercise-drag-handle" role="button" tabindex="0">x</span>
       <span class="exercise-row-index">1</span>
     </div>
   </div></div>`,
  '.exercise-drag-handle',
);

// Value of `prop` on the handle, or on the row / sortable entry that contains it.
const valueOnHandleOrRow = (handle, prop) => [handle, handle.closest('.exercise-row-wide'), handle.closest('.exercise-sortable-entry')]
  .map((element) => mobileStyle(element)[prop])
  .find((value) => value !== undefined);

// Flex-basis implied by a `flex` shorthand or an explicit `flex-basis`/`width`.
const basisOf = (style) => {
  if (style['flex-basis']) return style['flex-basis'];
  if (style.flex && style.flex.split(' ').length === 3) return style.flex.split(' ')[2];
  return style.width;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('AC18 — RoutineBuilder drag handle on touch', () => {
  it('the exercise drag handle is at least 44x44 px on a phone', () => {
    const handle = mountDragHandle();

    expect(tapWidth(handle)).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
    expect(tapHeight(handle)).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
  });

  it('a long press on the handle does not select text or open the iOS callout', () => {
    const handle = mountDragHandle();

    const userSelect = valueOnHandleOrRow(handle, 'user-select') ?? valueOnHandleOrRow(handle, '-webkit-user-select');
    expect(userSelect).toBe('none');
    expect(valueOnHandleOrRow(handle, '-webkit-touch-callout')).toBe('none');
  });

  it('keeps touch-action none on the handle so the long press is not taken by scrolling', () => {
    expect(mobileStyle(mountDragHandle())['touch-action']).toBe('none');
  });
});

describe('AC20 — RoutineBuilder at 375px', () => {
  it('the training toolbar wraps its buttons instead of overflowing', () => {
    expect(declsFor('.training-item-toolbar')['flex-wrap']).toBe('wrap');
  });

  it('the bi-set head wraps (handle, badge, rest input, trash)', () => {
    expect(declsFor('.biset-group-section-head')['flex-wrap']).toBe('wrap');
  });

  it('the title edit icon is visible without hover on a phone', () => {
    const icon = mountHtml(
      '<div class="builder-title-input-wrap"><span class="builder-title-display">Rotina</span><svg class="builder-title-edit-icon"></svg></div>',
      '.builder-title-edit-icon',
    );
    const style = mobileStyle(icon);

    expect(style.opacity === undefined || Number(style.opacity) > 0).toBe(true);
    expect(style.visibility).not.toBe('hidden');
    expect(style.display).not.toBe('none');
  });

  it('identity and summary strips scroll away with the content: the canvas is not an inner scroller on a phone', () => {
    const canvas = mountHtml(
      `<div class="builder-shell"><div class="builder-topbar"></div><div class="builder-identity-strip"></div>
       <section class="summary-strip"></section><div class="training-canvas"></div></div>`,
      '.training-canvas',
    );

    expect(mobileStyle(canvas)['overflow-y'] ?? 'visible').not.toMatch(SCROLLING_OVERFLOW);
    expect(mobileStyle(canvas).overflow ?? 'visible').not.toMatch(SCROLLING_OVERFLOW);
  });

  it('the builder shell is not locked to the viewport height on a phone unless it scrolls itself', () => {
    const shell = mountHtml('<div class="builder-shell"><div class="training-canvas"></div></div>', '.builder-shell');
    const style = mobileStyle(shell);
    const shellScrolls = SCROLLING_OVERFLOW.test(style['overflow-y'] ?? '') || SCROLLING_OVERFLOW.test(style.overflow ?? '');

    expect(shellScrolls || style.height !== '100%').toBe(true);
  });

  it('identity and summary strips are never sticky/fixed on a phone', () => {
    const shell = mountHtml(
      '<div class="builder-shell"><div class="builder-identity-strip"></div><section class="summary-strip"></section></div>',
      '.builder-shell',
    );

    expect(mobileStyle(shell.querySelector('.builder-identity-strip')).position ?? 'static').not.toMatch(/sticky|fixed/);
    expect(mobileStyle(shell.querySelector('.summary-strip')).position ?? 'static').not.toMatch(/sticky|fixed/);
  });

  it('desktop keeps the canvas as the inner scroller (unchanged from 768px)', () => {
    expect(declsFor('.training-canvas', { media: 'min-width: 768px' })['overflow-y'] ?? 'unset').toMatch(SCROLLING_OVERFLOW);
  });
});

describe('AC21 — drawer footer and keyboard height', () => {
  it('footer buttons sit side by side below 768px', () => {
    expect(declsFor('.ds-drawer__footer')['flex-direction']).toMatch(/^row/);
    expect(declsFor('.ds-drawer__footer .btn').width).not.toBe('100%');
  });

  it('the drawer height follows the --visual-viewport-height variable', () => {
    const drawer = declsFor('.ds-drawer');
    const sizing = `${drawer['max-height'] ?? ''} ${drawer.height ?? ''}`;

    expect(sizing).toContain('var(--visual-viewport-height');
  });
});

describe('AC23 — selected technique row at 375px', () => {
  it('the row wraps so the technique name gets its own full-width line', () => {
    const name = mountHtml(
      `<ol class="technique-list"><li class="technique-row">
         <button class="exercise-drag-handle">x</button>
         <span class="technique-row__order">1</span>
         <span class="technique-row__name">Drop-set</span>
         <button class="technique-row__action">u</button>
         <button class="technique-row__action">d</button>
         <button class="technique-row__action">x</button>
       </li></ol>`,
      '.technique-row__name',
    );
    const row = mobileStyle(name.closest('.technique-row'));
    const nameStyle = mobileStyle(name);

    const flexFullLine = row['flex-wrap'] === 'wrap' && String(basisOf(nameStyle)).includes('100%');
    const gridFullLine = /grid/.test(row.display ?? '') && /(1\s*\/\s*-1|span)/.test(nameStyle['grid-column'] ?? '');
    expect(flexFullLine || gridFullLine).toBe(true);
  });

  it('the move/remove actions stay 44px touch targets', () => {
    expect(pxValue(declsFor('.technique-row__action').width)).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
  });
});
