import PropTypes from 'prop-types';
import Badge from './ds/Badge';

// Title of a profile section with its "Completo" / "Incompleto" tag.
export const ProfileSectionHeader = ({ title, emptyCount }) => (
  <div className="profile-section-header">
    <h3 className="type-h4">{title}</h3>
    {emptyCount === 0
      ? <Badge tone="success" variant="tag">Completo</Badge>
      : <Badge tone="warning" variant="tag">Incompleto</Badge>}
  </div>
);

ProfileSectionHeader.propTypes = {
  title: PropTypes.string.isRequired,
  emptyCount: PropTypes.number.isRequired,
};

// Read view of a profile section as a label/value grid; items without a value are left out.
export const ProfileInfoGrid = ({ items }) => {
  const filled = items.filter((item) => item.value);
  if (filled.length === 0) return null;
  return (
    <dl className="info-grid">
      {filled.map(({ label, value }) => (
        <div key={label} className="info-grid__item">
          <dt className="info-grid__label type-caption">{label}</dt>
          <dd className="info-grid__value type-body">{value}</dd>
        </div>
      ))}
    </dl>
  );
};

ProfileInfoGrid.propTypes = {
  items: PropTypes.arrayOf(PropTypes.shape({
    label: PropTypes.string.isRequired,
    value: PropTypes.string,
  })).isRequired,
};

// How many fields of a profile section are still empty; renders nothing when all are filled.
export const ProfileEmptySummary = ({ count }) => {
  if (count === 0) return null;
  return (
    <p className="info-empty-summary type-body">
      {count} {count === 1 ? 'campo não preenchido' : 'campos não preenchidos'}
    </p>
  );
};

ProfileEmptySummary.propTypes = { count: PropTypes.number.isRequired };
