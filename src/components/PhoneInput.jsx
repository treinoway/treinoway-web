import PropTypes from 'prop-types';
import { maskPhone } from '../utils/phone';

// Number of digits in the text.
const countDigits = (text) => text.replace(/\D/g, '').length;

// Position right after the nth digit of the text (0 when n is not positive).
const positionAfterDigit = (text, n) => {
  let position = 0;
  while (position < text.length && countDigits(text.slice(0, position)) < n) position += 1;
  return position;
};

// Writes the masked text to the input, keeping the caret next to the digit it was at.
const applyMask = (input, masked) => {
  if (masked === input.value) return;
  const digitsAfterCaret = countDigits(input.value.slice(input.selectionStart));
  const caret = positionAfterDigit(masked, countDigits(masked) - digitsAfterCaret);
  input.value = masked;
  input.setSelectionRange(caret, caret);
};

// Controlled phone field that masks Brazilian numbers while typing; onChange receives the masked string.
const PhoneInput = ({ value, onChange, ...props }) => {
  const handleChange = (e) => {
    const masked = maskPhone(e.target.value, value);
    // why: React only rewrites the DOM value when it differs, so setting it here keeps the caret in place
    applyMask(e.target, masked);
    onChange(masked);
  };

  return <input {...props} type="tel" inputMode="tel" value={value} onChange={handleChange} />;
};

PhoneInput.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};

export default PhoneInput;
