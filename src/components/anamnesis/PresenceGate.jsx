import { useState } from 'react';
import PropTypes from 'prop-types';
import { ClipboardList } from 'lucide-react';
import Avatar from '../ds/Avatar';
import { getStudentFirstName, getStudentFullName } from '../../utils/studentName';

// First step of the trainer fill flow: the trainer attests that the student is present before answering for them.
const PresenceGate = ({ student, onStart, onCancel }) => {
  const [attested, setAttested] = useState(false);
  const fullName = getStudentFullName(student);
  const firstName = getStudentFirstName(student);

  return (
    <div className="anamnesis-fill-gate">
      <header className="ds-page-header">
        <div className="ds-page-header__heading">
          <ClipboardList size={24} strokeWidth={2} aria-hidden="true" />
          <h1 className="ds-page-header__title type-h1">Preencher com o aluno</h1>
        </div>
      </header>
      <section className="card anamnesis-fill-gate-card">
        <div className="anamnesis-fill-gate-student">
          <Avatar name={fullName} size="lg" />
          <p className="anamnesis-fill-gate-name type-h3">{fullName}</p>
        </div>
        <p>
          Você vai registrar as respostas de {firstName} nesta anamnese. Depois de salvar,{' '}
          {firstName} precisa confirmar as respostas pelo app.
        </p>
        <label className="answer-option">
          <input
            type="checkbox"
            className="answer-option-input"
            checked={attested}
            onChange={(event) => setAttested(event.target.checked)}
          />
          <span>O aluno está presente e autorizou que eu registre estas respostas</span>
        </label>
        <div className="btn-group btn-group--equal">
          <button type="button" className="btn btn--secondary" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={onStart} disabled={!attested}>
            Começar
          </button>
        </div>
      </section>
    </div>
  );
};

PresenceGate.propTypes = {
  student: PropTypes.shape({
    firstName: PropTypes.string,
    lastName: PropTypes.string,
    email: PropTypes.string,
  }).isRequired,
  onStart: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default PresenceGate;
