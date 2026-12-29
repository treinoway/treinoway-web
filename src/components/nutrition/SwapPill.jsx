import PropTypes from 'prop-types';
import { countLabel } from '../../utils/nutritionFormat';

// Pill of an item's swaps: "N trocas" (filled while open) or the dashed "+ Troca".
const SwapPill = ({ item, open, onToggle }) => {
  const count = item.substitutes.length;
  const empty = count === 0;
  return (
    <button
      type="button"
      className={`nutri-pill${empty ? ' nutri-pill--empty' : ''}${open ? ' nutri-pill--open' : ''}`}
      aria-expanded={open}
      onClick={() => onToggle(item.id)}
    >
      {empty ? '+ Troca' : countLabel(count, 'troca', 'trocas')}
    </button>
  );
};

SwapPill.propTypes = {
  item: PropTypes.object.isRequired,
  open: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
};

export default SwapPill;
