import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PlanSummary from './PlanSummary';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { AUTOSAVE_DEBOUNCE_MS } from '../../hooks/usePlanAutosave';
import { NUTRITIONIST_ONLY, authAs } from '../../test/financeFixtures';
import { PATIENT_ID, PLAN_ID, buildFoodGroups, buildGuidance, buildOverview, buildPlan } from '../../test/nutritionFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const showToast = vi.fn();
const ROUTE = `/nutritionist/patients/${PATIENT_ID}/plan`;
const DISCARD_URL = `/nutritionist/plans/${PLAN_ID}/discard`;
const CONFIRM_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';
const PUBLISHED_AT = '2026-10-20T12:00:00.000Z';
const DRAFT_MESSAGE = 'Recado ainda em rascunho';
const PUBLISHED_MESSAGE = 'Recado da versão publicada';

// Published plan whose draft has a pending message edit.
const pendingPlan = () => buildPlan({
  status: 'published',
  publishedAt: PUBLISHED_AT,
  hasUnpublishedChanges: true,
  guidance: buildGuidance({ patientMessage: DRAFT_MESSAGE }),
});

// Plan the discard endpoint returns: back to the published version.
const restoredPlan = () => buildPlan({
  status: 'published',
  publishedAt: PUBLISHED_AT,
  hasUnpublishedChanges: false,
  guidance: buildGuidance({ patientMessage: PUBLISHED_MESSAGE }),
});

// Test helper: mocks the loaders, the guidance PATCH (echo) and the discard POST.
const mockApi = ({ plan = pendingPlan(), discarded = restoredPlan() } = {}) => {
  api.get.mockImplementation((url) => {
    if (url === `${ROUTE}`) return Promise.resolve({ data: plan });
    if (url === `/nutritionist/patients/${PATIENT_ID}/overview`) return Promise.resolve({ data: buildOverview() });
    if (url === '/foods') return Promise.resolve({ data: { items: [] } });
    if (url === '/food-groups') return Promise.resolve({ data: buildFoodGroups() });
    return Promise.resolve({ data: {} });
  });
  api.patch.mockImplementation((url, body) => Promise.resolve({ data: { ...plan, guidance: { ...plan.guidance, ...body } } }));
  api.post.mockImplementation((url) => {
    if (url === DISCARD_URL) return Promise.resolve({ data: discarded });
    return Promise.reject(new Error(`unexpected POST ${url}`));
  });
};

// Test helper: renders the summary and waits for the hero.
const renderLoaded = async () => {
  const view = renderWithRoute(<PlanSummary />, { route: ROUTE, path: '/nutritionist/patients/:patientId/plan' });
  await screen.findByRole('heading', { name: 'Luiza Andrade' });
  return view;
};

// Test helper: the patient message field.
const messageField = () => screen.getByRole('textbox', { name: 'Recado pra paciente' });

// Test helper: opens the discard confirmation and returns the dialog.
const openDiscardDialog = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));
  return screen.findByRole('alertdialog', { name: CONFIRM_MESSAGE });
};

// Test helper: waits longer than the autosave debounce so a pending save would have been sent.
const waitPastDebounce = () => new Promise((resolve) => { setTimeout(resolve, AUTOSAVE_DEBOUNCE_MS + 500); });

describe('PlanSummary: discard unpublished changes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue(authAs(NUTRITIONIST_ONLY));
    mockApi();
  });

  it('shows "Descartar alterações" (.btn) in the hero next to "Salvar rascunho"', async () => {
    await renderLoaded();
    const hero = screen.getByRole('region', { name: 'Paciente' });
    const discard = within(hero).getByRole('button', { name: 'Descartar alterações' });

    expect(discard).toHaveClass('btn');
    expect(discard.parentElement).toBe(within(hero).getByRole('button', { name: 'Salvar rascunho' }).parentElement);
    expect(within(hero).getByText('Alterações não publicadas')).toBeInTheDocument();
  });

  it('opens a danger ConfirmDialog; Cancelar closes it without calling the API', async () => {
    const user = userEvent.setup();
    await renderLoaded();

    const dialog = await openDiscardDialog(user);
    expect(within(dialog).getByText(CONFIRM_MESSAGE)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Descartar' })).toHaveClass('btn', 'btn--danger');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(api.post).not.toHaveBeenCalled();
    expect(messageField()).toHaveValue(DRAFT_MESSAGE);
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
  });

  it('Descartar POSTs the discard, resets the message, shows Publicado and the toast', async () => {
    const user = userEvent.setup();
    await renderLoaded();
    const dialog = await openDiscardDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(messageField()).toHaveValue(PUBLISHED_MESSAGE));
    expect(await screen.findByRole('status', { name: 'Plano publicado' })).toHaveTextContent('Publicado');
    expect(screen.queryByRole('button', { name: 'Publicar plano' })).not.toBeInTheDocument();
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descartar alterações' })).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
  });

  it('cancels the pending message autosave: the typed text is never PATCHed', async () => {
    const user = userEvent.setup();
    await renderLoaded();

    await user.type(messageField(), ' com mais texto');
    const dialog = await openDiscardDialog(user);
    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(messageField()).toHaveValue(PUBLISHED_MESSAGE));
    await waitPastDebounce();

    expect(api.patch).not.toHaveBeenCalled();
    expect(messageField()).toHaveValue(PUBLISHED_MESSAGE);
    expect(screen.getByRole('status', { name: 'Plano publicado' })).toBeInTheDocument();
  }, 15000);

  it('shows error.userMessage and keeps the draft when the discard fails', async () => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(Object.assign(new Error('x'), {
      userMessage: 'O plano ainda não foi publicado.',
      response: { status: 422, data: { messageCode: 'nutrition.plan.notPublished' } },
    }));
    await renderLoaded();
    const dialog = await openDiscardDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('O plano ainda não foi publicado.', 'error'));
    expect(messageField()).toHaveValue(DRAFT_MESSAGE);
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Plano publicado' })).not.toBeInTheDocument();
  });
});
