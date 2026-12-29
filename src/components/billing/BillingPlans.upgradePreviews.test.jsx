import { render, screen, within } from '../../test/test-utils';
import BillingPlans from './BillingPlans';
import { makeCatalog, makeFreePlan, makePlan } from '../../test/platformPlanFixtures';

const NOTE = '.plan-card__action-note';
const NOTE_TITLE = '.plan-card__action-note-title';
const NOTE_DETAIL = '.plan-card__action-note-detail';
const CHARGE_TITLE = 'Hoje você paga R$ 59,92';
const CHARGE_DETAIL = 'Diferença dos dias que faltam neste período.';
const PRO_READY = { PRO: { status: 'ready', amount: 59.92 } };

// Plans section of a monthly STARTER subscriber, with any prop replaced.
const buildPlans = (props = {}) => (
  <BillingPlans
    plan={makePlan({ tier: 'STARTER', priceAmount: 19.9 })}
    catalog={{ data: makeCatalog(), error: null, reload: vi.fn() }}
    cycle="MONTHLY"
    onCycleChange={vi.fn()}
    onSubscribe={vi.fn()}
    onChange={vi.fn()}
    {...props}
  />
);

// Note above the button of one plan card; null without one.
const noteOf = (name) => screen.getByRole('article', { name }).querySelector(NOTE);

describe('BillingPlans: what the upgrade costs today', () => {
  it('says the amount right above the change button, only on the card that has one', () => {
    const { container } = render(buildPlans({ upgradePreviews: PRO_READY }));

    const card = within(screen.getByRole('article', { name: 'Pro' }));
    expect(card.getByText(CHARGE_TITLE)).toBe(noteOf('Pro').querySelector(NOTE_TITLE));
    expect(card.getByText(CHARGE_DETAIL)).toBe(noteOf('Pro').querySelector(NOTE_DETAIL));
    expect(noteOf('Pro').nextElementSibling).toBe(card.getByRole('button', { name: 'Mudar para Pro' }));
    expect(container.querySelectorAll(NOTE)).toHaveLength(1);
  });

  it.each([
    ['nothing is due today', { status: 'ready', amount: 0 }, 'Hoje você não paga nada', NOTE_TITLE, NOTE_DETAIL],
    ['the amount is loading', { status: 'loading' }, 'Calculando o valor de hoje...', NOTE_DETAIL, NOTE_TITLE],
  ])('says so when %s, keeping the change button enabled', (_label, preview, text, shownPart, absentPart) => {
    render(buildPlans({ upgradePreviews: { DIAMOND: preview } }));

    const card = within(screen.getByRole('article', { name: 'Diamond' }));
    expect(card.getByText(text)).toBe(noteOf('Diamond').querySelector(shownPart));
    expect(noteOf('Diamond').querySelector(absentPart)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mudar para Diamond' })).toBeEnabled();
  });

  it.each([
    ['the other cycle is on screen', { cycle: 'YEARLY' }],
    ['the card is the current plan', { plan: makePlan({ tier: 'PRO' }) }],
    ['the trainer is not a subscriber', { plan: makeFreePlan() }],
  ])('drops the note when %s', (_label, props) => {
    const { container, rerender } = render(buildPlans({ upgradePreviews: PRO_READY }));
    expect(noteOf('Pro')).toBeInTheDocument();

    rerender(buildPlans({ upgradePreviews: PRO_READY, ...props }));

    expect(container.querySelector(NOTE)).not.toBeInTheDocument();
  });
});
