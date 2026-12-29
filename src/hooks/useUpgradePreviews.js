import { useCallback, useEffect, useState } from 'react';
import { getChangePreview } from '../api/platformPlan';
import { PlanStatus, isTierDowngrade } from '../constants/platformPlan';
import { isSubscriber } from '../utils/platformPlan';

// True when the service would accept an upgrade of this plan now.
const canUpgrade = (plan) =>
  isSubscriber(plan) && plan.status !== PlanStatus.PAST_DUE && !plan.cancelAtPeriodEnd && !plan.pendingTier;

// Catalog tiers above the plan of the trainer; none while the plan cannot be upgraded or the catalog is missing.
const listUpgradeTiers = (plan, plans) => {
  if (!Array.isArray(plans) || !canUpgrade(plan)) return [];
  return plans.map(({ tier }) => tier).filter((tier) => isTierDowngrade(tier, plan.tier));
};

// Entry of a usable upgrade preview; null for anything that says no amount to pay today.
const toEntry = (preview) => {
  const usable = preview?.kind === 'UPGRADE' && Number.isFinite(preview.amount) && preview.amount >= 0;
  return usable ? { status: 'ready', amount: preview.amount } : null;
};

// Reads the entry of one tier; null when the request fails.
const loadEntry = async (tier) => {
  try {
    return toEntry(await getChangePreview(tier));
  } catch {
    return null;
  }
};

// Previews by tier: loading until a tier has an entry, absent when its entry is null.
const buildPreviews = (tiers, entries) => Object.fromEntries(
  tiers
    .map((tier) => [tier, tier in entries ? entries[tier] : { status: 'loading' }])
    .filter(([, entry]) => entry !== null),
);

// What a subscriber would pay today for each higher plan (`previews` by tier), read once per plan state; `setPreview` stores a fresher preview read elsewhere.
const useUpgradePreviews = ({ plan, plans }) => {
  const tiers = listUpgradeTiers(plan, plans);
  const tierList = tiers.join(',');
  const key = [plan.tier, plan.billingCycle, plan.currentPeriodEnd, tierList].join('|');
  const [store, setStore] = useState({ key, entries: {} });

  // why: resetting during render discards this render, so amounts of the old plan are never committed.
  if (store.key !== key) setStore({ key, entries: {} });

  useEffect(() => {
    let active = true;
    // why: an entry already there came from `setPreview`, which is newer than this read.
    const storeLoaded = (tier, entry) => setStore((current) => (
      !active || current.key !== key || tier in current.entries
        ? current
        : { key, entries: { ...current.entries, [tier]: entry } }
    ));
    tierList.split(',').filter(Boolean).forEach(async (tier) => storeLoaded(tier, await loadEntry(tier)));
    return () => { active = false; };
  }, [key, tierList]);

  const setPreview = useCallback((tier, preview) => {
    const entry = toEntry(preview);
    if (!entry) return;
    setStore((current) => (current.key === key ? { key, entries: { ...current.entries, [tier]: entry } } : current));
  }, [key]);

  return { previews: buildPreviews(tiers, store.entries), setPreview };
};

export default useUpgradePreviews;
