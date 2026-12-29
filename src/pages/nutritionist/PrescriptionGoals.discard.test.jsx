import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PrescriptionGoals from './PrescriptionGoals';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { AUTOSAVE_DEBOUNCE_MS } from '../../hooks/usePlanAutosave';
import { PATIENT_ID, PLAN_ID, buildGoals, buildOverview, buildPlan, buildSheet } from '../../test/nutritionFixtures';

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

// Published plan whose draft has a pending kcal target edit.
const pendingPlan = () => buildPlan({
  status: 'published',
  publishedAt: PUBLISHED_AT,
  hasUnpublishedChanges: true,
  goals: buildGoals({ kcalTarget: 1600 }),
});

// Plan the discard endpoint returns: published goals restored.
const restoredPlan = () => buildPlan({
  status: 'published',
  publishedAt: PUBLISHED_AT,
  hasUnpublishedChanges: false,
  goals: buildGoals({ kcalTarget: 1500 }),
});

// Test helper: api error as the Axios interceptor shapes it.
const apiError = (userMessage, status = 422, messageCode = 'nutrition.plan.notPublished') =>
  Object.assign(new Error(userMessage), { userMessage, response: { status, data: { messageCode } } });

// Test helper: mocks the loaders, the goals PATCH (echo) and the discard POST.
const mockApi = ({ plan = pendingPlan(), discarded = restoredPlan() } = {}) => {
  api.get.mockImplementation((url) => {
    if (url === `${BASE}/plan`) return Promise.resolve({ data: plan });
    if (url === `${BASE}/sheet`) return Promise.resolve({ data: buildSheet() });
    if (url === `${BASE}/overview`) return Promise.resolve({ data: buildOverview() });
    return Promise.resolve({ data: {} });
  });
  api.patch.mockImplementation((url, body) => Promise.resolve({ data: { ...plan, goals: { ...plan.goals, ...body } } }));
  api.post.mockImplementation((url) => {
    if (url === DISCARD_URL) return Promise.resolve({ data: discarded });
    return Promise.reject(new Error(`unexpected POST ${url}`));
  });
};

// Test helper: renders the goals step and waits for it to load.
const renderLoaded = async () => {
  const view = renderWithRoute(<PrescriptionGoals />, { route: `${BASE}/plan/goals`, path: '/nutritionist/patients/:patientId/plan/goals' });
  await screen.findByRole('heading', { name: 'Metas e gasto energético' });
  return view;
};

// Test helper: the kcal target field.
const kcalInput = () => screen.getByRole('spinbutton', { name: 'Meta calórica' });

// Test helper: opens the discard confirmation and returns the dialog.
const openDiscardDialog = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));
  return screen.findByRole('alertdialog', { name: CONFIRM_MESSAGE });
};

// Test helper: waits longer than the autosave debounce so a pending save would have been sent.
const waitPastDebounce = () => new Promise((resolve) => { setTimeout(resolve, AUTOSAVE_DEBOUNCE_MS + 500); });

describe('PrescriptionGoals: discard unpublished changes', () => {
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
    expect(kcalInput()).toHaveValue(1600);
  });

  it('cancels the pending goals autosave, POSTs the discard and resets the goals to the restored plan', async () => {
    const user = userEvent.setup();
    await renderLoaded();

    await user.clear(kcalInput());
    await user.type(kcalInput(), '1700');
    const dialog = await openDiscardDialog(user);
    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(kcalInput()).toHaveValue(1500));
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descartar alterações' })).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
    await waitPastDebounce();

    expect(api.patch).not.toHaveBeenCalled();
    expect(kcalInput()).toHaveValue(1500);
  }, 15000);

  it('shows error.userMessage and keeps the draft goals when the discard fails', async () => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(apiError('Não foi possível descartar.', 500, 'server.internal'));
    await renderLoaded();
    const dialog = await openDiscardDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível descartar.', 'error'));
    expect(kcalInput()).toHaveValue(1600);
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeInTheDocument();
  });
});
