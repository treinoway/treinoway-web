import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import BillingPlans from './BillingPlans';
import { makePlan, makeBetaPlan, makeCatalog } from '../../test/platformPlanFixtures';

const DS = { PlanCard: 'plan-card', CurrentPlanCard: 'plan-card--current', Badge: 'badge', PriceTag: 'price-tag' };
const TIER_NAMES = ['Starter', 'Pro', 'Platinum', 'Diamond'];
const OTHER_TIER_NAMES = ['Starter', 'Platinum', 'Diamond'];
const PURCHASE_ACTION = /^(Assinar|Mudar para|Manter) /;
const BOUGHT_LABEL = 'Plano contratado';
const STARTS_ON = 'Começa em 30/03/2027';
const STARTS_AFTER_BETA = 'Começa depois do beta';
const CHANGE_LATER = 'Você poderá mudar de plano depois que o Pro começar.';
const ANY_CHANGE_LATER = /Você poderá mudar de plano depois que/;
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

// Renders the plans section with a loaded founder catalog and returns the callbacks.
const renderPlans = ({ plan = makeEarlyPaidBetaPlan(), cycle = 'MONTHLY' } = {}) => {
  const handlers = { onCycleChange: vi.fn(), onSubscribe: vi.fn(), onChange: vi.fn(), onKeep: vi.fn() };
  const view = render(
    <BillingPlans plan={plan} catalog={{ data: makeCatalog({ founder: true }), error: null, reload: vi.fn() }} cycle={cycle} {...handlers} />,
  );
  return { ...view, ...handlers, section: screen.getByRole('region', { name: 'Planos' }) };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

describe('BillingPlans: BETA trainer who already paid a plan', () => {
  describe('card of the bought plan', () => {
    it('marks the bought plan like a current plan: outlined PlanCard with one disabled "Plano contratado" button', () => {
      renderPlans();

      const bought = cardOf('Pro');
      expect(bought).toHaveClass(DS.PlanCard, DS.CurrentPlanCard);
      const marker = within(bought).getByRole('button', { name: BOUGHT_LABEL });
      expect(marker).toBeDisabled();
      expect(marker).toHaveClass('btn', 'btn--secondary');
      expect(marker).not.toHaveClass('btn--primary');
      expect(within(bought).getAllByRole('button')).toHaveLength(1);
    });

    it('says the day the plan starts in a tag Badge on that card only', () => {
      const { section } = renderPlans();

      const starts = within(cardOf('Pro')).getByText(STARTS_ON);
      expect(starts).toHaveClass(DS.Badge, 'badge--tag');
      expect(within(section).getAllByText(/^Começa /)).toHaveLength(1);
    });

    it('follows the bought tier and its start date', () => {
      renderPlans({ plan: makeEarlyPaidBetaPlan({ pendingTier: 'DIAMOND', currentPeriodStart: '2027-05-10T00:00:00.000Z' }) });

      expect(cardOf('Diamond')).toHaveClass(DS.CurrentPlanCard);
      expect(within(cardOf('Diamond')).getByText('Começa em 10/05/2027')).toHaveClass(DS.Badge);
      expect(within(cardOf('Diamond')).getByRole('button', { name: BOUGHT_LABEL })).toBeDisabled();
      expect(cardOf('Pro')).not.toHaveClass(DS.CurrentPlanCard);
      expect(within(cardOf('Pro')).queryByRole('button')).not.toBeInTheDocument();
    });

    it('keeps the price of the bought plan inside its PriceTag', () => {
      renderPlans();

      expect(within(cardOf('Pro')).getByRole('button', { name: BOUGHT_LABEL })).toBeInTheDocument();
      expect(cardOf('Pro').querySelector(`.${DS.PriceTag}`)).toHaveTextContent(/R\$ 29,90\s*por mês/);
    });

    it.each([
      ['missing', undefined],
      ['null', null],
      ['not a date', 'not-a-date'],
    ])('tags the card "Começa depois do beta" when currentPeriodStart is %s', (_label, currentPeriodStart) => {
      const { section } = renderPlans({ plan: makeEarlyPaidBetaPlan({ currentPeriodStart }) });

      expect(within(cardOf('Pro')).getByText(STARTS_AFTER_BETA)).toHaveClass(DS.Badge, 'badge--tag');
      expect(cardOf('Pro')).toHaveClass(DS.CurrentPlanCard);
      expect(section).not.toHaveTextContent('Começa em');
      expect(section).not.toHaveTextContent(BROKEN_VALUE);
    });
  });

  describe('no purchase or change in this state', () => {
    it.each([['MONTHLY'], ['YEARLY']])('offers no subscribe, change or keep action on any card (%s prices on screen)', (cycle) => {
      const { section } = renderPlans({ cycle });

      expect(within(section).getByRole('button', { name: BOUGHT_LABEL })).toBeDisabled();
      expect(screen.queryAllByRole('button', { name: PURCHASE_ACTION })).toHaveLength(0);
      OTHER_TIER_NAMES.forEach((name) => {
        expect(cardOf(name)).toHaveClass(DS.PlanCard);
        expect(cardOf(name)).not.toHaveClass(DS.CurrentPlanCard);
        expect(within(cardOf(name)).queryByRole('button')).not.toBeInTheDocument();
      });
    });

    it('leaves no primary button and calls no purchase callback when the marker is pressed', async () => {
      const user = userEvent.setup();
      const { container, onSubscribe, onChange, onKeep } = renderPlans();

      await user.click(within(cardOf('Pro')).getByRole('button', { name: BOUGHT_LABEL }));

      expect(container.querySelectorAll('.btn--primary')).toHaveLength(0);
      expect(onSubscribe).not.toHaveBeenCalled();
      expect(onChange).not.toHaveBeenCalled();
      expect(onKeep).not.toHaveBeenCalled();
    });

    it('shows neither the pending-change badge nor a recommended plan', () => {
      const { section } = renderPlans();

      expect(within(cardOf('Pro')).getByText(STARTS_ON)).toBeInTheDocument();
      expect(within(section).queryByText('Mudança pendente')).not.toBeInTheDocument();
      expect(within(section).queryByText('Recomendado')).not.toBeInTheDocument();
      expect(section.querySelectorAll(`.${DS.Badge}`)).toHaveLength(1);
    });

    it('explains once that the plan can be changed after it starts', () => {
      const { section } = renderPlans();

      expect(within(section).getByText(CHANGE_LATER)).toBeInTheDocument();
      expect(within(section).getAllByText(ANY_CHANGE_LATER)).toHaveLength(1);
    });

    it('names the bought tier in that caption', () => {
      const { section } = renderPlans({ plan: makeEarlyPaidBetaPlan({ pendingTier: 'PLATINUM' }) });

      expect(within(section).getByText('Você poderá mudar de plano depois que o Platinum começar.')).toBeInTheDocument();
    });

    it('still lets the trainer look at the prices of the other cycle', async () => {
      const user = userEvent.setup();
      const { onCycleChange } = renderPlans();

      expect(screen.getByText(CHANGE_LATER)).toBeInTheDocument();
      await user.click(within(screen.getByRole('tablist', { name: 'Ciclo de cobrança' })).getByRole('tab', { name: 'Anual' }));

      expect(onCycleChange).toHaveBeenCalledWith('YEARLY');
    });
  });

  describe('regression guards', () => {
    it('keeps the four "Assinar" cards of a BETA trainer who bought nothing', async () => {
      const user = userEvent.setup();
      const { section, onSubscribe } = renderPlans({ plan: makeBetaPlan() });

      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
        expect(cardOf(name)).not.toHaveClass(DS.CurrentPlanCard);
      });
      expect(within(section).queryByText(ANY_CHANGE_LATER)).not.toBeInTheDocument();
      expect(within(section).queryByText(BOUGHT_LABEL)).not.toBeInTheDocument();
      expect(within(section).queryByText(/^Começa /)).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Assinar Pro' }));

      expect(onSubscribe).toHaveBeenCalledTimes(1);
    });

    it('keeps the pending-change cards of a subscriber with a scheduled downgrade, with the keep action', async () => {
      const user = userEvent.setup();
      const { section, onKeep, onChange, onSubscribe } = renderPlans({ plan: makePlan({ tier: 'PLATINUM', pendingTier: 'PRO' }) });

      expect(cardOf('Platinum')).toHaveClass(DS.PlanCard, DS.CurrentPlanCard);
      expect(cardOf('Pro')).not.toHaveClass(DS.CurrentPlanCard);
      expect(within(cardOf('Pro')).getByText('Mudança pendente')).toHaveClass(DS.Badge, 'badge--warning');
      ['Starter', 'Pro', 'Diamond'].forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Mudar para ${name}` })).toBeDisabled();
      });
      expect(within(section).queryByText(ANY_CHANGE_LATER)).not.toBeInTheDocument();
      expect(within(section).queryByText(BOUGHT_LABEL)).not.toBeInTheDocument();
      expect(within(section).queryByText(/^Começa /)).not.toBeInTheDocument();

      await user.click(within(cardOf('Platinum')).getByRole('button', { name: 'Manter Platinum' }));

      expect(onKeep).toHaveBeenCalledTimes(1);
      expect(onChange).not.toHaveBeenCalled();
      expect(onSubscribe).not.toHaveBeenCalled();
    });

    it('keeps "Seu plano" on the card of a subscriber with nothing pending', () => {
      const { section } = renderPlans({ plan: makePlan() });

      expect(cardOf('Platinum')).toHaveClass(DS.CurrentPlanCard);
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
      expect(within(section).queryByText(BOUGHT_LABEL)).not.toBeInTheDocument();
    });
  });
});
