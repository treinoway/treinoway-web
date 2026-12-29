import { render, screen } from '../../test/test-utils';
import BillingPlans from './BillingPlans';
import { makeCatalog, makePlan, pinBillingClock } from '../../test/platformPlanFixtures';

const CAPTION = 'Para trocar de plano, reative a assinatura.';

// Renders the plans section of a STARTER subscriber who cancelled, with an upgrade amount already known.
const renderPlans = (overrides = {}) => render(
  <BillingPlans
    plan={makePlan({ tier: 'STARTER', cancelAtPeriodEnd: true, currentPeriodEnd: '2027-01-29T15:00:00.000Z', ...overrides })}
    catalog={{ data: makeCatalog(), error: null, reload: vi.fn() }}
    cycle="MONTHLY"
    onCycleChange={vi.fn()}
    onSubscribe={vi.fn()}
    onChange={vi.fn()}
    upgradePreviews={{ PRO: { status: 'ready', amount: 59.92 } }}
  />,
);

describe('BillingPlans: cancelled plan', () => {
  beforeEach(() => {
    pinBillingClock();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('says in a caption why the plan buttons are disabled', () => {
    renderPlans();

    expect(screen.getByText(CAPTION)).toHaveClass('billing-section__text', 'type-caption');
    expect(screen.getByRole('button', { name: 'Mudar para Pro' })).toBeDisabled();
  });

  it('shows no amount to pay today on a card disabled by the cancellation', () => {
    renderPlans();

    expect(screen.getByRole('article', { name: 'Pro' })).not.toHaveTextContent('Hoje você paga');
  });

  it.each([
    ['not cancelled', { cancelAtPeriodEnd: false }],
    ['past due', { status: 'PAST_DUE' }],
    ['past the end of its period', { currentPeriodEnd: '2026-12-03T15:00:00.000Z' }],
  ])('does not ask to reactivate a plan %s', (_label, overrides) => {
    renderPlans(overrides);

    expect(screen.queryByText(CAPTION)).not.toBeInTheDocument();
  });
});
