import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import MealSection from './MealSection';
import api from '../../api/axios';
import { buildFood, buildFoodGroups, buildItem, buildMeal, buildOption, buildSubstitute, nutrients } from '../../test/nutritionFixtures';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

// Test helper: handler spies, including the swap handlers of the menu editor.
const makeHandlers = () => ({
  onAddFood: vi.fn().mockResolvedValue(true),
  onSelectOption: vi.fn(),
  onQuantityChange: vi.fn(),
  onRemoveItem: vi.fn(),
  onAddOption: vi.fn(),
  onRemoveOption: vi.fn(),
  onEditMeal: vi.fn(),
  onDeleteMeal: vi.fn(),
  onMoveMeal: vi.fn(),
  onAddSubstitute: vi.fn().mockResolvedValue(true),
  onRemoveSubstitute: vi.fn(),
  onChangeBasis: vi.fn(),
});

// Test helper: option 2 with tapioca (two swaps) and a boiled egg (no swaps).
const secondOption = () => buildOption({
  id: 'opt-b',
  position: 2,
  items: [
    buildItem({
      id: 'item-tapioca',
      foodId: 'food-tapioca',
      name: 'Tapioca (goma hidratada)',
      householdMeasure: '3 col. de sopa',
      per100g: nutrients(200, 0, 50, 0, 0),
      nutrients: nutrients(200, 0, 50, 0, 0),
      substitutes: [
        buildSubstitute({ id: 'sub-arroz', foodId: 'food-arroz', name: 'Arroz branco cozido', householdMeasure: null }),
        buildSubstitute({ id: 'sub-pao', foodId: 'food-pao', name: 'Pão francês', householdMeasure: '1 unidade' }),
      ],
    }),
    buildItem({ id: 'item-ovo', foodId: 'food-ovo', name: 'Ovo cozido', householdMeasure: '2 unidades', substitutes: [] }),
  ],
  totals: nutrients(300, 10, 70, 1, 2),
});

// Test helper: breakfast with option 1 (cuscuz, no swaps) and option 2.
const twoOptionMeal = () => buildMeal({ options: [buildOption(), secondOption()] });

// Test helper: renders a meal group inside a table.
const renderSection = (meal = twoOptionMeal(), optionIndex = 1, handlers = makeHandlers()) => {
  const view = renderWithRouter(
    <table>
      <MealSection meal={meal} option={meal.options[optionIndex]} dayKcal={400} quantityTexts={{}} handlers={handlers} />
    </table>,
  );
  return { ...view, handlers };
};

// Test helper: the table row of an item, found by its name.
const itemRow = (name) => screen.getByText(name).closest('tr');

// Test helper: every open swap editor.
const swapEditors = () => screen.queryAllByRole('region', { name: 'Trocas liberadas' });

describe('MealSection swaps (nutrition-option-swaps)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === '/food-groups' ? buildFoodGroups() : { items: [buildFood({ id: 'food-cuscuz-2', name: 'Cuscuz paulista' })] },
    }));
  });

  describe('swap pill on every item of option 2 (criterion 1)', () => {
    it('shows "N trocas" for an item with swaps and "+ Troca" for one without, as the DS pill', () => {
      renderSection();

      const filled = within(itemRow('Tapioca (goma hidratada)')).getByRole('button', { name: '2 trocas' });
      expect(filled).toHaveClass('nutri-pill');
      expect(filled).not.toHaveClass('nutri-pill--empty');
      expect(filled).toHaveAttribute('aria-expanded', 'false');

      const empty = within(itemRow('Ovo cozido')).getByRole('button', { name: '+ Troca' });
      expect(empty).toHaveClass('nutri-pill', 'nutri-pill--empty');
      expect(empty).toHaveAttribute('aria-expanded', 'false');
    });

    it('starts with no swap editor open', () => {
      renderSection();
      expect(swapEditors()).toHaveLength(0);
    });
  });

  describe('swap editor under the row (criterion 2)', () => {
    it('opens the existing swap editor right below the item row and closes it on a second click', async () => {
      const user = userEvent.setup();
      renderSection();
      const row = itemRow('Tapioca (goma hidratada)');
      const pill = within(row).getByRole('button', { name: '2 trocas' });

      await user.click(pill);

      expect(pill).toHaveAttribute('aria-expanded', 'true');
      expect(pill).toHaveClass('nutri-pill--open');
      const editor = screen.getByRole('region', { name: 'Trocas liberadas' });
      expect(row.nextElementSibling).toContainElement(editor);
      expect(within(editor).getByText(/Original: Tapioca \(goma hidratada\) · 100 g/)).toBeInTheDocument();
      expect(within(editor).getByText('Equivaler por')).toBeInTheDocument();
      expect(within(editor).getByRole('tab', { name: 'Proteína' })).toHaveAttribute('aria-selected', 'true');
      expect(within(editor).getByRole('tab', { name: 'Calorias' })).toHaveAttribute('aria-selected', 'false');
      expect(within(editor).getByText('Arroz branco cozido')).toBeInTheDocument();
      expect(within(editor).getByText('Pão francês')).toBeInTheDocument();
      expect(within(editor).getAllByText('107 g')).toHaveLength(2);
      expect(within(editor).getByRole('button', { name: 'Remover troca Pão francês' })).toBeInTheDocument();
      expect(within(editor).getByRole('button', { name: '+ Adicionar troca' })).toBeInTheDocument();

      await user.click(pill);

      expect(pill).toHaveAttribute('aria-expanded', 'false');
      expect(pill).not.toHaveClass('nutri-pill--open');
      expect(swapEditors()).toHaveLength(0);
    });

    it('opens the editor of an item without swaps from its "+ Troca" pill', async () => {
      const user = userEvent.setup();
      renderSection();

      await user.click(within(itemRow('Ovo cozido')).getByRole('button', { name: '+ Troca' }));

      const editor = screen.getByRole('region', { name: 'Trocas liberadas' });
      expect(within(editor).getByText(/Original: Ovo cozido/)).toBeInTheDocument();
      expect(within(editor).getByText(/Sem trocas liberadas/)).toBeInTheDocument();
    });

    it('keeps only one editor open in the meal: opening another item closes the first', async () => {
      const user = userEvent.setup();
      renderSection();
      const tapiocaPill = within(itemRow('Tapioca (goma hidratada)')).getByRole('button', { name: '2 trocas' });
      const eggPill = within(itemRow('Ovo cozido')).getByRole('button', { name: '+ Troca' });

      await user.click(tapiocaPill);
      await user.click(eggPill);

      expect(swapEditors()).toHaveLength(1);
      expect(within(swapEditors()[0]).getByText(/Original: Ovo cozido/)).toBeInTheDocument();
      expect(tapiocaPill).toHaveAttribute('aria-expanded', 'false');
      expect(eggPill).toHaveAttribute('aria-expanded', 'true');
      expect(itemRow('Ovo cozido').nextElementSibling).toContainElement(swapEditors()[0]);
    });
  });

  describe('editor actions on an option 2 item reach the menu handlers (criterion 3)', () => {
    it('removes a swap with the substitute', async () => {
      const user = userEvent.setup();
      const { handlers } = renderSection();
      await user.click(within(itemRow('Tapioca (goma hidratada)')).getByRole('button', { name: '2 trocas' }));

      await user.click(screen.getByRole('button', { name: 'Remover troca Pão francês' }));

      expect(handlers.onRemoveSubstitute).toHaveBeenCalledTimes(1);
      expect(handlers.onRemoveSubstitute).toHaveBeenCalledWith(expect.objectContaining({ id: 'sub-pao' }));
    });

    it('changes "Equivaler por" with the item and the new basis', async () => {
      const user = userEvent.setup();
      const { handlers } = renderSection();
      await user.click(within(itemRow('Tapioca (goma hidratada)')).getByRole('button', { name: '2 trocas' }));

      await user.click(within(screen.getByRole('region', { name: 'Trocas liberadas' })).getByRole('tab', { name: 'Calorias' }));

      expect(handlers.onChangeBasis).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-tapioca' }), 'kcal');
    });

    it('adds a swap with the item and the picked food from the editor search', async () => {
      const user = userEvent.setup();
      const { handlers } = renderSection();
      await user.click(within(itemRow('Tapioca (goma hidratada)')).getByRole('button', { name: '2 trocas' }));
      const editor = screen.getByRole('region', { name: 'Trocas liberadas' });

      await user.click(within(editor).getByRole('button', { name: '+ Adicionar troca' }));
      await user.type(await within(editor).findByRole('combobox', { name: 'Buscar alimento' }), 'cus');
      await user.click(await screen.findByRole('option', { name: /Cuscuz paulista/ }));

      expect(handlers.onAddSubstitute).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'item-tapioca' }),
        expect.objectContaining({ id: 'food-cuscuz-2' }),
      );
      expect(handlers.onAddFood).not.toHaveBeenCalled();
    });
  });

  describe('option 1 parity (criterion 4)', () => {
    it('shows the pill on option 1 items and opens the same editor', async () => {
      const user = userEvent.setup();
      const { handlers } = renderSection(twoOptionMeal(), 0);
      const pill = within(itemRow('Cuscuz de milho cozido')).getByRole('button', { name: '+ Troca' });
      expect(pill).toHaveClass('nutri-pill', 'nutri-pill--empty');

      await user.click(pill);

      const editor = screen.getByRole('region', { name: 'Trocas liberadas' });
      expect(within(editor).getByText(/Original: Cuscuz de milho cozido/)).toBeInTheDocument();
      await user.click(within(editor).getByRole('tab', { name: 'Calorias' }));
      expect(handlers.onChangeBasis).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-1' }), 'kcal');
    });

    it('shows the pill on the items of a meal with a single option', () => {
      const meal = buildMeal({ options: [buildOption({ items: [buildItem({ substitutes: [buildSubstitute()] })] })] });
      renderSection(meal, 0);
      expect(within(itemRow('Cuscuz de milho cozido')).getByRole('button', { name: '1 troca' })).toHaveClass('nutri-pill');
    });
  });

  describe('stacked mobile layout (criterion 7)', () => {
    it('puts the pill in its own cell labelled "Trocas", like the other columns', () => {
      renderSection();
      const cell = within(itemRow('Tapioca (goma hidratada)')).getByRole('button', { name: '2 trocas' }).closest('td');

      expect(cell).toHaveAttribute('data-label', 'Trocas');
      expect(within(cell).queryByText('Tapioca (goma hidratada)')).not.toBeInTheDocument();
      expect(within(cell).queryByRole('spinbutton')).not.toBeInTheDocument();
    });
  });
});
