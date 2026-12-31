import PropTypes from 'prop-types';
import { useUiVersion } from '../../contexts/UiVersionContext';
import Badge from '../ds/Badge';
import { bandToneOf, formatScore, latestAnsweredPair, studentCallNameOf } from '../../utils/studentFeedback';
import { t, tf } from '../../i18n';

// Overall index of the latest answered feedback as "58 de 100", with its band
const LastIndex = ({ feedback }) => (
  <span className="type-body student-feedback-card__index">
    {t('studentFeedback.card.lastIndex')}
    {' '}
    <strong className="type-body-strong student-feedback-card__value">{formatScore(feedback.overallIndex)}</strong>
    {' '}
    {t('studentFeedback.outOf100')}
    {feedback.band && (
      <>
        {' '}
        <Badge tone={bandToneOf(feedback.band)}>{feedback.bandLabel}</Badge>
      </>
    )}
  </span>
);

LastIndex.propTypes = { feedback: PropTypes.object.isRequired };

// Whether the automatic sending is on, as a badge, with the note that nothing is scheduled when it is on without a next send
const AutoSendState = ({ autoSend, studentName }) => (
  <>
    <Badge variant="tag" tone={autoSend.enabled ? 'success' : 'neutral'}>{t(autoSend.enabled ? 'studentFeedback.autoSendOn' : 'studentFeedback.autoSendOff')}</Badge>
    {autoSend.enabled && !autoSend.next && (
      <span className="type-body student-feedback-card__index">{tf('studentFeedback.nothingScheduled', { name: studentCallNameOf(studentName).inSentence })}</span>
    )}
  </>
);

AutoSendState.propTypes = {
  autoSend: PropTypes.shape({ enabled: PropTypes.bool.isRequired, next: PropTypes.object }).isRequired,
  studentName: PropTypes.string,
};

// UI next: the index as the big figure, with what it is, its band and the automatic sending beside it.
const FeedbackStateNext = ({ autoSend, latest, studentName }) => (
  <div className="student-feedback-next">
    {latest && <span className="student-feedback-next__value">{formatScore(latest.overallIndex)}</span>}
    <div className="student-feedback-next__text type-body">
      {latest && (
        <span className="student-feedback-next__line">
          {t('studentFeedback.card.lastIndexNext')}
          {latest.band && <Badge tone={bandToneOf(latest.band)}>{latest.bandLabel}</Badge>}
        </span>
      )}
      {autoSend && <span>{t(autoSend.enabled ? 'studentFeedback.autoSendOn' : 'studentFeedback.autoSendOff')}</span>}
      {autoSend?.enabled && !autoSend.next && (
        <span>{tf('studentFeedback.nothingScheduled', { name: studentCallNameOf(studentName).inSentence })}</span>
      )}
    </div>
  </div>
);

FeedbackStateNext.propTypes = { autoSend: PropTypes.object, latest: PropTypes.object, studentName: PropTypes.string };

// Auto-send state and last index, arranged for the current look.
const FeedbackState = ({ autoSend, latest, studentName }) => {
  const { isNext } = useUiVersion();
  if (isNext) return <FeedbackStateNext autoSend={autoSend} latest={latest} studentName={studentName} />;
  return (
    <div className="student-feedback-card__state">
      {autoSend && <AutoSendState autoSend={autoSend} studentName={studentName} />}
      {latest && <LastIndex feedback={latest} />}
    </div>
  );
};

FeedbackState.propTypes = { autoSend: PropTypes.object, latest: PropTypes.object, studentName: PropTypes.string };

/** "Feedback" card of the student page: auto-send state and last index when the history is known, and the way into the feedback history. */
const StudentFeedbackCard = ({ onViewAll, history = null }) => {
  const { isNext } = useUiVersion();
  const autoSend = history?.autoSend ?? null;
  const latest = latestAnsweredPair(history?.feedbacks ?? []).latest;
  const hasState = Boolean(autoSend || latest);
  return (
    <section className="section-card cockpit-card" aria-labelledby="student-feedback-heading">
      <header className="cockpit-card__header">
        <h3 id="student-feedback-heading" className="cockpit-card__title type-h3">{t('studentFeedback.card.title')}</h3>
        <div className="cockpit-card__actions">
          <button type="button" className={`btn ${isNext ? 'btn--ghost' : 'btn--secondary'}`} onClick={onViewAll}>
            {t('studentFeedback.card.viewAll')}
          </button>
        </div>
      </header>
      {hasState
        ? <FeedbackState autoSend={autoSend} latest={latest} studentName={history.student?.name} />
        : <p className="type-body student-feedback-card__text">{t('studentFeedback.card.description')}</p>}
    </section>
  );
};

StudentFeedbackCard.propTypes = {
  onViewAll: PropTypes.func.isRequired,
  history: PropTypes.shape({
    student: PropTypes.shape({ name: PropTypes.string }),
    autoSend: PropTypes.shape({ enabled: PropTypes.bool.isRequired, next: PropTypes.object }),
    feedbacks: PropTypes.array,
  }),
};

export default StudentFeedbackCard;
