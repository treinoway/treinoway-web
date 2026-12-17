import { useState, useRef, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, User, BookOpen, ClipboardList, Dumbbell, Activity, Users, LogOut, ChevronDown, FileText, Sparkles, PanelLeft, Zap, CirclePlay, DatabaseZap, MessagesSquare, Trophy, Medal, Salad, Wallet, CreditCard, UsersRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useAiChat } from '../contexts/AiChatContext';
import { useCollaboration } from '../contexts/CollaborationContext';
import ActingBanner from './collaborators/ActingBanner';
import ProfileSwitcher from './collaborators/ProfileSwitcher';
import ProfileSwitchList from './collaborators/ProfileSwitchList';
import Badge from './ds/Badge';
import EmailVerificationBanner from './EmailVerificationBanner';
import EmailVerificationModal from './EmailVerificationModal';
import FeedbackWidget from './FeedbackWidget';
import FinanceSidebarLink from './FinanceSidebarLink';
import ProfileMenuSheet from './ProfileMenuSheet';
import BillingBanner from './billing/BillingBanner';
import TierBadge from './admin/TierBadge';
import useAiAccess from '../hooks/useAiAccess';
import useEmailVerificationPrompt from '../hooks/useEmailVerificationPrompt';
import useConsistencyRankingAccess from '../hooks/useConsistencyRankingAccess';
import useFinanceOverdueCount from '../hooks/useFinanceOverdueCount';
import useStudentFeedbackAccess from '../hooks/useStudentFeedbackAccess';
import useStudentFeedbackUnreadCount from '../hooks/useStudentFeedbackUnreadCount';
import useManagerPendingCounts from '../hooks/useManagerPendingCounts';
import useDismissablePopover from '../hooks/useDismissablePopover';
import { SIDEBAR_BADGE_MAX } from '../constants/finance';
import { STUDENT_FEEDBACK_PATH } from '../constants/studentFeedback';
import { BILLING_PATH } from '../constants/platformPlan';
import { COLLABORATORS_PATH } from '../constants/collaboration';
import { isBillingEnabled } from '../utils/platformPlan';
import { t, tCount, tf } from '../i18n';

const NUTRITIONIST_LINKS = [
  { path: '/nutritionist/patients', label: 'Meus Pacientes', Icon: Users },
  { path: '/nutritionist/foods', label: 'Meus alimentos', Icon: Salad },
];

const BIBLIOTECA_PATHS = ['/trainer/routines', '/trainer/training-templates', '/trainer/exercise-templates', '/trainer/advanced-techniques', '/trainer/anamneses'];

const BIBLIOTECA_CHILDREN = [
  { path: '/trainer/routines', label: 'Rotinas', Icon: ClipboardList, area: 'library' },
  { path: '/trainer/training-templates', label: 'Treinos únicos', Icon: Dumbbell, area: 'library' },
  { path: '/trainer/exercise-templates', label: 'Exercícios', Icon: Activity, area: 'library' },
  { path: '/trainer/advanced-techniques', label: 'Técnicas avançadas', Icon: Zap, area: 'library' },
  { path: '/trainer/anamneses', label: 'Anamneses', Icon: FileText, area: 'anamneses' },
];

// Which nav entries show: the own roles and plan on the own profile, only the granted (and released) areas while acting in a collaboration.
const resolveNavAccess = ({ isActing, can, isTrainer, isNutritionist, hasCollaborations, showBilling, showConsistencyRanking, studentFeedbackOpen }) => {
  if (!isActing) {
    return {
      showPainel: true,
      showTrainerSection: isTrainer,
      showStudents: true,
      showChallenges: true,
      showConsistencyRanking,
      showStudentFeedback: studentFeedbackOpen && isTrainer,
      showFinance: isTrainer || isNutritionist,
      showTutorials: isTrainer,
      showBilling,
      showNutritionist: isNutritionist,
      showCollaborators: isTrainer || hasCollaborations,
      bibliotecaChildren: BIBLIOTECA_CHILDREN,
    };
  }
  return {
    showPainel: false,
    showTrainerSection: true,
    showStudents: can('students'),
    showChallenges: can('challenges'),
    showConsistencyRanking: showConsistencyRanking && can('challenges'),
    showStudentFeedback: studentFeedbackOpen && can('feedbacks'),
    showFinance: can('finance'),
    showTutorials: false,
    showBilling: false,
    showNutritionist: false,
    showCollaborators: false,
    bibliotecaChildren: BIBLIOTECA_CHILDREN.filter((child) => can(child.area)),
  };
};

// Text of a nav count badge, capped at SIDEBAR_BADGE_MAX+.
const countBadgeText = (count) => (count > SIDEBAR_BADGE_MAX ? `${SIDEBAR_BADGE_MAX}+` : String(count));

// Accessible name of the student feedback entry, announcing the unread count when there is one.
const studentFeedbackAriaLabel = (unreadCount) => (unreadCount > 0
  ? tf('studentFeedback.sidebar.unreadAria', { count: tCount('studentFeedback.sidebar.unread', unreadCount) })
  : t('studentFeedback.sidebar.label'));

// Accessible name of the Manager entry, announcing the pending count when there is one.
const managerAriaLabel = (pendingCount) => (pendingCount > 0
  ? tf('adminNav.managerPendingAria', { count: tCount('adminNav.managerPending', pendingCount) })
  : t('adminNav.manager'));

// Accessible name of the Financeiro entry, announcing the overdue charges when there are any.
const financeAriaLabel = (overdueCount) => (overdueCount > 0
  ? tf('finance.sidebar.overdueAria', { count: tCount('finance.count.overdueCharge', overdueCount) })
  : t('finance.sidebar.label'));

// Destinations of the mobile Perfil sheet, gated by the same role and access checks as the sidebar.
const buildProfileMenuEntries = ({ access, isAdmin, counts, isActive }) => {
  const badgeFor = (count) => (count > 0 ? countBadgeText(count) : undefined);
  return [
    { path: '/profile', label: 'Meu Perfil', Icon: User },
    access.showBilling && { path: BILLING_PATH, label: t('billing.navLabel'), Icon: CreditCard },
    access.showCollaborators && { path: COLLABORATORS_PATH, label: t('collaboration.nav.label'), Icon: UsersRound },
    access.showTutorials && { path: '/trainer/tutorials', label: t('tutorials.navLabel'), Icon: CirclePlay },
    access.showFinance && { path: '/financeiro', label: t('finance.sidebar.label'), Icon: Wallet, ariaLabel: financeAriaLabel(counts.financeOverdue), badge: badgeFor(counts.financeOverdue) },
    access.showStudentFeedback && { path: STUDENT_FEEDBACK_PATH, label: t('studentFeedback.sidebar.label'), Icon: MessagesSquare, ariaLabel: studentFeedbackAriaLabel(counts.feedbackUnread), badge: badgeFor(counts.feedbackUnread) },
    isAdmin && { path: '/manager', label: t('adminNav.manager'), Icon: DatabaseZap, ariaLabel: managerAriaLabel(counts.managerPending), badge: badgeFor(counts.managerPending) },
    access.showNutritionist && NUTRITIONIST_LINKS.find((link) => link.path === '/nutritionist/foods'),
  ].filter(Boolean).map((entry) => ({ ...entry, active: isActive(entry.path) }));
};

// Sidebar entry of the student feedback inbox with the unread count (bg + text pair, and a dot while collapsed)
const StudentFeedbackNavLink = ({ active, unreadCount }) => {
  const hasUnread = unreadCount > 0;
  const badge = countBadgeText(unreadCount);
  const ariaLabel = studentFeedbackAriaLabel(unreadCount);
  return (
    <Link to={STUDENT_FEEDBACK_PATH} className={`sidebar-link ${active ? 'sidebar-link--active' : ''}`} aria-label={ariaLabel}>
      <span className="sidebar-link-icon" aria-hidden="true">
        <MessagesSquare size={20} strokeWidth={2} />
        {hasUnread && <span className="sidebar-link-dot" />}
      </span>
      <span className="sidebar-link-label">{t('studentFeedback.sidebar.label')}</span>
      {hasUnread && <span className="sidebar-link-badge sidebar-link-badge--count" aria-hidden="true">{badge}</span>}
    </Link>
  );
};

StudentFeedbackNavLink.propTypes = {
  active: PropTypes.bool.isRequired,
  unreadCount: PropTypes.number.isRequired,
};

// Sidebar entry of the Manager area with the pending items count (bg + text pair, and a dot while collapsed)
const ManagerNavLink = ({ active, pendingCount }) => {
  const hasPending = pendingCount > 0;
  const badge = countBadgeText(pendingCount);
  const ariaLabel = managerAriaLabel(pendingCount);
  return (
    <Link to="/manager" className={`sidebar-link ${active ? 'sidebar-link--active' : ''}`} aria-label={ariaLabel}>
      <span className="sidebar-link-icon" aria-hidden="true">
        <DatabaseZap size={20} strokeWidth={2} />
        {hasPending && <span className="sidebar-link-dot" />}
      </span>
      <span className="sidebar-link-label">{t('adminNav.manager')}</span>
      {hasPending && <span className="sidebar-link-badge sidebar-link-badge--count" aria-hidden="true">{badge}</span>}
    </Link>
  );
};

ManagerNavLink.propTypes = {
  active: PropTypes.bool.isRequired,
  pendingCount: PropTypes.number.isRequired,
};

const Layout = ({ children, noPadding = false }) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [bibliotecaOpen, setBibliotecaOpen] = useState(false); // closed by default; auto-opens on active route via useEffect
  const [bibliotecaPopover, setBibliotecaPopover] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const { user, logout, hasRole } = useAuth();
  const { loading: aiLoading, hasNewResponse: aiHasNewResponse } = useAiChat();
  const showAi = useAiAccess();
  const collaboration = useCollaboration();
  const isTrainer = hasRole('TRAINER');
  const isNutritionist = hasRole('NUTRITIONIST');
  const access = resolveNavAccess({
    isActing: collaboration.isActing,
    can: collaboration.can,
    isTrainer,
    isNutritionist,
    hasCollaborations: collaboration.collaborations.length > 0,
    showBilling: isTrainer && isBillingEnabled(user?.platformPlan),
    showConsistencyRanking: useConsistencyRankingAccess(),
    studentFeedbackOpen: useStudentFeedbackAccess(),
  });
  const { showStudentFeedback, showConsistencyRanking, showBilling, bibliotecaChildren } = access;
  const studentFeedbackUnreadCount = useStudentFeedbackUnreadCount(showStudentFeedback);
  const isAdmin = hasRole('ADMIN');
  const { pendingInvites, newFeedbacks } = useManagerPendingCounts(isAdmin);
  const location = useLocation();
  const navigate = useNavigate();
  const popoverRef = useRef(null);
  const financeOverdueCount = useFinanceOverdueCount();
  const { prompt: verificationPrompt, closePrompt: closeVerificationPrompt } = useEmailVerificationPrompt();
  const activeCollaborationId = collaboration.activeCollaboration?.id ?? null;
  const showAiEntry = (isTrainer || collaboration.isActing) && showAi;

  const isFinanceActive = location.pathname === '/financeiro';
  const financeLink = (
    <FinanceSidebarLink
      active={isFinanceActive}
      overdueCount={financeOverdueCount}
      badgeText={countBadgeText(financeOverdueCount)}
      ariaLabel={financeAriaLabel(financeOverdueCount)}
    />
  );

  const handleSwitchProfile = (collaborationId) => {
    setProfileSheetOpen(false);
    if (collaborationId === activeCollaborationId) return;
    if (collaborationId) collaboration.switchTo(collaborationId);
    else collaboration.exit();
  };

  const handleLogout = () => {
    setProfileSheetOpen(false);
    logout();
    navigate('/login');
  };

  const closeProfileSheet = () => setProfileSheetOpen(false);
  const closeBibliotecaPopover = useCallback(() => setBibliotecaPopover(false), []);
  useDismissablePopover({ open: bibliotecaPopover, refs: [popoverRef], onDismiss: closeBibliotecaPopover });

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  const isBibliotecaActive = () =>
    BIBLIOTECA_PATHS.some((p) => isActive(p));

  // Auto-open sidebar biblioteca group when a child route is active
  useEffect(() => {
    if (isBibliotecaActive()) {
      setBibliotecaOpen(true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const profileMenuEntries = buildProfileMenuEntries({
    access,
    isAdmin,
    counts: { financeOverdue: financeOverdueCount, feedbackUnread: studentFeedbackUnreadCount, managerPending: pendingInvites + newFeedbacks },
    isActive,
  });
  const isProfileMenuActive = profileMenuEntries.some((entry) => entry.active);
  const profileSheetTitle = user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Perfil';

  const navLinks = [
    access.showPainel && { path: '/', label: 'Painel', Icon: Home },
    { path: '/profile', label: 'Meu Perfil', Icon: User },
    access.showCollaborators && { path: COLLABORATORS_PATH, label: t('collaboration.nav.label'), Icon: UsersRound },
  ].filter(Boolean);
  const hasLibrary = bibliotecaChildren.length > 0;
  const collaborations = collaboration.collaborations;
  const switchList = collaborations.length > 0
    ? <ProfileSwitchList collaborations={collaborations} activeId={activeCollaborationId} onChoose={handleSwitchProfile} />
    : null;

  return (
    <div className={`app-layout${noPadding ? ' app-layout--fullscreen' : ''}`}>
      {/* Top App Bar — visible only on mobile */}
      <div className="top-app-bar">
        <img
          src="/img/teufit-f-blue.png"
          alt="TeuFit"
          className="top-app-bar-logo top-app-bar-logo--inverse"
        />
        <span className="top-app-bar-user">{user?.firstName}</span>
      </div>

      {/* Sidebar — visible only on tablet+ */}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar--open' : 'sidebar--collapsed'}`}>
        <div className="sidebar-header">
          <div className="sidebar-header-inner">
            <button
              type="button"
              className="sidebar-logo-btn"
              onClick={() => setSidebarOpen(o => !o)}
              aria-label={sidebarOpen ? 'Recolher menu lateral' : 'Expandir menu lateral'}
              aria-expanded={sidebarOpen}
            >
              <img src="/img/teufit-f-blue.png" alt="TeuFit" className="sidebar-logo-icon" />
            </button>
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setSidebarOpen(false)}
              aria-label="Recolher menu lateral"
              tabIndex={sidebarOpen ? 0 : -1}
            >
              <PanelLeft size={18} strokeWidth={2} />
            </button>
          </div>
        </div>

        <nav className="sidebar-nav">
          {/* Regular nav links */}
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`sidebar-link ${isActive(link.path) ? 'sidebar-link--active' : ''}`}
              aria-label={link.label}
            >
              <span className="sidebar-link-icon" aria-hidden="true">
                <link.Icon size={20} strokeWidth={1.6} />
              </span>
              <span className="sidebar-link-label">{link.label}</span>
            </Link>
          ))}

          {isAdmin && (
            <>
              <div className="sidebar-section-label">{t('adminNav.title')}</div>
              <ManagerNavLink active={isActive('/manager')} pendingCount={pendingInvites + newFeedbacks} />
            </>
          )}

          {/* Trainer section */}
          {access.showTrainerSection && (
            <>
              <div className="sidebar-section-label">Treinador</div>

              {/* Alunos — direct link (no dropdown needed) */}
              {access.showStudents && <Link
                to="/trainer/students"
                className={`sidebar-link ${isActive('/trainer/students') ? 'sidebar-link--active' : ''}`}
                aria-label="Meus Alunos"
              >
                <span className="sidebar-link-icon" aria-hidden="true">
                  <Users size={20} strokeWidth={1.6} />
                </span>
                <span className="sidebar-link-label">Meus Alunos</span>
              </Link>}

              {showConsistencyRanking && (
                <Link
                  to="/trainer/consistency-ranking"
                  className={`sidebar-link ${isActive('/trainer/consistency-ranking') ? 'sidebar-link--active' : ''}`}
                  aria-label={t('trainerNav.consistencyRanking')}
                >
                  <span className="sidebar-link-icon" aria-hidden="true">
                    <Trophy size={20} strokeWidth={1.6} />
                  </span>
                  <span className="sidebar-link-label">{t('trainerNav.consistencyRanking')}</span>
                </Link>
              )}

              {access.showChallenges && <Link
                to="/trainer/challenges"
                className={`sidebar-link ${isActive('/trainer/challenges') ? 'sidebar-link--active' : ''}`}
                aria-label={t('trainerNav.challenges')}
              >
                <span className="sidebar-link-icon" aria-hidden="true">
                  <Medal size={20} strokeWidth={1.6} />
                </span>
                <span className="sidebar-link-label">{t('trainerNav.challenges')}</span>
              </Link>}

              {showStudentFeedback && (
                <StudentFeedbackNavLink active={isActive(STUDENT_FEEDBACK_PATH)} unreadCount={studentFeedbackUnreadCount} />
              )}

              {/* iArnold */}
              {showAi && (
                <Link
                  to="/trainer/ai-assistant"
                  className={`sidebar-link ${isActive('/trainer/ai-assistant') ? 'sidebar-link--active' : ''}`}
                  aria-label="iArnold"
                >
                  <span className="sidebar-link-icon" aria-hidden="true">
                    <Sparkles size={20} strokeWidth={1.6} />
                  </span>
                  <>
                    <span className="sidebar-link-label">iArnold</span>
                    <span className="sidebar-link-badge"><Badge tone="brand" variant="tag">IA</Badge></span>
                  </>
                </Link>
              )}

              {access.showFinance && financeLink}

              {/* Biblioteca dropdown */}
              {hasLibrary && <button
                onClick={() => {
                  if (!sidebarOpen) {
                    setSidebarOpen(true);
                    setBibliotecaOpen(true);
                  } else {
                    setBibliotecaOpen(o => !o);
                  }
                }}
                className={`sidebar-dropdown-toggle ${isBibliotecaActive() ? 'sidebar-link--active' : ''}`}
                aria-label="Biblioteca"
                aria-expanded={bibliotecaOpen}
              >
                <span className="sidebar-link-icon" aria-hidden="true">
                  <BookOpen size={20} strokeWidth={1.6} />
                </span>
                <span className="sidebar-link-label">Biblioteca</span>
                <span className={`sidebar-dropdown-chevron ${bibliotecaOpen ? 'sidebar-dropdown-chevron--open' : ''}`}>
                  <ChevronDown size={14} strokeWidth={1.6} />
                </span>
              </button>}

              {hasLibrary && bibliotecaOpen && sidebarOpen && (
                <div className="sidebar-dropdown-children">
                  {bibliotecaChildren.map((child) => (
                    <Link
                      key={child.path}
                      to={child.path}
                      className={`sidebar-child-link ${isActive(child.path) ? 'sidebar-link--active' : ''}`}
                      aria-label={child.label}
                    >
                      <span className="sidebar-link-icon" aria-hidden="true">
                        <child.Icon size={16} strokeWidth={1.6} />
                      </span>
                      <span className="sidebar-link-label">{child.label}</span>
                    </Link>
                  ))}
                </div>
              )}

              {access.showTutorials && <Link
                to="/trainer/tutorials"
                className={`sidebar-link ${isActive('/trainer/tutorials') ? 'sidebar-link--active' : ''}`}
                aria-label={t('tutorials.navLabel')}
              >
                <span className="sidebar-link-icon" aria-hidden="true">
                  <CirclePlay size={20} strokeWidth={1.6} />
                </span>
                <span className="sidebar-link-label">{t('tutorials.navLabel')}</span>
              </Link>}

              {showBilling && (
                <Link
                  to={BILLING_PATH}
                  className={`sidebar-link ${isActive(BILLING_PATH) ? 'sidebar-link--active' : ''}`}
                  aria-label={t('billing.navLabel')}
                >
                  <span className="sidebar-link-icon" aria-hidden="true">
                    <CreditCard size={20} strokeWidth={2} />
                  </span>
                  <span className="sidebar-link-label">{t('billing.navLabel')}</span>
                </Link>
              )}
            </>
          )}


          {access.showNutritionist && (
            <>
              <div className="sidebar-section-label">Nutricionista</div>
              {!isTrainer && financeLink}
              {NUTRITIONIST_LINKS.map(({ path, label, Icon }) => (
                <Link
                  key={path}
                  to={path}
                  className={`sidebar-link ${isActive(path) ? 'sidebar-link--active' : ''}`}
                  aria-label={label}
                >
                  <span className="sidebar-link-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.6} />
                  </span>
                  <span className="sidebar-link-label">{label}</span>
                </Link>
              ))}
            </>
          )}

        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user-info">
            <div className="sidebar-user-avatar">
              {user?.firstName ? `${user.firstName[0]}${user.lastName?.[0] || ''}`.toUpperCase() : (user?.email?.[0] || '?').toUpperCase()}
            </div>
            <div>
              <div className="sidebar-user-name">{user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : ''}</div>
              <div className="sidebar-user-email">{user?.email}</div>
              {user?.platformPlan?.tier && (
                <span className="sidebar-plan-badge">
                  <TierBadge tier={user.platformPlan.tier} />
                </span>
              )}
            </div>
          </div>
          {collaborations.length > 0 && (
            <ProfileSwitcher collaborations={collaborations} activeId={activeCollaborationId} onChoose={handleSwitchProfile} />
          )}
          <button onClick={handleLogout} className="btn-logout" aria-label="Sair da conta">
            <LogOut size={18} strokeWidth={1.6} />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      <main className={`main-content${noPadding ? ' main-content--fullscreen' : ''}`}>
        {noPadding ? children : (
          <div className="main-content-inner">
            {collaboration.isActing && (
              <ActingBanner ownerName={collaboration.activeCollaboration?.owner?.name ?? ''} onExit={collaboration.exit} />
            )}
            <EmailVerificationBanner />
            {!collaboration.isActing && <BillingBanner />}
            {children}
          </div>
        )}
      </main>

      <FeedbackWidget />

      {verificationPrompt && (
        <EmailVerificationModal reason={verificationPrompt.reason} onClose={closeVerificationPrompt} />
      )}

      {/* Bottom Navigation — visible only on mobile */}
      <nav className="bottom-nav" aria-label="Navegação principal">
        {access.showPainel && <Link
          to="/"
          className={`bottom-nav-item ${isActive('/') ? 'bottom-nav-item--active' : ''}`}
          aria-label="Painel"
        >
          <span className="bottom-nav-item-icon" aria-hidden="true">
            <Home size={22} strokeWidth={2} />
          </span>
          <span className="bottom-nav-item-label">Painel</span>
        </Link>}

        {access.showTrainerSection && access.showStudents && (
          <Link
            to="/trainer/students"
            className={`bottom-nav-item ${isActive('/trainer/students') ? 'bottom-nav-item--active' : ''}`}
            aria-label="Meus Alunos"
          >
            <span className="bottom-nav-item-icon" aria-hidden="true">
              <Users size={22} strokeWidth={2} />
            </span>
            <span className="bottom-nav-item-label">Alunos</span>
          </Link>
        )}

        {access.showNutritionist && (
          <Link
            to="/nutritionist/patients"
            className={`bottom-nav-item ${isActive('/nutritionist') ? 'bottom-nav-item--active' : ''}`}
            aria-label="Pacientes"
          >
            <span className="bottom-nav-item-icon" aria-hidden="true">
              <Users size={22} strokeWidth={2} />
            </span>
            <span className="bottom-nav-item-label">Pacientes</span>
          </Link>
        )}

        {showAiEntry && (
          <Link
            to="/trainer/ai-assistant"
            className={`bottom-nav-item ${isActive('/trainer/ai-assistant') ? 'bottom-nav-item--active' : ''}`}
            aria-label="iArnold"
          >
            <span className="bottom-nav-item-icon" aria-hidden="true">
              <Sparkles size={22} strokeWidth={2} />
            </span>
            <span className="bottom-nav-item-label">iArnold</span>
          </Link>
        )}

        {access.showTrainerSection && hasLibrary && (
          <div className="bottom-nav-popover-wrapper" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setBibliotecaPopover(o => !o)}
              className={`bottom-nav-item ${isBibliotecaActive() ? 'bottom-nav-item--active' : ''}`}
              aria-label="Biblioteca"
              aria-haspopup="true"
              aria-expanded={bibliotecaPopover}
            >
              <span className="bottom-nav-item-icon" aria-hidden="true">
                <BookOpen size={22} strokeWidth={2} />
              </span>
              <span className="bottom-nav-item-label">Biblioteca</span>
            </button>

            {bibliotecaPopover && (
              <div className="bottom-nav-popover" role="menu">
                {bibliotecaChildren.map((child) => (
                  <Link
                    key={child.path}
                    to={child.path}
                    className={`bottom-nav-popover-item ${isActive(child.path) ? 'bottom-nav-popover-item--active' : ''}`}
                    onClick={() => setBibliotecaPopover(false)}
                    role="menuitem"
                  >
                    <child.Icon size={16} strokeWidth={2} />
                    <span>{child.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileSheetOpen(true)}
          className={`bottom-nav-item ${isProfileMenuActive ? 'bottom-nav-item--active' : ''}`}
          aria-label="Perfil"
          aria-haspopup="dialog"
          aria-expanded={profileSheetOpen}
        >
          <span className="bottom-nav-item-icon" aria-hidden="true">
            <User size={22} strokeWidth={2} />
          </span>
          <span className="bottom-nav-item-label">Perfil</span>
        </button>
      </nav>

      {profileSheetOpen && (
        <ProfileMenuSheet
          title={profileSheetTitle}
          subtitle={user?.email}
          entries={profileMenuEntries}
          switcher={switchList}
          onNavigate={closeProfileSheet}
          onLogout={handleLogout}
          onClose={closeProfileSheet}
        />
      )}

      {/* AI floating action button — visible when AI is working or has a new response, and user is not on the AI page */}
      {showAiEntry && !isActive('/trainer/ai-assistant') && (aiLoading || aiHasNewResponse) && (
        <button
          type="button"
          className="ai-fab"
          onClick={() => navigate('/trainer/ai-assistant')}
          aria-label={aiHasNewResponse ? t('iArnold.fab.replied') : t('iArnold.fab.processing')}
        >
          <Sparkles size={20} strokeWidth={2} aria-hidden="true" />
          {aiHasNewResponse && <span className="ai-fab__badge" aria-hidden="true" />}
          {aiLoading && <span className="ai-fab__pulse" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
};

Layout.propTypes = {
  children: PropTypes.node.isRequired,
  noPadding: PropTypes.bool,
};

export default Layout;
