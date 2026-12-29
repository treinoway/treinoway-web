import { render, screen } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makeBetaPlan, makeTrialPlan } from '../../test/platformPlanFixtures';

const CARD = { billingType: 'CREDIT_CARD' };

const MISSING_DATES = [
  ['null', null],
  ['undefined', undefined],
  ['an empty string', ''],
  ['text that is not a date', 'not-a-date'],
  ['an impossible date', '2026-13-45T00:00:00.000Z'],
];

// Renders the summary of a plan.
const renderSummary = (plan) => render(<BillingSummary plan={plan} onChooseActive={vi.fn()} choosing={false} />);

// Text shown under one labelled fact of the plan.
const factText = (label) => screen.getByText(label).nextElementSibling.textContent;

describe('BillingSummary (review round 2): free plan without a usable end date', () => {
  it.each(MISSING_DATES)('says only "Grátis" for a trial whose end is %s', (_label, trialEndsAt) => {
    renderSummary(makeTrialPlan({ trialEndsAt }));

    expect(factText('Valor')).toBe('Grátis');
    expect(factText('Próxima cobrança')).toBe('Sem cobrança no teste');
  });

  it.each(MISSING_DATES)('says "Grátis durante o beta" for a BETA plan whose end is %s', (_label, betaEndsAt) => {
    renderSummary(makeBetaPlan({ betaEndsAt }));

    expect(factText('Valor')).toBe('Grátis durante o beta');
    expect(factText('Próxima cobrança')).toBe('Sem cobrança no beta');
  });

  it.each(MISSING_DATES)('never shows "até", a dash or "Invalid Date" in the summary when the end is %s', (_label, endsAt) => {
    const { container, unmount } = renderSummary(makeTrialPlan({ trialEndsAt: endsAt }));
    expect(container).not.toHaveTextContent(/Grátis até|Invalid Date/);
    expect(factText('Valor')).not.toContain('-');
    unmount();

    const beta = renderSummary(makeBetaPlan({ betaEndsAt: endsAt }));
    expect(beta.container).not.toHaveTextContent(/Grátis até|Invalid Date/);
    expect(factText('Valor')).not.toContain('-');
  });

  it('ignores a valid trial end on a BETA plan without a beta end: still "Grátis durante o beta"', () => {
    renderSummary(makeBetaPlan({ betaEndsAt: null, trialEndsAt: '2026-12-13T15:00:00.000Z' }));

    expect(factText('Valor')).toBe('Grátis durante o beta');
  });

  it('says "Grátis durante o beta" for a BETA plan still marked as trialing, without any end date', () => {
    renderSummary(makeBetaPlan({ status: 'TRIALING', betaEndsAt: null, trialEndsAt: null }));

    expect(factText('Valor')).toBe('Grátis durante o beta');
  });

  it('keeps "Grátis" for a trial without an end date that has an unpaid checkout', () => {
    renderSummary(makeTrialPlan({ trialEndsAt: null, paymentMethod: CARD }));

    expect(factText('Valor')).toBe('Grátis');
    expect(factText('Forma de pagamento')).toBe('Cartão de crédito');
  });

  it('keeps the dated copy when the end date is valid', () => {
    const { unmount } = renderSummary(makeBetaPlan({ betaEndsAt: '2027-02-28T00:00:00.000Z' }));
    expect(factText('Valor')).toBe('Grátis até 28/02/2027');
    unmount();

    renderSummary(makeTrialPlan({ trialEndsAt: new Date(2026, 11, 13, 12, 0).toISOString() }));
    expect(factText('Valor')).toBe('Grátis até 13/12/2026');
  });
});
