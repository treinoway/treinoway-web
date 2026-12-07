import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import StudentRelationshipMetrics from './StudentRelationshipMetrics';
import MetricCard from '../ds/MetricCard';
import { computedValue, lengthPx, viewportOf } from '../../test/responsive/cascade';

const MOBILE = viewportOf(375);

// Renders the relationship metrics of a student with no plan, inside the StudentDetail page wrapper.
const renderWithoutPlan = () => {
  const onAssignPlan = vi.fn();
  render(
    <div className="student-detail">
      <StudentRelationshipMetrics loading={false} summary={null} subscription={null} nextPayment={null} lastWorkoutAt={null} onAssignPlan={onAssignPlan} />
    </div>
  );
  return { onAssignPlan };
};

// Pixel value of a margin, 0 when no rule sets it.
const marginPx = (value) => (value === undefined ? 0 : lengthPx(value));

describe('StudentRelationshipMetrics "Atribuir plano" at 375px', () => {
  it('renders the action inside the plan MetricCard header and calls onAssignPlan', async () => {
    const user = userEvent.setup();
    const { onAssignPlan } = renderWithoutPlan();

    const action = screen.getByRole('button', { name: 'Atribuir plano' });
    const header = action.closest('.metric-card-header');
    expect(header).not.toBeNull();
    expect(header.closest('.metric-card')).not.toBeNull();

    await user.click(action);
    expect(onAssignPlan).toHaveBeenCalledTimes(1);
  });

  it('lets the MetricCard header wrap so the action drops below the label instead of overflowing', () => {
    renderWithoutPlan();

    const header = screen.getByRole('button', { name: 'Atribuir plano' }).closest('.metric-card-header');
    expect(computedValue(header, 'flex-wrap', MOBILE)).toBe('wrap');
  });

  it('does not pull the action past the card edge with a negative right margin on phones', () => {
    renderWithoutPlan();

    const action = screen.getByRole('button', { name: 'Atribuir plano' });
    expect(marginPx(computedValue(action, 'margin-right', MOBILE))).toBeGreaterThanOrEqual(0);
  });

  it('wraps the header of any MetricCard that carries an action', () => {
    render(<MetricCard label="Renovação" value="15/11" action={<button type="button">Ver</button>} />);

    const header = screen.getByRole('button', { name: 'Ver' }).parentElement;
    expect(header).toHaveClass('metric-card-header');
    expect(computedValue(header, 'flex-wrap', MOBILE)).toBe('wrap');
  });
});
