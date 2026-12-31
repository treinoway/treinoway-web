import { useState, useEffect, useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Plus, CloudUpload, ArrowRight, ArrowUpDown, Search, SearchX, CircleAlert, Users } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useToast } from '../../contexts/ToastContext';
import { useCollaboration } from '../../contexts/CollaborationContext';
import { useAuth } from '../../contexts/AuthContext';
import { useUiVersion } from '../../contexts/UiVersionContext';
import { t, translateError, extractErrorInfo } from '../../i18n';
import { isEmailVerificationRequired } from '../../lib/emailVerificationGate';
import api from '../../api/axios';
import { inviteStudent } from '../../api/studentInvites';
import { STUDENTS_PAGE_SIZE } from '../../constants/student';
import { StudentInviteOutcome, StudentInviteMessageCode } from '../../constants/studentInvite';
import StudentInvitesPanel from './StudentInvitesPanel';
import ImportedStudentsPanel from './ImportedStudentsPanel';
import { formatRetryAfterDuration } from '../../utils/studentInvite';
import { getStudentDisplayName } from '../../utils/studentRow';
import { STUDENT_STATUSES, StudentStatus, countStudentsByStatus, getStudentStatus } from '../../utils/studentStatus';
import { markOnboardingStepOptimistic } from '../../hooks/useOnboardingStatus';
import useStudentImport from '../../hooks/useStudentImport';
import useStudentCapUpgrade from '../../hooks/useStudentCapUpgrade';
import { BILLING_PATH } from '../../constants/platformPlan';
import Segmented from '../../components/ds/Segmented';
import Tabs from '../../components/ds/Tabs';
import EmptyBlock from '../../components/ds/EmptyBlock';
import ConfirmDialog from '../../components/ds/ConfirmDialog';
import StudentsStatusFilter from '../../components/students/StudentsStatusFilter';
import StudentsTable from '../../components/students/StudentsTable';
import LinkStudentModal from '../../components/students/LinkStudentModal';
import ImportStudentsModal from '../../components/students/ImportStudentsModal';
import UpgradeModal from '../../components/billing/UpgradeModal';

const STUDENTS_TAB = 'students';
const INVITES_TAB = 'invites';
const IMPORTED_TAB = 'imported';
const STATUS_ORDER = {
  [StudentStatus.ACTIVE]: 0,
  [StudentStatus.PENDING]: 1,
  [StudentStatus.OVERDUE]: 2,
};

const STATUS_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: StudentStatus.ACTIVE, label: 'Ativos' },
  { id: StudentStatus.PENDING, label: 'Pendentes' },
  { id: StudentStatus.OVERDUE, label: 'Atenção' },
];

const STATUS_SUPPORT = {
  all: 'alunos vinculados',
  [StudentStatus.ACTIVE]: 'sem pendências',
  [StudentStatus.PENDING]: 'vencendo em breve',
  [StudentStatus.OVERDUE]: 'planos vencidos',
};

const PAGE_TABS = [
  { id: STUDENTS_TAB, labelKey: 'studentInvites.tabStudents' },
  { id: INVITES_TAB, labelKey: 'studentInvites.tabInvites' },
];

const ADMIN_PAGE_TABS = [...PAGE_TABS, { id: IMPORTED_TAB, labelKey: 'studentInvites.tabImported' }];

const readInitialStatusFilter = (searchParams) => {
  const status = searchParams.get('status');
  return STUDENT_STATUSES.includes(status) ? status : 'all';
};

const compareStudents = (sortBy) => (a, b) => {
  if (sortBy === 'status') return STATUS_ORDER[getStudentStatus(a)] - STATUS_ORDER[getStudentStatus(b)];
  return (a.firstName || a.email || '').localeCompare(b.firstName || b.email || '');
};

// Daily invite limit (429) gets a wait time from details.retryAfterSeconds; everything else uses the translated message.
const getLinkErrorMessage = (error) => {
  const { messageCode, details } = extractErrorInfo(error);
  if (messageCode === StudentInviteMessageCode.DAILY_LIMIT && details?.retryAfterSeconds) {
    return t('studentInvites.dailyLimit').replace('{duration}', formatRetryAfterDuration(details.retryAfterSeconds));
  }
  return error.userMessage || translateError(error);
};

/* ─── Metrics ───────────────────────────────────────────────────────────── */

const Kpi = ({ label, value, support, tone }) => (
  <div className="kpi">
    <span className="kpi-label type-overline">{label}</span>
    <span className={`kpi-value students-metrics__value type-h2${tone ? ` kpi-value--${tone}` : ''}`}>{value}</span>
    <span className="kpi-support type-caption">{support}</span>
  </div>
);

Kpi.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.number.isRequired,
  support: PropTypes.string.isRequired,
  tone: PropTypes.oneOf(['warning', 'error']),
};

// Alert tone of a metric, only while there is something to look at.
const toneAboveZero = (count, tone) => (count > 0 ? tone : undefined);

// Roster totals by status.
const StudentsMetrics = ({ counts }) => (
  <section className="section-card students-metrics-card" aria-label="Resumo de alunos">
    <div className="students-metrics">
      <Kpi label="Total" value={counts.all} support={STATUS_SUPPORT.all} />
      <Kpi label="Ativos" value={counts.ativo} support={STATUS_SUPPORT[StudentStatus.ACTIVE]} />
      <Kpi label="Pendentes" value={counts.pendente} support={STATUS_SUPPORT[StudentStatus.PENDING]} tone={toneAboveZero(counts.pendente, 'warning')} />
      <Kpi label="Atenção" value={counts.vencido} support={STATUS_SUPPORT[StudentStatus.OVERDUE]} tone={toneAboveZero(counts.vencido, 'error')} />
    </div>
  </section>
);

StudentsMetrics.propTypes = {
  counts: PropTypes.shape({
    all: PropTypes.number.isRequired,
    ativo: PropTypes.number.isRequired,
    pendente: PropTypes.number.isRequired,
    vencido: PropTypes.number.isRequired,
  }).isRequired,
};

/* ─── Toolbar ───────────────────────────────────────────────────────────── */

// The numbers of the next look: each one is a status with its count and support text.
const buildNumberFilters = (counts) => STATUS_FILTERS.map((filter) => ({
  ...filter,
  count: counts[filter.id],
  support: STATUS_SUPPORT[filter.id],
  alert: filter.id === StudentStatus.OVERDUE && counts[filter.id] > 0,
}));

// Order of the list as a native select.
const SortSelect = ({ sortBy, onSortChange }) => (
  <select
    className="input students-bar__sort"
    value={sortBy}
    onChange={(e) => onSortChange(e.target.value)}
    aria-label="Ordenar alunos"
  >
    <option value="name">Nome A-Z</option>
    <option value="status">Status</option>
  </select>
);

SortSelect.propTypes = {
  sortBy: PropTypes.string.isRequired,
  onSortChange: PropTypes.func.isRequired,
};

// Sort of the next look: on phones the select shrinks to a square and only this icon shows.
const SortSelectNext = (props) => (
  <div className="students-sort-next">
    <ArrowUpDown size={20} strokeWidth={2} aria-hidden="true" />
    <SortSelect {...props} />
  </div>
);

// Search, status filter (classic only: in next the numbers filter) and sort of the list.
const StudentsToolbar = ({ isNext, search, onSearch, statusFilter, onStatusFilter, sortBy, onSortChange, counts }) => (
  <div className="students-bar section-card section-card--compact" role="search">
    <div className="input--search-wrap">
      <Search size={16} strokeWidth={2} aria-hidden="true" />
      <input
        type="text"
        className="input input--search input--on-elevated"
        placeholder="Buscar por nome ou e-mail"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        aria-label="Buscar alunos"
      />
    </div>
    {!isNext && (
      <Segmented
        ariaLabel="Filtrar por status"
        items={STATUS_FILTERS.map((filter) => ({ ...filter, count: counts[filter.id] }))}
        value={statusFilter}
        onChange={onStatusFilter}
        wrap
      />
    )}
    {isNext
      ? <SortSelectNext sortBy={sortBy} onSortChange={onSortChange} />
      : <SortSelect sortBy={sortBy} onSortChange={onSortChange} />}
  </div>
);

StudentsToolbar.propTypes = {
  isNext: PropTypes.bool.isRequired,
  search: PropTypes.string.isRequired,
  onSearch: PropTypes.func.isRequired,
  statusFilter: PropTypes.string.isRequired,
  onStatusFilter: PropTypes.func.isRequired,
  sortBy: PropTypes.string.isRequired,
  onSortChange: PropTypes.func.isRequired,
  counts: PropTypes.object.isRequired,
};

/* ─── Page tabs ─────────────────────────────────────────────────────────── */

// Page sections (Alunos | Convites, plus Importados for admins) as the DS underline tabs.
const StudentsTabs = ({ tabs, activeTab, onChange }) => (
  <div className="students-tabs">
    <Tabs
      ariaLabel={t('studentInvites.tabsAria')}
      tabs={tabs.map((tab) => ({
        id: tab.id,
        label: t(tab.labelKey),
        domId: `students-tab-${tab.id}`,
        controls: `students-tabpanel-${tab.id}`,
      }))}
      value={activeTab}
      onChange={onChange}
    />
  </div>
);

StudentsTabs.propTypes = {
  tabs: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, labelKey: PropTypes.string })).isRequired,
  activeTab: PropTypes.oneOf([STUDENTS_TAB, INVITES_TAB, IMPORTED_TAB]).isRequired,
  onChange: PropTypes.func.isRequired,
};

/* ─── Footer (count + incremental reveal) ───────────────────────────────── */

const StudentsFooter = ({ shown, total, onShowMore }) => (
  <div className="students-footer">
    <span className="students-footer__count type-caption" role="status">
      Mostrando {shown} de {total} {total === 1 ? 'aluno' : 'alunos'}
    </span>
    {shown < total && (
      <button type="button" className="btn btn--ghost" onClick={onShowMore}>
        Ver mais
        <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    )}
  </div>
);

StudentsFooter.propTypes = {
  shown: PropTypes.number.isRequired,
  total: PropTypes.number.isRequired,
  onShowMore: PropTypes.func.isRequired,
};

/* ─── Students list body ────────────────────────────────────────────────── */

const StudentsBody = ({ students, filtered, visibleCount, onShowMore, loadError, onRetry, onLink, onOpen, onUnlink, toolbar }) => {
  if (loadError && students.length === 0) {
    return (
      <EmptyBlock
        icon={CircleAlert}
        role="alert"
        title="Não foi possível carregar os alunos"
        description={loadError}
        actionLabel="Tentar novamente"
        onAction={onRetry}
      />
    );
  }
  if (students.length === 0) {
    return (
      <EmptyBlock
        icon={Users}
        title="Sem alunos ainda"
        description="Vincule seu primeiro aluno para começar a gerenciar treinos e acompanhar a evolução."
        actionLabel={onLink ? 'Vincular primeiro aluno' : undefined}
        onAction={onLink}
      />
    );
  }
  const visible = filtered.slice(0, visibleCount);
  return (
    <>
      {toolbar}
      {filtered.length === 0 ? (
        <EmptyBlock icon={SearchX} title="Sem resultados" description="Nenhum aluno corresponde aos filtros atuais." />
      ) : (
        <StudentsTable students={visible} onOpen={onOpen} onUnlink={onUnlink} />
      )}
      {filtered.length > 0 && (
        <StudentsFooter shown={visible.length} total={filtered.length} onShowMore={onShowMore} />
      )}
    </>
  );
};

StudentsBody.propTypes = {
  students: PropTypes.array.isRequired,
  filtered: PropTypes.array.isRequired,
  visibleCount: PropTypes.number.isRequired,
  onShowMore: PropTypes.func.isRequired,
  loadError: PropTypes.string,
  onRetry: PropTypes.func.isRequired,
  onLink: PropTypes.func,
  onOpen: PropTypes.func.isRequired,
  onUnlink: PropTypes.func,
  toolbar: PropTypes.node,
};

/* ─── Students (page) ───────────────────────────────────────────────────── */

const Students = () => {
  const { showToast } = useToast();
  const { isAdmin } = useAuth();
  const { isNext } = useUiVersion();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(() => readInitialStatusFilter(searchParams));
  const [sortBy, setSortBy] = useState('name');
  const [visibleCount, setVisibleCount] = useState(STUDENTS_PAGE_SIZE);

  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linking, setLinking] = useState(false);

  const [activeTab, setActiveTab] = useState(STUDENTS_TAB);
  const [invitesRefreshKey, setInvitesRefreshKey] = useState(0);
  const [importedRefreshKey, setImportedRefreshKey] = useState(0);

  const showImportedTab = () => {
    setActiveTab(IMPORTED_TAB);
    setImportedRefreshKey((key) => key + 1);
  };

  const studentImport = useStudentImport(showToast, { onImported: showImportedTab });
  const capUpgrade = useStudentCapUpgrade();
  const { can, isActing } = useCollaboration();
  const canEdit = can('students', 'edit');
  const showAdminImport = isAdmin && !isActing;

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await api.get('/trainer/students');
      setStudents(response.data);
    } catch (error) {
      const message = error.userMessage || translateError(error);
      setLoadError(message);
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const counts = useMemo(() => ({
    all: students.length,
    ...countStudentsByStatus(students),
  }), [students]);

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    const matches = (student) => {
      if (statusFilter !== 'all' && getStudentStatus(student) !== statusFilter) return false;
      if (!query) return true;
      const name = getStudentDisplayName(student).toLowerCase();
      return name.includes(query) || (student.email || '').toLowerCase().includes(query);
    };
    return students.filter(matches).sort(compareStudents(sortBy));
  }, [students, search, statusFilter, sortBy]);

  /* ── handlers — filters / paging (any change resets the reveal) ───────── */

  const resetVisibleCount = () => setVisibleCount(STUDENTS_PAGE_SIZE);

  const handleSearch = (value) => {
    setSearch(value);
    resetVisibleCount();
  };

  const handleStatusFilter = (value) => {
    setStatusFilter(value);
    resetVisibleCount();
  };

  const handleSortChange = (value) => {
    setSortBy(value);
    resetVisibleCount();
  };

  const handleShowMore = () => setVisibleCount((count) => count + STUDENTS_PAGE_SIZE);

  /* ── handlers — link ──────────────────────────────────────────────────── */

  const showInvitesTab = () => {
    setActiveTab(INVITES_TAB);
    setInvitesRefreshKey((key) => key + 1);
  };

  const handleStudentLinked = (student, wasFirstStudent) => {
    setStudents((prev) => [...prev, student]);
    showToast(t('studentInvites.linkedToast'), 'success');
    if (!wasFirstStudent) return;
    markOnboardingStepOptimistic('firstStudentLinked');
    navigate('/', { state: { justCompleted: 'firstStudent' } });
  };

  // Invited students are not in the roster yet: no append, no first-student onboarding.
  const handleInviteSent = (invite, emailValue) => {
    const email = invite?.email ?? emailValue;
    showToast(t('studentInvites.invitedToast').replace('{email}', email), 'success');
    showInvitesTab();
  };

  const handleLinkError = async (error) => {
    // why: the app shell opens the e-mail confirmation modal for this refusal, so a toast would repeat it
    if (isEmailVerificationRequired(error)) return;
    // why: at the student cap the upgrade modal replaces both the link modal and the error toast
    if (await capUpgrade.offerUpgradeFor(error)) {
      setShowLinkModal(false);
      return;
    }
    showToast(getLinkErrorMessage(error), 'error');
    if (extractErrorInfo(error).messageCode !== StudentInviteMessageCode.ALREADY_PENDING) return;
    setShowLinkModal(false);
    showInvitesTab();
  };

  const handleLinkSubmit = async (emailValue) => {
    setLinking(true);
    const wasFirstStudent = students.length === 0;
    try {
      const result = await inviteStudent(emailValue);
      setShowLinkModal(false);
      if (result.outcome === StudentInviteOutcome.INVITED) {
        handleInviteSent(result.invite, emailValue);
      } else {
        handleStudentLinked(result.student, wasFirstStudent);
      }
    } catch (error) {
      await handleLinkError(error);
    } finally {
      setLinking(false);
    }
  };

  /* ── handlers — unlink / open ─────────────────────────────────────────── */

  const handleUnlinkStudent = (student) => {
    const name = getStudentDisplayName(student);
    setConfirmDialog({
      message: `Desvincular ${name}? Esta ação não pode ser desfeita.`,
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          await api.delete(`/trainer/students/${student.id}`);
          setStudents((prev) => prev.filter((s) => s.id !== student.id));
          showToast('Aluno desvinculado.', 'success');
        } catch (error) {
          showToast(error.userMessage || translateError(error), 'error');
        }
      },
    });
  };

  const handleOpenStudent = (student) => {
    navigate(`/trainer/students/${student.id}`, { state: { student } });
  };

  const handleOpenLinkModal = () => setShowLinkModal(true);

  /* ── render ───────────────────────────────────────────────────────────── */

  if (loading) {
    return (
      <div className="loading-screen">
        <span className="loading-text type-body">Carregando...</span>
      </div>
    );
  }

  const pageTabs = showAdminImport ? ADMIN_PAGE_TABS : PAGE_TABS;
  // why: if admin is lost while on "Importados", fall back to the roster instead of an empty tab
  const visibleTab = pageTabs.some((tab) => tab.id === activeTab) ? activeTab : STUDENTS_TAB;

  const toolbar = (
    <StudentsToolbar
      isNext={isNext}
      search={search}
      onSearch={handleSearch}
      statusFilter={statusFilter}
      onStatusFilter={handleStatusFilter}
      sortBy={sortBy}
      onSortChange={handleSortChange}
      counts={counts}
    />
  );

  const summary = isNext
    ? <StudentsStatusFilter items={buildNumberFilters(counts)} value={statusFilter} onChange={handleStatusFilter} />
    : <StudentsMetrics counts={counts} />;

  return (
    <div>
      <header className="ds-page-header">
        <div className="ds-page-header__heading">
          <Users size={24} strokeWidth={2} aria-hidden="true" />
          <h1 className="ds-page-header__title type-h1">Meus alunos</h1>
        </div>
        {canEdit && (
          <div className="ds-page-header__actions">
            {showAdminImport && (
              <button type="button" className="btn btn--ghost" onClick={studentImport.open}>
                <CloudUpload size={16} strokeWidth={2} aria-hidden="true" />
                Importar alunos
              </button>
            )}
            {students.length > 0 && (
              <button type="button" className="btn btn--primary" onClick={handleOpenLinkModal}>
                <Plus size={16} strokeWidth={2} aria-hidden="true" />
                Vincular aluno
              </button>
            )}
          </div>
        )}
      </header>

      <StudentsTabs tabs={pageTabs} activeTab={visibleTab} onChange={setActiveTab} />

      {visibleTab === IMPORTED_TAB && (
        <div id={`students-tabpanel-${IMPORTED_TAB}`} role="tabpanel" aria-labelledby={`students-tab-${IMPORTED_TAB}`}>
          <ImportedStudentsPanel refreshKey={importedRefreshKey} />
        </div>
      )}
      {visibleTab === INVITES_TAB && (
        <div id={`students-tabpanel-${INVITES_TAB}`} role="tabpanel" aria-labelledby={`students-tab-${INVITES_TAB}`}>
          <StudentInvitesPanel refreshKey={invitesRefreshKey} />
        </div>
      )}
      {visibleTab === STUDENTS_TAB && (
        <div id={`students-tabpanel-${STUDENTS_TAB}`} role="tabpanel" aria-labelledby={`students-tab-${STUDENTS_TAB}`}>
          {students.length > 0 && summary}
          <StudentsBody
            students={students}
            filtered={filtered}
            visibleCount={visibleCount}
            onShowMore={handleShowMore}
            loadError={loadError}
            onRetry={fetchStudents}
            onLink={canEdit ? handleOpenLinkModal : undefined}
            onOpen={handleOpenStudent}
            onUnlink={canEdit ? handleUnlinkStudent : undefined}
            toolbar={toolbar}
          />
        </div>
      )}

      {confirmDialog && (
        <ConfirmDialog
          message={confirmDialog.message}
          confirmLabel="Desvincular"
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
        />
      )}

      {showLinkModal && (
        <LinkStudentModal
          onClose={() => setShowLinkModal(false)}
          onSubmit={handleLinkSubmit}
          linking={linking}
        />
      )}

      {capUpgrade.offer && (
        <UpgradeModal
          plan={capUpgrade.offer.plan}
          cap={capUpgrade.offer.cap}
          onClose={capUpgrade.closeOffer}
          onUpgrade={() => navigate(BILLING_PATH)}
        />
      )}

      {studentImport.isOpen && (
        <ImportStudentsModal
          onClose={studentImport.close}
          importStep={studentImport.step}
          onSelectPlatform={() => studentImport.selectStep('upload')}
          onGoBack={studentImport.goBack}
          importFile={studentImport.file}
          onFileChange={(e) => studentImport.selectFile(e.target.files[0] ?? null)}
          importLoading={studentImport.loading}
          onSubmitPreview={studentImport.submitPreview}
          importData={studentImport.data}
          selectedEmails={studentImport.selectedEmails}
          onToggleStudent={studentImport.toggleStudent}
          onToggleAll={studentImport.toggleAll}
          onImport={studentImport.importSelected}
        />
      )}
    </div>
  );
};

export default Students;
