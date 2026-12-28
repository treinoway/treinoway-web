import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen, waitFor } from '../../test/test-utils';
import PrescriptionGuidance from './PrescriptionGuidance';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { PATIENT_ID, PLAN_ID, buildGuidance, buildOverview, buildPlan, buildSheet } from '../../test/nutritionFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const showToast = vi.fn();
const BASE = `/nutritionist/patients/${PATIENT_ID}`;
const PUBLISH_URL = `/nutritionist/plans/${PLAN_ID}/publish`;
const PUBLISHED_AT = '2026-10-20T12:00:00.000Z';

// Published plan whose draft has pending guidance edits.
const pendingPlan = () => buildPlan({
  status: 'published',
  publishedAt: PUBLISHED_AT,
  hasUnpublishedChanges: true,
  guidance: buildGuidance({ observations: 'Rascunho: comer devagar.' }),
});

// Test helper: promise whose settlement the test controls.
const deferred = () => {
  const handle = {};
  handle.promise = new Promise((resolve, reject) => { handle.resolve = resolve; handle.reject = reject; });
  return handle;
};

// Test helper: mocks the loaders and a publish POST that stays pending until the test settles it.
const mockApi = (publish) => {
  api.get.mockImplementation((url) => {
    if (url === `${BASE}/plan`) return Promise.resolve({ data: pendingPlan() });
    if (url === `${BASE}/sheet`) return Promise.resolve({ data: buildSheet() });
    if (url === `${BASE}/overview`) return Promise.resolve({ data: buildOverview() });
    return Promise.resolve({ data: {} });
  });
  api.post.mockImplementation((url) => {
    if (url === PUBLISH_URL) return publish.promise.then((value) => ({ data: value }));
    return Promise.reject(new Error(`unexpected POST ${url}`));
  });
};

// Test helper: renders the guidance step and waits for it to load.
const renderLoaded = async () => {
  renderWithRoute(<PrescriptionGuidance />, { route: `${BASE}/plan/guidance`, path: '/nutritionist/patients/:patientId/plan/guidance' });
  await screen.findByRole('heading', { name: 'Orientações do plano' });
};

// Test helper: the discard action next to the pending-changes Badge.
const discardButton = () => screen.getByRole('button', { name: 'Descartar alterações' });

describe('PrescriptionGuidance: "Descartar alterações" while publishing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
  });

  it('is enabled before publishing', async () => {
    mockApi(deferred());
    await renderLoaded();
    expect(discardButton()).toBeEnabled();
  }, 15000);

  it('is disabled while the publish is pending and enabled again when it fails', async () => {
    const user = userEvent.setup();
    const publish = deferred();
    mockApi(publish);
    await renderLoaded();

    await user.click(screen.getByRole('button', { name: 'Publicar plano' }));
    await screen.findByRole('button', { name: 'Publicando…' });

    expect(discardButton()).toBeDisabled();
    await user.click(discardButton());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    publish.reject(Object.assign(new Error('x'), { userMessage: 'Não foi possível publicar.' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível publicar.', 'error'));
    await waitFor(() => expect(discardButton()).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Publicar plano' })).toBeEnabled();
  }, 15000);

  it('is disabled while the publish is pending and gone once it succeeds', async () => {
    const user = userEvent.setup();
    const publish = deferred();
    mockApi(publish);
    await renderLoaded();

    await user.click(screen.getByRole('button', { name: 'Publicar plano' }));
    await screen.findByRole('button', { name: 'Publicando…' });
    expect(discardButton()).toBeDisabled();

    publish.resolve(buildPlan({ status: 'published', publishedAt: PUBLISHED_AT, version: 2, hasUnpublishedChanges: false }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Descartar alterações' })).not.toBeInTheDocument());
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
  }, 15000);
});
