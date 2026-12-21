import { useState } from 'react';
import { useToast } from '../contexts/ToastContext';
import { translateError } from '../i18n';
import { getPatientStatus, inviteByEmail, resendInvite } from '../api/nutrition';
import { td } from '../utils/studentCockpit';
import useLoadResource from './useLoadResource';

// Nutrition link status of a student for the logged-in nutritionist, with the invite and resend actions.
const useStudentNutritionStatus = (studentId, studentEmail) => {
  const { showToast } = useToast();
  const [sending, setSending] = useState(false);
  const { data, loading, error, reload } = useLoadResource(() => getPatientStatus(studentId), studentId, {
    onSilentError: (message) => showToast(message, 'error'),
  });

  const runAction = async (action, successMessage) => {
    if (sending) return;
    setSending(true);
    try {
      await action();
      // why: the status comes back from the service so the card shows what the service decided (invited, linked)
      await reload({ silent: true });
      if (successMessage) showToast(successMessage, 'success');
    } catch (err) {
      showToast(err.userMessage || translateError(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const invite = () => runAction(() => inviteByEmail(studentEmail));
  const resend = () => runAction(() => resendInvite(data.invite.id), td('nutrition.resent'));
  const retry = () => reload();

  return { status: data, loading, failed: Boolean(error), sending, invite, resend, retry };
};

export default useStudentNutritionStatus;
