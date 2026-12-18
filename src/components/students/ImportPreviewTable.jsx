import PropTypes from 'prop-types';
import { t } from '../../i18n';
import Badge from '../ds/Badge';

const EXISTING_REASONS = ['linked', 'invited', 'imported'];

// A preview row can be selected when it has a unique e-mail and is not already linked, invited or imported.
const isSelectable = (student) => Boolean(student.email) && !student.duplicateEmail && !student.existing;

// Status of a preview row: why it is skipped (existing, duplicate) or its status in PrimeCoaching.
const ImportStatusBadge = ({ student }) => {
  if (student.existing) {
    return <Badge tone="neutral">{t(`importedStudents.existing_${student.existing}`)}</Badge>;
  }
  if (student.duplicateEmail) return <Badge tone="error">Duplicado</Badge>;
  if (student.status === 'ATIVO' || student.status === 'Entregue') return <Badge tone="success">Ativo</Badge>;
  return <Badge tone="warning">Pendente</Badge>;
};

ImportStatusBadge.propTypes = { student: PropTypes.object.isRequired };

// Preview of the spreadsheet: one selectable row per student; rows that cannot be imported stay disabled.
const ImportPreviewTable = ({ students, selectedEmails, onToggleStudent, onToggleAll }) => {
  const selectable = students.filter(isSelectable);
  const allSelected = selectable.length > 0 && selectable.every((s) => selectedEmails.has(s.email));

  return (
    <div className="import-table-wrap">
      <table className="import-table">
        <thead>
          <tr>
            <th className="import-table__check">
              <input type="checkbox" aria-label="Selecionar todos" checked={allSelected} onChange={onToggleAll} />
            </th>
            <th className="type-caption-strong">Nome</th>
            <th className="type-caption-strong table-col-desktop-only">E-mail</th>
            <th className="type-caption-strong table-col-desktop-only">Plano</th>
            <th className="type-caption-strong">Status</th>
          </tr>
        </thead>
        <tbody>
          {students.map((student, i) => (
            <tr key={student.email || i}>
              <td className="import-table__check">
                <input
                  type="checkbox"
                  aria-label={`Selecionar ${student.fullName || student.email}`}
                  checked={isSelectable(student) && selectedEmails.has(student.email)}
                  onChange={() => onToggleStudent(student.email)}
                  disabled={!isSelectable(student)}
                />
              </td>
              <td className="type-body-strong">
                {student.fullName}
                <span className="table-col-mobile-only type-caption import-table__sub">{student.email || '—'}</span>
              </td>
              <td className="type-body table-col-desktop-only">{student.email || '—'}</td>
              <td className="type-body table-col-desktop-only">{student.plan || '—'}</td>
              <td><ImportStatusBadge student={student} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

ImportPreviewTable.propTypes = {
  students: PropTypes.arrayOf(
    PropTypes.shape({
      fullName: PropTypes.string,
      email: PropTypes.string,
      plan: PropTypes.string,
      status: PropTypes.string,
      duplicateEmail: PropTypes.bool,
      existing: PropTypes.oneOf(EXISTING_REASONS),
    })
  ).isRequired,
  selectedEmails: PropTypes.instanceOf(Set).isRequired,
  onToggleStudent: PropTypes.func.isRequired,
  onToggleAll: PropTypes.func.isRequired,
};

export default ImportPreviewTable;
