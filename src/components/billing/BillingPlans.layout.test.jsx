import { render, screen } from '../../test/test-utils';
import BillingPlans from './BillingPlans';
import { makePlan, makeCatalog } from '../../test/platformPlanFixtures';
import { cascadedStyle, trackCount, viewportOf } from '../../test/responsive/cascade';

// Renders the plans on sale and returns their cards with the grid that holds them.
const renderPlanGrid = () => {
  const catalog = { data: makeCatalog(), error: null, reload: vi.fn() };
  render(
    <BillingPlans plan={makePlan()} catalog={catalog} cycle="MONTHLY" onCycleChange={vi.fn()} onSubscribe={vi.fn()} onChange={vi.fn()} />
  );
  const cards = screen.getAllByRole('article');
  return { cards, grid: cards[0].parentElement };
};

describe('BillingPlans grid', () => {
  it.each([
    [375, 1],
    [768, 1],
    [1024, 3],
    [1280, 3],
    [1700, 3],
  ])('at %ipx lays the plans out in %i column(s) with no empty cell', (width, expected) => {
    const { cards, grid } = renderPlanGrid();

    const style = cascadedStyle(grid, viewportOf(width));
    const columns = trackCount(style['grid-template-columns']);

    expect(style.display).toBe('grid');
    expect(columns).toBe(expected);
    expect(cards.length % columns).toBe(0);
  });
});
