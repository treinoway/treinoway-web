import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import BillingPlans from './BillingPlans';
import {
  makePlan,
  makeBetaPlan,
  makeTrialPlan,
  makeFreePlan,
  makeCatalog,
} from '../../test/platformPlanFixtures';

const DS = { Badge: 'badge', Banner: 'ds-banner', PlanCard: 'plan-card', Segmented: 'segmented' };
const TIER_NAMES = ['Starter', 'Pro', 'Diamond'];
const NO_LOCK_IN = 'Sem fidelidade. Cancele quando quiser.';
const FOUNDER_IN_USE = 'Preço de Fundador: 40% de desconto do Pro em diante, enquanto você for assinante.';

// Load state of the catalog as the page hands it over.
const loaded = (catalog = makeCatalog({ founder: true })) => ({ data: catalog, error: null, reload: vi.fn() });

// Renders the plans section and returns its region with the callbacks.
const renderPlans = ({ plan = makePlan(), catalog = loaded(), cycle = 'MONTHLY' } = {}) => {
  const handlers = { onCycleChange: vi.fn(), onSubscribe: vi.fn(), onChange: vi.fn() };
  const view = render(<BillingPlans plan={plan} catalog={catalog} cycle={cycle} {...handlers} />);
  return { ...view, ...handlers, catalog, section: screen.getByRole('region', { name: 'Planos' }) };
};

// Plan card of one tier, found by its name.
const cardOf = (name) => screen.getByRole('article', { name });

describe('BillingPlans', () => {
  describe('catalog states', () => {
    it('shows "Carregando..." as a status, and no plan card, while the catalog is being read', () => {
      const { section, container } = renderPlans({ catalog: { data: null, error: null, reload: vi.fn() } });

      expect(within(section).getByRole('status')).toHaveTextContent('Carregando...');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(container.querySelector(`.${DS.PlanCard}`)).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows the catalog error in an error Banner with a secondary retry, and no plan card', () => {
      const { section } = renderPlans({ catalog: { data: null, error: 'Planos indisponíveis.', reload: vi.fn() } });

      const banner = within(section).getByRole('alert');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--error');
      expect(banner).toHaveTextContent('Planos indisponíveis.');
      expect(within(banner).getByRole('button', { name: 'Tentar novamente' })).toHaveClass('btn', 'btn--secondary');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(within(section).queryByRole('status')).not.toBeInTheDocument();
    });

    it('reads the catalog again from "Tentar novamente"', async () => {
      const user = userEvent.setup();
      const { catalog } = renderPlans({ catalog: { data: null, error: 'Planos indisponíveis.', reload: vi.fn() } });

      await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

      expect(catalog.reload).toHaveBeenCalledTimes(1);
    });

    it('shows an error Banner with a secondary retry, not the loading status, for a catalog answer without plans', async () => {
      const user = userEvent.setup();
      const { section, catalog } = renderPlans({ catalog: loaded({ trialDays: 14 }) });

      const banner = within(section).getByRole('alert');
      expect(banner).toHaveClass(DS.Banner, 'ds-banner--error');
      expect(banner.textContent.trim()).not.toBe('Tentar novamente');
      const retry = within(banner).getByRole('button', { name: 'Tentar novamente' });
      expect(retry).toHaveClass('btn', 'btn--secondary');
      expect(within(section).queryByRole('status')).not.toBeInTheDocument();
      expect(section).not.toHaveTextContent('Carregando...');
      expect(screen.queryByRole('article')).not.toBeInTheDocument();

      await user.click(retry);

      expect(catalog.reload).toHaveBeenCalledTimes(1);
    });

    it('shows the cards, and neither status nor alert, once the catalog is read', () => {
      const { section } = renderPlans();

      expect(screen.getAllByRole('article').map((card) => within(card).getByRole('heading').textContent)).toEqual(TIER_NAMES);
      expect(within(section).queryByRole('status')).not.toBeInTheDocument();
      expect(within(section).queryByRole('alert')).not.toBeInTheDocument();
    });

    it('keeps the title, the cycle switch and the guarantee note in every state', () => {
      const { section, container } = renderPlans({ catalog: { data: null, error: 'Planos indisponíveis.', reload: vi.fn() } });

      expect(section).toHaveClass('section-card');
      expect(within(section).getByRole('heading', { name: 'Planos' })).toBeInTheDocument();
      expect(within(section).getByRole('tablist', { name: 'Ciclo de cobrança' })).toBe(container.querySelector(`.${DS.Segmented}`));
      expect(section).toHaveTextContent('Garantia de 7 dias no primeiro pagamento da conta, para quem usou até 20 ações e 50 mensagens do iArnold. Pagamento com cartão de crédito.');
    });
  });

  describe('intro', () => {
    it('offers the founder price on the first subscription, and warns about Starter, to an eligible trainer not using it yet', () => {
      renderPlans({ plan: makeBetaPlan() });

      expect(screen.getByText('Preço de Fundador na primeira assinatura: 40% de desconto do Pro em diante, enquanto você for assinante. Quem começa pelo Starter não tem esse desconto depois.')).toBeInTheDocument();
      expect(screen.queryByText(FOUNDER_IN_USE)).not.toBeInTheDocument();
      expect(screen.queryByText(NO_LOCK_IN)).not.toBeInTheDocument();
    });

    it.each([
      ['still eligible', true],
      ['no longer eligible', false],
    ])('keeps the plain founder intro for a founder price in use, %s (regression guard)', (_label, eligible) => {
      const founder = { eligible, active: true, discountPercent: 40, expiresAt: null };
      const { section } = renderPlans({ plan: makePlan({ founder }) });

      expect(screen.getByText(FOUNDER_IN_USE)).toBeInTheDocument();
      expect(section).not.toHaveTextContent('primeira assinatura');
      expect(section).not.toHaveTextContent(NO_LOCK_IN);
    });

    it('uses the discount the service gives', () => {
      const founder = { eligible: true, active: false, discountPercent: 25, expiresAt: null };
      const { section } = renderPlans({ plan: makeBetaPlan({ founder }) });

      expect(section).toHaveTextContent('Preço de Fundador na primeira assinatura: 25% de desconto do Pro em diante');
    });

    it('says there is no lock-in to a trainer without the founder right', () => {
      const { section } = renderPlans({ plan: makeTrialPlan(), catalog: loaded(makeCatalog()) });

      expect(section).toHaveTextContent('Sem fidelidade. Cancele quando quiser.');
      expect(section).not.toHaveTextContent('Fundador');
    });
  });

  describe('price note', () => {
    it('has no note, and no empty note element, on a monthly plan', () => {
      const { container } = renderPlans({ plan: makeTrialPlan(), catalog: loaded(makeCatalog()) });

      TIER_NAMES.forEach((name) => expect(cardOf(name)).toHaveTextContent('por mês'));
      expect(container.querySelector('.price-tag__note')).not.toBeInTheDocument();
    });

    it('shows a founder only "Sem desconto de Fundador" on a monthly plan without the discount', () => {
      const { container } = renderPlans({ plan: makeBetaPlan() });

      const notes = [...container.querySelectorAll('.price-tag__note')];
      expect(notes.map((note) => note.textContent)).toEqual(['Sem desconto de Fundador']);
      expect(cardOf('Starter')).toContainElement(notes[0]);
    });

    it('keeps the yearly note before "Sem desconto de Fundador" for a founder', () => {
      renderPlans({ plan: makeBetaPlan(), cycle: 'YEARLY' });

      expect(cardOf('Starter')).toHaveTextContent('2 meses grátis em relação ao mensal. Sem desconto de Fundador');
    });

    it('says a yearly plan gives two months free', () => {
      renderPlans({ plan: makeTrialPlan(), catalog: loaded(makeCatalog()), cycle: 'YEARLY' });

      TIER_NAMES.forEach((name) => expect(cardOf(name)).toHaveTextContent('2 meses grátis em relação ao mensal'));
    });

    it('tells a founder that Starter, and only Starter, has no founder discount', () => {
      renderPlans({ plan: makeBetaPlan() });

      expect(cardOf('Starter')).toHaveTextContent('Sem desconto de Fundador');
      ['Pro', 'Diamond'].forEach((name) => {
        expect(cardOf(name)).not.toHaveTextContent('Sem desconto de Fundador');
      });
    });

    it('does not mention the founder discount to a trainer without the right', () => {
      renderPlans({ plan: makeTrialPlan(), catalog: loaded(makeCatalog()) });

      expect(cardOf('Starter')).not.toHaveTextContent('Fundador');
    });
  });

  describe('cycle switch', () => {
    it('marks the cycle it receives and asks the page for the other one', async () => {
      const user = userEvent.setup();
      const { onCycleChange } = renderPlans();

      expect(screen.getByRole('tab', { name: 'Mensal' })).toHaveAttribute('aria-selected', 'true');
      await user.click(screen.getByRole('tab', { name: 'Anual' }));

      expect(onCycleChange).toHaveBeenCalledTimes(1);
      expect(onCycleChange).toHaveBeenCalledWith('YEARLY');
    });
  });

  describe('pending change', () => {
    it('tags only the card of a scheduled downgrade with a brand Badge that says the day it starts', () => {
      renderPlans({ plan: makePlan({ tier: 'DIAMOND', pendingTier: 'STARTER', currentPeriodEnd: '2027-01-29T15:00:00.000Z' }) });

      const badge = within(cardOf('Starter')).getByText('Começa em 29/01/2027');
      expect(badge).toHaveClass(DS.Badge, 'badge--brand');
      expect(badge).not.toHaveClass('badge--warning');
      expect(screen.getAllByText(/^Começa /)).toHaveLength(1);
      expect(screen.queryByText('Mudança pendente')).not.toBeInTheDocument();
    });

    it('tags Diamond with the warning Badge while an upgrade to it waits for payment', () => {
      renderPlans({ plan: makePlan({ pendingTier: 'DIAMOND' }) });

      expect(within(cardOf('Diamond')).getByText('Aguardando pagamento')).toHaveClass(DS.Badge, 'badge--warning', 'badge--tag');
      expect(screen.getAllByText('Aguardando pagamento')).toHaveLength(1);
      expect(screen.queryByText('Mudança pendente')).not.toBeInTheDocument();
      expect(screen.queryByText(/^Começa /)).not.toBeInTheDocument();
      expect(within(cardOf('Pro')).getByRole('button', { name: 'Manter Pro' })).toBeEnabled();
    });

    it.each([
      ['cancelled at the period end', { cancelAtPeriodEnd: true }],
      ['past due', { status: 'PAST_DUE' }],
      ['without a period end', { currentPeriodEnd: null }],
    ])('keeps the warning "Mudança pendente" Badge for a lower tier on a plan %s', (_label, overrides) => {
      renderPlans({ plan: makePlan({ pendingTier: 'STARTER', ...overrides }) });

      expect(within(cardOf('Starter')).getByText('Mudança pendente')).toHaveClass(DS.Badge, 'badge--warning');
      expect(screen.queryByText(/^Começa /)).not.toBeInTheDocument();
    });

    it.each([
      ['of the same rank', { tier: 'PLATINUM', pendingTier: 'PRO' }, 'Pro'],
      ['to a higher plan, on a plan cancelled at the period end', { pendingTier: 'DIAMOND', cancelAtPeriodEnd: true }, 'Diamond'],
      ['to a higher plan, on a past due plan', { pendingTier: 'DIAMOND', status: 'PAST_DUE' }, 'Diamond'],
    ])('keeps "Mudança pendente", not "Aguardando pagamento", for a change %s', (_label, overrides, name) => {
      renderPlans({ plan: makePlan(overrides) });

      expect(within(cardOf(name)).getByText('Mudança pendente')).toHaveClass(DS.Badge, 'badge--warning');
      expect(screen.queryByText('Aguardando pagamento')).not.toBeInTheDocument();
    });

    it('keeps the current plan marked while the change is pending, with "Manter Pro" in place of the disabled "Seu plano"', () => {
      renderPlans({ plan: makePlan({ pendingTier: 'STARTER' }) });

      expect(cardOf('Pro')).toHaveClass('plan-card--current');
      const keep = within(cardOf('Pro')).getByRole('button', { name: 'Manter Pro' });
      expect(keep).toBeEnabled();
      expect(keep).toHaveClass('btn', 'btn--secondary');
      expect(within(cardOf('Pro')).queryByRole('button', { name: 'Seu plano' })).not.toBeInTheDocument();
    });

    it('shows no pending tag when no change is pending', () => {
      renderPlans();

      expect(screen.queryByText('Mudança pendente')).not.toBeInTheDocument();
      expect(screen.queryByText(/^Começa /)).not.toBeInTheDocument();
    });
  });

  describe('actions', () => {
    it('hands the catalog plan to onChange when a subscriber picks another plan', async () => {
      const user = userEvent.setup();
      const { onChange, onSubscribe, catalog } = renderPlans();

      await user.click(screen.getByRole('button', { name: 'Mudar para Diamond' }));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith(catalog.data.plans[2]);
      expect(onSubscribe).not.toHaveBeenCalled();
    });

    it('hands the catalog plan to onSubscribe when a non-subscriber picks a plan', async () => {
      const user = userEvent.setup();
      const { onChange, onSubscribe, catalog } = renderPlans({ plan: makeFreePlan(), catalog: loaded(makeCatalog()) });

      await user.click(screen.getByRole('button', { name: 'Assinar Pro' }));

      expect(onSubscribe).toHaveBeenCalledTimes(1);
      expect(onSubscribe).toHaveBeenCalledWith(catalog.data.plans[1]);
      expect(onChange).not.toHaveBeenCalled();
    });

    it('recommends no plan to a subscriber: no "Recomendado" tag and no primary button', () => {
      const { container } = renderPlans();

      expect(screen.queryByText('Recomendado')).not.toBeInTheDocument();
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(0);
    });

    it('tags the recommended plan of a non-subscriber with a brand Badge on the card of its primary button', () => {
      const { container } = renderPlans({ plan: makeFreePlan(), catalog: loaded(makeCatalog()) });

      const badge = within(cardOf('Starter')).getByText('Recomendado');
      expect(badge).toHaveClass(DS.Badge, 'badge--brand');
      expect(screen.getAllByText('Recomendado')).toHaveLength(1);
      expect(within(cardOf('Starter')).getByRole('button', { name: 'Assinar Starter' })).toHaveClass('btn--primary');
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
    });

    it.each([0, 3])('recommends Pro, not Starter, to a FREE trainer with the founder price and %i active students', (active) => {
      const plan = makeFreePlan({
        founder: { eligible: true, active: false, discountPercent: 40, expiresAt: null },
        usage: { students: { active, blocked: 0, cap: 3 }, aiActions: { total: 0, byStudent: [] } },
      });
      const { container } = renderPlans({ plan, catalog: loaded(makeCatalog({ founder: true })) });

      expect(within(cardOf('Pro')).getByText('Recomendado')).toHaveClass(DS.Badge, 'badge--brand');
      expect(screen.getAllByText('Recomendado')).toHaveLength(1);
      expect(within(cardOf('Pro')).getByRole('button', { name: 'Assinar Pro' })).toHaveClass('btn--primary');
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
      expect(within(cardOf('Starter')).queryByText('Recomendado')).not.toBeInTheDocument();
      expect(within(cardOf('Starter')).getByRole('button', { name: 'Assinar Starter' })).toHaveClass('btn--secondary');
    });

    it('lets a trial on Diamond limits subscribe to Diamond: no card is the current plan', () => {
      renderPlans({ plan: makeTrialPlan(), catalog: loaded(makeCatalog()) });

      expect(within(cardOf('Diamond')).getByRole('button', { name: 'Assinar Diamond' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Seu plano' })).not.toBeInTheDocument();
      TIER_NAMES.forEach((name) => expect(cardOf(name)).not.toHaveClass('plan-card--current'));
    });

    it('keeps offering "Assinar" to a trial whose checkout is still unpaid', () => {
      renderPlans({ plan: makeTrialPlan({ paymentMethod: { billingType: 'PIX' } }), catalog: loaded(makeCatalog()) });

      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
      });
      expect(screen.queryByRole('button', { name: /^Mudar para / })).not.toBeInTheDocument();
    });

    it('offers "Assinar" on every plan to a BETA trainer, whose tier is not for sale', () => {
      renderPlans({ plan: makeBetaPlan() });

      TIER_NAMES.forEach((name) => {
        expect(within(cardOf(name)).getByRole('button', { name: `Assinar ${name}` })).toBeEnabled();
      });
      expect(screen.queryByRole('button', { name: 'Seu plano' })).not.toBeInTheDocument();
    });
  });
});
