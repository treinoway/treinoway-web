import { useState } from 'react';
import { getPlanCatalog } from '../api/platformPlan';
import { PlatformPlanMessageCode } from '../constants/platformPlan';
import { findPlanAboveCap } from '../utils/platformPlan';
import { extractErrorInfo } from '../i18n';
import { isNative } from '../platform';

// Turns the "student cap reached" refusal into an upgrade offer. `offerUpgradeFor(error)` resolves true when it found the next plan above the cap (kept in `offer` as `{ plan, cap }`); it resolves false for any other error, when the catalog cannot say (billing off answers 404) or in the Teufit Coach build (no purchase offers there), so the caller falls back to its error toast.
const useStudentCapUpgrade = () => {
  const [offer, setOffer] = useState(null);

  const offerUpgradeFor = async (error) => {
    if (isNative()) return false;
    const { messageCode, details } = extractErrorInfo(error);
    if (messageCode !== PlatformPlanMessageCode.STUDENT_CAP_EXCEEDED || typeof details?.cap !== 'number') return false;
    try {
      const plan = findPlanAboveCap(await getPlanCatalog(), details.cap);
      if (!plan) return false;
      setOffer({ plan, cap: details.cap });
      return true;
    } catch {
      return false;
    }
  };

  const closeOffer = () => setOffer(null);

  return { offer, offerUpgradeFor, closeOffer };
};

export default useStudentCapUpgrade;
