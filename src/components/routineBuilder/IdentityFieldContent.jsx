import PropTypes from 'prop-types';
import { ChevronDown } from 'lucide-react';

// Label over value of an identity field; without a value it shows the invitation to fill it.
const IdentityFieldContent = ({ label, value, emptyText, hasOptions, required }) => (
  <>
    <span className="identity-field__label">{label}{required && !value ? ' *' : ''}</span>
    <span className={`identity-field__value${value || hasOptions ? '' : ' identity-field__value--empty'}`}>
      {value || emptyText}
      {hasOptions && <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />}
    </span>
  </>
);

IdentityFieldContent.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string,
  emptyText: PropTypes.string,
  hasOptions: PropTypes.bool,
  required: PropTypes.bool,
};

IdentityFieldContent.defaultProps = { value: null, emptyText: '', hasOptions: false, required: false };

export default IdentityFieldContent;
