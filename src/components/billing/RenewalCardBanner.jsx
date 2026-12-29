import PropTypes from 'prop-types';
import Banner from '../ds/Banner';
import { CardStatus } from '../../constants/platformPlan';
import { formatPlanDate, getTierLabel } from '../../utils/platformPlan';
import { t, tf } from '../../i18n';

const TEXT_KEY = {
  [CardStatus.MISSING]: 'billing.reactivate.cardMissing',
  [CardStatus.EXPIRING]: 'billing.reactivate.cardExpiring',
};

// Warning after a reactivation that no saved card can pay the renewal (none, or one that expires before it), with the way into the payment portal.
const RenewalCardBanner = ({ cardStatus, tier, nextChargeAt, last4, onManagePayment, managingPayment, onDismiss }) => (
  <Banner
    tone="warning"
    onDismiss={onDismiss}
    action={(
      <div className="ds-banner__actions">
        <button type="button" className="btn btn--secondary" onClick={onManagePayment} disabled={managingPayment}>
          {managingPayment ? t('billing.loading') : t('billing.summary.managePayment')}
        </button>
      </div>
    )}
  >
    {tf(TEXT_KEY[cardStatus], { plan: getTierLabel(tier), date: formatPlanDate(nextChargeAt), last4 })}
  </Banner>
);

RenewalCardBanner.propTypes = {
  cardStatus: PropTypes.oneOf([CardStatus.MISSING, CardStatus.EXPIRING]).isRequired,
  tier: PropTypes.string.isRequired,
  nextChargeAt: PropTypes.string,
  last4: PropTypes.string,
  onManagePayment: PropTypes.func.isRequired,
  managingPayment: PropTypes.bool.isRequired,
  onDismiss: PropTypes.func.isRequired,
};

export default RenewalCardBanner;
