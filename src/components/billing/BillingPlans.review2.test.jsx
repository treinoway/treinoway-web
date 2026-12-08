import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import BillingPlans from './BillingPlans';
import { makePlan, makeBetaPlan, makeTrialPlan, makeFreePlan, makeCatalog } from '../../test/platformPlanFixtures';

const DS = { PriceTag: 'price-tag', Segmented: 'segmented' };
const TIER_NAMES = ['Starter', 'Pro', 'Platinum', 'Diamond'];
const PIX = { billingType: 'PIX' };
const LOCKED_TO_MONTHLY = 'A mudança de plano mantém o seu ciclo atual (mensal).';
const LOCKED_TO_YEARLY = 'A mudança de plano mantém o seu ciclo atual (anual).';
const ANY_LOCK_CAPTION = /A mudança de plano mantém o seu ciclo atual/;
const FOUNDER_MONTHLY = { Starter: '19,90', Pro: '29,90', Platinum: '59,90', Diamond: '89,90' };
const FOUNDER_YEARLY = { Starter: '199,00', Pro: '299,00', Platinum: '599,00', Diamond: '899,00' };

const NON_SUBSCRIBERS = [
  ['a trial', () => makeTrialPlan()],
  ['a BETA trainer', () => makeBetaPlan()],
  ['a FREE trainer', () => makeFreePlan()],
  ['a trial with an unpaid yearly checkout', () => makeTrialPlan({ billingCycle: 'YEARLY', paymentMethod: PIX })],
  ['a FREE trainer with an unpaid monthly checkout', () => makeFreePlan({ billingCycle: 'MONTHLY', paymentMethod: PIX })],
  ['a yearly plan without a payment method (admin grant)', () => makePlan({ billingCycle: 'YEARLY', paymentMethod: null })],
];

// Renders the plans section with a loaded catalog and returns the callbacks.
const renderPlans = ({ plan = makePlan(), catalog = makeCatalog({ founder: true }), cycle = 'MONTHLY', keeping } = {}) => {
  const handlers = { onCycleChange: vi.fn(), onSubscribe: vi.fn(), onChange: vi.fn(), onKeep: vi.fn() };
  const view = render(
    <BillingPlans plan={plan} catalog={{ data: catalog, error: null, reload: vi.fn() }} cycle={cycle} keeping={keeping} {...handlers} />,
  );
  return { ...view, ...handlers, catalog };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

// PriceTag of the card of one tier.
const priceTagOf = (name) => cardOf(name).querySelector(`.${DS.PriceTag}`);

// Change buttons ("Mudar para X") on screen.
const changeButtons = () => screen.queryAllByRole('button', { name: /^Mudar para / });

describe('BillingPlans (review round 2)', () => {
  describe('billing cycle of a subscriber', () => {
    it.each([
      ['monthly', 'MONTHLY', 'YEARLY', LOCKED_TO_MONTHLY],
      ['yearly', 'YEARLY', 'MONTHLY', LOCKED_TO_YEARLY],
    ])('disables every "Mudar para" while a %s subscriber looks at the other cycle', async (_label, ownCycle, otherCycle) => {
      const user = userEvent.setup();
      const { onChange, onSubscribe } = renderPlans({ plan: makePlan({ billingCycle: ownCycle }), cycle: otherCycle });

      expect(changeButtons()).toHaveLength(3);
      for (const name of ['Starter', 'Pro', 'Diamond']) {
        const change = within(cardOf(name)).getByRole('button', { name: `Mudar para ${name}` });
        expect(change).toBeDisabled();
        expect(change).toHaveClass('btn', 'btn--secondary');
        await user.click(change);
      }
      expect(onChange).not.toHaveBeenCalled();
      expect(onSubscribe).not.toHaveBeenCalled();
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
    });

    it.each([
      ['monthly', 'MONTHLY', 'YEARLY', LOCKED_TO_MONTHLY, LOCKED_TO_YEARLY],
      ['yearly', 'YEARLY', 'MONTHLY', LOCKED_TO_YEARLY, LOCKED_TO_MONTHLY],
    ])('explains to a %s subscriber on the other cycle that a change keeps their own cycle', (_label, ownCycle, otherCycle, caption, wrongCaption) => {
      renderPlans({ plan: makePlan({ billingCycle: ownCycle }), cycle: otherCycle });

      const section = screen.getByRole('region', { name: 'Planos' });
      expect(within(section).getByText(caption)).toBeInTheDocument();
      expect(within(section).getAllByText(ANY_LOCK_CAPTION)).toHaveLength(1);
      expect(screen.queryByText(wrongCaption)).not.toBeInTheDocument();
    });

    it.each([
      ['monthly', 'MONTHLY'],
      ['yearly', 'YEARLY'],
    ])('enables the changes, with no caption, while a %s subscriber looks at their own cycle', async (_label, ownCycle) => {
      const user = userEvent.setup();
      const { onChange, catalog } = renderPlans({ plan: makePlan({ billingCycle: ownCycle }), cycle: ownCycle });

      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      expect(changeButtons()).toHaveLength(3);
      changeButtons().forEach((button) => expect(button).toBeEnabled());

      await user.click(screen.getByRole('button', { name: 'Mudar para Diamond' }));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(catalog.plans[3]);
    });

    it('still shows the prices of the cycle on screen, inside each PriceTag, while the changes are locked', () => {
      renderPlans({ plan: makePlan({ billingCycle: 'MONTHLY' }), cycle: 'YEARLY' });

      TIER_NAMES.forEach((name) => {
        expect(priceTagOf(name)).toHaveTextContent(new RegExp(`R\\$ ${FOUNDER_YEARLY[name]}\\s*por ano`));
        expect(priceTagOf(name)).not.toHaveTextContent('por mês');
      });
    });

    it('shows monthly prices inside each PriceTag to a yearly subscriber who selected the monthly cycle', () => {
      renderPlans({ plan: makePlan({ billingCycle: 'YEARLY', priceAmount: 599 }), cycle: 'MONTHLY' });

      TIER_NAMES.forEach((name) => {
        expect(priceTagOf(name)).toHaveTextContent(new RegExp(`R\\$ ${FOUNDER_MONTHLY[name]}\\s*por mês`));
        expect(priceTagOf(name)).not.toHaveTextContent('por ano');
      });
    });

    it('asks for the other cycle through the switch, which stays usable while the changes are locked', async () => {
      const user = userEvent.setup();
      const { onCycleChange } = renderPlans({ plan: makePlan({ billingCycle: 'YEARLY' }), cycle: 'MONTHLY' });

      const cycleSwitch = screen.getByRole('tablist', { name: 'Ciclo de cobrança' });
      expect(cycleSwitch).toHaveClass(DS.Segmented);
      expect(within(cycleSwitch).getByRole('tab', { name: 'Mensal' })).toHaveAttribute('aria-selected', 'true');
      await user.click(within(cycleSwitch).getByRole('tab', { name: 'Anual' }));

      expect(onCycleChange).toHaveBeenCalledTimes(1);
      expect(onCycleChange).toHaveBeenCalledWith('YEARLY');
    });

    it('does not lock a subscriber whose plan has no cycle: no caption and enabled changes on both cycles', () => {
      const { unmount } = renderPlans({ plan: makePlan({ billingCycle: null }), cycle: 'YEARLY' });
      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      changeButtons().forEach((button) => expect(button).toBeEnabled());
      unmount();

      renderPlans({ plan: makePlan({ billingCycle: null }), cycle: 'MONTHLY' });
      expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
      expect(changeButtons()).toHaveLength(3);
      changeButtons().forEach((button) => expect(button).toBeEnabled());
    });

    it('keeps "Manter Platinum" usable on the other cycle while a change is pending', () => {
      renderPlans({ plan: makePlan({ billingCycle: 'MONTHLY', pendingTier: 'PRO' }), cycle: 'YEARLY' });

      expect(screen.getByText(LOCKED_TO_MONTHLY)).toBeInTheDocument();
      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Manter Platinum' })).toBeEnabled();
      changeButtons().forEach((button) => expect(button).toBeDisabled());
    });
  });

  describe('billing cycle of a non-subscriber', () => {
    it.each(NON_SUBSCRIBERS)('never shows the caption and keeps "Assinar" enabled on both cycles for %s', (_label, buildPlan) => {
      ['MONTHLY', 'YEARLY'].forEach((cycle) => {
        const { unmount } = renderPlans({ plan: buildPlan(), catalog: makeCatalog(), cycle });

        expect(screen.queryByText(ANY_LOCK_CAPTION)).not.toBeInTheDocument();
        TIER_NAMES.forEach((name) => {
          expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
        });
        expect(changeButtons()).toHaveLength(0);
        unmount();
      });
    });

    it('opens the checkout of the picked plan from the yearly cycle', async () => {
      const user = userEvent.setup();
      const { onSubscribe, onChange, catalog } = renderPlans({ plan: makeTrialPlan(), catalog: makeCatalog(), cycle: 'YEARLY' });

      await user.click(screen.getByRole('button', { name: 'Assinar Pro' }));

      expect(onSubscribe).toHaveBeenCalledTimes(1);
      expect(onSubscribe).toHaveBeenCalledWith(catalog.plans[1]);
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('"Manter" while the request runs', () => {
    it('reads "Carregando..." and cannot be pressed while keeping', async () => {
      const user = userEvent.setup();
      const { onKeep, onChange, container } = renderPlans({ plan: makePlan({ pendingTier: 'PRO' }), keeping: true });

      const current = cardOf('Platinum');
      const busy = within(current).getByRole('button', { name: 'Carregando...' });
      expect(busy).toBeDisabled();
      expect(busy).toHaveClass('btn', 'btn--secondary');
      expect(within(current).getAllByRole('button')).toHaveLength(1);
      expect(screen.queryByRole('button', { name: /^Manter / })).not.toBeInTheDocument();
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(0);

      await user.click(busy);

      expect(onKeep).not.toHaveBeenCalled();
      expect(onChange).not.toHaveBeenCalled();
    });

    it('leaves the other cards as they were while keeping: disabled changes, the pending badge', () => {
      renderPlans({ plan: makePlan({ pendingTier: 'PRO' }), keeping: true });

      expect(changeButtons()).toHaveLength(3);
      changeButtons().forEach((button) => expect(button).toBeDisabled());
      expect(within(cardOf('Pro')).getByText('Mudança pendente')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Carregando...' })).toHaveLength(1);
    });

    it.each([
      ['keeping is false', false],
      ['keeping is not given', undefined],
    ])('reads "Manter Platinum" and can be pressed when %s', async (_label, keeping) => {
      const user = userEvent.setup();
      const { onKeep } = renderPlans({ plan: makePlan({ pendingTier: 'PRO' }), keeping });

      const keep = within(cardOf('Platinum')).getByRole('button', { name: 'Manter Platinum' });
      expect(keep).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Carregando...' })).not.toBeInTheDocument();

      await user.click(keep);

      expect(onKeep).toHaveBeenCalledTimes(1);
    });

    it('does not turn "Seu plano" into a busy button when nothing is pending', () => {
      renderPlans({ plan: makePlan(), keeping: true });

      expect(within(cardOf('Platinum')).getByRole('button', { name: 'Seu plano' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Carregando...' })).not.toBeInTheDocument();
    });
  });
});
