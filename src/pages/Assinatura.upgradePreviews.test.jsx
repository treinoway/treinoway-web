import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import { makeApiError, makeCatalog, makePlan, makePlanPayment, pinBillingClock } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../platform', () => ({ isNative: vi.fn(() => false) }));

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const PLAN_URL = '/trainer/platform-plan';
const CATALOG_URL = '/trainer/platform-plan/catalog';
const PAYMENTS_URL = '/trainer/platform-plan/payments';
const PREVIEW_URL = '/trainer/platform-plan/change/preview';

const NOTE = '.plan-card__action-note';
const PRO_NOTE = 'Você paga R$ 59,92 hoje pela diferença dos dias que faltam neste período.';
const DIAMOND_NOTE = 'Você paga R$ 129,50 hoje pela diferença dos dias que faltam neste período.';
const NEWER_PRO_NOTE = 'Você paga R$ 58,00 hoje pela diferença dos dias que faltam neste período.';

let amounts;
let showToast;

// Answers one change preview from `amounts`; a tier without an amount fails.
const answerPreview = async (tier) => {
  if (!(tier in amounts)) throw makeApiError({ status: 500, userMessage: 'Erro interno.' });
  return { data: { tier, kind: 'UPGRADE', amount: amounts[tier], effectiveAt: '2026-12-04' } };
};

// Answers the GETs of the page for a monthly STARTER subscriber.
const routeApi = () => {
  const answers = {
    [PLAN_URL]: makePlan({ tier: 'STARTER', priceAmount: 19.9 }),
    [CATALOG_URL]: makeCatalog(),
    [PAYMENTS_URL]: { payments: [makePlanPayment()] },
  };
  api.get.mockImplementation(async (url, config) => {
    if (url === PREVIEW_URL) return answerPreview(config.params.tier);
    return { data: answers[url] ?? {} };
  });
};

// Tiers previewed so far, in alphabetical order.
const previewedTiers = () => api.get.mock.calls
  .filter(([url]) => url === PREVIEW_URL)
  .map(([, config]) => config.params.tier)
  .sort();

// Renders the subscription page.
const renderPage = () => renderWithRouter(<Assinatura />, { route: '/assinatura' });

// Plan card of one tier, found by its name (waits for the catalog).
const findCard = async (name) => within(await screen.findByRole('article', { name }));

describe('Assinatura: price of the upgrade on the plan cards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com' },
      isAuthenticated: true,
      hasRole: (role) => role === 'TRAINER',
      refreshUser: vi.fn().mockResolvedValue(null),
    });
    vi.mocked(isNative).mockReturnValue(false);
    amounts = { PRO: 59.92, DIAMOND: 129.5 };
    routeApi();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows on each higher plan what is paid today, without a click, with one preview per plan', async () => {
    renderPage();

    expect(await (await findCard('Pro')).findByText(PRO_NOTE)).toBeInTheDocument();
    expect(await (await findCard('Diamond')).findByText(DIAMOND_NOTE)).toBeInTheDocument();
    expect(previewedTiers()).toEqual(['DIAMOND', 'PRO']);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('keeps the cards and their buttons working, with no note, alert or toast, when the previews fail', async () => {
    const user = userEvent.setup();
    amounts = {};
    const { container } = renderPage();
    const pro = await findCard('Pro');

    await waitFor(() => expect(previewedTiers()).toEqual(['DIAMOND', 'PRO']));
    await waitFor(() => expect(container.querySelector(NOTE)).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);

    await user.click(pro.getByRole('button', { name: 'Mudar para Pro' }));

    const dialog = within(screen.getByRole('alertdialog'));
    await waitFor(() => expect(dialog.getByRole('button', { name: 'Mudar de plano' })).toBeEnabled());
    expect(showToast).not.toHaveBeenCalled();
  });

  it('hides the amounts on the other cycle without reading them again', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();
    await (await findCard('Pro')).findByText(PRO_NOTE);

    await user.click(screen.getByRole('tab', { name: 'Anual' }));

    expect(container.querySelector(NOTE)).not.toBeInTheDocument();
    expect(previewedTiers()).toEqual(['DIAMOND', 'PRO']);
  });

  it('updates the card with the newer amount the dialog reads', async () => {
    const user = userEvent.setup();
    renderPage();
    const pro = await findCard('Pro');
    await pro.findByText(PRO_NOTE);
    amounts.PRO = 58;

    await user.click(pro.getByRole('button', { name: 'Mudar para Pro' }));

    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveAccessibleName(/Você paga agora R\$\s58,00/));
    expect(await pro.findByText(NEWER_PRO_NOTE)).toBeInTheDocument();
    expect(pro.queryByText(PRO_NOTE)).not.toBeInTheDocument();
    expect(previewedTiers()).toEqual(['DIAMOND', 'PRO', 'PRO']);
  });

  it('reads no preview in the native build (regression guard)', async () => {
    vi.mocked(isNative).mockReturnValue(true);
    renderPage();

    await screen.findByRole('region', { name: 'Cobranças' });

    expect(previewedTiers()).toEqual([]);
  });
});
