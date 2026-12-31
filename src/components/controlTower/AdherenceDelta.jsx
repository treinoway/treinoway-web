import PropTypes from 'prop-types';
import { TrendingDown, TrendingUp } from 'lucide-react';

const DELTA_ICON = { up: TrendingUp, down: TrendingDown };

// Month-over-month change of the adherence: the sign and the arrow carry the direction, never the colour.
const AdherenceDelta = ({ text, direction }) => {
  const Icon = DELTA_ICON[direction];
  return (
    <span className="control-tile-delta">
      {Icon && <Icon size={16} strokeWidth={2} aria-hidden="true" />}
      <span>{text}</span>
    </span>
  );
};

AdherenceDelta.propTypes = {
  text: PropTypes.string.isRequired,
  direction: PropTypes.oneOf(['up', 'down', 'neutral']).isRequired,
};

export default AdherenceDelta;
