import { discardPlanChanges } from '../api/nutrition';
import { useToast } from '../contexts/ToastContext';

const DISCARD_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';

// Returns requestDiscard(): confirms, cancels the autosaves, waits for the plan mutations in flight (settleMutations), restores the published plan via onDiscarded and toasts; on failure resumes the autosaves and rethrows for the dialog's error toast.
const usePlanDiscard = ({ planId, autosaves, settleMutations, requestConfirm, onDiscarded }) => {
  const { showToast } = useToast();

  const discard = async () => {
    await Promise.all(autosaves.map((autosave) => autosave.cancel()));
    if (settleMutations) await settleMutations();
    try {
      const restored = await discardPlanChanges(planId);
      onDiscarded(restored);
      showToast('Alterações descartadas.', 'success');
    } catch (error) {
      autosaves.forEach((autosave) => autosave.resume());
      throw error;
    }
  };

  return () => requestConfirm({
    message: DISCARD_MESSAGE,
    confirmLabel: 'Descartar',
    confirmTone: 'danger',
    busyLabel: 'Descartando…',
    onConfirm: discard,
  });
};

export default usePlanDiscard;
