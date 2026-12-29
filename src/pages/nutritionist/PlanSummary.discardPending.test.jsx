import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PlanSummary from './PlanSummary';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { NUTRITIONIST_ONLY, authAs } from '../../test/financeFixtures';
import { PATIENT_ID, PLAN_ID, buildFoodGroups, buildGuidance, buildOverview, buildPlan, buildSubstitute } from '../../test/nutritionFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const showToast = vi.fn();
const ROUTE = `/nutritionist/patients/${PATIENT_ID}/plan`;
const DISCARD_URL = `/nutritionist/plans/${PLAN_ID}/discard`;
const SUBSTITUTE_URL = '/nutritionist/substitutes/sub-1';
const CONFIRM_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';
const PUBLISHED_AT = '2026-10-20T12:00:00.000Z';
const DRAFT_MESSAGE = 'Recado ainda em rascunho';
const PUBLISHED_MESSAGE = 'Recado da versão publicada';
const SUBSTITUTE = 'Patinho grelhado';

// Plan with the lunch rice allowing one substitute, with the given status fields and patient message.
const planWith = ({ hasUnpublishedChanges, patientMessage, substitutes = [buildSubstitute()] }) => {
  const plan = buildPlan({
    status: 'published',
    publishedAt: PUBLISHED_AT,
    hasUnpublishedChanges,
    guidance: buildGuidance({ patientMessage }),
  });
  plan.meals[1].options[0].items[0].substitutes = substitutes;
  return plan;
};

// Published plan whose draft has a pending message edit.
const pendingPlan = () => planWith({ hasUnpublishedChanges: true, patientMessage: DRAFT_MESSAGE });

// Draft as the substitute removal returns it: no substitute, still pending.
const withoutSubstitute = () => planWith({ hasUnpublishedChanges: true, patientMessage: DRAFT_MESSAGE, substitutes: [] });

// Plan the discard endpoint returns: the published version (message restored, substitute back).
const restoredPlan = () => planWith({ hasUnpublishedChanges: false, patientMessage: PUBLISHED_MESSAGE });

// Test helper: promise whose settlement the test controls, with a flag telling whether it already settled.
const deferred = () => {
  const handle = { settled: false };
  handle.promise = new Promise((resolve, reject) => {
    handle.resolve = (value) => { handle.settled = true; resolve(value); };
    handle.reject = (error) => { handle.settled = true; reject(error); };
  });
  return handle;
};

// Test helper: mocks the loaders, a pending substitute DELETE and the discard POST (recording whether the mutation had settled).
const mockApi = (mutation) => {
  const plan = pendingPlan();
  const discardCalls = [];
  api.get.mockImplementation((url) => {
    if (url === ROUTE) return Promise.resolve({ data: plan });
    if (url === `/nutritionist/patients/${PATIENT_ID}/overview`) return Promise.resolve({ data: buildOverview() });
    if (url === '/foods') return Promise.resolve({ data: { items: [] } });
    if (url === '/food-groups') return Promise.resolve({ data: buildFoodGroups() });
    return Promise.resolve({ data: {} });
  });
  api.patch.mockImplementation(() => Promise.resolve({ data: plan }));
  api.delete.mockImplementation(() => mutation.promise.then((value) => ({ data: value })));
  api.post.mockImplementation((url) => {
    if (url !== DISCARD_URL) return Promise.reject(new Error(`unexpected POST ${url}`));
    discardCalls.push({ mutationSettled: mutation.settled });
    return Promise.resolve({ data: restoredPlan() });
  });
  return discardCalls;
};

// Test helper: renders the summary and waits for the hero.
const renderLoaded = async () => {
  const view = renderWithRoute(<PlanSummary />, { route: ROUTE, path: '/nutritionist/patients/:patientId/plan' });
  await screen.findByRole('heading', { name: 'Luiza Andrade' });
  return view;
};

// Test helper: expands lunch, opens the rice swaps and removes the substitute (the DELETE stays in flight).
const removeSubstitute = async (user) => {
  await user.click(screen.getByRole('button', { name: /Almoço/ }));
  await user.click(screen.getByRole('button', { name: '1 troca' }));
  const panel = screen.getByRole('region', { name: 'Trocas liberadas' });
  await user.click(within(panel).getByRole('button', { name: `Remover troca ${SUBSTITUTE}` }));
};

// Test helper: opens the discard confirmation and confirms it, leaving it busy.
const confirmDiscard = async (user) => {
  await user.click(within(screen.getByRole('region', { name: 'Paciente' })).getByRole('button', { name: 'Descartar alterações' }));
  const dialog = await screen.findByRole('alertdialog', { name: CONFIRM_MESSAGE });
  await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));
  return dialog;
};

// Test helper: the patient message field.
const messageField = () => screen.getByRole('textbox', { name: 'Recado pra paciente' });

// Test helper: gives pending promises a few real ticks to run.
const settleTicks = () => new Promise((resolve) => { setTimeout(resolve, 50); });

describe('PlanSummary: discard waits for plan mutations still in flight', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue(authAs(NUTRITIONIST_ONLY));
  });

  it('a substitute removal in flight: the discard POST waits for it, then the published plan is shown', async () => {
    const user = userEvent.setup();
    const removal = deferred();
    const discardCalls = mockApi(removal);
    await renderLoaded();

    await removeSubstitute(user);
    expect(api.delete).toHaveBeenCalledWith(SUBSTITUTE_URL);
    const dialog = await confirmDiscard(user);
    await settleTicks();

    expect(api.post).not.toHaveBeenCalled();
    expect(dialog).toBeInTheDocument();

    removal.resolve(withoutSubstitute());

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    expect(discardCalls).toEqual([{ mutationSettled: true }]);
    await waitFor(() => expect(messageField()).toHaveValue(PUBLISHED_MESSAGE));
    expect(await screen.findByRole('status', { name: 'Plano publicado' })).toBeInTheDocument();
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
  }, 15000);

  it('the removal response never overwrites the restored plan', async () => {
    const user = userEvent.setup();
    const removal = deferred();
    mockApi(removal);
    await renderLoaded();

    await removeSubstitute(user);
    await confirmDiscard(user);
    removal.resolve(withoutSubstitute());

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await settleTicks();

    expect(messageField()).toHaveValue(PUBLISHED_MESSAGE);
    expect(screen.getByRole('status', { name: 'Plano publicado' })).toBeInTheDocument();
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Almoço/ }));
    expect(screen.getByRole('button', { name: '1 troca' })).toBeInTheDocument();
  }, 15000);

  it('a substitute removal in flight that fails: the discard POST waits for it to settle, then restores', async () => {
    const user = userEvent.setup();
    const removal = deferred();
    const discardCalls = mockApi(removal);
    await renderLoaded();

    await removeSubstitute(user);
    await confirmDiscard(user);
    await settleTicks();

    expect(api.post).not.toHaveBeenCalled();

    removal.reject(Object.assign(new Error('x'), { userMessage: 'Troca não encontrada.' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    expect(discardCalls).toEqual([{ mutationSettled: true }]);
    expect(showToast).toHaveBeenCalledWith('Troca não encontrada.', 'error');
    await waitFor(() => expect(messageField()).toHaveValue(PUBLISHED_MESSAGE));
    expect(screen.getByRole('status', { name: 'Plano publicado' })).toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
  }, 15000);

  it('cancelling the confirmation while a removal is in flight never POSTs the discard', async () => {
    const user = userEvent.setup();
    const removal = deferred();
    mockApi(removal);
    await renderLoaded();

    await removeSubstitute(user);
    await user.click(within(screen.getByRole('region', { name: 'Paciente' })).getByRole('button', { name: 'Descartar alterações' }));
    const dialog = await screen.findByRole('alertdialog', { name: CONFIRM_MESSAGE });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    removal.resolve(withoutSubstitute());

    expect(await screen.findByText(/Sem trocas liberadas/)).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    expect(messageField()).toHaveValue(DRAFT_MESSAGE);
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
  }, 15000);

  it('with no mutation in flight the discard POST goes out right away', async () => {
    const user = userEvent.setup();
    const idle = deferred();
    mockApi(idle);
    await renderLoaded();

    await confirmDiscard(user);

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    expect(api.delete).not.toHaveBeenCalled();
    await waitFor(() => expect(messageField()).toHaveValue(PUBLISHED_MESSAGE));
  }, 15000);
});
