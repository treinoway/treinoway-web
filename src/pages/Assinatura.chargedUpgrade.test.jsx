import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { makeCatalog, makePlan, makePlanPayment, pinBillingClock } from '../test/platformPlanFixtures';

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
const CHARGED_TEXT = 'Plano alterado para Pro. Cobramos R$ 59,82 no seu cartão, a diferença dos dias que faltam neste período.';
const scrollIntoViewBefore = Element.prototype.scrollIntoView;

let plan;
let showToast;

// Answers the API for a STARTER subscriber; the preview says R$ 59,92 and the change charges R$ 59,82 and moves the plan to PRO.
const routeApi = () => {
  api.get.mockImplementation(async (url, config) => {
    const answers = {
      [PLAN_URL]: plan,
      [CATALOG_URL]: makeCatalog(),
      [PAYMENTS_URL]: { payments: [makePlanPayment()] },
      [PREVIEW_URL]: { tier: config?.params?.tier, kind: 'UPGRADE', amount: 59.92, effectiveAt: '2026-12-04' },
    };
    return { data: answers[url] ?? {} };
  });
  api.post.mockImplementation(async () => {
    plan = makePlan({ tier: 'PRO' });
    return { data: { tier: 'PRO', pendingTier: null, checkoutUrl: null, amount: 59.82 } };
  });
};

// Upgrades to PRO through the card and the dialog, whose question shows the preview amount, and waits for the refreshed plan.
const upgradeToPro = async (user) => {
  renderWithRouter(<Assinatura />, { route: '/assinatura' });
  const card = await screen.findByRole('article', { name: 'Pro' });
  await user.click(within(card).getByRole('button', { name: 'Mudar para Pro' }));
  const dialog = screen.getByRole('alertdialog');
  await waitFor(() => expect(dialog).toHaveAccessibleName(/Você paga agora R\$\s59,92/));
  await user.click(within(dialog).getByRole('button', { name: 'Mudar de plano' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole('article', { name: 'Pro' })).toHaveClass('plan-card--current'));
};

// Button that closes the charge banner.
const queryDismiss = () => screen.queryByRole('button', { name: 'Fechar aviso' });

describe('Assinatura: banner of a charged upgrade', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
    Element.prototype.scrollIntoView = vi.fn();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com' },
      isAuthenticated: true,
      hasRole: (role) => role === 'TRAINER',
      refreshUser: vi.fn().mockResolvedValue(null),
    });
    plan = makePlan({ tier: 'STARTER', priceAmount: 19.9 });
    routeApi();
  });

  afterEach(() => {
    vi.useRealTimers();
    Element.prototype.scrollIntoView = scrollIntoViewBefore;
  });

  it('shows the amount really charged right under the page header, focused, after the plan is refreshed', async () => {
    const user = userEvent.setup();
    await upgradeToPro(user);

    const dismiss = await screen.findByRole('button', { name: 'Fechar aviso' });
    const underHeader = screen.getByRole('heading', { level: 1 }).closest('header').nextElementSibling;
    expect(underHeader).toContainElement(dismiss);
    expect(underHeader).toHaveTextContent(CHARGED_TEXT);
    const banner = dismiss.closest('.ds-banner');
    expect(banner).toHaveClass('ds-banner--success');
    expect(document.activeElement).toHaveAttribute('tabindex', '-1');
    expect(document.activeElement).toContainElement(banner);
    expect(showToast).not.toHaveBeenCalled();
  });

  it('removes the banner from "Fechar aviso"', async () => {
    const user = userEvent.setup();
    await upgradeToPro(user);

    await user.click(await screen.findByRole('button', { name: 'Fechar aviso' }));

    expect(queryDismiss()).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('Cobramos');
  });

  it('removes the banner when another change is asked, and does not bring it back when that one is given up', async () => {
    const user = userEvent.setup();
    await upgradeToPro(user);
    await screen.findByRole('button', { name: 'Fechar aviso' });

    await user.click(screen.getByRole('button', { name: 'Mudar para Diamond' }));
    expect(queryDismiss()).not.toBeInTheDocument();

    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(queryDismiss()).not.toBeInTheDocument();
  });
});
