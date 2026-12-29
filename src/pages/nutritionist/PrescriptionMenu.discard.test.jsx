import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PrescriptionMenu from './PrescriptionMenu';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { AUTOSAVE_DEBOUNCE_MS } from '../../hooks/usePlanAutosave';
import {
  PATIENT_ID,
  PLAN_ID,
  buildFoodGroups,
  buildItem,
  buildMeal,
  buildOption,
  buildOverview,
  buildPlan,
  nutrients,
} from '../../test/nutritionFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const showToast = vi.fn();
const BASE = `/nutritionist/patients/${PATIENT_ID}`;
const DISCARD_URL = `/nutritionist/plans/${PLAN_ID}/discard`;
const CONFIRM_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';
const PUBLISHED_AT = '2026-10-20T12:00:00.000Z';
const SNACK = 'Lanche da tarde';

// Published plan whose draft has a meal added after the last publish.
const pendingPlan = () => {
  const plan = buildPlan({ status: 'published', publishedAt: PUBLISHED_AT, hasUnpublishedChanges: true });
  plan.meals.push(buildMeal({
    id: 'meal-3',
    name: SNACK,
    time: '16:00',
    order: 3,
    options: [buildOption({
      id: 'opt-3',
      items: [buildItem({ id: 'item-3', foodId: 'food-banana', name: 'Banana prata', quantity: 80, nutrients: nutrients(80, 1, 20, 0, 2) })],
      totals: nutrients(80, 1, 20, 0, 2),
    })],
  }));
  return plan;
};

// Plan the discard endpoint returns: the published menu (two meals, cuscuz back to 100 g).
const restoredPlan = () => buildPlan({ status: 'published', publishedAt: PUBLISHED_AT, hasUnpublishedChanges: false });

// Test helper: mocks the loaders, the item PATCH and the discard POST.
const mockApi = ({ plan = pendingPlan(), discarded = restoredPlan() } = {}) => {
  api.get.mockImplementation((url) => {
    if (url === `${BASE}/plan`) return Promise.resolve({ data: plan });
    if (url === `${BASE}/overview`) return Promise.resolve({ data: buildOverview() });
    if (url === '/foods') return Promise.resolve({ data: { items: [] } });
    if (url === '/food-groups') return Promise.resolve({ data: buildFoodGroups() });
    return Promise.resolve({ data: {} });
  });
  api.patch.mockImplementation(() => Promise.resolve({ data: plan }));
  api.post.mockImplementation((url) => {
    if (url === DISCARD_URL) return Promise.resolve({ data: discarded });
    return Promise.reject(new Error(`unexpected POST ${url}`));
  });
};

// Test helper: renders the menu step and waits for it to load.
const renderLoaded = async () => {
  const view = renderWithRoute(<PrescriptionMenu />, { route: `${BASE}/plan/menu`, path: '/nutritionist/patients/:patientId/plan/menu' });
  await screen.findByRole('heading', { name: 'Cardápio' });
  return view;
};

// Test helper: the cuscuz quantity field.
const cuscuzQuantity = () => screen.getByLabelText(/Quantidade de cuscuz de milho cozido/i);

// Test helper: opens the discard confirmation and returns the dialog.
const openDiscardDialog = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));
  return screen.findByRole('alertdialog', { name: CONFIRM_MESSAGE });
};

// Test helper: waits longer than the autosave debounce so a pending save would have been sent.
const waitPastDebounce = () => new Promise((resolve) => { setTimeout(resolve, AUTOSAVE_DEBOUNCE_MS + 500); });

describe('PrescriptionMenu: discard unpublished changes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockApi();
  });

  it('shows "Descartar alterações" next to the "Alterações não publicadas" Badge', async () => {
    const { container } = await renderLoaded();
    const badge = container.querySelector('.badge');
    const discard = screen.getByRole('button', { name: 'Descartar alterações' });

    expect(badge).toHaveTextContent('Alterações não publicadas');
    expect(discard).toHaveClass('btn');
    expect(badge.parentElement).toContainElement(discard);
  });

  it('Cancelar closes the danger dialog without calling the API', async () => {
    const user = userEvent.setup();
    await renderLoaded();
    const dialog = await openDiscardDialog(user);
    expect(within(dialog).getByRole('button', { name: 'Descartar' })).toHaveClass('btn--danger');

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(api.post).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: SNACK })).toBeInTheDocument();
  });

  it('drops the pending quantity, POSTs the discard and shows the restored menu', async () => {
    const user = userEvent.setup();
    await renderLoaded();
    expect(screen.getByRole('heading', { name: SNACK })).toBeInTheDocument();

    await user.clear(cuscuzQuantity());
    await user.type(cuscuzQuantity(), '200');
    const dialog = await openDiscardDialog(user);
    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(screen.queryByRole('heading', { name: SNACK })).not.toBeInTheDocument());
    expect(cuscuzQuantity()).toHaveValue(100);
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
    await waitPastDebounce();

    expect(api.patch).not.toHaveBeenCalled();
    expect(cuscuzQuantity()).toHaveValue(100);
  }, 15000);

  it('shows error.userMessage and keeps the draft menu when the discard fails', async () => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'Plano não encontrado.' }));
    await renderLoaded();
    const dialog = await openDiscardDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Plano não encontrado.', 'error'));
    expect(screen.getByRole('heading', { name: SNACK })).toBeInTheDocument();
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
  });
});
