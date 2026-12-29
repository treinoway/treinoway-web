import { useState } from 'react';
import { saveStudentFeedbackReply } from '../api/studentFeedback';
import { CollaborationArea } from '../constants/collaboration';
import { useCollaboration } from '../contexts/CollaborationContext';
import { useToast } from '../contexts/ToastContext';
import { t, translateError } from '../i18n';
import { refreshStudentFeedbackUnreadCount } from './useStudentFeedbackUnreadCount';

// Copy of the forms without the one of the given feedback
const withoutForm = (forms, id) => Object.fromEntries(Object.entries(forms).filter(([key]) => key !== id));

// Reply forms of the page: the single one open and, per feedback id, the typed draft and whether it is being saved
const useReplyForms = () => {
  const [openId, setOpenId] = useState(null);
  const [forms, setForms] = useState({});

  const patch = (id, changes) => setForms((current) => ({ ...current, [id]: { ...current[id], ...changes } }));
  const discard = (id) => {
    setForms((current) => withoutForm(current, id));
    setOpenId((current) => (current === id ? null : current));
  };

  return { openId, forms, open: setOpenId, patch, discard };
};

// Saves replies: hands what the service answered to `applyReply`, drops the form and, when the reply marked the feedback as read, refreshes the unread count; a failure keeps the draft
const useSaveReply = (applyReply, { patch, discard }) => {
  const { showToast } = useToast();

  return async (feedback, text) => {
    patch(feedback.id, { saving: true });
    try {
      const saved = await saveStudentFeedbackReply(feedback.id, text.trim());
      applyReply(saved);
      discard(feedback.id);
      showToast(t(`studentFeedback.history.reply.${feedback.trainerReply ? 'saved' : 'sent'}`), 'success');
      if (!feedback.readAt) refreshStudentFeedbackUnreadCount();
    } catch (err) {
      patch(feedback.id, { saving: false });
      showToast(err.userMessage || translateError(err), 'error');
    }
  };
};

// Replies of the history page: answers the editor of a feedback (state and actions of its form), or undefined when the user may only read
const useStudentFeedbackReplies = (applyReply) => {
  const canEdit = useCollaboration().can(CollaborationArea.FEEDBACKS, 'edit');
  const forms = useReplyForms();
  const save = useSaveReply(applyReply, forms);

  const editorOf = (feedback) => {
    const { draft, saving = false } = forms.forms[feedback.id] ?? {};
    const text = draft ?? feedback.trainerReply?.text ?? '';
    return {
      isOpen: forms.openId === feedback.id,
      text,
      saving,
      onOpen: () => forms.open(feedback.id),
      onChange: (next) => forms.patch(feedback.id, { draft: next }),
      onCancel: () => forms.discard(feedback.id),
      onSave: () => save(feedback, text),
    };
  };

  return canEdit ? editorOf : undefined;
};

export default useStudentFeedbackReplies;
