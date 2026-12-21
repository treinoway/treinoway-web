import { useId } from 'react';
import PropTypes from 'prop-types';
import PriceTag from './PriceTag';
import FeatureList from './FeatureList';

// Tier column of a plan picker (`.plan-card`): title with an optional badge, price (PriceTag), what it includes (FeatureList) and the action it receives. `current` outlines the plan in use.
const PlanCard = ({ title, price, features, badge, action, current = false }) => {
  const titleId = useId();
  return (
    <article className={`plan-card${current ? ' plan-card--current' : ''}`} aria-labelledby={titleId}>
      <div className="plan-card__head">
        <h3 id={titleId} className="plan-card__title type-h4">{title}</h3>
        {badge}
      </div>
      <PriceTag amount={price.amount} listAmount={price.listAmount} period={price.period} note={price.note} />
      <FeatureList items={features} />
      {action}
    </article>
  );
};

PlanCard.propTypes = {
  title: PropTypes.string.isRequired,
  price: PropTypes.shape({
    amount: PropTypes.number.isRequired,
    listAmount: PropTypes.number,
    period: PropTypes.string.isRequired,
    note: PropTypes.string,
  }).isRequired,
  features: PropTypes.arrayOf(PropTypes.string).isRequired,
  badge: PropTypes.node,
  action: PropTypes.node,
  current: PropTypes.bool,
};

export default PlanCard;
