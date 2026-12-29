import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../contexts/ToastContext';
import { t } from '../i18n';

const CHECKOUT_PARAM = 'checkout';
const SUCCESS = 'success';
const POLL_INTERVAL_MS = 2500;
const MAX_POLLS = 4;
const RETURN_TOASTS = {
  success: { key: 'billing.checkoutReturn.success', type: 'success' },
  cancel: { key: 'billing.checkoutReturn.cancel', type: 'info' },
};

// Shows the toast of the return from the hosted checkout once and drops `?checkout=` from the URL, staying on the page.
const useReturnToast = (outcome) => {
  const [, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current || !outcome) return;
    handledRef.current = true;
    const toast = RETURN_TOASTS[outcome];
    if (toast) showToast(t(toast.key), toast.type);
    setSearchParams((params) => {
      const next = new URLSearchParams(params);
      next.delete(CHECKOUT_PARAM);
      return next;
    }, { replace: true });
  }, [outcome, showToast, setSearchParams]);
};

// Re-reads the plan every few seconds, a few times at most, while `active`; stops as soon as `active` turns false.
const usePlanPolling = (active, refresh) => {
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  });

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    let polls = 0;
    let timer;
    const tick = async () => {
      polls += 1;
      await refreshRef.current();
      if (!cancelled && polls < MAX_POLLS) timer = setTimeout(tick, POLL_INTERVAL_MS);
    };
    timer = setTimeout(tick, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active]);
};

// Return from the hosted checkout (`?checkout=success|cancel`): one toast, the param removed and, after a success whose checkout is still pending (webhook not arrived), a short poll of the plan. `confirming` is true while the page should say the payment is being confirmed.
const useCheckoutReturn = ({ checkoutPending, refresh }) => {
  const [searchParams] = useSearchParams();
  const [outcome] = useState(() => searchParams.get(CHECKOUT_PARAM));
  const confirming = outcome === SUCCESS && checkoutPending;

  useReturnToast(outcome);
  usePlanPolling(confirming, refresh);

  return { confirming };
};

export default useCheckoutReturn;
