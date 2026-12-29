import { useCallback, useRef } from 'react';
import { getStudentFeedbackHistory } from '../api/studentFeedback';
import { applyFeedbackReply } from '../utils/studentFeedback';
import useLoadResource from './useLoadResource';

// Feedback history of a student; `applyReply` puts a saved reply on it and on the response of any load in flight at that moment
const useStudentFeedbackHistory = (studentId, { onSilentError } = {}) => {
  const savedRepliesRef = useRef([]);

  const load = async () => {
    const savedBefore = savedRepliesRef.current.length;
    const history = await getStudentFeedbackHistory(studentId);
    // why: the service may have read the history before these replies were saved, so its response can carry the old ones
    return savedRepliesRef.current.slice(savedBefore).reduce(applyFeedbackReply, history);
  };

  const { data, loading, error, setData, reload } = useLoadResource(load, studentId, { onSilentError });

  const applyReply = useCallback((saved) => {
    savedRepliesRef.current.push(saved);
    setData((history) => applyFeedbackReply(history, saved));
  }, [setData]);

  return { data, loading, error, reload, applyReply };
};

export default useStudentFeedbackHistory;
