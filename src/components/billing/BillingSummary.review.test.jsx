import { render, screen } from '../../test/test-utils';
import BillingSummary from './BillingSummary';
import { makeBetaPlan, makeTrialPlan } from '../../test/platformPlanFixtures';

// Renders the summary of a plan.
const renderSummary = (plan) => render(<BillingSummary plan={plan} onChooseActive={vi.fn()} choosing={false} />);

// Value shown under one labelled fact of the plan.
const factOf = (label) => screen.getByText(label).nextElementSibling;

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

describe('BillingSummary (review fixes): dates', () => {
  beforeAll(() => {
    // why: makes the local day differ from the UTC day on machines that run on UTC; where the pool ignores TZ the instant is still picked from the real offset.
    vi.stubEnv('TZ', 'America/Sao_Paulo');
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('says the trial is free until its last day in the time zone of the browser, not the UTC day', () => {
    const trialEndsAt = instantAcrossMidnight();
    renderSummary(makeTrialPlan({ trialEndsAt }));

    const price = factOf('Valor');
    expect(price).toHaveTextContent(`Grátis até ${localDay(trialEndsAt)}`);
    expect(price.textContent.includes(utcDay(trialEndsAt))).toBe(utcDay(trialEndsAt) === localDay(trialEndsAt));
  });

  it('keeps the UTC day of the beta end, a bare configured date at 00:00 UTC', () => {
    renderSummary(makeBetaPlan({ betaEndsAt: '2027-02-28T00:00:00.000Z' }));

    expect(factOf('Valor')).toHaveTextContent('Grátis até 28/02/2027');
  });
});
