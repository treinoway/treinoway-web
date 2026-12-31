import PropTypes from 'prop-types';
import { tf } from '../../i18n';
import Badge from '../ds/Badge';
import StrokeMeter from '../ds/StrokeMeter';
import {
  formatAdherence,
  formatLastWorkout,
  getAdherenceTone,
  getLastWorkoutTone,
  resolveAdherence,
} from '../../utils/studentRow';
import { STUDENT_COLUMN, STUDENT_COLUMN_LABEL } from '../../constants/student';

// Modifier that turns a value to the danger colour; in next the other tones stay neutral.
const alertClass = (block, tone) => (tone === 'error' ? `${block} ${block}--alert` : block);

// Status cell in next: plain text while nothing is pending, a badge otherwise, and the blockers as text below.
export const StatusNext = ({ status, blockersLabel }) => {
  const labels = Array.isArray(blockersLabel) ? blockersLabel.filter(Boolean) : [];
  return (
    <div className="student-status-next">
      <span className="student-status-next__value">
        {status.tone === 'success' ? status.label : <Badge tone={status.tone}>{status.label}</Badge>}
      </span>
      {labels.length > 0 && (
        <span className="student-status-next__blockers type-caption">
          {labels.map((label) => <span key={label}>{label}</span>)}
        </span>
      )}
    </div>
  );
};

StatusNext.propTypes = {
  status: PropTypes.shape({ tone: PropTypes.string.isRequired, label: PropTypes.string.isRequired }).isRequired,
  blockersLabel: PropTypes.arrayOf(PropTypes.string),
};

// Strokes and count of the planned workouts.
const WorkoutsProgress = ({ completed, expected }) => (
  <span className="student-adherence-next__progress">
    <StrokeMeter
      size="sm"
      value={completed}
      total={expected}
      label={tf('students.adherenceMeter', { done: completed, total: expected })}
    />
    <span className="student-adherence-next__count type-caption">{completed}/{expected} treinos</span>
  </span>
);

WorkoutsProgress.propTypes = {
  completed: PropTypes.number.isRequired,
  expected: PropTypes.number.isRequired,
};

// Adherence cell in next: the percent (or "–") beside one stroke per planned workout and the count.
export const AdherenceNext = ({ student }) => {
  const adherence = resolveAdherence(student);
  if (adherence == null) return <span className="student-adherence-next__empty">–</span>;
  const { adherenceCompleted: completed, adherenceExpected: expected } = student;
  return (
    <span className="student-adherence-next">
      <span className={alertClass('student-adherence-next__percent', getAdherenceTone(adherence))}>
        {formatAdherence(adherence)}
      </span>
      {completed != null && expected != null && <WorkoutsProgress completed={completed} expected={expected} />}
    </span>
  );
};

AdherenceNext.propTypes = { student: PropTypes.object.isRequired };

// Last workout cell in next: the relative date, or "Nunca".
export const LastWorkoutNext = ({ lastWorkoutAt }) => (
  <span className="student-last-next" data-label={STUDENT_COLUMN_LABEL[STUDENT_COLUMN.LAST_WORKOUT]}>
    <span className={alertClass('student-last-next__value', getLastWorkoutTone(lastWorkoutAt))}>
      {formatLastWorkout(lastWorkoutAt) ?? 'Nunca'}
    </span>
  </span>
);

LastWorkoutNext.propTypes = { lastWorkoutAt: PropTypes.string };
