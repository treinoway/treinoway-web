import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import BillingPlans from './BillingPlans';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan, makeCatalog } from '../../test/platformPlanFixtures';

const DS = { Badge: 'badge', PlanCard: 'plan-card' };
const TIER_NAMES = ['Starter', 'Pro', 'Platinum', 'Diamond'];
const PIX = { billingType: 'PIX' };

// Renders the plans section with a loaded catalog and returns the callbacks (`onKeep` undoes a pending change).
const renderPlans = ({ plan = makePlan(), catalog = makeCatalog({ founder: true }), cycle = 'MONTHLY' } = {}) => {
  const handlers = { onCycleChange: vi.fn(), onSubscribe: vi.fn(), onChange: vi.fn(), onKeep: vi.fn() };
  const view = render(
    <BillingPlans plan={plan} catalog={{ data: catalog, error: null, reload: vi.fn() }} cycle={cycle} {...handlers} />,
  );
  return { ...view, ...handlers, catalog };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

// Change buttons ("Mudar para X") that can be pressed.
const enabledChangeButtons = () => screen.queryAllByRole('button', { name: /^Mudar para / }).filter((button) => !button.disabled);

describe('BillingPlans (review fixes)', () => {
  describe('unpaid checkout: not a subscriber', () => {
    it.each([
      ['a FREE trainer', () => makeFreePlan({ paymentMethod: PIX })],
      ['a BETA trainer', () => makeBetaPlan({ paymentMethod: PIX })],
      ['a DIAMOND trial', () => makeTrialPlan({ paymentMethod: PIX })],
    ])('offers "Assinar" on every card, and no "Mudar para", to %s with a payment method', (_label, buildPlan) => {
      renderPlans({ plan: buildPlan(), catalog: makeCatalog() });

      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
        expect(cardOf(name)).not.toHaveClass('plan-card--current');
      });
      expect(screen.queryByRole('button', { name: /^Mudar para / })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Seu plano' })).not.toBeInTheDocument();
    });

    it('opens the checkout, not a plan change, when a FREE trainer with an unpaid checkout picks a plan', async () => {
      const user = userEvent.setup();
      const { onSubscribe, onChange, catalog } = renderPlans({ plan: makeFreePlan({ paymentMethod: PIX }), catalog: makeCatalog() });

      await user.click(screen.getByRole('button', { name: 'Assinar Pro' }));

      expect(onSubscribe).toHaveBeenCalledTimes(1);
      expect(onSubscribe).toHaveBeenCalledWith(catalog.plans[1]);
      expect(onChange).not.toHaveBeenCalled();
    });

    it('recommends a plan with the one primary button to a FREE trainer with an unpaid checkout', () => {
      const { container } = renderPlans({ plan: makeFreePlan({ paymentMethod: PIX }), catalog: makeCatalog() });

      expect(within(cardOf('Starter')).getByRole('button', { name: 'Assinar Starter' })).toHaveClass('btn', 'btn--primary');
      expect(within(cardOf('Pro')).getByRole('button', { name: 'Assinar Pro' })).toHaveClass('btn', 'btn--secondary');
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
    });
  });

  describe('cancelled subscription', () => {
    it('offers no plan change that can be pressed while the subscription ends at the period end', async () => {
      const user = userEvent.setup();
      const { container, onChange, onSubscribe } = renderPlans({ plan: makePlan({ cancelAtPeriodEnd: true }) });

      expect(enabledChangeButtons()).toHaveLength(0);
      expect(screen.queryByRole('button', { name: /^Assinar / })).not.toBeInTheDocument();
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(0);
      for (const button of screen.queryAllByRole('button', { name: /^Mudar para / })) {
        await user.click(button);
      }
      expect(onChange).not.toHaveBeenCalled();
      expect(onSubscribe).not.toHaveBeenCalled();
    });

    it('keeps the current plan marked, with nothing to undo', () => {
      renderPlans({ plan: makePlan({ cancelAtPeriodEnd: true }) });

      expect(cardOf('Platinum')).toHaveClass(DS.PlanCard, 'plan-card--current');
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: /^Manter / })).not.toBeInTheDocument();
    });
  });

  describe('pending change', () => {
    it.each([
      ['a downgrade', 'PRO'],
      ['an upgrade', 'DIAMOND'],
    ])('disables the change button of every other card while %s is pending', async (_label, pendingTier) => {
      const user = userEvent.setup();
      const { onChange } = renderPlans({ plan: makePlan({ pendingTier }) });

      for (const name of ['Starter', 'Pro', 'Diamond']) {
        const change = within(cardOf(name)).getByRole('button', { name: `Mudar para ${name}` });
        expect(change).toBeDisabled();
        expect(change).toHaveClass('btn', 'btn--secondary');
        await user.click(change);
      }
      expect(enabledChangeButtons()).toHaveLength(0);
      expect(onChange).not.toHaveBeenCalled();
    });

    it('offers an enabled secondary "Manter Platinum" as the only button of the current card', () => {
      const { container } = renderPlans({ plan: makePlan({ pendingTier: 'PRO' }) });

      const current = cardOf('Platinum');
      expect(current).toHaveClass(DS.PlanCard, 'plan-card--current');
      const keep = within(current).getByRole('button', { name: 'Manter Platinum' });
      expect(keep).toBeEnabled();
      expect(keep).toHaveClass('btn', 'btn--secondary');
      expect(keep).not.toHaveClass('btn--primary');
      expect(within(current).getAllByRole('button')).toHaveLength(1);
      expect(screen.getAllByRole('button', { name: /^Manter / })).toHaveLength(1);
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(0);
    });

    it('names the current plan in the keep button, whichever the tier', () => {
      renderPlans({ plan: makePlan({ tier: 'PRO', pendingTier: 'STARTER' }) });

      expect(within(cardOf('Pro')).getByRole('button', { name: 'Manter Pro' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Manter Platinum' })).not.toBeInTheDocument();
    });

    it('calls onKeep, and neither onChange nor onSubscribe, from "Manter Platinum"', async () => {
      const user = userEvent.setup();
      const { onKeep, onChange, onSubscribe } = renderPlans({ plan: makePlan({ pendingTier: 'PRO' }) });

      await user.click(screen.getByRole('button', { name: 'Manter Platinum' }));

      expect(onKeep).toHaveBeenCalledTimes(1);
      expect(onChange).not.toHaveBeenCalled();
      expect(onSubscribe).not.toHaveBeenCalled();
    });

    it('keeps the warning "Mudança pendente" Badge on the card of the pending tier only', () => {
      renderPlans({ plan: makePlan({ pendingTier: 'PRO' }) });

      expect(within(cardOf('Pro')).getByText('Mudança pendente')).toHaveClass(DS.Badge, 'badge--warning');
      expect(screen.getAllByText('Mudança pendente')).toHaveLength(1);
    });

    it('offers nothing to keep while no change is pending', () => {
      renderPlans();

      expect(screen.queryByRole('button', { name: /^Manter / })).not.toBeInTheDocument();
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
      expect(enabledChangeButtons()).toHaveLength(3);
    });
  });
});
