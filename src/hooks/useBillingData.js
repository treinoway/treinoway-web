import { useCallback } from 'react';
import useLoadResource from './useLoadResource';
import { useAuth } from '../contexts/AuthContext';
import { getPlatformPlan, getPlanCatalog, getPlanPayments } from '../api/platformPlan';
import { isBillingEnabled } from '../utils/platformPlan';

// Data of the subscription page: the plan first, then (only while billing is on) the charges and, when `withCatalog`, the purchasable plans. `refresh()` re-reads plan and charges without the loading state and refreshes the signed-in user, whose `/me` plan feeds the sidebar and banners.
const useBillingData = ({ withCatalog }) => {
  const { refreshUser } = useAuth();
  const plan = useLoadResource(getPlatformPlan, 'plan');
  const billingOn = isBillingEnabled(plan.data);
  const catalog = useLoadResource(getPlanCatalog, 'catalog', { enabled: billingOn && withCatalog });
  const payments = useLoadResource(getPlanPayments, 'payments', { enabled: billingOn });
  const reloadPlan = plan.reload;
  const reloadPayments = payments.reload;

  const refresh = useCallback(() => Promise.allSettled([
    reloadPlan({ silent: true }),
    billingOn ? reloadPayments({ silent: true }) : null,
    refreshUser?.(),
  ]), [reloadPlan, reloadPayments, billingOn, refreshUser]);

  return { plan, catalog, payments: payments.data ?? [], billingOn, refresh };
};

export default useBillingData;
