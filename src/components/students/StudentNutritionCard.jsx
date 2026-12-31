import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { useUiVersion } from '../../contexts/UiVersionContext';
import Badge from '../ds/Badge';
import SkeletonRows from '../ds/SkeletonRows';
import PlanStatusBadges from '../nutrition/PlanStatusBadges';
import useStudentNutritionStatus from '../../hooks/useStudentNutritionStatus';
import { td } from '../../utils/studentCockpit';

const INVITE_BADGES = {
  invited: { tone: 'neutral', label: 'nutrition.invited' },
  declined: { tone: 'warning', label: 'nutrition.declined' },
};

const statusShape = PropTypes.shape({
  status: PropTypes.oneOf(['none', 'invited', 'declined', 'linked']).isRequired,
  invite: PropTypes.object,
  plan: PropTypes.object,
});

// Path of the nutrition plan editor of a patient (the patient id is the student's user id).
const planPathOf = (studentId) => `/nutritionist/patients/${studentId}/plan`;

// Badge of the link: invite pending or declined, or the plan state once the student is a patient.
const NutritionStatusBadge = ({ status }) => {
  if (status.status === 'linked') return <PlanStatusBadges plan={status.plan} />;
  const badge = INVITE_BADGES[status.status];
  if (!badge) return null;
  return <Badge tone={badge.tone}>{td(badge.label)}</Badge>;
};

NutritionStatusBadge.propTypes = { status: statusShape.isRequired };

// The one action of the card for the current link state: invite, resend the invite or open the plan.
const NutritionAction = ({ status, sending, canInvite, onInvite, onResend, onOpenPlan }) => {
  const { isNext } = useUiVersion();
  const buttonClass = `btn ${isNext ? 'btn--secondary' : 'btn--primary'}`;
  const labelOf = (key) => (sending ? td('nutrition.sending') : td(key));
  if (status.status === 'linked') {
    return <button type="button" className={buttonClass} onClick={onOpenPlan}>{td('nutrition.openPlan')}</button>;
  }
  if (status.status === 'none') {
    return (
      <button type="button" className={buttonClass} onClick={onInvite} disabled={sending || !canInvite}>
        {labelOf('nutrition.invite')}
      </button>
    );
  }
  return (
    <button type="button" className="btn btn--secondary" onClick={onResend} disabled={sending}>
      {labelOf('nutrition.resend')}
    </button>
  );
};

NutritionAction.propTypes = {
  status: statusShape.isRequired,
  sending: PropTypes.bool.isRequired,
  canInvite: PropTypes.bool.isRequired,
  onInvite: PropTypes.func.isRequired,
  onResend: PropTypes.func.isRequired,
  onOpenPlan: PropTypes.func.isRequired,
};

// Short load error with a retry, kept inside the card so the page stays up.
const NutritionLoadError = ({ onRetry }) => (
  <div className="cockpit-card__error" role="alert">
    <p className="type-body">{td('nutrition.loadError')}</p>
    <button type="button" className="btn btn--secondary" onClick={onRetry}>{td('retry')}</button>
  </div>
);

NutritionLoadError.propTypes = { onRetry: PropTypes.func.isRequired };

/** "Plano alimentar" card of the student page for a trainer who is also a nutritionist: link state and the way to the diet plan. */
const StudentNutritionCard = ({ studentId, studentEmail = '' }) => {
  const navigate = useNavigate();
  const nutrition = useStudentNutritionStatus(studentId, studentEmail);
  const ready = !nutrition.loading && !nutrition.failed && Boolean(nutrition.status);

  const handleOpenPlan = () => navigate(planPathOf(studentId));

  return (
    <section className="section-card cockpit-card" aria-labelledby="student-nutrition-heading">
      <header className="cockpit-card__header">
        <h3 id="student-nutrition-heading" className="cockpit-card__title type-h3">{td('nutrition.title')}</h3>
        {ready && <NutritionStatusBadge status={nutrition.status} />}
      </header>
      {nutrition.loading && <SkeletonRows label={td('loading.nutrition')} count={1} />}
      {!nutrition.loading && nutrition.failed && <NutritionLoadError onRetry={nutrition.retry} />}
      {ready && (
        <div className="btn-group">
          <NutritionAction
            status={nutrition.status}
            sending={nutrition.sending}
            canInvite={Boolean(studentEmail)}
            onInvite={nutrition.invite}
            onResend={nutrition.resend}
            onOpenPlan={handleOpenPlan}
          />
        </div>
      )}
    </section>
  );
};

StudentNutritionCard.propTypes = {
  studentId: PropTypes.string.isRequired,
  studentEmail: PropTypes.string,
};

export default StudentNutritionCard;
