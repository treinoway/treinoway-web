import { useState } from 'react';
import { checkoutPlan } from '../api/platformPlan';
import { translateError } from '../i18n';

// Runs the checkout of a platform plan: `submit(body)` posts it and keeps (and resolves with) the payment data of the first charge; a refusal lands in `error` as the translated message and resolves with null.
const usePlanCheckout = () => {
  const [state, setState] = useState({ submitting: false, error: null, payment: null });

  const submit = async (body) => {
    setState({ submitting: true, error: null, payment: null });
    try {
      const payment = await checkoutPlan(body);
      setState({ submitting: false, error: null, payment });
      return payment;
    } catch (error) {
      setState({ submitting: false, error: error.userMessage || translateError(error), payment: null });
      return null;
    }
  };

  const clearError = () => setState((prev) => ({ ...prev, error: null }));

  return { ...state, submit, clearError };
};

export default usePlanCheckout;
