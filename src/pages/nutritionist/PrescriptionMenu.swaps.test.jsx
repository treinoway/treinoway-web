import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PrescriptionMenu from './PrescriptionMenu';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import {
  PATIENT_ID,
  buildFood,
  buildFoodGroups,
  buildItem,
  buildOption,
  buildOverview,
  buildPlan,
  buildSubstitute,
  nutrients,
} from '../../test/nutritionFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../components/nutrition/PrescriptionLayout', async () => import('../../test/prescriptionLayoutStub'));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const showToast = vi.fn();
const BASE = `/nutritionist/patients/${PATIENT_ID}`;
const CANNOT_EQUATE = 'Este alimento não tem o nutriente usado na equivalência e não pode ser uma troca.';
const OVO = buildFood({ id: 'food-ovo', name: 'Ovo cozido' });

// Test helper: api error as the axios interceptor leaves it.
const apiError = (userMessage, messageCode = 'nutrition.substitute.cannotEquate') =>
  Object.assign(new Error(userMessage), { userMessage, response: { status: 422, data: { messageCode } } });

// Test helper: breakfast option 2 item (tapioca) with the given swaps and basis.
const tapiocaItem = (overrides = {}) => buildItem({
  id: 'item-tapioca',
  foodId: 'food-tapioca',
  name: 'Tapioca (goma hidratada)',
  source: 'tbca',
  householdMeasure: '3 col. de sopa',
  per100g: nutrients(200, 0, 50, 0, 0),
  nutrients: nutrients(200, 0, 50, 0, 0),
  substitutes: [buildSubstitute({ id: 'sub-pao', foodId: 'food-pao', name: 'Pão francês', householdMeasure: '1 unidade' })],
  ...overrides,
});

// Test helper: default plan (breakfast option 1 cuscuz, lunch arroz) plus breakfast option 2 with the tapioca item.
const planWithOption2 = (item = tapiocaItem()) => {
  const plan = buildPlan();
  plan.meals[0].options.push(buildOption({ id: 'opt-1b', position: 2, items: [item], totals: item.nutrients }));
  return plan;
};

// Test helper: mocks the GETs of the page (plan, overview, food search and groups).
const mockApi = ({ plan = planWithOption2(), foods = [OVO] } = {}) => {
  api.get.mockImplementation((url) => {
    if (url === `${BASE}/plan`) return Promise.resolve({ data: plan });
    if (url === `${BASE}/overview`) return Promise.resolve({ data: buildOverview() });
    if (url === '/foods') return Promise.resolve({ data: { items: foods } });
    if (url === '/food-groups') return Promise.resolve({ data: buildFoodGroups() });
    return Promise.resolve({ data: {} });
  });
};

// Test helper: renders the menu step and waits for it to load.
const renderLoaded = async () => {
  renderWithRoute(<PrescriptionMenu />, { route: `${BASE}/plan/menu`, path: '/nutritionist/patients/:patientId/plan/menu' });
  await screen.findByRole('heading', { name: 'Cardápio' });
};

// Test helper: breakfast group.
const breakfast = () => screen.getByRole('rowgroup', { name: 'Café da manhã' });
// Test helper: lunch group.
const lunch = () => screen.getByRole('rowgroup', { name: 'Almoço' });
// Test helper: the row of an item inside a meal group.
const itemRow = (region, name) => within(region).getByText(name).closest('tr');
// Test helper: the open swap editor.
const editor = () => screen.getByRole('region', { name: 'Trocas liberadas' });

// Test helper: selects breakfast option 2 and opens the swap editor of the tapioca item.
const openTapiocaSwaps = async (user, pillName = '1 troca') => {
  await user.click(within(breakfast()).getByRole('tab', { name: 'Opção 2' }));
  await user.click(within(itemRow(breakfast(), 'Tapioca (goma hidratada)')).getByRole('button', { name: pillName }));
  return editor();
};

// Test helper: adds a swap from the open editor through the food search.
const addSwapFromEditor = async (user, panel, text, optionName) => {
  await user.click(within(panel).getByRole('button', { name: '+ Adicionar troca' }));
  await user.type(await within(panel).findByRole('combobox', { name: 'Buscar alimento' }), text);
  await user.click(await screen.findByRole('option', { name: optionName }));
};

describe('PrescriptionMenu swaps in every option (nutrition-option-swaps)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockApi();
  });

  describe('swap pill (criteria 1 and 4)', () => {
    it('shows "+ Troca" on option 1 items and "N trocas" on option 2 items, as the DS pill', async () => {
      const user = userEvent.setup();
      await renderLoaded();

      const cuscuzPill = within(itemRow(breakfast(), 'Cuscuz de milho cozido')).getByRole('button', { name: '+ Troca' });
      expect(cuscuzPill).toHaveClass('nutri-pill', 'nutri-pill--empty');

      await user.click(within(breakfast()).getByRole('tab', { name: 'Opção 2' }));

      const tapiocaPill = within(itemRow(breakfast(), 'Tapioca (goma hidratada)')).getByRole('button', { name: '1 troca' });
      expect(tapiocaPill).toHaveClass('nutri-pill');
      expect(tapiocaPill).not.toHaveClass('nutri-pill--empty');
      expect(within(lunch()).getByRole('button', { name: '+ Troca' })).toHaveClass('nutri-pill');
    });

    it('keeps the "Opção N" tabs as the DS Segmented', async () => {
      await renderLoaded();
      const tabs = within(breakfast()).getByRole('tablist', { name: 'Opções de Café da manhã' });
      expect(tabs).toHaveClass('segmented');
      expect(within(tabs).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Opção 1', 'Opção 2']);
    });

    it('labels the swap cell "Trocas" for the stacked mobile layout (criterion 7)', async () => {
      await renderLoaded();
      const cell = within(itemRow(lunch(), 'Arroz integral cozido')).getByRole('button', { name: '+ Troca' }).closest('td');
      expect(cell).toHaveAttribute('data-label', 'Trocas');
    });
  });

  describe('swap editor on an option 2 item (criteria 2 and 3)', () => {
    it('opens under the item row with its swaps and closes on a second click', async () => {
      const user = userEvent.setup();
      await renderLoaded();

      const panel = await openTapiocaSwaps(user);

      expect(itemRow(breakfast(), 'Tapioca (goma hidratada)').nextElementSibling).toContainElement(panel);
      expect(within(panel).getByText(/Original: Tapioca \(goma hidratada\)/)).toBeInTheDocument();
      expect(within(panel).getByText('Pão francês')).toBeInTheDocument();
      expect(within(panel).getByText('107 g')).toBeInTheDocument();

      await user.click(within(itemRow(breakfast(), 'Tapioca (goma hidratada)')).getByRole('button', { name: '1 troca' }));

      expect(screen.queryByRole('region', { name: 'Trocas liberadas' })).not.toBeInTheDocument();
    });

    it('keeps one editor open per meal', async () => {
      const user = userEvent.setup();
      const plan = planWithOption2();
      plan.meals[0].options[1].items.push(buildItem({ id: 'item-banana', foodId: 'food-banana', name: 'Banana prata', substitutes: [] }));
      mockApi({ plan });
      await renderLoaded();

      await openTapiocaSwaps(user);
      await user.click(within(itemRow(breakfast(), 'Banana prata')).getByRole('button', { name: '+ Troca' }));

      expect(screen.getAllByRole('region', { name: 'Trocas liberadas' })).toHaveLength(1);
      expect(within(editor()).getByText(/Original: Banana prata/)).toBeInTheDocument();
    });

    it('adds a swap with POST on the option 2 item and shows the returned plan', async () => {
      const user = userEvent.setup();
      const returned = planWithOption2(tapiocaItem({
        substitutes: [
          buildSubstitute({ id: 'sub-pao', foodId: 'food-pao', name: 'Pão francês', householdMeasure: '1 unidade' }),
          buildSubstitute({ id: 'sub-ovo', foodId: 'food-ovo', name: 'Ovo cozido', householdMeasure: '2 unidades' }),
        ],
      }));
      api.post.mockResolvedValue({ data: returned });
      await renderLoaded();
      const panel = await openTapiocaSwaps(user);

      await addSwapFromEditor(user, panel, 'ovo', /Ovo cozido/);

      await waitFor(() => expect(api.post).toHaveBeenCalledWith('/nutritionist/items/item-tapioca/substitutes', { foodId: 'food-ovo' }));
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(await within(editor()).findByText('Ovo cozido')).toBeInTheDocument();
      expect(within(itemRow(breakfast(), 'Tapioca (goma hidratada)')).getByRole('button', { name: '2 trocas' })).toHaveAttribute('aria-expanded', 'true');
      expect(within(breakfast()).getByRole('tab', { name: 'Opção 2' })).toHaveAttribute('aria-selected', 'true');
      expect(showToast).not.toHaveBeenCalled();
    });

    it('shows the userMessage and keeps the swaps when adding fails (nutrition.substitute.cannotEquate)', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(apiError(CANNOT_EQUATE));
      await renderLoaded();
      const panel = await openTapiocaSwaps(user);

      await addSwapFromEditor(user, panel, 'ovo', /Ovo cozido/);

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(CANNOT_EQUATE, 'error'));
      expect(api.post).toHaveBeenCalledWith('/nutritionist/items/item-tapioca/substitutes', { foodId: 'food-ovo' });
      expect(within(editor()).queryByRole('button', { name: 'Remover troca Ovo cozido' })).not.toBeInTheDocument();
      expect(within(itemRow(breakfast(), 'Tapioca (goma hidratada)')).getByRole('button', { name: '1 troca' })).toBeInTheDocument();
    });

    it('removes a swap with DELETE by the substitute id and shows the returned plan', async () => {
      const user = userEvent.setup();
      api.delete.mockResolvedValue({ data: planWithOption2(tapiocaItem({ substitutes: [] })) });
      await renderLoaded();
      const panel = await openTapiocaSwaps(user);

      await user.click(within(panel).getByRole('button', { name: 'Remover troca Pão francês' }));

      await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/nutritionist/substitutes/sub-pao'));
      expect(await within(editor()).findByText(/Sem trocas liberadas/)).toBeInTheDocument();
      expect(within(editor()).queryByText('Pão francês')).not.toBeInTheDocument();
      expect(within(itemRow(breakfast(), 'Tapioca (goma hidratada)')).getByRole('button', { name: '+ Troca' })).toHaveClass('nutri-pill--empty');
    });

    it('shows the userMessage and keeps the swap when removing fails', async () => {
      const user = userEvent.setup();
      api.delete.mockRejectedValue(apiError('Troca não encontrada.', 'resource.notFound'));
      await renderLoaded();
      const panel = await openTapiocaSwaps(user);

      await user.click(within(panel).getByRole('button', { name: 'Remover troca Pão francês' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Troca não encontrada.', 'error'));
      expect(within(editor()).getByText('Pão francês')).toBeInTheDocument();
    });

    it('changes "Equivaler por" with PATCH swapBasis on the option 2 item and shows the returned plan', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: planWithOption2(tapiocaItem({ swapBasis: 'kcal' })) });
      await renderLoaded();
      const panel = await openTapiocaSwaps(user);

      await user.click(within(panel).getByRole('tab', { name: 'Calorias' }));

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/nutritionist/items/item-tapioca', { swapBasis: 'kcal' }));
      await waitFor(() => expect(within(editor()).getByRole('tab', { name: 'Calorias' })).toHaveAttribute('aria-selected', 'true'));
      expect(within(editor()).getByRole('tab', { name: 'Proteína' })).toHaveAttribute('aria-selected', 'false');
    });

    it('shows the userMessage and keeps the previous basis when the PATCH fails', async () => {
      const user = userEvent.setup();
      api.patch.mockRejectedValue(apiError(CANNOT_EQUATE));
      await renderLoaded();
      const panel = await openTapiocaSwaps(user);

      await user.click(within(panel).getByRole('tab', { name: 'Calorias' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(CANNOT_EQUATE, 'error'));
      expect(api.patch).toHaveBeenCalledWith('/nutritionist/items/item-tapioca', { swapBasis: 'kcal' });
      expect(within(editor()).getByRole('tab', { name: 'Proteína' })).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('swap editor on an option 1 item (criterion 4)', () => {
    it('adds a swap to the single-option lunch item with POST on its id', async () => {
      const user = userEvent.setup();
      const returned = planWithOption2();
      returned.meals[1].options[0].items[0].substitutes = [buildSubstitute({ id: 'sub-ovo', foodId: 'food-ovo', name: 'Ovo cozido' })];
      api.post.mockResolvedValue({ data: returned });
      await renderLoaded();

      await user.click(within(itemRow(lunch(), 'Arroz integral cozido')).getByRole('button', { name: '+ Troca' }));
      await addSwapFromEditor(user, editor(), 'ovo', /Ovo cozido/);

      await waitFor(() => expect(api.post).toHaveBeenCalledWith('/nutritionist/items/item-2/substitutes', { foodId: 'food-ovo' }));
      expect(await within(itemRow(lunch(), 'Arroz integral cozido')).findByRole('button', { name: '1 troca' })).toHaveClass('nutri-pill');
    });
  });
});
