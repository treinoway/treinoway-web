import { renderWithRouter, within } from '../../test/test-utils';
import BillingBanner from './BillingBanner';
import { useAuth } from '../../contexts/AuthContext';
import { isNative } from '../../platform';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan, pinBillingClock } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../platform', () => ({ isNative: vi.fn(() => false) }));

const DS = { Banner: 'ds-banner' };
const AI_ALLOWANCE_PT = /ações de IA no teste/i;

// Limits of the trial as the service answers them, with the given iArnold cap for the whole trial.
const trialLimits = (aiActionsTrainerCap) => ({
  studentCap: null,
  aiActionsPerStudent: 3,
  aiActionsTrainerCap,
  branding: true,
  championships: true,
});

// Trial plan whose iArnold allowance for the whole trial is `cap`.
const trialWithAiCap = (cap, overrides = {}) => makeTrialPlan({ limits: trialLimits(cap), ...overrides });

// Signs in a trainer with the given platform plan (as `/me` returns it).
const signIn = (platformPlan) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com', platformPlan },
    isAuthenticated: true,
    hasRole: (role) => role === 'TRAINER',
  });
};

// Renders the banner on a page of the app and returns every DS banner it draws.
const renderBanners = (route = '/trainer/students') => {
  const { container } = renderWithRouter(<BillingBanner />, { route });
  return [...container.querySelectorAll(`.${DS.Banner}`)];
};

describe('BillingBanner: iArnold allowance of the trial', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isNative).mockReturnValue(false);
    pinBillingClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('trial with an iArnold cap', () => {
    it('tells the allowance of the trial inside the one DS Banner, next to what it already says', () => {
      signIn(trialWithAiCap(20));

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      const [banner] = banners;
      expect(banner).toHaveClass(DS.Banner);
      expect(banner).toHaveAttribute('role', 'note');
      expect(banner).not.toHaveClass('ds-banner--warning');
      expect(banner).not.toHaveClass('ds-banner--error');
      expect(banner).toHaveTextContent('20 ações de IA no teste');
      expect(banner).toHaveTextContent('Faltam 9 dias do seu teste.');
      expect(banner).toHaveTextContent('Sem assinatura, a conta vai para o Grátis em 13/12/2026.');
      expect(within(banner).getByRole('button', { name: 'Ver planos' })).toHaveClass('btn', 'btn--secondary');
    });

    it('takes the number from the plan answer, not a fixed one', () => {
      signIn(trialWithAiCap(10));

      const [banner] = renderBanners();

      expect(banner).toHaveTextContent('10 ações de IA no teste');
      expect(banner).not.toHaveTextContent('20 ações de IA no teste');
    });

    it('does not call the allowance monthly', () => {
      signIn(trialWithAiCap(20));

      const [banner] = renderBanners();

      expect(banner).toHaveTextContent('20 ações de IA no teste');
      expect(banner).not.toHaveTextContent(/por mês|neste mês|mensal/i);
    });

    it('keeps the allowance on the last day, when the title says the trial ends today', () => {
      signIn(trialWithAiCap(20, { trialEndsAt: '2026-12-04T15:00:00.000Z' }));

      const [banner] = renderBanners();

      expect(banner).toHaveTextContent('Seu teste termina hoje.');
      expect(banner).toHaveTextContent('20 ações de IA no teste');
    });

    it('keeps the allowance on the subscription page, where the banner has no action', () => {
      signIn(trialWithAiCap(20));

      const [banner] = renderBanners('/assinatura');

      expect(banner).toHaveTextContent('20 ações de IA no teste');
      expect(within(banner).queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('trial without an iArnold cap (regression guards)', () => {
    it.each([
      ['null', () => trialWithAiCap(null)],
      ['absent from the limits', () => makeTrialPlan({ limits: { studentCap: null, aiActionsPerStudent: 3, branding: true, championships: true } })],
      ['absent because the plan carries no limits', () => makeTrialPlan({ limits: undefined })],
    ])('says nothing about an allowance when the cap is %s', (_label, buildPlan) => {
      signIn(buildPlan());

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).toHaveTextContent('Faltam 9 dias do seu teste.');
      expect(banners[0]).toHaveTextContent('Sem assinatura, a conta vai para o Grátis em 13/12/2026.');
      expect(banners[0]).not.toHaveTextContent(AI_ALLOWANCE_PT);
      expect(banners[0]).not.toHaveTextContent(/ações de IA|null|undefined|NaN/);
    });
  });

  describe('other notices (regression guards)', () => {
    it.each([
      ['beta end', () => makeBetaPlan()],
      ['past due', () => makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z', limits: trialLimits(20) })],
      ['paused students', () => makeFreePlan()],
    ])('does not mention a trial allowance in the %s notice', (_label, buildPlan) => {
      signIn(buildPlan());

      const banners = renderBanners();

      expect(banners).toHaveLength(1);
      expect(banners[0]).not.toHaveTextContent(AI_ALLOWANCE_PT);
    });

    it('still shows nothing to a paying trainer whose plan has an iArnold cap', () => {
      signIn(makePlan({ tier: 'STARTER', limits: trialLimits(20) }));

      expect(renderBanners()).toHaveLength(0);
    });
  });
});
