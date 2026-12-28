import { useState } from 'react';
import usePageRestore from './usePageRestore';
import { useToast } from '../contexts/ToastContext';
import { openBillingPortal } from '../api/platformPlan';
import { translateError } from '../i18n';

// Opens the payment provider's portal (card and invoices): `open()` asks the service for a session and sends the browser there; a refusal ends in an error toast. `opening` stays true once the browser is leaving, until the page comes back from the back/forward cache.
const useBillingPortal = () => {
  const { showToast } = useToast();
  const [opening, setOpening] = useState(false);
  usePageRestore(() => setOpening(false));

  const open = async () => {
    setOpening(true);
    try {
      const { url } = await openBillingPortal();
      window.location.assign(url);
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
      setOpening(false);
    }
  };

  return { opening, open };
};

export default useBillingPortal;
