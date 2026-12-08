import { useState } from 'react';
import PropTypes from 'prop-types';
import { Navigate } from 'react-router-dom';
import { CircleAlert, CreditCard } from 'lucide-react';
import ConfirmDialog from '../components/ds/ConfirmDialog';
import EmptyBlock from '../components/ds/EmptyBlock';
import Modal from '../components/ds/Modal';
import BillingSummary from '../components/billing/BillingSummary';
import BillingPlans from '../components/billing/BillingPlans';
import BillingCharges from '../components/billing/BillingCharges';
import CheckoutModal from '../components/billing/CheckoutModal';
import ActiveStudentsModal from '../components/billing/ActiveStudentsModal';
import PaymentInstructions from '../components/billing/PaymentInstructions';
import useBillingData from '../hooks/useBillingData';
import usePlanActions from '../hooks/usePlanActions';
import useActiveStudentsChooser from '../hooks/useActiveStudentsChooser';
import { canCancelPlan, getInitialCycle, getPaymentTitle, isChargeDeferred, isCheckoutDiscardable } from '../utils/platformPlan';
import { isNative } from '../platform';
import { t } from '../i18n';

// Header of the subscription page.
const BillingHeader = () => (
  <header className="ds-page-header">
    <div className="ds-page-header__heading">
      <CreditCard size={24} strokeWidth={2} aria-hidden="true" />
      <h1 className="ds-page-header__title type-h1">{t('billing.pageTitle')}</h1>
    </div>
  </header>
);

// Subscription page of the trainer, once the plan is loaded: summary, plans, charges and their dialogs.
const BillingContent = ({ data, purchasesHidden }) => {
  const plan = data.plan.data;
  const [cycle, setCycle] = useState(() => getInitialCycle(plan));
  const [checkout, setCheckout] = useState(null);
  const actions = usePlanActions({ plan, onDone: data.refresh });
  const chooser = useActiveStudentsChooser({ onSaved: data.refresh });
  const canCancel = canCancelPlan(plan, purchasesHidden);
  // why: a plan bought during the beta has its first invoice paid, so it is cancelled like a subscription, never discarded like an unpaid checkout.
  const cancelLabel = isCheckoutDiscardable(plan) ? t('billing.summary.discard') : undefined;
  const chargeDeferred = isChargeDeferred(plan);
  const handlePaid = () => {
    actions.closeChangePayment();
    data.refresh();
  };

  const paidFooter = (
    <button type="button" className="btn btn--secondary" onClick={handlePaid}>{t('billing.payment.done')}</button>
  );

  const handleCheckoutClose = () => {
    if (checkout.created) data.refresh();
    setCheckout(null);
  };

  return (
    <div className="billing-page">
      <BillingHeader />
      <BillingSummary
        plan={plan}
        onCancel={canCancel ? actions.requestCancel : undefined}
        cancelLabel={cancelLabel}
        onChooseActive={chooser.open}
        choosing={chooser.opening}
      />
      {!purchasesHidden && (
        <BillingPlans
          plan={plan}
          catalog={data.catalog}
          cycle={cycle}
          onCycleChange={setCycle}
          onSubscribe={(catalogPlan) => setCheckout({ plan: catalogPlan, created: false })}
          onChange={(catalogPlan) => actions.requestChange(catalogPlan.tier)}
          onKeep={actions.keepPlan}
          keeping={actions.keeping}
        />
      )}
      {data.payments.length > 0 && <BillingCharges payments={data.payments} showLinks={!purchasesHidden} />}
      {checkout && (
        <CheckoutModal
          plan={checkout.plan}
          initialCycle={cycle}
          chargeDeferred={chargeDeferred}
          onClose={handleCheckoutClose}
          onCheckoutCreated={() => setCheckout((prev) => ({ ...prev, created: true }))}
        />
      )}
      {actions.changePayment && (
        <Modal title={getPaymentTitle(actions.changePayment)} onClose={actions.closeChangePayment} footer={paidFooter}>
          <PaymentInstructions payment={actions.changePayment} />
        </Modal>
      )}
      {chooser.students && (
        <ActiveStudentsModal
          students={chooser.students}
          cap={plan.usage?.students?.cap ?? plan.limits?.studentCap}
          saving={chooser.saving}
          onClose={chooser.close}
          onSave={chooser.save}
        />
      )}
      {actions.dialogProps && <ConfirmDialog {...actions.dialogProps} />}
    </div>
  );
};

BillingContent.propTypes = {
  data: PropTypes.shape({
    plan: PropTypes.shape({ data: PropTypes.object }).isRequired,
    catalog: PropTypes.object.isRequired,
    payments: PropTypes.array.isRequired,
    refresh: PropTypes.func.isRequired,
  }).isRequired,
  purchasesHidden: PropTypes.bool.isRequired,
};

// Full-page loading state shown while the plan is read.
const BillingLoading = () => (
  <div className="loading-screen">
    <span className="loading-text type-body">{t('billing.loading')}</span>
  </div>
);

// Subscription page: loads the plan, then shows it, or sends the trainer home when billing is off for them. The Teufit Coach build hides every purchase control.
const Assinatura = () => {
  const purchasesHidden = isNative();
  const data = useBillingData({ withCatalog: !purchasesHidden });

  if (data.plan.loading) return <BillingLoading />;

  if (data.plan.error) {
    return (
      <EmptyBlock
        icon={CircleAlert}
        role="alert"
        title={t('billing.loadErrorTitle')}
        description={data.plan.error}
        actionLabel={t('billing.retry')}
        onAction={() => data.plan.reload()}
      />
    );
  }

  if (!data.billingOn) return <Navigate to="/" replace />;

  return <BillingContent data={data} purchasesHidden={purchasesHidden} />;
};

export default Assinatura;
