import { useId } from 'react';
import PropTypes from 'prop-types';
import PriceTag from './PriceTag';
import FeatureList from './FeatureList';

// Tier column of a plan picker (`.plan-card`): title with an optional badge, price (PriceTag), what it includes (FeatureList) and the action it receives, with an optional `actionNote` (`title` and / or `detail`) right before it. `current` outlines the plan in use.
const PlanCard = ({ title, price, features, badge, action, actionNote, current = false }) => {
  const titleId = useId();
  return (
    <article className={`plan-card${current ? ' plan-card--current' : ''}`} aria-labelledby={titleId}>
      <div className="plan-card__head">
        <h3 id={titleId} className="plan-card__title type-h4">{title}</h3>
        {badge}
      </div>
      <PriceTag amount={price.amount} listAmount={price.listAmount} period={price.period} note={price.note} />
      <FeatureList items={features} />
      {actionNote && (
        <div className="plan-card__action-note">
          {actionNote.title && <p className="plan-card__action-note-title type-h4">{actionNote.title}</p>}
          {actionNote.detail && <p className="plan-card__action-note-detail type-caption">{actionNote.detail}</p>}
        </div>
      )}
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
  actionNote: PropTypes.shape({ title: PropTypes.string, detail: PropTypes.string }),
  current: PropTypes.bool,
};

export default PlanCard;
