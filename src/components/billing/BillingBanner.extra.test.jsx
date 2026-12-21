import { renderWithRouter, screen, within } from '../../test/test-utils';
import BillingBanner from './BillingBanner';
import { useAuth } from '../../contexts/AuthContext';
import {
  makePlan,
  makeBetaPlan,
  makeTrialPlan,
  makeFreePlan,
  pinBillingClock,
} from '../../test/platformPlanFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const DS = { Banner: 'ds-banner' };
const NOT_FOUNDER = { eligible: false, active: false, discountPercent: 40, expiresAt: null };

// Signs in a user with the given roles and platform plan (as `/me` returns it).
const signIn = ({ roles = ['TRAINER'], platformPlan } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com', platformPlan },
    isAuthenticated: true,
    hasRole: (role) => roles.includes(role),
  });
};

// Renders the banner on a route and returns the DS banner element, or null when nothing is shown.
const renderBannerAt = (route = '/trainer/students') => {
  const { container } = renderWithRouter(<BillingBanner />, { route });
  return container.querySelector(`.${DS.Banner}`);
};

describe('BillingBanner extras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('on the subscription page', () => {
    it.each([
      ['trial', () => makeTrialPlan(), 'Faltam 9 dias do seu teste.'],
      ['beta end', () => makeBetaPlan(), 'O beta termina em 28/02/2027.'],
      ['past due', () => makePlan({ status: 'PAST_DUE' }), 'Não conseguimos cobrar sua assinatura.'],
      ['paused students', () => makeFreePlan(), '2 alunos estão pausados.'],
    ])('keeps the %s notice but hides its action, which would lead to the same page', (_label, buildPlan, title) => {
      signIn({ platformPlan: buildPlan() });

      const banner = renderBannerAt('/assinatura');

      expect(banner).toBeInTheDocument();
      expect(banner).toHaveTextContent(title);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('shows the action again on any other page', () => {
      signIn({ platformPlan: makeTrialPlan() });

      const banner = renderBannerAt('/profile');

      expect(within(banner).getByRole('button', { name: 'Ver planos' })).toBeInTheDocument();
    });
  });

  describe('beta', () => {
    it('is hidden once the BETA trainer has a payment method', () => {
      signIn({ platformPlan: makeBetaPlan({ paymentMethod: { billingType: 'PIX' } }) });

      expect(renderBannerAt()).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('offers "Ver planos", with no founder wording, to a BETA trainer without the founder right', () => {
      signIn({ platformPlan: makeBetaPlan({ founder: NOT_FOUNDER }) });

      const banner = renderBannerAt();

      expect(banner).toHaveTextContent('O beta termina em 28/02/2027.');
      expect(banner).toHaveTextContent('Sem assinatura, a conta vai para o Grátis depois dessa data.');
      expect(banner).not.toHaveTextContent('Fundador');
      const action = within(banner).getByRole('button', { name: 'Ver planos' });
      expect(action).toHaveClass('btn', 'btn--secondary');
      expect(action).not.toHaveClass('btn--primary');
      expect(screen.queryByRole('button', { name: 'Garantir preço de Fundador' })).not.toBeInTheDocument();
    });

    it('treats a BETA plan without founder data as not a founder', () => {
      signIn({ platformPlan: makeBetaPlan({ founder: undefined }) });

      const banner = renderBannerAt();

      expect(within(banner).getByRole('button', { name: 'Ver planos' })).toBeInTheDocument();
      expect(banner).not.toHaveTextContent('Fundador');
    });

    it('states the founder discount the service gives', () => {
      signIn({ platformPlan: makeBetaPlan({ founder: { eligible: true, active: false, discountPercent: 25, expiresAt: null } }) });

      expect(renderBannerAt()).toHaveTextContent('Você tem o preço de Fundador: 25% de desconto enquanto mantiver a assinatura.');
    });
  });

  describe('trial countdown', () => {
    it('uses the singular when one day is left', () => {
      signIn({ platformPlan: makeTrialPlan({ trialEndsAt: '2026-12-05T15:00:00.000Z' }) });

      const banner = renderBannerAt();

      expect(banner).toHaveTextContent('Falta 1 dia do seu teste.');
      expect(banner).not.toHaveTextContent('Faltam');
      expect(banner).toHaveTextContent('Sem assinatura, a conta vai para o Grátis em 05/12/2026.');
    });

    it('uses the plural for two days', () => {
      signIn({ platformPlan: makeTrialPlan({ trialEndsAt: '2026-12-06T15:00:00.000Z' }) });

      expect(renderBannerAt()).toHaveTextContent('Faltam 2 dias do seu teste.');
    });

    it('says the trial ends today once its end has been reached', () => {
      signIn({ platformPlan: makeTrialPlan({ trialEndsAt: '2026-12-04T15:00:00.000Z' }) });

      const banner = renderBannerAt();

      expect(banner).toHaveTextContent('Seu teste termina hoje.');
      expect(banner).not.toHaveTextContent(/Faltam? \d/);
      expect(banner).toHaveTextContent('04/12/2026');
      expect(within(banner).getByRole('button', { name: 'Ver planos' })).toBeInTheDocument();
    });

    it('never counts negative days while the job has not moved an ended trial to the free plan', () => {
      signIn({ platformPlan: makeTrialPlan({ trialEndsAt: '2026-12-03T15:00:00.000Z' }) });

      const banner = renderBannerAt();

      expect(banner).toHaveTextContent('Seu teste termina hoje.');
      expect(banner).not.toHaveTextContent('-1');
    });

    it('shows no trial notice for a trial without an end date', () => {
      signIn({ platformPlan: makeTrialPlan({ trialEndsAt: null }) });

      expect(renderBannerAt()).not.toBeInTheDocument();
    });

    it('shows no trial notice to a paying trainer whose old trial date is still set', () => {
      signIn({ platformPlan: makePlan({ trialEndsAt: '2026-12-13T15:00:00.000Z' }) });

      expect(renderBannerAt()).not.toBeInTheDocument();
    });
  });

  describe('priority when several conditions hold', () => {
    it('shows past due before paused students', () => {
      const usage = { students: { active: 3, blocked: 2, cap: 3 }, aiActions: { total: 0, byStudent: [] } };
      signIn({ platformPlan: makePlan({ status: 'PAST_DUE', usage }) });

      const banner = renderBannerAt();

      expect(banner).toHaveClass('ds-banner--error');
      expect(within(banner).getByRole('button', { name: 'Pagar agora' })).toBeInTheDocument();
      expect(screen.getAllByRole('button')).toHaveLength(1);
    });

    it('shows paused students before the trial countdown', () => {
      const usage = { students: { active: 3, blocked: 1, cap: 3 }, aiActions: { total: 0, byStudent: [] } };
      signIn({ platformPlan: makeTrialPlan({ usage }) });

      const banner = renderBannerAt();

      expect(banner).toHaveClass('ds-banner--warning');
      expect(banner).toHaveTextContent('1 aluno está pausado.');
      expect(banner).not.toHaveTextContent('teste');
    });

    it('shows the trial countdown before the beta end', () => {
      signIn({ platformPlan: makeBetaPlan({ status: 'TRIALING', trialEndsAt: '2026-12-13T15:00:00.000Z' }) });

      const banner = renderBannerAt();

      expect(banner).toHaveTextContent('Faltam 9 dias do seu teste.');
      expect(banner).not.toHaveTextContent('O beta termina');
    });
  });
});
