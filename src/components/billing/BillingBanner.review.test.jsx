import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import BillingBanner from './BillingBanner';
import { useAuth } from '../../contexts/AuthContext';
import { isNative } from '../../platform';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan, pinBillingClock } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../platform', () => ({ isNative: vi.fn(() => false) }));

const DS = { Banner: 'ds-banner' };
const NOT_FOUNDER = { eligible: false, active: false, discountPercent: 40, expiresAt: null };
const PURCHASE_WORDING = /Garantir preço de Fundador|Pagar agora|Ver planos|Escolher alunos ativos|Assinar|Mudar para|upgrade/i;

const NOTICES = [
  ['trial', () => makeTrialPlan()],
  ['beta end for a founder', () => makeBetaPlan()],
  ['beta end without the founder right', () => makeBetaPlan({ founder: NOT_FOUNDER })],
  ['past due', () => makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' })],
  ['paused students', () => makeFreePlan()],
];

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// Signs in a trainer with the given platform plan (as `/me` returns it).
const signIn = (platformPlan) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com', platformPlan },
    isAuthenticated: true,
    hasRole: (role) => role === 'TRAINER',
  });
};

// Renders the banner on the students page next to the location probe and returns the DS banner element (null when nothing is shown).
const renderBanner = () => {
  const { container } = renderWithRouter(
    <>
      <BillingBanner />
      <LocationProbe />
    </>,
    { route: '/trainer/students' },
  );
  return container.querySelector(`.${DS.Banner}`);
};

// Two-digit day or month.
const pad = (value) => String(value).padStart(2, '0');

// dd/mm/aaaa of an instant in the time zone of the runtime, from the local date getters.
const localDay = (iso) => {
  const date = new Date(iso);
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
};

// dd/mm/aaaa of an instant in UTC.
const utcDay = (iso) => {
  const date = new Date(iso);
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
};

// Instant near midnight UTC whose calendar day differs between UTC and the runtime time zone (noon UTC where the runtime is on UTC and no instant differs).
const instantAcrossMidnight = () => {
  const offsetMinutes = new Date('2026-12-18T12:00:00.000Z').getTimezoneOffset();
  if (offsetMinutes > 0) return '2026-12-18T00:30:00.000Z';
  if (offsetMinutes < 0) return '2026-12-17T23:30:00.000Z';
  return '2026-12-18T12:00:00.000Z';
};

describe('BillingBanner (review fixes)', () => {
  beforeAll(() => {
    // why: makes the local day differ from the UTC day on machines that run on UTC; where the pool ignores TZ the instant is still picked from the real offset.
    vi.stubEnv('TZ', 'America/Sao_Paulo');
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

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

    it.each(NOTICES)('labels the action of the %s notice "Ver assinatura", a secondary button, with no purchase wording', (_label, buildPlan) => {
      signIn(buildPlan());

      const banner = renderBanner();

      expect(banner).toBeInTheDocument();
      const buttons = within(banner).getAllByRole('button');
      expect(buttons).toHaveLength(1);
      expect(buttons[0]).toHaveAccessibleName('Ver assinatura');
      expect(buttons[0]).toHaveClass('btn', 'btn--secondary');
      expect(banner.querySelector('.btn--primary')).not.toBeInTheDocument();
      expect(within(banner).queryByRole('button', { name: PURCHASE_WORDING })).not.toBeInTheDocument();
    });

    it.each(NOTICES)('opens /assinatura from "Ver assinatura" of the %s notice', async (_label, buildPlan) => {
      const user = userEvent.setup();
      signIn(buildPlan());
      const banner = renderBanner();
      expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/students');

      await user.click(within(banner).getByRole('button', { name: 'Ver assinatura' }));

      expect(screen.getByLabelText('location')).toHaveTextContent('/assinatura');
    });

    it('still says what is pending: the notice keeps its tone and its title', () => {
      signIn(makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' }));

      const banner = renderBanner();

      expect(banner).toHaveAttribute('role', 'alert');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--error');
      expect(banner).toHaveTextContent('Não conseguimos cobrar sua assinatura.');
    });

    it('still shows nothing to a paying trainer with nothing pending', () => {
      signIn(makePlan());

      expect(renderBanner()).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('web build', () => {
    it.each([
      ['trial', () => makeTrialPlan(), 'Ver planos'],
      ['beta end for a founder', () => makeBetaPlan(), 'Garantir preço de Fundador'],
      ['past due', () => makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' }), 'Pagar agora'],
      ['paused students', () => makeFreePlan(), 'Escolher alunos ativos'],
    ])('keeps the action of the %s notice as it is', (_label, buildPlan, actionName) => {
      signIn(buildPlan());

      const banner = renderBanner();

      expect(within(banner).getByRole('button', { name: actionName })).toHaveClass('btn', 'btn--secondary');
      expect(screen.queryByRole('button', { name: 'Ver assinatura' })).not.toBeInTheDocument();
    });
  });

  describe('past due without a due date', () => {
    it('says the payment is overdue without a date, a dash or "venceu em"', () => {
      signIn(makePlan({ status: 'PAST_DUE', currentPeriodEnd: null }));

      const banner = renderBanner();

      expect(banner).toHaveAttribute('role', 'alert');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--error');
      expect(banner).toHaveTextContent('Sua assinatura está com pagamento em atraso.');
      expect(banner).not.toHaveTextContent(/venceu em/i);
      expect(banner.textContent).not.toMatch(/(^|\s)-(\s|\.|$)/);
      expect(banner).not.toHaveTextContent('Invalid Date');
      expect(within(banner).getByRole('button', { name: 'Pagar agora' })).toHaveClass('btn', 'btn--secondary');
    });

    it('keeps the copy with the date when the service gives one', () => {
      signIn(makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent('A cobrança venceu em 04/12/2026. Pague para manter seus alunos ativos.');
      expect(banner).not.toHaveTextContent('Sua assinatura está com pagamento em atraso.');
    });
  });

  describe('dates', () => {
    it('shows the day the trial ends in the time zone of the browser, not the UTC day', () => {
      const trialEndsAt = instantAcrossMidnight();
      signIn(makeTrialPlan({ trialEndsAt }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent(`Sem assinatura, a conta vai para o Grátis em ${localDay(trialEndsAt)}.`);
      expect(banner.textContent.includes(utcDay(trialEndsAt))).toBe(utcDay(trialEndsAt) === localDay(trialEndsAt));
    });

    it('keeps the UTC day of the beta end, a bare configured date at 00:00 UTC', () => {
      signIn(makeBetaPlan({ betaEndsAt: '2027-02-28T00:00:00.000Z' }));

      const banner = renderBanner();

      expect(banner).toHaveTextContent('O beta termina em 28/02/2027.');
    });
  });
});
