import { render, screen } from '../../test/test-utils';
import StudentRelationshipMetrics from './StudentRelationshipMetrics';

const NOW = new Date('2026-10-04T12:00:00');

const SUMMARY = {
  adherence: 38,
  adherenceCompleted: 3,
  adherenceExpected: 8,
  adherenceMonth: '2026-10-01',
  previousAdherence: 85,
  previousAdherenceMonth: '2026-09-01',
};

// Renders the metrics row with an active subscription by default.
const renderMetrics = (props = {}) => render(
  <StudentRelationshipMetrics
    loading={false}
    summary={SUMMARY}
    subscription={{ id: 'sub-1', planId: 'plan-1' }}
    nextPayment={{ cycleStartDate: '2026-11-15', dueDate: '2026-11-15', cycleEndDate: '2026-12-14', effectiveStatus: 'pending' }}
    planName="Plano trimestral"
    lastWorkoutAt="2026-09-25T12:00:00"
    onAssignPlan={vi.fn()}
    {...props}
  />,
);

describe('StudentRelationshipMetrics — showPlan and the optional onAssignPlan', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it('with showPlan=false shows only adherence and last session, without the renewal figure', () => {
    renderMetrics({ showPlan: false });

    expect(screen.getByText('Aderência do mês')).toBeInTheDocument();
    expect(screen.getByText('Última sessão')).toBeInTheDocument();
    expect(screen.queryByText('Renova em')).not.toBeInTheDocument();
    expect(screen.queryByText('Plano trimestral', { exact: false })).not.toBeInTheDocument();
  });

  it('with showPlan=false and no subscription offers no "Atribuir plano" and no "Sem plano"', () => {
    renderMetrics({ showPlan: false, subscription: null, nextPayment: null });

    expect(screen.queryByText('Sem plano')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atribuir plano' })).not.toBeInTheDocument();
  });

  it('with showPlan=false keeps one skeleton for the row while loading', () => {
    renderMetrics({ showPlan: false, loading: true });

    expect(screen.getByRole('status', { name: 'Carregando indicadores' })).toBeInTheDocument();
    expect(screen.queryByText('Aderência do mês')).not.toBeInTheDocument();
  });

  it('without onAssignPlan shows "Sem plano" but no "Atribuir plano"', () => {
    renderMetrics({ subscription: null, nextPayment: null, onAssignPlan: undefined });

    expect(screen.getByText('Sem plano')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atribuir plano' })).not.toBeInTheDocument();
  });

  it('by default shows the three figures, renewal included', () => {
    renderMetrics();

    expect(screen.getByText('Aderência do mês')).toBeInTheDocument();
    expect(screen.getByText('Renova em')).toBeInTheDocument();
    expect(screen.getByText('Última sessão')).toBeInTheDocument();
  });
});
