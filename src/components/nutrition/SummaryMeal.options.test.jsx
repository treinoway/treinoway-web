import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import SummaryMeal from './SummaryMeal';
import api from '../../api/axios';
import { buildFood, buildFoodGroups, buildItem, buildMeal, buildOption, buildSubstitute, nutrients } from '../../test/nutritionFixtures';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

// Test helper: spies for every summary handler.
const makeHandlers = () => ({
  onChangeBasis: vi.fn(),
  onRemove: vi.fn(),
  onAdd: vi.fn().mockResolvedValue(true),
  onAddItem: vi.fn().mockResolvedValue(true),
  onRemoveItem: vi.fn(),
});

// Test helper: option 1 of the snack (oat porridge, no swaps).
const oatOption = () => buildOption({
  id: 'opt-1',
  position: 1,
  items: [buildItem({ id: 'item-aveia', name: 'Papa de aveia', substitutes: [] })],
  totals: nutrients(100, 10, 20, 1, 2),
});

// Test helper: an extra option of the snack (tapioca with two swaps).
const tapiocaOption = (id = 'opt-2', position = 2) => buildOption({
  id,
  position,
  items: [buildItem({
    id: `item-tapioca-${position}`,
    name: 'Tapioca (goma hidratada)',
    substitutes: [buildSubstitute({ id: `sub-arroz-${position}`, name: 'Arroz branco' }), buildSubstitute({ id: `sub-cuscuz-${position}`, name: 'Cuscuz' })],
  })],
  totals: nutrients(200, 0, 50, 0, 0),
});

// Test helper: the snack meal with the given options.
const snack = (options) => buildMeal({ id: 'meal-5', name: 'Lanche da tarde', time: '16:00', options });

// Test helper: renders a summary meal.
const renderMeal = (meal, handlers = makeHandlers()) => {
  const view = renderWithRouter(<ul><SummaryMeal meal={meal} patientId="p1" handlers={handlers} /></ul>);
  return { ...view, handlers };
};

describe('SummaryMeal options indicator (nutrition-option-swaps, criterion 6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === '/food-groups' ? buildFoodGroups() : { items: [buildFood({ id: 'food-banana', name: 'Banana prata' })] },
    }));
  });

  it('tells "2 opções" as a DS tag badge in the meal header when the meal has two options', () => {
    renderMeal(snack([oatOption(), tapiocaOption()]));
    const indicator = screen.getByText('2 opções');
    expect(indicator).toHaveClass('badge', 'badge--tag');
    expect(screen.getByRole('button', { name: /Lanche da tarde/ })).toBeInTheDocument();
  });

  it('tells "3 opções" when the meal has three options', () => {
    renderMeal(snack([oatOption(), tapiocaOption(), tapiocaOption('opt-3', 3)]));
    expect(screen.getByText('3 opções')).toHaveClass('badge--tag');
  });

  it('keeps the indicator when the meal is expanded', async () => {
    const user = userEvent.setup();
    renderMeal(snack([oatOption(), tapiocaOption()]));
    await user.click(screen.getByRole('button', { name: /Lanche da tarde/ }));
    expect(screen.getByText('2 opções')).toHaveClass('badge--tag');
  });

  it('shows no indicator for a meal with a single option', () => {
    renderMeal(snack([oatOption()]));
    expect(screen.queryByText(/\d+ opç(ão|ões)/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lanche da tarde/ })).toBeInTheDocument();
  });

  it('still edits the swaps of option 1 only when the meal has more options', async () => {
    const user = userEvent.setup();
    const { handlers } = renderMeal(snack([oatOption(), tapiocaOption()]));
    expect(screen.getByText('2 opções')).toHaveClass('badge--tag');
    expect(within(screen.getByRole('button', { name: /Lanche da tarde/ })).getByText('1 item · 0 trocas')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Lanche da tarde/ }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('Papa de aveia')).toBeInTheDocument();
    expect(within(table).queryByText('Tapioca (goma hidratada)')).not.toBeInTheDocument();
    expect(within(table).queryByRole('button', { name: '2 trocas' })).not.toBeInTheDocument();

    await user.click(within(table).getByRole('button', { name: '+ Troca' }));
    const panel = screen.getByRole('region', { name: 'Trocas liberadas' });
    await user.click(within(panel).getByRole('button', { name: '+ Adicionar troca' }));
    await user.type(await within(panel).findByRole('combobox', { name: 'Buscar alimento' }), 'ban');
    await user.click(await screen.findByRole('option', { name: /Banana prata/ }));

    expect(handlers.onAdd).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-aveia' }), expect.objectContaining({ id: 'food-banana' }));
  });
});
