import PropTypes from 'prop-types';
import { t } from '../../i18n';
import Avatar from '../ds/Avatar';
import Badge from '../ds/Badge';
import { ListTableRow } from '../ds/ListTable';
import { AdherenceNext, LastWorkoutNext, StatusNext } from './StudentRowNextCells';
import { useUiVersion } from '../../contexts/UiVersionContext';
import {
  formatAdherence,
  formatLastWorkout,
  getAdherenceTone,
  getLastWorkoutTone,
  getStudentDisplayName,
  resolveAdherence,
} from '../../utils/studentRow';
import { StudentStatus, getStudentStatus } from '../../utils/studentStatus';
import { STUDENT_COLUMN, STUDENT_COLUMN_LABEL } from '../../constants/student';
import { PLAN_BLOCKER } from '../../constants/platformPlan';
import { buildWhatsappUrl } from '../../utils/whatsappLink';

export const PLATFORM_BLOCKER = PLAN_BLOCKER;

const STATUS_BADGE = {
  [StudentStatus.ACTIVE]: { tone: 'success', label: 'Ativo' },
  [StudentStatus.PENDING]: { tone: 'warning', label: 'Pendente' },
  [StudentStatus.OVERDUE]: { tone: 'error', label: 'Vencido' },
};

// True when the backend flagged at least one blocker on the student.
const hasBlockers = (student) => Array.isArray(student.blockers) && student.blockers.length > 0;

// Accessible name of the profile button: the name, plus the blocker labels when there are any.
const getRowAriaLabel = (student, fullName) => {
  if (!hasBlockers(student)) {
    return (t('students.viewProfileAria') || 'Ver perfil de {name}.').replace('{name}', fullName);
  }
  const labels = Array.isArray(student.blockersLabel) ? student.blockersLabel.filter(Boolean) : [];
  return (t('students.rowBlockersAria') || '{name} — {blockers}. Ver perfil.')
    .replace('{name}', fullName)
    .replace('{blockers}', labels.join(', '));
};

// Blocker labels from the backend as Tag badges: student issues are Warning, the trainer's seat quota is Neutral.
const BlockerTags = ({ blockers, blockersLabel }) => (
  <div className="library-table__badges">
    {blockers.map((code, index) => (
      <Badge
        key={`${code}-${index}`}
        variant="tag"
        tone={code === PLATFORM_BLOCKER ? 'neutral' : 'warning'}
      >
        {blockersLabel?.[index] || ''}
      </Badge>
    ))}
  </div>
);

BlockerTags.propTypes = {
  blockers: PropTypes.arrayOf(PropTypes.string).isRequired,
  blockersLabel: PropTypes.arrayOf(PropTypes.string),
};

// Modifier class that colors a KPI value by its tone, or nothing for the neutral tone.
const toneClass = (tone) => (tone ? ` kpi-value--${tone}` : '');

// Adherence cell: the rounded percent (or "–") and the completed/expected count when it is known.
const AdherenceValue = ({ student }) => {
  const adherence = resolveAdherence(student);
  const value = formatAdherence(adherence);
  const hasCounts =
    student.adherenceCompleted != null && student.adherenceExpected != null && adherence != null;
  const valueClass = value ? toneClass(getAdherenceTone(adherence)) : ' kpi-value--muted';
  return (
    <span className="library-table__kpi" data-label={STUDENT_COLUMN_LABEL[STUDENT_COLUMN.ADHERENCE]}>
      <span className={`kpi-value type-body-strong${valueClass}`}>{value ?? '–'}</span>
      {hasCounts && (
        <span className="kpi-support type-caption">
          {student.adherenceCompleted}/{student.adherenceExpected} treinos
        </span>
      )}
    </span>
  );
};

AdherenceValue.propTypes = { student: PropTypes.object.isRequired };

// Last workout cell: the relative date toned by how long ago it was, or "Nunca".
const LastWorkoutValue = ({ lastWorkoutAt }) => (
  <span className="library-table__kpi" data-label={STUDENT_COLUMN_LABEL[STUDENT_COLUMN.LAST_WORKOUT]}>
    <span className={`kpi-value type-body-strong${toneClass(getLastWorkoutTone(lastWorkoutAt))}`}>
      {formatLastWorkout(lastWorkoutAt) ?? 'Nunca'}
    </span>
  </span>
);

LastWorkoutValue.propTypes = { lastWorkoutAt: PropTypes.string };

// Opens the student's WhatsApp conversation in a new tab.
const openWhatsapp = (phone) => {
  window.open(buildWhatsappUrl(phone), '_blank', 'noopener,noreferrer');
};

// Row menu props: "Abrir no WhatsApp" when the student has a phone, "Desvincular" when allowed; none without items.
const buildRowMenuProps = (student, fullName, onUnlink) => {
  const extraItems = student.phone
    ? [{ label: t('students.openWhatsapp'), onClick: () => openWhatsapp(student.phone) }]
    : [];
  if (!onUnlink && extraItems.length === 0) return undefined;
  return {
    ariaLabel: `Ações de ${fullName}`,
    extraItems,
    onDelete: onUnlink ? () => onUnlink(student) : undefined,
    deleteLabel: 'Desvincular',
  };
};

// Data cells of the classic look.
const buildCells = (student, status) => ({
  [STUDENT_COLUMN.STATUS]: <Badge tone={status.tone}>{status.label}</Badge>,
  [STUDENT_COLUMN.ADHERENCE]: <AdherenceValue student={student} />,
  [STUDENT_COLUMN.LAST_WORKOUT]: <LastWorkoutValue lastWorkoutAt={student.lastWorkoutAt} />,
});

// Data cells of the next look; the blockers move from the name to the status.
const buildCellsNext = (student, status) => ({
  [STUDENT_COLUMN.STATUS]: (
    <StatusNext status={status} blockersLabel={hasBlockers(student) ? student.blockersLabel : undefined} />
  ),
  [STUDENT_COLUMN.ADHERENCE]: <AdherenceNext student={student} />,
  [STUDENT_COLUMN.LAST_WORKOUT]: <LastWorkoutNext lastWorkoutAt={student.lastWorkoutAt} />,
});

// One student of the Meus Alunos table: identity, status, adherence, last workout and the row menu.
const StudentRow = ({ student, onOpen, onUnlink }) => {
  const { isNext } = useUiVersion();
  const fullName = getStudentDisplayName(student);
  const status = STATUS_BADGE[getStudentStatus(student)];
  const tags = !isNext && hasBlockers(student)
    ? <BlockerTags blockers={student.blockers} blockersLabel={student.blockersLabel} />
    : null;

  return (
    <ListTableRow
      lead={<Avatar name={fullName} src={student.avatarUrl ?? undefined} />}
      title={fullName}
      subtitle={student.email}
      nameExtra={tags}
      ariaLabel={getRowAriaLabel(student, fullName)}
      onOpen={() => onOpen(student)}
      cells={isNext ? buildCellsNext(student, status) : buildCells(student, status)}
      rowMenuProps={buildRowMenuProps(student, fullName, onUnlink)}
    />
  );
};

StudentRow.propTypes = {
  student: PropTypes.shape({
    id: PropTypes.string,
    firstName: PropTypes.string,
    lastName: PropTypes.string,
    email: PropTypes.string,
    avatarUrl: PropTypes.string,
    billingStatus: PropTypes.oneOf(['overdue', 'due_soon', 'ok', 'none']),
    adherence: PropTypes.number,
    adherenceCompleted: PropTypes.number,
    adherenceExpected: PropTypes.number,
    lastWorkoutAt: PropTypes.string,
    blockers: PropTypes.arrayOf(PropTypes.string),
    blockersLabel: PropTypes.arrayOf(PropTypes.string),
    phone: PropTypes.string,
  }).isRequired,
  onOpen: PropTypes.func.isRequired,
  onUnlink: PropTypes.func,
};

export default StudentRow;
