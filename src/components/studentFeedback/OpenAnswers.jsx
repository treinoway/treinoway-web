import PropTypes from 'prop-types';
import { formatDateTimeForDisplay } from '../../utils/dateFormat';
import { milestoneLabelOf } from '../../utils/studentFeedback';
import { t } from '../../i18n';
import FeedbackReply from './FeedbackReply';

// One answered feedback: each open question with its answer, or a note when the student wrote none, and the trainer's reply
const AnswerGroup = ({ feedback, replyEditor }) => (
  <div className="student-feedback-answers__group">
    <div className="student-feedback-answers__head">
      <span className="type-body-strong">{milestoneLabelOf(feedback)}</span>
      <span className="type-caption">{formatDateTimeForDisplay(feedback.submittedAt)}</span>
    </div>
    {feedback.openAnswers.map((answer) => (
      <div key={answer.questionId} className="student-feedback-answer">
        <span className="type-caption-strong student-feedback-answer__question">{answer.question}</span>
        <p className="type-body student-feedback-answer__text">{answer.text}</p>
      </div>
    ))}
    {feedback.openAnswers.length === 0 && (
      <p className="type-body student-feedback-section__note">{t('studentFeedback.history.noOpenAnswers')}</p>
    )}
    <FeedbackReply feedback={feedback} editor={replyEditor} />
  </div>
);

AnswerGroup.propTypes = {
  feedback: PropTypes.object.isRequired,
  replyEditor: PropTypes.object,
};

// Every answered feedback with its open answers and reply, most recent first; the replies are read-only without `replyEditorOf`
const OpenAnswers = ({ answered, replyEditorOf }) => {
  if (answered.length === 0) return null;
  return (
    <section className="section-card student-feedback-section" aria-labelledby="student-feedback-answers-heading">
      <h2 id="student-feedback-answers-heading" className="type-h3 student-feedback-section__title">
        {t('studentFeedback.history.openAnswersTitle')}
      </h2>
      {[...answered].reverse().map((feedback) => (
        <AnswerGroup key={feedback.id} feedback={feedback} replyEditor={replyEditorOf?.(feedback)} />
      ))}
    </section>
  );
};

OpenAnswers.propTypes = {
  answered: PropTypes.arrayOf(PropTypes.object).isRequired,
  replyEditorOf: PropTypes.func,
};

export default OpenAnswers;
