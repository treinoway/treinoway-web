import { render, screen } from '../../test/test-utils';
import FoodSearchCombobox from './FoodSearchCombobox';
import { buildFood, buildFoodGroups } from '../../test/nutritionFixtures';

const KEYBOARD_HINT = /Esc fecha/;

// Answers matchMedia with `coarse` for pointer/hover queries and false for everything else.
const stubPointer = (coarse) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    let matches = false;
    if (/pointer:\s*coarse/.test(query)) matches = coarse;
    if (/pointer:\s*fine/.test(query)) matches = !coarse;
    if (/hover:\s*none/.test(query)) matches = coarse;
    if (/hover:\s*hover/.test(query)) matches = !coarse;
    return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
  }));
};

// Renders the combobox with one food so the results panel (and its hint) is shown.
const renderCombobox = () =>
  render(
    <FoodSearchCombobox
      foods={[buildFood({ id: 'f1', name: 'Cuscuz de milho cozido', source: 'taco', portion: { label: '1 fatia média', grams: 100 } })]}
      groups={buildFoodGroups().items}
      query=""
      onQueryChange={vi.fn()}
      groupId={null}
      onGroupChange={vi.fn()}
      onPick={vi.fn()}
      onClose={vi.fn()}
    />
  );

describe('FoodSearchCombobox keyboard hint by pointer type', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('hides the keyboard hint on a touch (coarse pointer) device', () => {
    stubPointer(true);
    renderCombobox();

    expect(screen.getByRole('listbox', { name: 'Alimentos' })).toBeInTheDocument();
    expect(screen.queryByText(KEYBOARD_HINT)).not.toBeInTheDocument();
  });

  it('shows the keyboard hint with a mouse (fine pointer)', () => {
    stubPointer(false);
    renderCombobox();

    expect(screen.getByText(KEYBOARD_HINT)).toBeInTheDocument();
  });
});
