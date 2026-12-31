import PropTypes from 'prop-types';
import { t } from '../../i18n';
import { PRESCRIPTION_COLUMNS } from '../../utils/exerciseMeta';

// Visible and accessible name of a prescription column.
const columnLabel = (column) => t(`prescriptionColumns.${column}`);

// One value of the row, named by its column; a column that does not apply keeps its space but is silent.
const ExerciseValue = ({ column, value }) => {
  const className = `exercise-values__cell exercise-values__cell--${column}`;
  if (value == null) {
    return <span className={`${className} exercise-values__cell--empty`} aria-hidden="true">–</span>;
  }
  return <span role="group" aria-label={columnLabel(column)} className={className}>{value}</span>;
};

ExerciseValue.propTypes = {
  column: PropTypes.oneOf(PRESCRIPTION_COLUMNS).isRequired,
  value: PropTypes.string,
};

ExerciseValue.defaultProps = { value: null };

// Prescription of an exercise split in the columns of ExerciseColumnsHeader; the row description repeats it for screen readers that skip a button's content.
const ExerciseValues = ({ values, descriptionId }) => (
  <>
    <span className="exercise-values">
      {PRESCRIPTION_COLUMNS.map((column) => (
        <ExerciseValue key={column} column={column} value={values[column]} />
      ))}
    </span>
    {descriptionId && (
      <span id={descriptionId} hidden>
        {PRESCRIPTION_COLUMNS
          .filter((column) => values[column] != null)
          .map((column) => `${columnLabel(column)}: ${values[column]}`)
          .join(', ')}
      </span>
    )}
  </>
);

ExerciseValues.propTypes = {
  values: PropTypes.shape({
    sets: PropTypes.string,
    reps: PropTypes.string,
    load: PropTypes.string,
    rest: PropTypes.string,
  }).isRequired,
  descriptionId: PropTypes.string,
};

ExerciseValues.defaultProps = { descriptionId: null };

// Column names above the exercise list of the open training.
export const ExerciseColumnsHeader = () => (
  <div className="exercise-columns">
    <span className="exercise-columns__name">{t('prescriptionColumns.exercise')}</span>
    {PRESCRIPTION_COLUMNS.map((column) => (
      <span key={column} className={`exercise-columns__label exercise-columns__label--${column}`}>{columnLabel(column)}</span>
    ))}
  </div>
);

export default ExerciseValues;
