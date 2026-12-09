import { cssRules } from './cssContract';

const SCROLLER_MEDIA = '(min-width: 768px)';

// Merges the declarations of the rules that target exactly `.main-content` inside the 768px media block.
function mainContentDesktopDecls() {
  return cssRules()
    .filter((rule) => rule.media === SCROLLER_MEDIA && rule.selectors.includes('.main-content'))
    .reduce((merged, rule) => ({ ...merged, ...rule.decls }), {});
}

describe('.main-content is the containing block of its absolute descendants from 768px', () => {
  it('stays the vertical scroller inside the min-width 768px block', () => {
    const decls = mainContentDesktopDecls();

    expect(decls['overflow-y']).toBe('auto');
  });

  it('declares position: relative inside the min-width 768px block so absolute children are clipped by the scroller', () => {
    const decls = mainContentDesktopDecls();

    expect(decls.position).toBe('relative');
  });
});
