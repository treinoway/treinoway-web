import { useCallback, useState } from 'react';

// Plan handed to an editor plus a key that changes on restore(plan), so the editor remounts with fresh forms and autosave baselines.
const useRestorablePlan = (initialPlan) => {
  const [state, setState] = useState({ plan: initialPlan, key: 0 });
  const restore = useCallback((plan) => setState((prev) => ({ plan, key: prev.key + 1 })), []);
  return { plan: state.plan, key: state.key, restore };
};

export default useRestorablePlan;
