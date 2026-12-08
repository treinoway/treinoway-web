import PropTypes from 'prop-types';
import { Check } from 'lucide-react';

/** Check rows of what a plan includes (`.feature-list`); renders nothing without items. */
const FeatureList = ({ items }) => {
  if (items.length === 0) return null;
  return (
    <ul className="feature-list">
      {items.map((item) => (
        <li key={item} className="feature-list__item type-body">
          <span className="feature-list__icon">
            <Check size={16} strokeWidth={2} aria-hidden="true" />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
};

FeatureList.propTypes = {
  items: PropTypes.arrayOf(PropTypes.string).isRequired,
};

export default FeatureList;
