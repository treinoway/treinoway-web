import PropTypes from 'prop-types';

// Class of a number: danger only when it asks for action.
const countClass = (alert) => `students-filter-next__count${alert ? ' students-filter-next__count--alert' : ''}`;

// Roster numbers that also filter the list by status (UI next): toggle buttons, one pressed at a time.
const StudentsStatusFilter = ({ items, value, onChange }) => (
  <div className="students-filter-next" role="group" aria-label="Filtrar alunos">
    {items.map(({ id, label, count, support, alert }) => (
      <button
        key={id}
        type="button"
        className="students-filter-next__item"
        aria-pressed={value === id}
        onClick={() => onChange(id)}
      >
        <span className="students-filter-next__label">{label}</span>
        <span className={countClass(alert)}>{count}</span>
        <span className="students-filter-next__support type-caption">{support}</span>
      </button>
    ))}
  </div>
);

StudentsStatusFilter.propTypes = {
  items: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    count: PropTypes.number.isRequired,
    support: PropTypes.string.isRequired,
    alert: PropTypes.bool,
  })).isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};

export default StudentsStatusFilter;
