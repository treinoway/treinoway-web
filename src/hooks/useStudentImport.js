import { useState } from 'react';
import { IMPORT_SOURCE_PRIMECOACHING, importStudents, previewPrimeCoaching } from '../api/importedStudents';
import { tCount, translateError } from '../i18n';
import { IMPORT_CHUNK_SIZE, ImportSkipReason, PRIMECOACHING_FINISHED_STATUS } from '../constants/importedStudent';
import { chunk } from '../utils/chunk';

// A preview row can be imported when it has a unique e-mail and is not already linked, invited or imported.
const isSelectable = (student) => Boolean(student.email) && !student.duplicateEmail && !student.existing;

// E-mails of the preview rows that can be imported.
const selectableEmails = (students) => (students || []).filter(isSelectable).map((s) => s.email);

// A row whose PrimeCoaching plan is finished: a former client, still selectable but not pre-selected.
const hasFinishedPlan = (student) => student.status?.trim() === PRIMECOACHING_FINISHED_STATUS;

// E-mails pre-selected when the preview loads: the selectable rows without a finished plan.
const preselectedEmails = (students) => selectableEmails((students || []).filter((s) => !hasFinishedPlan(s)));

// Body fields of one student in POST /trainer/imported-students.
const toImportPayload = ({ email, fullName, firstName, lastName, plan, status, expirationDate }) => ({
  email, fullName, firstName, lastName, plan, status, expirationDate,
});

// Success toast: how many were imported and, when any, how many were skipped as already registered or with an invalid e-mail.
const buildImportedMessage = ({ imported, skipped }) => {
  const invalid = skipped.filter((item) => item.reason === ImportSkipReason.INVALID).length;
  const registered = skipped.length - invalid;
  const parts = [tCount('importedStudents.importedCount', imported.length)];
  if (registered > 0) parts.push(tCount('importedStudents.skippedCount', registered));
  if (invalid > 0) parts.push(tCount('importedStudents.invalidEmailCount', invalid));
  return `${parts.join(', ')}.`;
};

// Sends the students in sequential requests within the service limit; `onChunkSaved` gets each saved piece.
const importInChunks = async (students, onChunkSaved) => {
  const totals = { imported: [], skipped: [] };
  for (const piece of chunk(students, IMPORT_CHUNK_SIZE)) {
    // why: sequential on purpose; the service rate-limits imports and each request already carries 500 rows.
    const result = await importStudents({ source: IMPORT_SOURCE_PRIMECOACHING, students: piece });
    totals.imported.push(...(result.imported || []));
    totals.skipped.push(...(result.skipped || []));
    onChunkSaved(piece);
  }
  return totals;
};

/**
 * State + handlers for the PrimeCoaching import modal (platform → upload → preview → import).
 * @param {Function} showToast - toast from ToastContext
 * @param {object} [options]
 * @param {Function} [options.onImported] - called after a successful import, once the modal has closed
 * @returns {object} modal state and handlers
 */
const useStudentImport = (showToast, { onImported } = {}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState('platform');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [file, setFile] = useState(null);
  const [selectedEmails, setSelectedEmails] = useState(new Set());

  const open = () => setIsOpen(true);

  const close = () => {
    setIsOpen(false);
    setStep('platform');
    setLoading(false);
    setData(null);
    setFile(null);
    setSelectedEmails(new Set());
  };

  const goBack = () => setStep(step === 'preview' ? 'upload' : 'platform');

  const runWithLoading = async (action) => {
    setLoading(true);
    try {
      await action();
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setLoading(false);
    }
  };

  const submitPreview = async (e) => {
    e.preventDefault();
    if (!file) return;
    await runWithLoading(async () => {
      const preview = await previewPrimeCoaching(file);
      setData(preview);
      setSelectedEmails(new Set(preselectedEmails(preview.students)));
      setStep('preview');
    });
  };

  const toggleStudent = (email) => {
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const toggleAll = () => {
    const all = selectableEmails(data?.students);
    const anySelected = all.some((email) => selectedEmails.has(email));
    setSelectedEmails(anySelected ? new Set() : new Set(all));
  };

  const deselect = (emails) => {
    const removed = new Set(emails);
    setSelectedEmails((prev) => new Set([...prev].filter((email) => !removed.has(email))));
  };

  const importSelected = async () => {
    const students = (data?.students || [])
      .filter((student) => isSelectable(student) && selectedEmails.has(student.email))
      .map(toImportPayload);
    if (students.length === 0) return;
    const savedEmails = [];
    await runWithLoading(async () => {
      try {
        const totals = await importInChunks(students, (piece) => savedEmails.push(...piece.map((s) => s.email)));
        showToast(buildImportedMessage(totals), 'success');
        close();
        onImported?.();
      } catch (error) {
        // why: a later chunk failed; dropping the saved rows from the selection makes a retry send only the rest.
        deselect(savedEmails);
        throw error;
      }
    });
  };

  return {
    isOpen,
    step,
    loading,
    data,
    file,
    selectedEmails,
    open,
    close,
    goBack,
    selectStep: setStep,
    selectFile: setFile,
    submitPreview,
    toggleStudent,
    toggleAll,
    importSelected,
  };
};

export default useStudentImport;
