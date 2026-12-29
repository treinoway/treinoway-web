import { useMemo } from 'react';
import { useToast } from '../contexts/ToastContext';
import { translateError } from '../i18n';

// Builds runMutation(request) (toasts errors, returns null), its throwing twin applyLatest(request) and settled() (resolves once no request is in flight); only the latest issued response is applied.
const createRunner = (setPlan, showToast) => {
  let issued = 0;
  const pending = new Set();

  const applyLatest = async (request) => {
    issued += 1;
    const ticket = issued;
    const call = request();
    pending.add(call);
    try {
      const updated = await call;
      if (ticket === issued) setPlan(updated);
      return updated;
    } finally {
      pending.delete(call);
    }
  };

  const runMutation = async (request) => {
    try {
      return await applyLatest(request);
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
      return null;
    }
  };

  const settled = async () => {
    while (pending.size > 0) await Promise.allSettled([...pending]);
  };

  return Object.assign(runMutation, { applyLatest, settled });
};

// Returns runMutation(request): applies the returned plan (older responses are dropped), or toasts the API error and returns null; runMutation.settled() waits for the requests in flight.
const usePlanMutation = (setPlan) => {
  const { showToast } = useToast();
  return useMemo(() => createRunner(setPlan, showToast), [setPlan, showToast]);
};

export default usePlanMutation;
