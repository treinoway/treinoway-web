import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Dumbbell } from 'lucide-react';
import api from '../../api/axios';
import Segmented from '../../components/ds/Segmented';
import { useToast } from '../../contexts/ToastContext';
import {
  getWorkoutSessionStatusLabel,
  getWorkoutSessionStatusBadgeClass,
  WORKOUT_SESSION_STATUS,
} from '../../constants/workoutSession';

const STATUS_FILTER_OPTIONS = [
  { id: '', label: 'Todos' },
  { id: WORKOUT_SESSION_STATUS.IN_PROGRESS, label: 'Em andamento' },
  { id: WORKOUT_SESSION_STATUS.COMPLETED, label: 'Concluídos' },
  { id: WORKOUT_SESSION_STATUS.ABANDONED, label: 'Abandonados' },
];

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '—';
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  if (minutes === 0) return `${remaining}s`;
  return remaining > 0 ? `${minutes}min ${remaining}s` : `${minutes}min`;
}

function formatSessionDate(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const WorkoutSessions = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const limit = 20;

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit };
      if (statusFilter) params.status = statusFilter;

      const response = await api.get('/my/workout-sessions', { params });
      setSessions(response.data.data);
      setTotal(response.data.total);
    } catch (error) {
      showToast(error.userMessage || 'Erro ao carregar sessões de treino.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, showToast]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleStatusChange = (newStatus) => {
    setStatusFilter(newStatus);
    setPage(1);
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <button onClick={() => navigate('/')} className="btn-back">
        <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" /> Voltar
      </button>

      <header className="ds-page-header">
        <div className="ds-page-header__heading">
          <Dumbbell size={24} strokeWidth={2} aria-hidden="true" />
          <h1 className="ds-page-header__title type-h1">Histórico de treinos</h1>
        </div>
      </header>

      <div className="workout-sessions__filter">
        <Segmented
          ariaLabel="Filtrar por status"
          items={STATUS_FILTER_OPTIONS}
          value={statusFilter}
          onChange={handleStatusChange}
        />
      </div>

      {loading ? (
        <div className="loading-screen">
          <div className="loading-text">Carregando...</div>
        </div>
      ) : sessions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon empty-state-icon--accent">
            <Dumbbell size={32} strokeWidth={2} aria-hidden="true" />
          </div>
          <p className="empty-state-title">Nenhuma sessão encontrada</p>
          <p>Inicie um treino para começar a registrar seu histórico.</p>
        </div>
      ) : (
        <>
          <div className="stack-md">
            {sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                className="card-link"
                onClick={() => navigate(`/my/workout-sessions/${session.id}`)}
              >
                <div className="card-header-start workout-session-card__header">
                  <div>
                    <p className="type-h4">{session.training?.name ?? 'Treino'}</p>
                    <p className="workout-session-card__meta type-body">{formatSessionDate(session.startedAt)}</p>
                  </div>
                  <span className={getWorkoutSessionStatusBadgeClass(session.status)}>
                    {getWorkoutSessionStatusLabel(session.status)}
                  </span>
                </div>

                {session.durationSeconds != null && (
                  <p className="workout-session-card__meta type-body">
                    Duração: <strong>{formatDuration(session.durationSeconds)}</strong>
                  </p>
                )}
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="pagination-row">
              <button
                className="btn btn--secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Anterior
              </button>
              <span className="text-sm text-muted">
                Página {page} de {totalPages}
              </span>
              <button
                className="btn btn--secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default WorkoutSessions;
