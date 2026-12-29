import { useState } from 'react';
import PropTypes from 'prop-types';
import { Navigate } from 'react-router-dom';
import { CircleAlert, CreditCard } from 'lucide-react';
import ConfirmDialog from '../components/ds/ConfirmDialog';
import EmptyBlock from '../components/ds/EmptyBlock';
import Banner from '../components/ds/Banner';
import BillingSummary from '../components/billing/BillingSummary';
import BillingPlans from '../components/billing/BillingPlans';
import BillingCharges from '../components/billing/BillingCharges';
import CheckoutModal from '../components/billing/CheckoutModal';
import RenewalCardBanner from '../components/billing/RenewalCardBanner';
import UpgradeChargedBanner from '../components/billing/UpgradeChargedBanner';
import ActiveStudentsModal from '../components/billing/ActiveStudentsModal';
import useBillingData from '../hooks/useBillingData';
import usePlanActions from '../hooks/usePlanActions';
import useUpgradePreviews from '../hooks/useUpgradePreviews';
import useActiveStudentsChooser from '../hooks/useActiveStudentsChooser';
import useBillingPortal from '../hooks/useBillingPortal';
import useCheckoutReturn from '../hooks/useCheckoutReturn';
import usePageRestore from '../hooks/usePageRestore';
import {
  canCancelPlan,
  getInitialCycle,
  getPendingInvoiceUrl,
  getPendingPrice,
  hasBoughtPlanDuringBeta,
  isChargeDeferred,
  isCheckoutDiscardable,
  isSubscriber,
} from '../utils/platformPlan';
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

// True when the trainer has a paid subscription whose card and invoices live at the payment provider, outside the native build.
const canManagePayment = (plan, purchasesHidden) =>
  !purchasesHidden && (isSubscriber(plan) || hasBoughtPlanDuringBeta(plan));

// Subscription page of the trainer, once the plan is loaded: summary, plans, charges and their dialogs. `confirming` shows the note of a payment the service has not confirmed yet.
const BillingContent = ({ data, purchasesHidden, confirming }) => {
  const plan = data.plan.data;
  const [cycle, setCycle] = useState(() => getInitialCycle(plan));
  const [checkout, setCheckout] = useState(null);
  const upgrades = useUpgradePreviews({ plan, plans: data.catalog.data?.plans });
  const actions = usePlanActions({ plan, onDone: data.refresh, onPreview: upgrades.setPreview });
  const chooser = useActiveStudentsChooser({ onSaved: data.refresh });
  const portal = useBillingPortal();
  usePageRestore(data.refresh);
  const canCancel = canCancelPlan(plan, purchasesHidden);
  // why: a plan bought during the beta has its first invoice paid, so it is cancelled like a subscription, never discarded like an unpaid checkout.
  const cancelLabel = isCheckoutDiscardable(plan) ? t('billing.summary.discard') : undefined;
  const chargeDeferred = isChargeDeferred(plan);
  // why: the banner takes the focus when it mounts, so it waits for the dialog to close and give the focus back.
  const chargedUpgrade = actions.dialogProps ? null : actions.chargedUpgrade;

  const canManage = canManagePayment(plan, purchasesHidden);

  const handlePayInvoice = () => {
    const invoiceUrl = getPendingInvoiceUrl(plan);
    if (invoiceUrl) window.location.assign(invoiceUrl);
    else portal.open();
  };

  const handleCheckoutCreated = () => {
    setCheckout(null);
    data.refresh();
  };

  return (
    <div className="billing-page">
      <BillingHeader />
      {chargedUpgrade && <UpgradeChargedBanner {...chargedUpgrade} onDismiss={actions.dismissChargedUpgrade} />}
      {actions.cardNotice && (
        <RenewalCardBanner
          {...actions.cardNotice}
          onManagePayment={portal.open}
          managingPayment={portal.opening}
          onDismiss={actions.dismissCardNotice}
        />
      )}
      {confirming && <Banner>{t('billing.checkoutReturn.confirming')}</Banner>}
      <BillingSummary
        plan={plan}
        pendingPrice={getPendingPrice(plan, data.catalog.data?.plans)}
        onCancel={canCancel ? actions.requestCancel : undefined}
        cancelLabel={cancelLabel}
        onManagePayment={canManage ? portal.open : undefined}
        managingPayment={portal.opening}
        onPayInvoice={canManage ? handlePayInvoice : undefined}
        onReactivate={purchasesHidden ? undefined : actions.reactivate}
        reactivating={actions.reactivating}
        onChooseActive={chooser.open}
        choosing={chooser.opening}
      />
      {!purchasesHidden && (
        <BillingPlans
          plan={plan}
          catalog={data.catalog}
          cycle={cycle}
          onCycleChange={setCycle}
          onSubscribe={(catalogPlan) => setCheckout({ plan: catalogPlan })}
          onChange={(catalogPlan) => actions.requestChange(catalogPlan.tier)}
          onKeep={actions.keepPlan}
          keeping={actions.keeping}
          upgradePreviews={upgrades.previews}
        />
      )}
      {data.payments.length > 0 && <BillingCharges payments={data.payments} showLinks={!purchasesHidden} />}
      {checkout && (
        <CheckoutModal
          plan={checkout.plan}
          initialCycle={cycle}
          chargeDeferred={chargeDeferred}
          onClose={() => setCheckout(null)}
          onCheckoutCreated={handleCheckoutCreated}
        />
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
  confirming: PropTypes.bool.isRequired,
};

// Full-page loading state shown while the plan is read.
const BillingLoading = () => (
  <div className="loading-screen">
    <span className="loading-text type-body">{t('billing.loading')}</span>
  </div>
);

// Subscription page: loads the plan, then shows it, or sends the trainer home when billing is off for them. Handles the return from the hosted checkout. The Teufit Coach build hides every purchase control.
const Assinatura = () => {
  const purchasesHidden = isNative();
  const data = useBillingData({ withCatalog: !purchasesHidden });
  const { confirming } = useCheckoutReturn({ checkoutPending: data.plan.data?.checkoutPending === true, refresh: data.refresh });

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

  return <BillingContent data={data} purchasesHidden={purchasesHidden} confirming={confirming} />;
};

export default Assinatura;
