import { useId, useState } from 'react';
import PropTypes from 'prop-types';
import Modal from '../ds/Modal';
import Segmented from '../ds/Segmented';
import Banner from '../ds/Banner';
import { AREA_LEVELS, COLLABORATION_AREAS } from '../../constants/collaboration';
import { completePermissions } from '../../utils/collaboration';
import { t, tf, translateError } from '../../i18n';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Minimum level of each area iArnold depends on: Alunos and Biblioteca at "Editar", Anamneses at least "Ver".
const AI_REQUIRED_AREAS = Object.freeze({ students: 'edit', library: 'edit', anamneses: 'view' });

// Rank of each level, to compare an area against its minimum.
const LEVEL_RANK = Object.freeze({ none: 0, view: 1, edit: 2 });

// Whether `permissions` allow granting iArnold (every required area at or above its minimum).
const aiAllowed = (permissions) =>
  Object.entries(AI_REQUIRED_AREAS).every(([area, minimum]) => (LEVEL_RANK[permissions[area]] ?? 0) >= LEVEL_RANK[minimum]);

// Permissions after the user sets `area` to `level`; lowering a required area below its minimum drops iArnold to "Sem acesso".
const applyLevelChange = (current, area, level) => {
  const next = { ...current, [area]: level };
  const breaksAi = area in AI_REQUIRED_AREAS && !aiAllowed(next);
  return breaksAi ? { ...next, ai: 'none' } : next;
};

// Level options of one area: "Sem acesso / Ver / Editar", or "Sem acesso / Usar" for iArnold; `locked` disables all but "Sem acesso".
const levelItems = (area, locked) => {
  const labels = area === 'ai' ? 'collaboration.aiLevels' : 'collaboration.levels';
  return (AREA_LEVELS[area] ?? AREA_LEVELS.default).map((level) => ({
    id: level,
    label: t(`${labels}.${level}`),
    disabled: locked && level !== 'none',
  }));
};

// One area of the access list: its name, the Segmented of its levels and, when locked, the hint that explains why.
const AreaLevelRow = ({ area, value, onChange, disabled, lockedHint = null }) => {
  const hintId = useId();
  const label = t(`collaboration.areas.${area}`);
  const locked = Boolean(lockedHint);
  return (
    <li className="collaborator-access__row">
      <span className="collaborator-access__area type-body-strong" aria-hidden="true">{label}</span>
      <Segmented
        ariaLabel={label}
        items={levelItems(area, locked)}
        value={value}
        onChange={(level) => onChange(area, level)}
        disabled={disabled}
        describedBy={locked ? hintId : undefined}
      />
      {locked && <p id={hintId} className="collaborator-access__hint type-caption">{lockedHint}</p>}
    </li>
  );
};

AreaLevelRow.propTypes = {
  area: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool.isRequired,
  lockedHint: PropTypes.string,
};

// E-mail field of the invite (DS field + input), with its inline error.
const InviteEmailField = ({ value, onChange, error, disabled }) => {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  return (
    <div className="field">
      <label className="field-label type-caption-strong" htmlFor={inputId}>{t('collaboration.modal.emailLabel')}</label>
      <input
        id={inputId}
        type="email"
        className={`input${error ? ' input--error' : ''}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('collaboration.modal.emailPlaceholder')}
        autoComplete="off"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        disabled={disabled}
      />
      {error && <span id={errorId} className="field-error type-caption" role="alert">{error}</span>}
    </div>
  );
};

InviteEmailField.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
  disabled: PropTypes.bool.isRequired,
};

// Footer of the modal: cancel and the submit of the form.
const AccessModalFooter = ({ formId, isInvite, submitting, onCancel }) => {
  const idleLabel = isInvite ? t('collaboration.modal.send') : t('collaboration.modal.save');
  const busyLabel = isInvite ? t('collaboration.modal.sending') : t('collaboration.modal.saving');
  return (
    <>
      <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={submitting}>
        {t('collaboration.modal.cancel')}
      </button>
      <button type="submit" form={formId} className="btn btn--primary" disabled={submitting}>
        {submitting ? busyLabel : idleLabel}
      </button>
    </>
  );
};

AccessModalFooter.propTypes = {
  formId: PropTypes.string.isRequired,
  isInvite: PropTypes.bool.isRequired,
  submitting: PropTypes.bool.isRequired,
  onCancel: PropTypes.func.isRequired,
};

/**
 * Invite (e-mail + access) or edit-access Modal of a collaborator; the caller does the request in `onSubmit`.
 * @param {object} props
 * @param {object} [props.collaborator] - collaborator being edited; absent to invite a new one
 * @param {string} [props.name] - name of the edited collaborator, for the title
 * @param {Function} props.onSubmit - `({ email, permissions }) => Promise`; a rejection shows its message in the modal
 * @param {Function} props.onClose - closes without sending
 * @returns {JSX.Element} the DS Modal
 */
const CollaboratorAccessModal = ({ collaborator, name, onSubmit, onClose }) => {
  const formId = useId();
  const isInvite = !collaborator;
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(null);
  const [permissions, setPermissions] = useState(() => completePermissions(collaborator?.permissions));
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState(null);

  const handleEmailChange = (value) => {
    setEmail(value);
    setEmailError(null);
  };

  const handleLevelChange = (area, level) => setPermissions((current) => applyLevelChange(current, area, level));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setApiError(null);
    if (isInvite && !EMAIL_PATTERN.test(email.trim())) {
      setEmailError(t('collaboration.modal.emailInvalid'));
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({ email: email.trim(), permissions });
    } catch (error) {
      setApiError(error.userMessage || translateError(error));
      setSubmitting(false);
    }
  };

  const title = isInvite ? t('collaboration.modal.inviteTitle') : tf('collaboration.modal.editTitle', { name });
  const aiHint = aiAllowed(permissions) ? null : t('collaboration.modal.aiRequiresEdit');
  const footer = <AccessModalFooter formId={formId} isInvite={isInvite} submitting={submitting} onCancel={onClose} />;

  return (
    <Modal title={title} onClose={onClose} closeDisabled={submitting} footer={footer}>
      <form id={formId} className="collaborator-access" onSubmit={handleSubmit} noValidate>
        {apiError && <Banner tone="error">{apiError}</Banner>}
        {isInvite && <InviteEmailField value={email} onChange={handleEmailChange} error={emailError} disabled={submitting} />}
        <h3 className="collaborator-access__title type-body-strong">{t('collaboration.modal.accessTitle')}</h3>
        <ul className="collaborator-access__list">
          {COLLABORATION_AREAS.map((area) => (
            <AreaLevelRow
              key={area}
              area={area}
              value={permissions[area]}
              onChange={handleLevelChange}
              disabled={submitting}
              lockedHint={area === 'ai' ? aiHint : null}
            />
          ))}
        </ul>
      </form>
    </Modal>
  );
};

CollaboratorAccessModal.propTypes = {
  collaborator: PropTypes.shape({
    id: PropTypes.string.isRequired,
    permissions: PropTypes.object,
  }),
  name: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default CollaboratorAccessModal;
