import PropTypes from 'prop-types';
import { formatCurrencyBRL } from '../../utils/currencyFormat';

// Price of a plan (`.price-tag`): amount in BRL with its period ("por mês"), the list price struck through when it is higher than the amount, and an optional note under the price.
const PriceTag = ({ amount, listAmount, period, note }) => {
  const hasDiscount = typeof listAmount === 'number' && listAmount > amount;
  return (
    <div className="price-tag">
      <div className="price-tag__line">
        {hasDiscount && <del className="price-tag__old type-body">{formatCurrencyBRL(listAmount)}</del>}
        <span className="price-tag__amount type-h2">{formatCurrencyBRL(amount)}</span>
        <span className="price-tag__period type-body">{period}</span>
      </div>
      {note && <span className="price-tag__note type-caption">{note}</span>}
    </div>
  );
};

PriceTag.propTypes = {
  amount: PropTypes.number.isRequired,
  listAmount: PropTypes.number,
  period: PropTypes.string.isRequired,
  note: PropTypes.string,
};

export default PriceTag;
