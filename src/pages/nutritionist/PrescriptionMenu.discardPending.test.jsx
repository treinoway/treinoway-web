import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PrescriptionMenu from './PrescriptionMenu';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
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
const REORDER_URL = `/nutritionist/plans/${PLAN_ID}/meals/order`;
const CONFIRM_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';
const PUBLISHED_AT = '2026-10-20T12:00:00.000Z';
const BREAKFAST = 'Café da manhã';
const LUNCH = 'Almoço';
const SNACK = 'Lanche da tarde';

// Published plan whose draft has a snack meal added after the last publish.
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

// Draft as the reorder returns it: lunch first, breakfast second, snack still there.
const reorderedPlan = () => {
  const plan = pendingPlan();
  plan.meals = plan.meals.map((meal) => {
    if (meal.name === BREAKFAST) return { ...meal, order: 2 };
    if (meal.name === LUNCH) return { ...meal, order: 1 };
    return meal;
  });
  return plan;
};

// Plan the discard endpoint returns: the published menu (breakfast, lunch; no snack).
const restoredPlan = () => buildPlan({ status: 'published', publishedAt: PUBLISHED_AT, hasUnpublishedChanges: false });

// Test helper: promise whose settlement the test controls, with a flag telling whether it already settled.
const deferred = () => {
  const handle = { settled: false };
  handle.promise = new Promise((resolve, reject) => {
    handle.resolve = (value) => { handle.settled = true; resolve(value); };
    handle.reject = (error) => { handle.settled = true; reject(error); };
  });
  return handle;
};

// Test helper: mocks the loaders, the discard POST (recording whether the pending mutation had settled) and a pending mutation.
const mockApi = (mutation) => {
  const plan = pendingPlan();
  const discardCalls = [];
  api.get.mockImplementation((url) => {
    if (url === `${BASE}/plan`) return Promise.resolve({ data: plan });
    if (url === `${BASE}/overview`) return Promise.resolve({ data: buildOverview() });
    if (url === '/foods') return Promise.resolve({ data: { items: [] } });
    if (url === '/food-groups') return Promise.resolve({ data: buildFoodGroups() });
    return Promise.resolve({ data: {} });
  });
  api.patch.mockImplementation(() => Promise.resolve({ data: plan }));
  api.put.mockImplementation(() => mutation.promise.then((value) => ({ data: value })));
  api.delete.mockImplementation(() => mutation.promise.then((value) => ({ data: value })));
  api.post.mockImplementation((url) => {
    if (url !== DISCARD_URL) return Promise.reject(new Error(`unexpected POST ${url}`));
    discardCalls.push({ mutationSettled: mutation.settled });
    return Promise.resolve({ data: restoredPlan() });
  });
  return discardCalls;
};

// Test helper: renders the menu step and waits for it to load.
const renderLoaded = async () => {
  const view = renderWithRoute(<PrescriptionMenu />, { route: `${BASE}/plan/menu`, path: '/nutritionist/patients/:patientId/plan/menu' });
  await screen.findByRole('heading', { name: 'Cardápio' });
  return view;
};

// Test helper: picks an action from a meal's three-dot menu.
const pickMealAction = async (user, mealName, action) => {
  await user.click(within(screen.getByRole('rowgroup', { name: mealName })).getByRole('button', { name: `Ações de ${mealName}` }));
  await user.click(screen.getByRole('button', { name: action }));
};

// Test helper: meal sections in rendered order.
const mealOrder = () => screen.getAllByRole('rowgroup')
  .map((group) => group.getAttribute('aria-label'))
  .filter((name) => [BREAKFAST, LUNCH, SNACK].includes(name));

// Test helper: opens the discard confirmation and confirms it, leaving it busy.
const confirmDiscard = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));
  const dialog = await screen.findByRole('alertdialog', { name: CONFIRM_MESSAGE });
  await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));
  return dialog;
};

// Test helper: gives pending promises a few real ticks to run.
const settleTicks = () => new Promise((resolve) => { setTimeout(resolve, 50); });

describe('PrescriptionMenu: discard waits for plan mutations still in flight', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
  });

  it('a meal reorder in flight: the discard POST waits for it, then the restored menu is shown', async () => {
    const user = userEvent.setup();
    const reorder = deferred();
    const discardCalls = mockApi(reorder);
    await renderLoaded();
    expect(mealOrder()).toEqual([BREAKFAST, LUNCH, SNACK]);

    await pickMealAction(user, BREAKFAST, 'Mover para baixo');
    expect(api.put).toHaveBeenCalledWith(REORDER_URL, { mealIds: ['meal-2', 'meal-1', 'meal-3'] });
    await confirmDiscard(user);
    await settleTicks();

    expect(api.post).not.toHaveBeenCalled();

    reorder.resolve(reorderedPlan());

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    expect(discardCalls).toEqual([{ mutationSettled: true }]);
    await waitFor(() => expect(screen.queryByRole('heading', { name: SNACK })).not.toBeInTheDocument());
    expect(mealOrder()).toEqual([BREAKFAST, LUNCH]);
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
  }, 15000);

  it('the reorder response never overwrites the restored menu', async () => {
    const user = userEvent.setup();
    const reorder = deferred();
    mockApi(reorder);
    await renderLoaded();

    await pickMealAction(user, BREAKFAST, 'Mover para baixo');
    await confirmDiscard(user);
    reorder.resolve(reorderedPlan());

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await settleTicks();

    expect(mealOrder()).toEqual([BREAKFAST, LUNCH]);
    expect(screen.queryByRole('heading', { name: SNACK })).not.toBeInTheDocument();
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
  }, 15000);

  it('an item removal in flight that fails: the discard POST waits for it to settle, then restores', async () => {
    const user = userEvent.setup();
    const removal = deferred();
    const discardCalls = mockApi(removal);
    await renderLoaded();

    await user.click(screen.getByRole('button', { name: 'Remover banana prata' }));
    expect(api.delete).toHaveBeenCalledTimes(1);
    await confirmDiscard(user);
    await settleTicks();

    expect(api.post).not.toHaveBeenCalled();

    removal.reject(Object.assign(new Error('x'), { userMessage: 'Item não encontrado.' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    expect(discardCalls).toEqual([{ mutationSettled: true }]);
    await waitFor(() => expect(screen.queryByRole('heading', { name: SNACK })).not.toBeInTheDocument());
    expect(mealOrder()).toEqual([BREAKFAST, LUNCH]);
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
  }, 15000);

  it('with no mutation in flight the discard POST goes out right away', async () => {
    const user = userEvent.setup();
    const idle = deferred();
    mockApi(idle);
    await renderLoaded();

    await confirmDiscard(user);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(screen.queryByRole('heading', { name: SNACK })).not.toBeInTheDocument());
  }, 15000);
});
