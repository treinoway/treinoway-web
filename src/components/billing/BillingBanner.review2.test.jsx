import { renderWithRouter, within } from '../../test/test-utils';
import BillingBanner from './BillingBanner';
import { useAuth } from '../../contexts/AuthContext';
import { isNative } from '../../platform';
import { makeBetaPlan, makeTrialPlan, makeFreePlan, makePlan, pinBillingClock } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../platform', () => ({ isNative: vi.fn(() => false) }));

const DS = { Banner: 'ds-banner' };
const NOT_FOUNDER = { eligible: false, active: false, discountPercent: 40, expiresAt: null };
const BETA_TITLE = 'O beta termina em 28/02/2027.';
const NEUTRAL_BODY = 'Veja em Assinatura o que muda na sua conta depois dessa data.';
const FOUNDER_BODY = 'Você tem o preço de Fundador: 40% de desconto enquanto mantiver a assinatura.';
const PLAIN_BETA_BODY = 'Sem assinatura, a conta vai para o Grátis depois dessa data.';
const OFFER_WORDING = /Fundador|desconto|preço|%|R\$|\d+\s*reais|Garantir|Assinar|Ver planos/i;

// Signs in a trainer with the given platform plan (as `/me` returns it).
const signIn = (platformPlan) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com', platformPlan },
    isAuthenticated: true,
    hasRole: (role) => role === 'TRAINER',
  });
};

// Renders the banner on a page of the app and returns the DS banner element (null when nothing is shown).
const renderBanner = (route = '/trainer/students') => {
  const { container } = renderWithRouter(<BillingBanner />, { route });
  return container.querySelector(`.${DS.Banner}`);
};

describe('BillingBanner (review round 2): body of the beta notice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isNative).mockReturnValue(false);
    pinBillingClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Teufit Coach build', () => {
    beforeEach(() => {
      vi.mocked(isNative).mockReturnValue(true);
    });

    it('shows the neutral body to a founder on BETA, with the title and the info tone kept', () => {
      signIn(makeBetaPlan());

      const banner = renderBanner();

      expect(banner).toHaveClass(DS.Banner);
      expect(banner).toHaveAttribute('role', 'note');
      expect(banner).not.toHaveClass('ds-banner--warning');
      expect(banner).not.toHaveClass('ds-banner--error');
      expect(banner).toHaveTextContent(BETA_TITLE);
      expect(banner).toHaveTextContent(NEUTRAL_BODY);
      expect(within(banner).getByRole('button', { name: 'Ver assinatura' })).toHaveClass('btn', 'btn--secondary');
    });

    it.each([
      ['40%', 40],
      ['25%', 25],
    ])('mentions no discount, price or offer to a founder on BETA (discount of %s)', (_label, discountPercent) => {
      signIn(makeBetaPlan({ founder: { eligible: true, active: false, discountPercent, expiresAt: '2027-03-30T15:00:00.000Z' } }));

      const banner = renderBanner();

      expect(banner).not.toHaveTextContent(FOUNDER_BODY);
      expect(banner).not.toHaveTextContent(OFFER_WORDING);
      expect(banner.textContent).not.toContain(String(discountPercent));
    });

    it('keeps the neutral body, with no button, on the subscription page itself', () => {
      signIn(makeBetaPlan());

      const banner = renderBanner('/assinatura');

      expect(banner).toHaveTextContent(NEUTRAL_BODY);
      expect(banner).not.toHaveTextContent(OFFER_WORDING);
      expect(within(banner).queryByRole('button')).not.toBeInTheDocument();
    });

    it('keeps the body of the beta notice of a trainer without the founder right', () => {
      signIn(makeBetaPlan({ founder: NOT_FOUNDER }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent(BETA_TITLE);
      expect(banner).toHaveTextContent(PLAIN_BETA_BODY);
      expect(banner).not.toHaveTextContent(NEUTRAL_BODY);
      expect(banner).not.toHaveTextContent(/Fundador|desconto|%/);
    });

    it.each([
      ['trial', () => makeTrialPlan(), 'Sem assinatura, a conta vai para o Grátis em'],
      ['past due', () => makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' }), 'A cobrança venceu em 04/12/2026. Pague para manter seus alunos ativos.'],
      ['paused students', () => makeFreePlan(), 'Os pausados mantêm o treino atual no app.'],
    ])('leaves the body of the %s notice as on the web', (_label, buildPlan, body) => {
      signIn(buildPlan());

      const banner = renderBanner();

      expect(banner).toHaveTextContent(body);
      expect(banner).not.toHaveTextContent(NEUTRAL_BODY);
    });
  });

  describe('web build', () => {
    it('keeps the founder discount body for a founder on BETA', () => {
      signIn(makeBetaPlan());

      const banner = renderBanner();

      expect(banner).toHaveClass(DS.Banner);
      expect(banner).toHaveAttribute('role', 'note');
      expect(banner).toHaveTextContent(BETA_TITLE);
      expect(banner).toHaveTextContent(FOUNDER_BODY);
      expect(banner).not.toHaveTextContent(NEUTRAL_BODY);
      expect(within(banner).getByRole('button', { name: 'Garantir preço de Fundador' })).toHaveClass('btn', 'btn--secondary');
    });

    it('shows the discount the service sends, not a fixed one', () => {
      signIn(makeBetaPlan({ founder: { eligible: true, active: false, discountPercent: 25, expiresAt: '2027-03-30T15:00:00.000Z' } }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent('Você tem o preço de Fundador: 25% de desconto enquanto mantiver a assinatura.');
    });

    it('keeps the plain body for a BETA trainer without the founder right', () => {
      signIn(makeBetaPlan({ founder: NOT_FOUNDER }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent(PLAIN_BETA_BODY);
      expect(banner).not.toHaveTextContent(NEUTRAL_BODY);
      expect(within(banner).getByRole('button', { name: 'Ver planos' })).toHaveClass('btn', 'btn--secondary');
    });
  });
});
