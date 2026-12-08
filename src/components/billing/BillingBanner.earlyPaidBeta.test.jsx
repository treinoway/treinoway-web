import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import BillingBanner from './BillingBanner';
import { useAuth } from '../../contexts/AuthContext';
import { isNative } from '../../platform';
import { makePlan, makeBetaPlan, pinBillingClock } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../platform', () => ({ isNative: vi.fn(() => false) }));

const DS = { Banner: 'ds-banner' };
const STARTS_ON = 'Seu plano Pro começa em 30/03/2027.';
const STARTS_AFTER_BETA = 'Seu plano Pro começa depois do beta.';
const STILL_BETA = 'Até lá você continua no beta.';
const SUBSCRIBE_WORDING = /Garantir|Fundador|desconto|%|Sem assinatura|Assinar|Ver planos|Grátis/;
const BROKEN_VALUE = /Invalid Date|undefined|null|NaN/;

// BETA trainer who already paid the first invoice of PRO monthly: the beta lasts until `currentPeriodStart`.
const makeEarlyPaidBetaPlan = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 29.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: '2027-03-01T02:59:59.000Z',
  founder: { eligible: true, active: true, discountPercent: 40, expiresAt: null },
  paymentMethod: { billingType: 'CREDIT_CARD' },
  ...overrides,
});

// Shows the path the router is on, so a test can see where an action led.
const LocationProbe = () => <output aria-label="rota atual">{useLocation().pathname}</output>;

// Signs in a trainer with the given platform plan (as `/me` returns it).
const signIn = (platformPlan) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com', platformPlan },
    isAuthenticated: true,
    hasRole: (role) => role === 'TRAINER',
  });
};

// Renders the banner on a page of the app and returns every DS banner on screen.
const renderBanners = (route = '/trainer/students') => {
  const { container } = renderWithRouter(<><BillingBanner /><LocationProbe /></>, { route });
  return [...container.querySelectorAll(`.${DS.Banner}`)];
};

describe('BillingBanner: BETA trainer who already paid a plan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isNative).mockReturnValue(false);
    pinBillingClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('web build', () => {
    it('says in one info Banner when the bought plan starts and that the beta goes on until then', () => {
      signIn(makeEarlyPaidBetaPlan());

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).toHaveClass(DS.Banner);
      expect(banners[0]).toHaveAttribute('role', 'note');
      expect(banners[0]).not.toHaveClass('ds-banner--warning');
      expect(banners[0]).not.toHaveClass('ds-banner--error');
      expect(banners[0]).not.toHaveClass('ds-banner--success');
      expect(within(banners[0]).getByText(STARTS_ON)).toBeInTheDocument();
      expect(within(banners[0]).getByText(STILL_BETA)).toBeInTheDocument();
    });

    it('no longer asks to subscribe or to guarantee the founder price', () => {
      signIn(makeEarlyPaidBetaPlan());

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).not.toHaveTextContent(SUBSCRIBE_WORDING);
      expect(banners[0]).not.toHaveTextContent('O beta termina em');
      expect(screen.queryByRole('button', { name: 'Garantir preço de Fundador' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Ver planos' })).not.toBeInTheDocument();
    });

    it('leads to the subscription page with a single secondary "Ver assinatura" button', async () => {
      const user = userEvent.setup();
      signIn(makeEarlyPaidBetaPlan());

      const banners = renderBanners('/trainer/students');

      expect(banners).toHaveLength(1);
      const action = within(banners[0]).getByRole('button', { name: 'Ver assinatura' });
      expect(action).toHaveClass('btn', 'btn--secondary');
      expect(action).not.toHaveClass('btn--primary');
      expect(within(banners[0]).getAllByRole('button')).toHaveLength(1);

      await user.click(action);

      expect(screen.getByRole('status', { name: 'rota atual' })).toHaveTextContent('/assinatura');
    });

    it('has no button on the subscription page itself', () => {
      signIn(makeEarlyPaidBetaPlan());

      const banners = renderBanners('/assinatura');

      expect(banners).toHaveLength(1);
      expect(within(banners[0]).getByText(STARTS_ON)).toBeInTheDocument();
      expect(within(banners[0]).queryByRole('button')).not.toBeInTheDocument();
    });

    it('names the bought plan and reads the day from currentPeriodStart', () => {
      signIn(makeEarlyPaidBetaPlan({ pendingTier: 'DIAMOND', currentPeriodStart: '2027-05-10T00:00:00.000Z' }));

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(within(banners[0]).getByText('Seu plano Diamond começa em 10/05/2027.')).toBeInTheDocument();
    });

    it.each([
      ['missing', undefined],
      ['null', null],
      ['not a date', 'not-a-date'],
    ])('falls back to wording without a date when currentPeriodStart is %s', (_label, currentPeriodStart) => {
      signIn(makeEarlyPaidBetaPlan({ currentPeriodStart }));

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).toHaveAttribute('role', 'note');
      expect(within(banners[0]).getByText(STARTS_AFTER_BETA)).toBeInTheDocument();
      expect(within(banners[0]).getByText(STILL_BETA)).toBeInTheDocument();
      expect(banners[0]).not.toHaveTextContent('começa em');
      expect(banners[0]).not.toHaveTextContent(BROKEN_VALUE);
      expect(banners[0]).not.toHaveTextContent(SUBSCRIBE_WORDING);
    });
  });

  describe('Teufit Coach build', () => {
    it('shows the same notice, with "Ver assinatura" and no offer wording', () => {
      vi.mocked(isNative).mockReturnValue(true);
      signIn(makeEarlyPaidBetaPlan());

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).toHaveAttribute('role', 'note');
      expect(within(banners[0]).getByText(STARTS_ON)).toBeInTheDocument();
      expect(within(banners[0]).getByText(STILL_BETA)).toBeInTheDocument();
      expect(banners[0]).not.toHaveTextContent(SUBSCRIBE_WORDING);
      expect(within(banners[0]).getByRole('button', { name: 'Ver assinatura' })).toHaveClass('btn', 'btn--secondary');
    });
  });

  describe('regression guards', () => {
    it('keeps the beta-end notice and the founder action of a BETA trainer who bought nothing', async () => {
      const user = userEvent.setup();
      signIn(makeBetaPlan());

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).toHaveAttribute('role', 'note');
      expect(banners[0]).toHaveTextContent('O beta termina em 28/02/2027.');
      expect(banners[0]).toHaveTextContent('Você tem o preço de Fundador: 40% de desconto enquanto mantiver a assinatura.');
      expect(banners[0]).not.toHaveTextContent(/começa|Até lá/);
      const action = within(banners[0]).getByRole('button', { name: 'Garantir preço de Fundador' });
      expect(action).toHaveClass('btn', 'btn--secondary');
      expect(screen.getByRole('status', { name: 'rota atual' })).toHaveTextContent('/trainer/students');

      await user.click(action);

      expect(screen.getByRole('status', { name: 'rota atual' })).toHaveTextContent('/assinatura');
    });

    it('stays hidden for a BETA trainer with an unpaid checkout (payment method, nothing bought)', () => {
      signIn(makeBetaPlan({ paymentMethod: { billingType: 'PIX' } }));

      expect(renderBanners()).toHaveLength(0);
    });

    it('stays hidden for a paying subscriber with a scheduled downgrade', () => {
      signIn(makePlan({ tier: 'PLATINUM', pendingTier: 'PRO' }));

      expect(renderBanners()).toHaveLength(0);
    });

    it('stays hidden for that subscriber even when the service sends currentPeriodStart', () => {
      signIn(makePlan({ tier: 'PLATINUM', pendingTier: 'PRO', currentPeriodStart: '2026-12-04T15:00:00.000Z' }));

      expect(renderBanners()).toHaveLength(0);
    });

    it('keeps the past-due notice ahead of the bought-plan notice', () => {
      signIn(makeEarlyPaidBetaPlan({ status: 'PAST_DUE' }));

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).toHaveAttribute('role', 'alert');
      expect(banners[0]).toHaveTextContent('Não conseguimos cobrar sua assinatura.');
    });
  });
});
