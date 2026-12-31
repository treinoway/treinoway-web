import PropTypes from 'prop-types';

// Strokes to draw and to fill: one per planned item, scaled down to `max`; partial progress is never shown as none or complete.
const countStrokes = (value, total, max) => {
  const strokes = Math.min(Math.ceil(total), max);
  if (value <= 0) return { strokes, filled: 0 };
  if (value >= total) return { strokes, filled: strokes };
  const scaled = Math.round((value / total) * strokes);
  return { strokes, filled: Math.max(1, Math.min(strokes - 1, scaled)) };
};

/**
 * Row of slanted strokes, one per planned item and filled for the done ones (UI next only).
 * @param {object} props
 * @param {number} props.value - done items
 * @param {number} props.total - planned items; use 100 for a percentage
 * @param {number} [props.max] - most strokes drawn; a larger total is scaled to it
 * @param {string} [props.label] - accessible name; without it the meter is decorative
 * @param {'sm'|'md'} [props.size] - sm for table rows and cards, md for summaries
 * @returns {JSX.Element|null} the meter, or null when there is nothing planned or no value
 */
const StrokeMeter = ({ value, total, max = 20, label, size = 'md' }) => {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return null;
  const { strokes, filled } = countStrokes(value, total, max);
  const accessibility = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' };

  return (
    <span className={`stroke-meter stroke-meter--${size}`} {...accessibility}>
      {Array.from({ length: strokes }, (_, index) => (
        <span key={index} className={`stroke-meter__stroke${index < filled ? ' stroke-meter__stroke--on' : ''}`} />
      ))}
    </span>
  );
};

StrokeMeter.propTypes = {
  value: PropTypes.number,
  total: PropTypes.number,
  max: PropTypes.number,
  label: PropTypes.string,
  size: PropTypes.oneOf(['sm', 'md']),
};

export default StrokeMeter;
