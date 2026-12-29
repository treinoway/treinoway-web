import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor, within } from '../../test/test-utils';
import PrescriptionGuidance from './PrescriptionGuidance';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { AUTOSAVE_DEBOUNCE_MS } from '../../hooks/usePlanAutosave';
import { PATIENT_ID, PLAN_ID, buildGuidance, buildOverview, buildPlan, buildSheet } from '../../test/nutritionFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const showToast = vi.fn();
const BASE = `/nutritionist/patients/${PATIENT_ID}`;
const DISCARD_URL = `/nutritionist/plans/${PLAN_ID}/discard`;
const CONFIRM_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';
const DRAFT_NOTES = 'Rascunho: comer devagar.';
const PUBLISHED_NOTES = 'Versão publicada das observações.';
const PUBLISHED_AT = '2026-10-20T12:00:00.000Z';

// Published plan whose draft has pending guidance edits.
const pendingPlan = () => buildPlan({
  status: 'published',
  publishedAt: PUBLISHED_AT,
  hasUnpublishedChanges: true,
  guidance: buildGuidance({ observations: DRAFT_NOTES, waterTargetMl: 3000 }),
});

// Plan the discard endpoint returns: back to the published version.
const restoredPlan = () => buildPlan({
  status: 'published',
  publishedAt: PUBLISHED_AT,
  hasUnpublishedChanges: false,
  guidance: buildGuidance({ observations: PUBLISHED_NOTES, waterTargetMl: 2500 }),
});

// Test helper: api error as the Axios interceptor shapes it.
const apiError = (userMessage, status = 422, messageCode = 'nutrition.plan.notPublished') =>
  Object.assign(new Error(userMessage), { userMessage, response: { status, data: { messageCode } } });

// Test helper: mocks the loaders, the guidance PATCH (echo) and the discard POST.
const mockApi = ({ plan = pendingPlan(), discarded = restoredPlan() } = {}) => {
  api.get.mockImplementation((url) => {
    if (url === `${BASE}/plan`) return Promise.resolve({ data: plan });
    if (url === `${BASE}/sheet`) return Promise.resolve({ data: buildSheet() });
    if (url === `${BASE}/overview`) return Promise.resolve({ data: buildOverview() });
    return Promise.resolve({ data: {} });
  });
  api.patch.mockImplementation((url, body) => Promise.resolve({ data: { ...plan, guidance: { ...plan.guidance, ...body } } }));
  api.post.mockImplementation((url) => {
    if (url === DISCARD_URL) return Promise.resolve({ data: discarded });
    return Promise.reject(new Error(`unexpected POST ${url}`));
  });
};

// Test helper: renders the guidance step and waits for it to load.
const renderLoaded = async () => {
  const view = renderWithRoute(<PrescriptionGuidance />, { route: `${BASE}/plan/guidance`, path: '/nutritionist/patients/:patientId/plan/guidance' });
  await screen.findByRole('heading', { name: 'Orientações do plano' });
  return view;
};

// Test helper: the notes field.
const notesField = () => screen.getByRole('textbox', { name: 'Observações do plano' });

// Test helper: opens the discard confirmation and returns the dialog.
const openDiscardDialog = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));
  return screen.findByRole('alertdialog', { name: CONFIRM_MESSAGE });
};

// Test helper: waits longer than the autosave debounce so a pending save would have been sent.
const waitPastDebounce = () => new Promise((resolve) => { setTimeout(resolve, AUTOSAVE_DEBOUNCE_MS + 500); });

describe('PrescriptionGuidance: discard unpublished changes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
    mockApi();
  });

  it('shows "Descartar alterações" next to the "Alterações não publicadas" Badge of a published plan with pending changes', async () => {
    const { container } = await renderLoaded();
    const badge = container.querySelector('.badge');
    const discard = screen.getByRole('button', { name: 'Descartar alterações' });

    expect(badge).toHaveTextContent('Alterações não publicadas');
    expect(discard).toHaveClass('btn');
    expect(badge.parentElement).toContainElement(discard);
  });

  it('asks for confirmation in a danger ConfirmDialog with Descartar / Cancelar', async () => {
    const user = userEvent.setup();
    await renderLoaded();

    const dialog = await openDiscardDialog(user);

    expect(within(dialog).getByText(CONFIRM_MESSAGE)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Descartar' })).toHaveClass('btn', 'btn--danger');
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('Cancelar closes the dialog without calling the API and keeps the draft', async () => {
    const user = userEvent.setup();
    await renderLoaded();
    const dialog = await openDiscardDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(api.post).not.toHaveBeenCalled();
    expect(notesField()).toHaveValue(DRAFT_NOTES);
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeInTheDocument();
  });

  it('Descartar POSTs the discard and resets the form to the restored plan, shows Publicado and the toast', async () => {
    const user = userEvent.setup();
    await renderLoaded();
    expect(notesField()).toHaveValue(DRAFT_NOTES);
    expect(screen.getByLabelText('Meta diária')).toHaveValue(3);
    const dialog = await openDiscardDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(notesField()).toHaveValue(PUBLISHED_NOTES));
    expect(screen.getByLabelText('Meta diária')).toHaveValue(2.5);
    expect(await screen.findByText('Publicado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publicar plano' })).not.toBeInTheDocument();
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descartar alterações' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Alterações descartadas\.?$/), 'success');
  });

  it('cancels a pending autosave: the typed text is never PATCHed, not before the discard, not on remount, not after the debounce', async () => {
    const user = userEvent.setup();
    await renderLoaded();

    await user.type(notesField(), ' Texto novo');
    const dialog = await openDiscardDialog(user);
    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(DISCARD_URL));
    await waitFor(() => expect(notesField()).toHaveValue(PUBLISHED_NOTES));
    await waitPastDebounce();

    expect(api.patch).not.toHaveBeenCalled();
    expect(notesField()).toHaveValue(PUBLISHED_NOTES);
    expect(screen.getByText('Publicado')).toBeInTheDocument();
  }, 15000);

  it('shows error.userMessage in a toast and keeps the draft when the discard fails', async () => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(apiError('O plano ainda não foi publicado.'));
    await renderLoaded();
    const dialog = await openDiscardDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('O plano ainda não foi publicado.', 'error'));
    expect(api.post).toHaveBeenCalledWith(DISCARD_URL);
    expect(notesField()).toHaveValue(DRAFT_NOTES);
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publicar plano' })).toBeInTheDocument();
    expect(screen.queryByText('Publicado')).not.toBeInTheDocument();
    expect(showToast).not.toHaveBeenCalledWith(expect.stringMatching(/descartadas/), 'success');
  });
});
