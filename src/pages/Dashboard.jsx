import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { translateError } from '../i18n';
import { useNavigate } from 'react-router-dom';
import { UserPlus, Users } from 'lucide-react';
import api from '../api/axios';
import NoStudentsModal from '../components/NoStudentsModal';
import ProfessionChoiceCard from '../components/ProfessionChoiceCard';
import { OnboardingChecklistView } from '../components/OnboardingChecklistCard';
import WelcomeHero from '../components/WelcomeHero';
import DashboardBanners from '../components/banners/DashboardBanners';
import ControlTower from '../components/ControlTower';
import ActionGrid from '../components/ActionGrid';
import ActionCard from '../components/ActionCard';
import CollaborationInviteCallouts from '../components/collaborators/CollaborationInviteCallouts';
import useTrainerRoster from '../hooks/useTrainerRoster';
import useTrainerDashboard from '../hooks/useTrainerDashboard';
import useOnboardingChecklist from '../hooks/useOnboardingChecklist';
import usePendingCollaborationInvites from '../hooks/usePendingCollaborationInvites';
import formatHeroDateLabel from '../utils/formatHeroDate';
import getGreeting from '../utils/getGreeting';
import { trackTrainerAccountCreated } from '../lib/conversions';

const SKIP_STORAGE_KEY = 'treinoway.skipNoStudentsWarning';

const Dashboard = () => {
  const { user, hasRole, refreshUser, updateTokens } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const showTrainerCards = hasRole('TRAINER');
  const isNutritionist = hasRole('NUTRITIONIST');
  const showProfessionChoice = !showTrainerCards && !isNutritionist;
  const showBecomeTrainer = isNutritionist && !showTrainerCards;

  const [becomingTrainer, setBecomingTrainer] = useState(false);
  const [checkingStudents, setCheckingStudents] = useState(false);
  const [showNoStudentsModal, setShowNoStudentsModal] = useState(false);

  const roster = useTrainerRoster(showTrainerCards);
  const controlTower = useTrainerDashboard(showTrainerCards);
  const onboardingChecklist = useOnboardingChecklist(showTrainerCards);
  const rosterEmpty = roster.hasCounts && roster.isEmpty;
  const collaborationInvites = usePendingCollaborationInvites();

  useEffect(() => {
    if (refreshUser) {
      refreshUser();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateRoutine = async () => {
    try {
      const skipWarning = localStorage.getItem(SKIP_STORAGE_KEY) === 'true';
      if (skipWarning) {
        navigate('/trainer/protocols/new');
        return;
      }
    } catch {
      // localStorage unavailable; proceed with API check
    }

    // Roster counts are usually already known (cache or the Pulse fetch), so
    // this is instant — only a true cache miss falls back to a fresh check.
    if (roster.hasCounts) {
      if (roster.isEmpty) {
        setShowNoStudentsModal(true);
      } else {
        navigate('/trainer/protocols/new');
      }
      return;
    }

    setCheckingStudents(true);
    try {
      const response = await api.get('/trainer/students');
      const students = response.data;

      if (students.length > 0) {
        navigate('/trainer/protocols/new');
      } else {
        setShowNoStudentsModal(true);
      }
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setCheckingStudents(false);
    }
  };

  const handleBecomeTrainer = async () => {
    setBecomingTrainer(true);

    try {
      const response = await api.patch('/become-trainer');

      const newAccessToken = response.data.token?.accessToken || response.data.accessToken;
      const newRefreshToken = response.data.refreshToken;

      updateTokens(newAccessToken, newRefreshToken);
      trackTrainerAccountCreated();

      showToast('Conta de treinador ativada.', 'success');

      await refreshUser();
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setBecomingTrainer(false);
    }
  };

  const dateLabel = formatHeroDateLabel();
  const greeting = getGreeting();

  let heroCta = null;
  if (showTrainerCards) {
    heroCta = rosterEmpty
      ? { label: 'Vincular primeiro aluno', to: '/trainer/students' }
      : { label: 'Criar rotina', onClick: handleCreateRoutine, loading: checkingStudents };
  }

  return (
    <div>
      <WelcomeHero
        name={user?.firstName}
        dateLabel={dateLabel}
        subtitle="Pronto para o trabalho de hoje?"
        cta={heroCta}
        greeting={greeting}
      />

      <CollaborationInviteCallouts
        invites={collaborationInvites.invites}
        busyId={collaborationInvites.busyId}
        onAccept={collaborationInvites.accept}
        onDecline={collaborationInvites.decline}
        onDismiss={collaborationInvites.dismiss}
      />

      <DashboardBanners />

      {showProfessionChoice && <ProfessionChoiceCard />}

      {showTrainerCards && <OnboardingChecklistView checklist={onboardingChecklist} placement="top" />}

      {showTrainerCards && (
        <ControlTower
          data={controlTower.data}
          loading={controlTower.loading}
          error={controlTower.error}
          rosterEmpty={rosterEmpty}
          onRetry={controlTower.refetch}
        />
      )}

      {showTrainerCards && <OnboardingChecklistView checklist={onboardingChecklist} placement="bottom" />}
      {isNutritionist && (
        <section>
          <div className="section-header">
            <h2 className="dashboard-section-title">Nutrição</h2>
          </div>
          <ActionGrid>
            <ActionCard
              icon={Users}
              title="Meus pacientes"
              description="Monte e publique o plano alimentar dos seus pacientes"
              to="/nutritionist/patients"
            />
          </ActionGrid>
        </section>
      )}

      {showBecomeTrainer && (
        <section>
          <div className="section-header">
            <h2 className="dashboard-section-title">Comece a atender</h2>
          </div>
          <ActionGrid>
            <ActionCard
              icon={UserPlus}
              title="Seja um Treinador"
              description="Habilite sua conta para criar rotinas, gerenciar alunos e muito mais"
              onClick={handleBecomeTrainer}
              loading={becomingTrainer}
              variant="primary"
            />
          </ActionGrid>
        </section>
      )}

      <NoStudentsModal
        open={showNoStudentsModal}
        onClose={() => setShowNoStudentsModal(false)}
        onConfirm={() => {
          setShowNoStudentsModal(false);
          navigate('/trainer/students');
        }}
      />
    </div>
  );
};

export default Dashboard;
