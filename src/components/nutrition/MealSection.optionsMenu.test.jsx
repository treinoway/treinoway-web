import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import MealSection from './MealSection';
import { buildMeal, buildOption, nutrients } from '../../test/nutritionFixtures';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn().mockResolvedValue({ data: { items: [] } }), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const COMPARISON = 'Comparada à opção 1: +100 kcal · PTN −10,0 g · CHO +30,0 g · LIP −1,0 g';

// Test helper: handler spies of the menu editor.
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
});

// Test helper: option 2 of breakfast (200 kcal, 0 g protein, 50 g carbs).
const secondOption = () => buildOption({ id: 'opt-b', position: 2, items: [], totals: nutrients(200, 0, 50, 0, 0) });

// Test helper: option 3 of breakfast.
const thirdOption = () => buildOption({ id: 'opt-c', position: 3, items: [], totals: nutrients(300, 5, 60, 2, 1) });

// Test helper: breakfast with the given number of options (1 to 3).
const mealWithOptions = (count) => buildMeal({ options: [buildOption(), secondOption(), thirdOption()].slice(0, count) });

// Test helper: renders the meal group inside a table with the option at `optionIndex` active.
const renderSection = (meal, optionIndex = 0) => {
  const handlers = makeHandlers();
  renderWithRouter(
    <table>
      <MealSection meal={meal} option={meal.options[optionIndex]} dayKcal={400} position={{ isFirst: true, isLast: true }} quantityTexts={{}} handlers={handlers} />
    </table>,
  );
  return handlers;
};

// Test helper: the three-dot trigger of the breakfast menu.
const menuTrigger = () => screen.getByRole('button', { name: 'Ações de Café da manhã' });

// Test helper: opens the breakfast menu and returns its open dropdown (portaled to body).
const openMenu = async (user) => {
  await user.click(menuTrigger());
  return screen.getByRole('button', { name: 'Excluir refeição' }).closest('.row-menu-dropdown');
};

// Test helper: labels of the items of an open dropdown, in order.
const itemLabels = (dropdown) => within(dropdown).getAllByRole('button').map((item) => item.textContent);

describe('MealSection option actions in the meal menu (nutrition-menu-header)', () => {
  describe('one option (criteria 4 and 5)', () => {
    it('shows "+ Alimento" as a plain DS .menu-action and the meal .row-menu, without "+ Opção" or tabs', () => {
      renderSection(mealWithOptions(1));

      const addFood = screen.getByRole('button', { name: '+ Alimento' });
      expect(addFood).toHaveClass('menu-action');
      expect(addFood).not.toHaveClass('menu-action--dashed');
      expect(menuTrigger().closest('.row-menu')).not.toBeNull();
      expect(screen.queryByRole('button', { name: '+ Opção' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /opção/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });

    it('offers "Duplicar como opção 2" as a non-destructive menu item that calls onAddOption with the meal', async () => {
      const user = userEvent.setup();
      const handlers = renderSection(mealWithOptions(1));

      await openMenu(user);
      const duplicate = screen.getByRole('button', { name: 'Duplicar como opção 2' });
      expect(duplicate).toHaveClass('row-menu-item');
      expect(duplicate).not.toHaveClass('row-menu-item--danger');
      await user.click(duplicate);

      expect(handlers.onAddOption).toHaveBeenCalledTimes(1);
      expect(handlers.onAddOption).toHaveBeenCalledWith(expect.objectContaining({ id: 'meal-1' }));
      expect(handlers.onRemoveOption).not.toHaveBeenCalled();
    });

    it('keeps edit, move and delete of the meal and offers no option removal', async () => {
      const user = userEvent.setup();
      renderSection(mealWithOptions(1));

      const labels = itemLabels(await openMenu(user));

      expect(labels).toEqual(expect.arrayContaining(['Editar refeição', 'Mover para cima', 'Mover para baixo', 'Excluir refeição']));
      expect(labels.filter((label) => /opção/i.test(label))).toEqual(['Duplicar como opção 2']);
    });
  });

  describe('two options (criteria 6, 8, 9 and 10)', () => {
    it('shows the Segmented "Opções de Café da manhã" tabs on a second line, after the identity and "+ Alimento"', async () => {
      const user = userEvent.setup();
      const handlers = renderSection(mealWithOptions(2));

      const tablist = screen.getByRole('tablist', { name: 'Opções de Café da manhã' });
      expect(tablist).toHaveClass('segmented');
      expect(within(tablist).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Opção 1', 'Opção 2']);
      expect(within(tablist).getByRole('tab', { name: 'Opção 1' })).toHaveAttribute('aria-selected', 'true');

      const heading = screen.getByRole('heading', { name: 'Café da manhã' });
      const addFood = screen.getByRole('button', { name: '+ Alimento' });
      expect(heading.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(addFood.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(heading.parentElement).not.toContainElement(tablist);
      expect(addFood.parentElement).not.toContainElement(tablist);

      await user.click(within(tablist).getByRole('tab', { name: 'Opção 2' }));
      expect(handlers.onSelectOption).toHaveBeenCalledWith('meal-1', 'opt-b');
    });

    it('offers "Duplicar opção 1 como opção 3" that calls onAddOption with the meal', async () => {
      const user = userEvent.setup();
      const handlers = renderSection(mealWithOptions(2));

      await openMenu(user);
      expect(screen.queryByRole('button', { name: 'Duplicar como opção 2' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Duplicar opção 1 como opção 3' }));

      expect(handlers.onAddOption).toHaveBeenCalledWith(expect.objectContaining({ id: 'meal-1' }));
    });

    it('with option 2 active, offers "Excluir opção 2" as a danger item before "Excluir refeição" and calls onRemoveOption with the option', async () => {
      const user = userEvent.setup();
      const handlers = renderSection(mealWithOptions(2), 1);

      const dropdown = await openMenu(user);
      const labels = itemLabels(dropdown);
      const removeOption = screen.getByRole('button', { name: 'Excluir opção 2' });
      expect(removeOption).toHaveClass('row-menu-item', 'row-menu-item--danger');
      expect(labels.indexOf('Excluir opção 2')).toBeGreaterThanOrEqual(0);
      expect(labels.indexOf('Excluir opção 2')).toBeLessThan(labels.indexOf('Excluir refeição'));

      await user.click(removeOption);

      expect(handlers.onRemoveOption).toHaveBeenCalledTimes(1);
      expect(handlers.onRemoveOption).toHaveBeenCalledWith(expect.objectContaining({ id: 'opt-b', position: 2 }));
      expect(handlers.onDeleteMeal).not.toHaveBeenCalled();
    });

    it('with option 2 active, shows the comparison with option 1 as a .type-caption line and no old band or visible remove button', () => {
      renderSection(mealWithOptions(2), 1);

      expect(screen.getByText(COMPARISON)).toHaveClass('type-caption');
      expect(screen.queryByText(/o paciente escolhe no dia/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remover opção 2' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Excluir opção/ })).not.toBeInTheDocument();
      expect(screen.getByRole('row', { name: /Subtotal · Café da manhã · opção 2/ })).toBeInTheDocument();
    });

    it('with option 1 active, offers duplication but no "Excluir opção 1" and shows no comparison', async () => {
      const user = userEvent.setup();
      renderSection(mealWithOptions(2), 0);

      expect(screen.queryByText(/Comparada à opção 1/)).not.toBeInTheDocument();
      const labels = itemLabels(await openMenu(user));

      expect(labels).toContain('Duplicar opção 1 como opção 3');
      expect(labels).not.toContain('Excluir opção 1');
      expect(labels.some((label) => label.startsWith('Excluir opção'))).toBe(false);
    });
  });

  describe('three options, the limit (criterion 7)', () => {
    it('offers no "Duplicar" item and still offers "Excluir opção 3" for the active option 3', async () => {
      const user = userEvent.setup();
      renderSection(mealWithOptions(3), 2);

      expect(within(screen.getByRole('tablist', { name: 'Opções de Café da manhã' })).getAllByRole('tab')).toHaveLength(3);
      const labels = itemLabels(await openMenu(user));

      expect(labels.some((label) => label.startsWith('Duplicar'))).toBe(false);
      expect(screen.getByRole('button', { name: 'Excluir opção 3' })).toHaveClass('row-menu-item--danger');
    });
  });
});
