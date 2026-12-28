import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PrescriptionMenu from './PrescriptionMenu';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { PATIENT_ID, buildFoodGroups, buildItem, buildOption, buildOverview, buildPlan, nutrients } from '../../test/nutritionFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../components/nutrition/PrescriptionLayout', async () => import('../../test/prescriptionLayoutStub'));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const showToast = vi.fn();
const BASE = `/nutritionist/patients/${PATIENT_ID}`;
const REMOVE_OPTION_2_MESSAGE = 'Excluir a opção 2? Os alimentos dela saem do plano.';

// Test helper: breakfast option with tapioca at the given id and position.
const tapiocaOption = (id, position) => buildOption({
  id,
  position,
  items: [buildItem({ id: `item-${id}`, foodId: 'food-tapioca', name: 'Tapioca (goma hidratada)', per100g: nutrients(200, 0, 50, 0, 0), nutrients: nutrients(200, 0, 50, 0, 0) })],
  totals: nutrients(200, 0, 50, 0, 0),
});

// Test helper: default plan (breakfast cuscuz, lunch arroz) with extra breakfast options.
const planWithBreakfastOptions = (...extraOptions) => {
  const plan = buildPlan();
  plan.meals[0].options.push(...extraOptions);
  return plan;
};

// Test helper: mocks the GETs of the menu page.
const mockApi = (plan = buildPlan()) => {
  api.get.mockImplementation((url) => {
    if (url === `${BASE}/plan`) return Promise.resolve({ data: plan });
    if (url === `${BASE}/overview`) return Promise.resolve({ data: buildOverview() });
    if (url === '/food-groups') return Promise.resolve({ data: buildFoodGroups() });
    return Promise.resolve({ data: { items: [] } });
  });
};

// Test helper: renders the page and waits for the plan.
const renderLoaded = async () => {
  const view = renderWithRoute(<PrescriptionMenu />, { route: `${BASE}/plan/menu`, path: '/nutritionist/patients/:patientId/plan/menu' });
  await screen.findByRole('heading', { name: 'Cardápio' });
  return view;
};

// Test helper: a meal group by name.
const mealGroup = (name) => screen.getByRole('rowgroup', { name });

// Test helper: opens the three-dot menu of a meal and clicks one of its items.
const pickMealAction = async (user, mealName, action) => {
  await user.click(within(mealGroup(mealName)).getByRole('button', { name: `Ações de ${mealName}` }));
  await user.click(screen.getByRole('button', { name: action }));
};

describe('PrescriptionMenu table head and option actions (nutrition-menu-header)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockApi();
  });

  describe('table head (criteria 1 and 2)', () => {
    it('has the column headers, in order: Alimento, Quantidade, kcal, PTN g, CHO g, LIP g, Fibras g, Trocas, Ações', async () => {
      await renderLoaded();
      const head = within(screen.getByRole('table')).getAllByRole('rowgroup')[0];
      const headers = within(head).getAllByRole('columnheader');
      const expected = ['Alimento', 'Quantidade', 'kcal', 'PTN g', 'CHO g', 'LIP g', 'Fibras g', 'Trocas', 'Ações'];

      expect(headers).toHaveLength(expected.length);
      expected.forEach((name, index) => {
        expect(headers[index]).toBe(within(head).getByRole('columnheader', { name }));
      });
      expect(within(head).queryByRole('columnheader', { name: /Energia/ })).not.toBeInTheDocument();
      // deviation: criterion 1 requires the "Ações" header to stay visually hidden, which only its class shows in jsdom.
      expect(within(headers[8]).getByText('Ações')).toHaveClass('visually-hidden');
    });

    it('keeps the data-label of the item cells for the stacked layout', async () => {
      await renderLoaded();
      const row = within(mealGroup('Almoço')).getByText('Arroz integral cozido').closest('tr');
      const labels = within(row).getAllByRole('cell').map((cell) => cell.getAttribute('data-label')).filter(Boolean);

      expect(labels).toEqual(['kcal', 'PTN', 'CHO', 'LIP', 'Fibras', 'Trocas']);
    });
  });

  describe('duplicating an option from the meal menu (criteria 5 and 12)', () => {
    it('POSTs a new option for the meal and makes the new tab the current one', async () => {
      const user = userEvent.setup();
      const added = buildPlan();
      added.meals[1].options.push({ ...structuredClone(added.meals[1].options[0]), id: 'opt-2b', position: 2 });
      api.post.mockResolvedValue({ data: added });
      await renderLoaded();

      expect(within(mealGroup('Almoço')).queryByRole('button', { name: '+ Opção' })).not.toBeInTheDocument();
      await pickMealAction(user, 'Almoço', 'Duplicar como opção 2');

      await waitFor(() => expect(api.post).toHaveBeenCalledWith('/nutritionist/meals/meal-2/options'));
      const tabs = await within(mealGroup('Almoço')).findByRole('tablist', { name: 'Opções de Almoço' });
      expect(tabs).toHaveClass('segmented');
      expect(within(tabs).getByRole('tab', { name: 'Opção 2' })).toHaveAttribute('aria-selected', 'true');
      expect(within(tabs).getByRole('tab', { name: 'Opção 1' })).toHaveAttribute('aria-selected', 'false');
      expect(within(mealGroup('Almoço')).getByRole('row', { name: /Subtotal · Almoço · opção 2/ })).toBeInTheDocument();
    });

    it('keeps a single option and shows the API error when the duplication fails', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'Máximo de 3 opções por refeição.' }));
      await renderLoaded();

      await pickMealAction(user, 'Almoço', 'Duplicar como opção 2');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Máximo de 3 opções por refeição.', 'error'));
      expect(within(mealGroup('Almoço')).queryByRole('tablist')).not.toBeInTheDocument();
    });
  });

  describe('removing an option from the meal menu (criteria 8, 11 and 12)', () => {
    it('asks with the ConfirmDialog and keeps the option when cancelled', async () => {
      const user = userEvent.setup();
      mockApi(planWithBreakfastOptions(tapiocaOption('opt-1b', 2)));
      await renderLoaded();

      await user.click(within(mealGroup('Café da manhã')).getByRole('tab', { name: 'Opção 2' }));
      await pickMealAction(user, 'Café da manhã', 'Excluir opção 2');

      const dialog = await screen.findByRole('alertdialog', { name: REMOVE_OPTION_2_MESSAGE });
      expect(within(dialog).getByText(REMOVE_OPTION_2_MESSAGE)).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Excluir opção' })).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.delete).not.toHaveBeenCalled();
      expect(within(mealGroup('Café da manhã')).getByRole('tab', { name: 'Opção 2' })).toHaveAttribute('aria-selected', 'true');
    });

    it('DELETEs the option on "Excluir opção", goes back to option 1 and drops the tabs when one option is left', async () => {
      const user = userEvent.setup();
      mockApi(planWithBreakfastOptions(tapiocaOption('opt-1b', 2)));
      api.delete.mockResolvedValue({ data: buildPlan() });
      await renderLoaded();

      await user.click(within(mealGroup('Café da manhã')).getByRole('tab', { name: 'Opção 2' }));
      await pickMealAction(user, 'Café da manhã', 'Excluir opção 2');
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir opção' }));

      await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/nutritionist/meal-options/opt-1b'));
      await waitFor(() => expect(within(mealGroup('Café da manhã')).queryByRole('tablist')).not.toBeInTheDocument());
      expect(within(mealGroup('Café da manhã')).getByText('Cuscuz de milho cozido')).toBeInTheDocument();
      expect(within(mealGroup('Café da manhã')).queryByText(/Comparada à opção 1/)).not.toBeInTheDocument();
    });

    it('goes back to option 1 and keeps the tabs when two options are left', async () => {
      const user = userEvent.setup();
      mockApi(planWithBreakfastOptions(tapiocaOption('opt-1b', 2), tapiocaOption('opt-1c', 3)));
      api.delete.mockResolvedValue({ data: planWithBreakfastOptions(tapiocaOption('opt-1c', 2)) });
      await renderLoaded();

      await user.click(within(mealGroup('Café da manhã')).getByRole('tab', { name: 'Opção 2' }));
      await pickMealAction(user, 'Café da manhã', 'Excluir opção 2');
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir opção' }));

      await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/nutritionist/meal-options/opt-1b'));
      const tabs = await within(mealGroup('Café da manhã')).findByRole('tablist', { name: 'Opções de Café da manhã' });
      await waitFor(() => expect(within(tabs).getAllByRole('tab')).toHaveLength(2));
      expect(within(tabs).getByRole('tab', { name: 'Opção 1' })).toHaveAttribute('aria-selected', 'true');
      expect(within(mealGroup('Café da manhã')).getByText('Cuscuz de milho cozido')).toBeInTheDocument();
    });
  });
});
