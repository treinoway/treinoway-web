import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { FEEDBACK_REPLY_MAX_LENGTH } from '../../constants/studentFeedback';
import { formatDateTimeForDisplay } from '../../utils/dateFormat';
import { milestoneLabelOf } from '../../utils/studentFeedback';
import { t, tf } from '../../i18n';

const REPLY_ROWS = 4;

// Text of the reply under the `studentFeedback.history.reply` namespace
const tr = (key) => t(`studentFeedback.history.reply.${key}`);

// Text of the reply that names the feedback by its milestone and the day it was answered
const nameWithFeedback = (key, feedback) =>
  tf(`studentFeedback.history.reply.${key}`, { milestone: milestoneLabelOf(feedback), date: formatDateTimeForDisplay(feedback.submittedAt) });

// Text of the reply with a date in it
const nameWithDate = (key, date) => tf(`studentFeedback.history.reply.${key}`, { date: formatDateTimeForDisplay(date) });

const editorShape = PropTypes.shape({
  isOpen: PropTypes.bool.isRequired,
  text: PropTypes.string.isRequired,
  saving: PropTypes.bool.isRequired,
  onOpen: PropTypes.func.isRequired,
  onChange: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
});

// Ref of the button that opens the form; the button takes the focus back when the form closes and leaves it nowhere
const useTriggerFocus = (isOpen) => {
  const triggerRef = useRef(null);
  const wasOpenRef = useRef(isOpen);

  useEffect(() => {
    const justClosed = wasOpenRef.current && !isOpen;
    wasOpenRef.current = isOpen;
    if (justClosed && document.activeElement === document.body) triggerRef.current?.focus();
  }, [isOpen]);

  return triggerRef;
};

// Button that opens the form: to write the first reply or to edit the saved one
const ReplyTrigger = ({ feedback, onOpen, buttonRef }) => {
  const action = feedback.trainerReply ? 'edit' : 'open';
  return (
    <button
      ref={buttonRef}
      type="button"
      className="btn btn--secondary student-feedback-reply__trigger"
      aria-label={nameWithFeedback(`${action}Aria`, feedback)}
      onClick={onOpen}
    >
      {tr(action)}
    </button>
  );
};

ReplyTrigger.propTypes = {
  feedback: PropTypes.object.isRequired,
  onOpen: PropTypes.func.isRequired,
  buttonRef: PropTypes.object.isRequired,
};

// Labelled text of the reply, focused when the form opens; the first reply says how the student gets it
const ReplyField = ({ feedback, editor }) => {
  const fieldRef = useRef(null);
  const fieldId = `student-feedback-reply-${feedback.id}`;
  const noteId = feedback.trainerReply ? undefined : `${fieldId}-note`;

  useEffect(() => {
    fieldRef.current?.focus();
  }, []);

  return (
    <div className="field">
      <label className="field-label type-caption-strong" htmlFor={fieldId}>{nameWithFeedback('field', feedback)}</label>
      <textarea
        ref={fieldRef}
        id={fieldId}
        className="input"
        rows={REPLY_ROWS}
        maxLength={FEEDBACK_REPLY_MAX_LENGTH}
        value={editor.text}
        disabled={editor.saving}
        aria-describedby={noteId}
        onChange={(event) => editor.onChange(event.target.value)}
      />
      {noteId && <span id={noteId} className="field-hint type-caption">{tr('note')}</span>}
    </div>
  );
};

ReplyField.propTypes = { feedback: PropTypes.object.isRequired, editor: editorShape.isRequired };

// Form of the first reply or of an edit; it cannot be sent blank
const ReplyForm = ({ feedback, editor }) => {
  const submitLabel = tr(feedback.trainerReply ? 'save' : 'send');
  const handleSubmit = (event) => {
    event.preventDefault();
    editor.onSave();
  };
  return (
    <form className="student-feedback-reply-form" onSubmit={handleSubmit}>
      <ReplyField feedback={feedback} editor={editor} />
      <div className="student-feedback-reply-form__actions">
        <button type="button" className="btn btn--secondary" disabled={editor.saving} onClick={editor.onCancel}>{tr('cancel')}</button>
        <button type="submit" className="btn btn--primary" disabled={editor.saving || !editor.text.trim()}>
          {editor.saving ? t('studentFeedback.loading') : submitLabel}
        </button>
      </div>
    </form>
  );
};

ReplyForm.propTypes = { feedback: PropTypes.object.isRequired, editor: editorShape.isRequired };

// Saved reply with the day it was written and, once edited, the day of the last edit; `children` is the way to edit it
const SavedReply = ({ reply, children }) => (
  <div className="student-feedback-reply">
    <span className="type-caption-strong student-feedback-reply__title">{tr('title')}</span>
    <p className="type-body student-feedback-answer__text">{reply.text}</p>
    <div className="type-caption student-feedback-reply__dates">
      <span>{nameWithDate('repliedAt', reply.createdAt)}</span>
      {reply.updatedAt && <span>{nameWithDate('editedAt', reply.updatedAt)}</span>}
    </div>
    {children}
  </div>
);

SavedReply.propTypes = { reply: PropTypes.object.isRequired, children: PropTypes.node };

// Trainer's reply to one answered feedback: the form while open, else the saved reply and the button to write or edit it; read-only without `editor`
const FeedbackReply = ({ feedback, editor }) => {
  const triggerRef = useTriggerFocus(Boolean(editor?.isOpen));
  if (editor?.isOpen) return <ReplyForm feedback={feedback} editor={editor} />;
  const trigger = editor ? <ReplyTrigger feedback={feedback} onOpen={editor.onOpen} buttonRef={triggerRef} /> : null;
  if (!feedback.trainerReply) return trigger;
  return <SavedReply reply={feedback.trainerReply}>{trigger}</SavedReply>;
};

FeedbackReply.propTypes = { feedback: PropTypes.object.isRequired, editor: editorShape };

export default FeedbackReply;
