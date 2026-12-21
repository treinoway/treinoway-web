import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { CircleAlert, CloudUpload } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { getTranslations, t, tCount, tf, translateError } from '../../i18n';
import Badge from '../../components/ds/Badge';
import EmptyBlock from '../../components/ds/EmptyBlock';
import ListTable, { ListTableRow } from '../../components/ds/ListTable';
import ConfirmDialog from '../../components/ds/ConfirmDialog';
import useConfirmDialog from '../../hooks/useConfirmDialog';
import { inviteImportedStudents, listImportedStudents, removeImportedStudent } from '../../api/importedStudents';
import { INVITE_CHUNK_SIZE, ImportedStatus } from '../../constants/importedStudent';
import { chunk } from '../../utils/chunk';

const STATUS_BADGE_TONE = {
  [ImportedStatus.NOT_INVITED]: 'neutral',
  [ImportedStatus.INVITED]: 'success',
  [ImportedStatus.FAILED]: 'error',
};

const INVITE_OUTCOME_INVITED = 'invited';

const COLUMNS = [
  { key: 'plan', label: t('importedStudents.colPlan') },
  { key: 'status', label: t('importedStudents.colStatus') },
];

// Name shown for an imported student: full name, then first + last name, then the e-mail.
const getImportedName = (student) => {
  const joined = [student.firstName, student.lastName].filter(Boolean).join(' ');
  return student.fullName || joined || student.email;
};

// An already invited student has a pending invite: only the others can be (re)invited.
const canInvite = (student) => student.status !== ImportedStatus.INVITED;

// Translated reason of a refused invite, from the messageCode the service stored (keys are flat, e.g. "studentInvite.dailyLimit").
const getInviteErrorText = (messageCode) => {
  const translations = getTranslations();
  return translations.messageCodes[messageCode] || translations.fallback;
};

// Summary toast of a batch invite: how many went out and how many did not.
const buildInviteSummary = (results) => {
  const sent = results.filter((result) => result.outcome === INVITE_OUTCOME_INVITED).length;
  const failed = results.length - sent;
  const sentText = tCount('importedStudents.sentCount', sent);
  const message = failed === 0 ? `${sentText}.` : `${sentText}, ${tCount('importedStudents.failedCount', failed)}.`;
  return { message, tone: sent > 0 ? 'success' : 'error' };
};

// Sends the invites in sequential requests within the service limit; `onChunkSent` gets each piece's results.
const inviteInChunks = async (ids, onChunkSent) => {
  const results = [];
  for (const piece of chunk(ids, INVITE_CHUNK_SIZE)) {
    // why: sequential on purpose; the service rate-limits invite batches and applies the daily limit in order.
    const pieceResults = await inviteImportedStudents(piece);
    results.push(...pieceResults);
    onChunkSent(pieceResults);
  }
  return results;
};

// Loads the imported students and keeps the list in sync with removals and invites.
const useImportedStudentsList = (refreshKey) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const reload = useCallback(async () => {
    setLoadError(null);
    try {
      setItems(await listImportedStudents());
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    reload();
  }, [reload, refreshKey]);

  const removeItem = (id) => setItems((prev) => prev.filter((item) => item.id !== id));

  return { items, loading, loadError, reload, removeItem };
};

/* ─── Row ───────────────────────────────────────────────────────────────── */

// One imported student: name + e-mail, plan, status badge, failure reason, row menu and checkbox.
const ImportedStudentRow = ({ student, selected, onToggle, onRemove }) => {
  const name = getImportedName(student);
  const reason = student.status === ImportedStatus.FAILED && student.inviteError
    ? <span className="imported-students__reason type-caption">{getInviteErrorText(student.inviteError)}</span>
    : null;
  const statusBadge = (
    <Badge tone={STATUS_BADGE_TONE[student.status] || 'neutral'}>{t(`importedStudents.status_${student.status}`)}</Badge>
  );

  return (
    <ListTableRow
      title={name}
      subtitle={name === student.email ? undefined : student.email}
      nameExtra={reason}
      cells={{ plan: student.plan, status: statusBadge }}
      rowMenuProps={{
        ariaLabel: tf('importedStudents.rowActions', { name }),
        onDelete: () => onRemove(student),
        deleteLabel: t('importedStudents.remove'),
      }}
      selectable={canInvite(student)}
      selected={selected}
      onToggleSelect={() => onToggle(student.id)}
      selectAriaLabel={tf('importedStudents.selectAria', { name })}
    />
  );
};

ImportedStudentRow.propTypes = {
  student: PropTypes.shape({
    id: PropTypes.string.isRequired,
    email: PropTypes.string.isRequired,
    fullName: PropTypes.string,
    firstName: PropTypes.string,
    lastName: PropTypes.string,
    plan: PropTypes.string,
    status: PropTypes.oneOf(Object.values(ImportedStatus)).isRequired,
    inviteError: PropTypes.string,
  }).isRequired,
  selected: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};

/* ─── Invite bar ────────────────────────────────────────────────────────── */

// Batch bar above the list: select-all/clear toggle on the left, the invite to the selection on the right.
const InviteBar = ({ count, selectableCount, sending, onToggleAll, onSend }) => (
  <div className="library-batch-bar">
    {selectableCount > 0 && (
      <button type="button" className="btn btn--ghost" disabled={sending} onClick={onToggleAll}>
        {count > 0 ? t('importedStudents.clearSelection') : t('importedStudents.selectAll')}
      </button>
    )}
    <div className="library-batch-bar__actions">
      <button type="button" className="btn btn--primary" disabled={sending || count === 0} onClick={onSend}>
        {sending ? t('importedStudents.loading') : tf('importedStudents.sendInvites', { n: count })}
      </button>
    </div>
  </div>
);

InviteBar.propTypes = {
  count: PropTypes.number.isRequired,
  selectableCount: PropTypes.number.isRequired,
  sending: PropTypes.bool.isRequired,
  onToggleAll: PropTypes.func.isRequired,
  onSend: PropTypes.func.isRequired,
};

/* ─── Content (loading → error → empty → list) ──────────────────────────── */

// Body of the tab, resolved in the order loading, error, empty and list.
const ImportedContent = ({ list, selectedIds, sending, onToggle, onToggleAll, onRemove, onSend }) => {
  if (list.loading) {
    return (
      <div className="loading-screen">
        <span className="loading-text type-body">{t('importedStudents.loading')}</span>
      </div>
    );
  }
  if (list.loadError) {
    return (
      <EmptyBlock
        icon={CircleAlert}
        role="alert"
        title={t('importedStudents.errorTitle')}
        description={list.loadError.userMessage || translateError(list.loadError)}
        actionLabel={t('importedStudents.retry')}
        onAction={list.reload}
      />
    );
  }
  if (list.items.length === 0) {
    return (
      <EmptyBlock
        icon={CloudUpload}
        title={t('importedStudents.emptyTitle')}
        description={t('importedStudents.emptyDescription')}
      />
    );
  }
  return (
    <>
      <InviteBar
        count={selectedIds.size}
        selectableCount={list.items.filter(canInvite).length}
        sending={sending}
        onToggleAll={onToggleAll}
        onSend={onSend}
      />
      <ListTable nameLabel={t('importedStudents.nameLabel')} columns={COLUMNS} selectable>
        {list.items.map((student) => (
          <ImportedStudentRow
            key={student.id}
            student={student}
            selected={selectedIds.has(student.id)}
            onToggle={onToggle}
            onRemove={onRemove}
          />
        ))}
      </ListTable>
    </>
  );
};

ImportedContent.propTypes = {
  list: PropTypes.object.isRequired,
  selectedIds: PropTypes.instanceOf(Set).isRequired,
  sending: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
  onToggleAll: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onSend: PropTypes.func.isRequired,
};

/* ─── ImportedStudentsPanel ─────────────────────────────────────────────── */

// "Importados" tab of Meus alunos (admin only): imported students, batch invite and removal.
const ImportedStudentsPanel = ({ refreshKey = 0 }) => {
  const { showToast } = useToast();
  const list = useImportedStudentsList(refreshKey);
  const { dialogProps, requestConfirm } = useConfirmDialog();
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [sending, setSending] = useState(false);

  const handleToggle = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAll = () => {
    setSelectedIds(selectedIds.size > 0 ? new Set() : new Set(list.items.filter(canInvite).map((item) => item.id)));
  };

  const handleSendInvites = async () => {
    setSending(true);
    const sentIds = new Set();
    try {
      const results = await inviteInChunks([...selectedIds], (pieceResults) => {
        pieceResults.forEach((result) => sentIds.add(result.id));
      });
      const { message, tone } = buildInviteSummary(results);
      showToast(message, tone);
      setSelectedIds(new Set());
      await list.reload();
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
      if (sentIds.size > 0) {
        // why: earlier chunks already went out; drop them from the selection and reload to show their statuses.
        setSelectedIds((prev) => new Set([...prev].filter((id) => !sentIds.has(id))));
        await list.reload();
      }
    } finally {
      setSending(false);
    }
  };

  const handleRemove = (student) => requestConfirm({
    message: tf('importedStudents.removeConfirm', { name: getImportedName(student) }),
    confirmLabel: t('importedStudents.remove'),
    busyLabel: t('importedStudents.removing'),
    onConfirm: async () => {
      await removeImportedStudent(student.id);
      list.removeItem(student.id);
      setSelectedIds((prev) => new Set([...prev].filter((id) => id !== student.id)));
      showToast(t('importedStudents.removeSuccess'), 'success');
    },
  });

  return (
    <div>
      <ImportedContent
        list={list}
        selectedIds={selectedIds}
        sending={sending}
        onToggle={handleToggle}
        onToggleAll={handleToggleAll}
        onRemove={handleRemove}
        onSend={handleSendInvites}
      />
      {dialogProps && <ConfirmDialog {...dialogProps} />}
    </div>
  );
};

ImportedStudentsPanel.propTypes = {
  refreshKey: PropTypes.number,
};

export default ImportedStudentsPanel;
