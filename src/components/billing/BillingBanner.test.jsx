import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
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

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// Signs in a user with the given roles and platform plan (as `/me` returns it).
const signIn = ({ roles = ['TRAINER'], platformPlan } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com', platformPlan },
    isAuthenticated: true,
    hasRole: (role) => roles.includes(role),
  });
};

// Renders the banner on the students page next to the location probe.
const renderBanner = () => renderWithRouter(
  <>
    <BillingBanner />
    <LocationProbe />
  </>,
  { route: '/trainer/students' },
);

// Clicks the banner action and checks it lands on the subscription page.
const expectActionOpensAssinatura = async (banner, actionName) => {
  const user = userEvent.setup();
  expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/students');
  await user.click(within(banner).getByRole('button', { name: actionName }));
  expect(screen.getByLabelText('location')).toHaveTextContent('/assinatura');
};

describe('BillingBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('trial', () => {
    it('tells how many days are left and the date the trial ends', () => {
      signIn({ platformPlan: makeTrialPlan() });
      const { container } = renderBanner();

      const banner = container.querySelector(`.${DS.Banner}`);
      expect(banner).toBeInTheDocument();
      expect(banner).toHaveAttribute('role', 'note');
      expect(banner).not.toHaveClass('ds-banner--warning');
      expect(banner).not.toHaveClass('ds-banner--error');
      expect(banner).toHaveTextContent('Faltam 9 dias do seu teste');
      expect(banner).toHaveTextContent('13/12/2026');
    });

    it('opens /assinatura from "Ver planos", which is not a primary button', async () => {
      signIn({ platformPlan: makeTrialPlan() });
      const { container } = renderBanner();

      const banner = container.querySelector(`.${DS.Banner}`);
      expect(within(banner).getByRole('button', { name: 'Ver planos' })).toHaveClass('btn', 'btn--secondary');
      expect(banner.querySelector('.btn--primary')).not.toBeInTheDocument();
      await expectActionOpensAssinatura(banner, 'Ver planos');
    });
  });

  describe('beta with an end date', () => {
    it('states the date the beta ends and the founder discount', () => {
      signIn({ platformPlan: makeBetaPlan() });
      const { container } = renderBanner();

      const banner = container.querySelector(`.${DS.Banner}`);
      expect(banner).toHaveAttribute('role', 'note');
      expect(banner).toHaveTextContent('O beta termina em 28/02/2027');
      expect(banner).toHaveTextContent('40%');
    });

    it('opens /assinatura from "Garantir preço de Fundador", which is not a primary button', async () => {
      signIn({ platformPlan: makeBetaPlan() });
      const { container } = renderBanner();

      const banner = container.querySelector(`.${DS.Banner}`);
      expect(within(banner).getByRole('button', { name: 'Garantir preço de Fundador' })).toHaveClass('btn--secondary');
      expect(banner.querySelector('.btn--primary')).not.toBeInTheDocument();
      await expectActionOpensAssinatura(banner, 'Garantir preço de Fundador');
    });

    it('renders nothing for a BETA plan without an end date', () => {
      signIn({ platformPlan: makeBetaPlan({ betaEndsAt: null }) });
      const { container } = renderBanner();

      expect(container.querySelector(`.${DS.Banner}`)).not.toBeInTheDocument();
    });
  });

  describe('past due', () => {
    const pastDuePlan = () => makePlan({ status: 'PAST_DUE', currentPeriodEnd: '2026-12-04T15:00:00.000Z' });

    it('is an error alert that states the date the charge was due', () => {
      signIn({ platformPlan: pastDuePlan() });
      const { container } = renderBanner();

      const banner = screen.getByRole('alert');
      expect(banner).toBe(container.querySelector(`.${DS.Banner}`));
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--error');
      expect(banner).toHaveTextContent('Não conseguimos cobrar sua assinatura');
      expect(banner).toHaveTextContent('04/12/2026');
    });

    it('opens /assinatura from "Pagar agora", which is not a primary button', async () => {
      signIn({ platformPlan: pastDuePlan() });
      renderBanner();

      const banner = screen.getByRole('alert');
      expect(within(banner).getByRole('button', { name: 'Pagar agora' })).toHaveClass('btn--secondary');
      expect(banner.querySelector('.btn--primary')).not.toBeInTheDocument();
      await expectActionOpensAssinatura(banner, 'Pagar agora');
    });
  });

  describe('blocked students', () => {
    it('is a warning that counts the paused students', () => {
      signIn({ platformPlan: makeFreePlan() });
      const { container } = renderBanner();

      const banner = container.querySelector(`.${DS.Banner}`);
      expect(banner).toHaveClass('ds-banner--warning');
      expect(banner).toHaveTextContent('2 alunos estão pausados');
    });

    it('uses the singular for one paused student', () => {
      signIn({ platformPlan: makeFreePlan({ usage: { students: { active: 3, blocked: 1, cap: 3 }, aiActions: { total: 0, byStudent: [] } } }) });
      const { container } = renderBanner();

      expect(container.querySelector(`.${DS.Banner}`)).toHaveTextContent('1 aluno está pausado');
    });

    it('opens /assinatura from "Escolher alunos ativos", which is not a primary button', async () => {
      signIn({ platformPlan: makeFreePlan() });
      const { container } = renderBanner();

      const banner = container.querySelector(`.${DS.Banner}`);
      expect(within(banner).getByRole('button', { name: 'Escolher alunos ativos' })).toHaveClass('btn--secondary');
      expect(banner.querySelector('.btn--primary')).not.toBeInTheDocument();
      await expectActionOpensAssinatura(banner, 'Escolher alunos ativos');
    });
  });

  describe('nothing to say', () => {
    it('renders nothing for a paying trainer with no paused student', () => {
      signIn({ platformPlan: makePlan() });
      const { container } = renderBanner();

      expect(container.querySelector(`.${DS.Banner}`)).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it.each([
      ['trial', () => makeTrialPlan({ billingEnabled: false })],
      ['beta with an end date', () => makeBetaPlan({ billingEnabled: false })],
      ['past due', () => makePlan({ billingEnabled: false, status: 'PAST_DUE' })],
      ['blocked students', () => makeFreePlan({ billingEnabled: false })],
    ])('renders nothing while billing is off (%s)', (_label, buildPlan) => {
      signIn({ platformPlan: buildPlan() });
      const { container } = renderBanner();

      expect(container.querySelector(`.${DS.Banner}`)).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('renders nothing when the plan does not say whether billing is on', () => {
      const plan = makeTrialPlan();
      delete plan.billingEnabled;
      signIn({ platformPlan: plan });
      const { container } = renderBanner();

      expect(container.querySelector(`.${DS.Banner}`)).not.toBeInTheDocument();
    });

    it('renders nothing for a nutritionist-only user, who has no platform plan', () => {
      signIn({ roles: ['NUTRITIONIST'], platformPlan: undefined });
      const { container } = renderBanner();

      expect(container.querySelector(`.${DS.Banner}`)).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('renders nothing for a user without the trainer role even if a plan is cached', () => {
      signIn({ roles: ['NUTRITIONIST'], platformPlan: makeTrialPlan() });
      const { container } = renderBanner();

      expect(container.querySelector(`.${DS.Banner}`)).not.toBeInTheDocument();
    });
  });
});
