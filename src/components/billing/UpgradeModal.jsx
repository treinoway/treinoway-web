import PropTypes from 'prop-types';
import Modal from '../ds/Modal';
import PriceTag from '../ds/PriceTag';
import FeatureList from '../ds/FeatureList';
import { BillingCycle } from '../../constants/platformPlan';
import { buildPlanFeatures, getCyclePrice, getTierLabel } from '../../utils/platformPlan';
import { t, tf, tCount } from '../../i18n';

// Shown when the trainer hits the student cap: names the next plan, its monthly price and what it allows. `onUpgrade` takes the trainer to the plan change; `onClose` dismisses.
const UpgradeModal = ({ plan, cap, onClose, onUpgrade }) => {
  const planName = getTierLabel(plan.tier);
  const price = getCyclePrice(plan, BillingCycle.MONTHLY);
  const footer = (
    <>
      <button type="button" className="btn btn--secondary" onClick={onClose}>{t('billing.upgrade.dismiss')}</button>
      <button type="button" className="btn btn--primary" onClick={onUpgrade}>
        {tf('billing.upgrade.confirm', { plan: planName })}
      </button>
    </>
  );

  return (
    <Modal title={tCount('billing.upgrade.title', cap)} eyebrow={t('billing.upgrade.eyebrow')} onClose={onClose} footer={footer}>
      <div className="billing-form">
        <p className="billing-form__lead type-body">{tf('billing.upgrade.body', { plan: planName })}</p>
        <div className="billing-offer">
          <h3 className="billing-offer__title type-h4">{planName}</h3>
          <PriceTag amount={price.amount} listAmount={price.listAmount} period={price.period} />
          <FeatureList items={buildPlanFeatures(plan)} />
        </div>
      </div>
    </Modal>
  );
};

UpgradeModal.propTypes = {
  plan: PropTypes.shape({
    tier: PropTypes.string.isRequired,
    monthly: PropTypes.shape({ listAmount: PropTypes.number, amount: PropTypes.number.isRequired }).isRequired,
    limits: PropTypes.object.isRequired,
  }).isRequired,
  cap: PropTypes.number.isRequired,
  onClose: PropTypes.func.isRequired,
  onUpgrade: PropTypes.func.isRequired,
};

export default UpgradeModal;
