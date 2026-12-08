import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, within } from '../test/test-utils';
import Layout from './Layout';
import { useAuth } from '../contexts/AuthContext';
import { useAiChat } from '../contexts/AiChatContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import {
  makePlan,
  makeBetaPlan,
  makeTrialPlan,
  makeFreePlan,
  pinBillingClock,
} from '../test/platformPlanFixtures';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const DS = { Badge: 'badge', Banner: 'ds-banner' };
const LEGACY_BADGE_CLASSES = ['badge-accent', 'badge-blue', 'badge-gray'];

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// Signs in a verified user with the given roles and platform plan (as `/me` returns it).
const signIn = ({ roles = ['TRAINER'], platformPlan } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    user: {
      id: 'user-1',
      firstName: 'Marina',
      lastName: 'Souza',
      email: 'marina@exemplo.com',
      emailVerified: true,
      roles,
      platformPlan,
    },
    isAuthenticated: true,
    logout: vi.fn(),
    hasRole: (role) => roles.includes(role),
    updateUser: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(null),
  });
};

// Renders the layout around a page placeholder at the given route.
const renderLayout = (route = '/trainer/students') => renderWithRouter(
  <Layout>
    <span>Conteúdo da página</span>
    <LocationProbe />
  </Layout>,
  { route },
);

// Desktop sidebar of the layout.
const sidebar = () => screen.getByRole('complementary');

// Billing banners on screen: DS banners that carry a link to the subscription page.
const billingBanners = (container) => [...container.querySelectorAll(`.${DS.Banner}`)]
  .filter((banner) => within(banner).queryByRole('button', { name: /Ver planos|Garantir preço de Fundador|Pagar agora|Escolher alunos ativos/ }));

describe('Layout billing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    pinBillingClock();
    vi.mocked(useAiChat).mockReturnValue({ loading: false, hasNewResponse: false });
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    vi.mocked(api.post).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('sidebar link', () => {
    it('links a trainer to /assinatura while billing is on', () => {
      signIn({ platformPlan: makePlan() });
      renderLayout();

      expect(within(sidebar()).getByRole('link', { name: 'Assinatura' })).toHaveAttribute('href', '/assinatura');
    });

    it('marks the link active on /assinatura', () => {
      signIn({ platformPlan: makePlan() });
      renderLayout('/assinatura');

      expect(within(sidebar()).getByRole('link', { name: 'Assinatura' })).toHaveClass('sidebar-link', 'sidebar-link--active');
    });

    it('shows the link to a dual-role user, whose plan covers the trainer side', () => {
      signIn({ roles: ['TRAINER', 'NUTRITIONIST'], platformPlan: makePlan() });
      renderLayout();

      expect(within(sidebar()).getByRole('link', { name: 'Assinatura' })).toBeInTheDocument();
    });

    it('hides the link while billing is off', () => {
      signIn({ platformPlan: makePlan({ billingEnabled: false }) });
      renderLayout();

      expect(screen.queryByRole('link', { name: 'Assinatura' })).not.toBeInTheDocument();
    });

    it('hides the link when the plan does not say whether billing is on', () => {
      const plan = makePlan();
      delete plan.billingEnabled;
      signIn({ platformPlan: plan });
      renderLayout();

      expect(screen.queryByRole('link', { name: 'Assinatura' })).not.toBeInTheDocument();
    });

    it('hides the link from a nutritionist-only user', () => {
      signIn({ roles: ['NUTRITIONIST'], platformPlan: undefined });
      renderLayout('/nutritionist/patients');

      expect(screen.queryByRole('link', { name: 'Assinatura' })).not.toBeInTheDocument();
      expect(within(sidebar()).getByRole('link', { name: 'Meus Pacientes' })).toBeInTheDocument();
    });
  });

  describe('sidebar plan badge', () => {
    it.each([
      ['FREE', 'Grátis', 'badge--neutral'],
      ['STARTER', 'Starter', 'badge--brand'],
      ['PRO', 'Pro', 'badge--brand'],
      ['PLATINUM', 'Platinum', 'badge--brand'],
      ['DIAMOND', 'Diamond', 'badge--brand'],
      ['BETA', 'Beta', 'badge--brand'],
    ])('renders %s as a DS Badge "%s" with %s and no legacy colour class', (tier, label, toneClass) => {
      signIn({ platformPlan: makePlan({ tier, billingEnabled: false }) });
      renderLayout();

      const badge = within(sidebar()).getByText(label);
      expect(badge).toHaveClass(DS.Badge, toneClass);
      LEGACY_BADGE_CLASSES.forEach((legacy) => expect(badge).not.toHaveClass(legacy));
    });

    it('leaves no legacy badge colour class anywhere in the sidebar', () => {
      signIn({ platformPlan: makePlan({ tier: 'DIAMOND' }) });
      renderLayout();

      expect(within(sidebar()).getByText('Diamond')).toHaveClass('badge', 'badge--brand');
      LEGACY_BADGE_CLASSES.forEach((legacy) => {
        expect(sidebar().querySelector(`.${legacy}`)).not.toBeInTheDocument();
      });
    });

    it('renders no plan badge for a nutritionist-only user', () => {
      signIn({ roles: ['NUTRITIONIST'], platformPlan: undefined });
      renderLayout('/nutritionist/patients');

      ['Grátis', 'Starter', 'Pro', 'Platinum', 'Diamond', 'Beta'].forEach((label) => {
        expect(within(sidebar()).queryByText(label)).not.toBeInTheDocument();
      });
      expect(sidebar().querySelector('.sidebar-plan-badge')).not.toBeInTheDocument();
    });
  });

  describe('billing banner', () => {
    it.each([
      ['/'],
      ['/trainer/students'],
      ['/profile'],
    ])('shows the trial banner above the page content on %s', (route) => {
      signIn({ platformPlan: makeTrialPlan() });
      const { container } = renderLayout(route);

      const [banner] = billingBanners(container);
      expect(banner).toBeDefined();
      expect(screen.getByRole('main')).toContainElement(banner);
      expect(banner).toHaveTextContent('Faltam 9 dias do seu teste');
      expect(banner).toHaveTextContent('13/12/2026');
      const page = screen.getByText('Conteúdo da página');
      expect(banner.compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('takes the trainer to /assinatura from the banner action', async () => {
      const user = userEvent.setup();
      signIn({ platformPlan: makeTrialPlan() });
      const { container } = renderLayout();

      const [banner] = billingBanners(container);
      await user.click(within(banner).getByRole('button', { name: 'Ver planos' }));

      expect(screen.getByLabelText('location')).toHaveTextContent('/assinatura');
    });

    it.each([
      ['beta with an end date', () => makeBetaPlan(), 'O beta termina em 28/02/2027'],
      ['past due', () => makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' }), '04/12/2026'],
      ['blocked students', () => makeFreePlan(), '2 alunos estão pausados'],
    ])('shows the %s banner', (_label, buildPlan, text) => {
      signIn({ platformPlan: buildPlan() });
      const { container } = renderLayout();

      const banners = billingBanners(container);
      expect(banners).toHaveLength(1);
      expect(banners[0]).toHaveTextContent(text);
    });

    it.each([
      ['trial', () => makeTrialPlan()],
      ['beta with an end date', () => makeBetaPlan()],
      ['past due', () => makePlan({ status: 'PAST_DUE' })],
      ['blocked students', () => makeFreePlan()],
    ])('holds no primary button in any banner (%s)', (_label, buildPlan) => {
      signIn({ platformPlan: buildPlan() });
      const { container } = renderLayout();

      expect(container.querySelector(`.${DS.Banner}`)).toBeInTheDocument();
      expect(container.querySelector(`.${DS.Banner} .btn--primary`)).not.toBeInTheDocument();
    });

    it.each([
      ['trial', () => makeTrialPlan({ billingEnabled: false })],
      ['beta with an end date', () => makeBetaPlan({ billingEnabled: false })],
      ['past due', () => makePlan({ status: 'PAST_DUE', billingEnabled: false })],
      ['blocked students', () => makeFreePlan({ billingEnabled: false })],
    ])('hides the %s banner while billing is off', (_label, buildPlan) => {
      signIn({ platformPlan: buildPlan() });
      const { container } = renderLayout();

      expect(billingBanners(container)).toHaveLength(0);
      expect(container).not.toHaveTextContent(/do seu teste|O beta termina|Não conseguimos cobrar|pausados/);
    });

    it('shows no billing banner to a paying trainer with nothing pending', () => {
      signIn({ platformPlan: makePlan() });
      const { container } = renderLayout();

      expect(billingBanners(container)).toHaveLength(0);
    });

    it('shows no billing banner to a nutritionist-only user', () => {
      signIn({ roles: ['NUTRITIONIST'], platformPlan: undefined });
      const { container } = renderLayout('/nutritionist/patients');

      expect(billingBanners(container)).toHaveLength(0);
      expect(container).not.toHaveTextContent(/do seu teste|O beta termina|Não conseguimos cobrar|pausados/);
    });
  });
});
