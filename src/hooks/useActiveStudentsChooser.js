import { useState } from 'react';
import api from '../api/axios';
import { setActiveStudents } from '../api/platformPlan';
import { useToast } from '../contexts/ToastContext';
import { getStudentFullName } from '../utils/studentName';
import { isPausedByPlan } from '../utils/platformPlan';
import { t, translateError } from '../i18n';

// Roster entry as the chooser modal takes it: id, display name and whether the plan keeps it active.
const toChoice = (student) => ({ id: student.id, name: getStudentFullName(student), active: !isPausedByPlan(student) });

// Drives the "choose who stays active" modal: `open()` reads the roster, `save(ids)` sends the choice, closes and calls `onSaved`. Failures become error toasts; a refused save keeps the modal.
const useActiveStudentsChooser = ({ onSaved }) => {
  const { showToast } = useToast();
  const [students, setStudents] = useState(null);
  const [opening, setOpening] = useState(false);
  const [saving, setSaving] = useState(false);

  const open = async () => {
    setOpening(true);
    try {
      const { data } = await api.get('/trainer/students');
      setStudents(data.map(toChoice));
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setOpening(false);
    }
  };

  const save = async (studentIds) => {
    setSaving(true);
    try {
      await setActiveStudents(studentIds);
      setStudents(null);
      showToast(t('billing.activeStudents.saved'), 'success');
      await onSaved();
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const close = () => setStudents(null);

  return { students, opening, saving, open, save, close };
};

export default useActiveStudentsChooser;
