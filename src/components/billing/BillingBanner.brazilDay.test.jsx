import { renderWithRouter } from '../../test/test-utils';
import BillingBanner from './BillingBanner';
import { useAuth } from '../../contexts/AuthContext';
import { isNative } from '../../platform';
import { makePlan, makeBetaPlan, makeTrialPlan, pinBillingClock } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../platform', () => ({ isNative: vi.fn(() => false) }));

const DS = { Banner: 'ds-banner' };
const MACHINE_ZONES = ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo', 'Pacific/Honolulu'];
const NOT_FOUNDER = { eligible: false, active: false, discountPercent: 40, expiresAt: null };
const BETA_END_LAST_SECOND = '2027-03-01T02:59:59.000Z';
const BETA_END_AFTERNOON = '2027-02-28T15:00:00.000Z';
const TRIAL_END_EVENING = '2026-12-20T01:30:00.000Z';
const TRIAL_END_AFTERNOON = '2026-12-19T18:00:00.000Z';

// Signs in a trainer with the given platform plan (as `/me` returns it).
const signIn = (platformPlan) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com', platformPlan },
    isAuthenticated: true,
    hasRole: (role) => role === 'TRAINER',
  });
};

// Renders the banner on the students page and returns the DS banner element (null when nothing is shown).
const renderBanner = () => {
  const { container } = renderWithRouter(<BillingBanner />, { route: '/trainer/students' });
  return container.querySelector(`.${DS.Banner}`);
};

// BETA trainer who already paid the first invoice of PRO monthly, starting on `currentPeriodStart`.
const makeBoughtDuringBeta = (overrides = {}) => makeBetaPlan({
  pendingTier: 'PRO',
  billingCycle: 'MONTHLY',
  priceAmount: 47.9,
  currentPeriodStart: '2027-03-30T00:00:00.000Z',
  currentPeriodEnd: '2027-04-30T00:00:00.000Z',
  betaEndsAt: BETA_END_LAST_SECOND,
  paymentMethod: { billingType: 'CREDIT_CARD' },
  ...overrides,
});

describe.each(MACHINE_ZONES)('BillingBanner: beta and trial end on the Brazilian day (machine on %s)', (zone) => {
  beforeEach(() => {
    vi.clearAllMocks();
    // why: the day shown must not follow the time zone of the machine; the pool applies TZ to Date at once.
    vi.stubEnv('TZ', zone);
    pinBillingClock();
    vi.mocked(isNative).mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  describe('beta end', () => {
    it('shows 28/02/2027 for a beta that ends at 23:59:59 of 28/02 in Brasília (already 01/03 in UTC)', () => {
      signIn(makeBetaPlan({ betaEndsAt: BETA_END_LAST_SECOND }));

      const banner = renderBanner();

      expect(banner).toHaveClass(DS.Banner);
      expect(banner).toHaveAttribute('role', 'note');
      expect(banner).toHaveTextContent('O beta termina em 28/02/2027.');
      expect(banner).not.toHaveTextContent('01/03/2027');
    });

    it('shows the same day to a trainer without the founder right', () => {
      signIn(makeBetaPlan({ betaEndsAt: BETA_END_LAST_SECOND, founder: NOT_FOUNDER }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent('O beta termina em 28/02/2027.');
      expect(banner).not.toHaveTextContent('01/03/2027');
    });

    it('shows the same day in the Teufit Coach build', () => {
      vi.mocked(isNative).mockReturnValue(true);
      signIn(makeBetaPlan({ betaEndsAt: BETA_END_LAST_SECOND }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent('O beta termina em 28/02/2027.');
      expect(banner).not.toHaveTextContent('01/03/2027');
    });

    it('keeps 28/02/2027 for a beta that ends in the afternoon of 28/02 in Brasília (regression guard)', () => {
      signIn(makeBetaPlan({ betaEndsAt: BETA_END_AFTERNOON }));

      expect(renderBanner()).toHaveTextContent('O beta termina em 28/02/2027.');
    });
  });

  describe('trial end', () => {
    it('shows 19/12/2026 for a trial that ends at 22:30 of 19/12 in Brasília (already 20/12 in UTC)', () => {
      signIn(makeTrialPlan({ trialEndsAt: TRIAL_END_EVENING }));

      const banner = renderBanner();

      expect(banner).toHaveClass(DS.Banner);
      expect(banner).toHaveAttribute('role', 'note');
      expect(banner).toHaveTextContent('Sem assinatura, a conta vai para o Grátis em 19/12/2026.');
      expect(banner).not.toHaveTextContent('20/12/2026');
    });

    it('shows 19/12/2026 for a trial that ends at 15:00 of 19/12 in Brasília (already 20/12 in Tokyo)', () => {
      signIn(makeTrialPlan({ trialEndsAt: TRIAL_END_AFTERNOON }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent('Sem assinatura, a conta vai para o Grátis em 19/12/2026.');
      expect(banner).not.toHaveTextContent('20/12/2026');
    });
  });

  describe('period dates (regression guards)', () => {
    it('keeps the day a plan bought during the beta starts, from currentPeriodStart', () => {
      signIn(makeBoughtDuringBeta());

      const banner = renderBanner();

      expect(banner).toHaveTextContent('Seu plano Pro começa em 30/03/2027.');
      expect(banner).not.toHaveTextContent('29/03/2027');
    });

    it('keeps the day an overdue charge was due, from currentPeriodEnd', () => {
      signIn(makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2027-01-04T00:00:00.000Z' }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent('A cobrança venceu em 04/01/2027.');
      expect(banner).not.toHaveTextContent('03/01/2027');
    });
  });
});
