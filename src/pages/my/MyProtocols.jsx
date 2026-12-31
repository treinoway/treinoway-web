import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, Calendar } from 'lucide-react';
import api from '../../api/axios';
import Badge from '../../components/ds/Badge';
import { formatDateForDisplay } from '../../utils/dateFormat';
import { getProtocolTypeLabel } from '../../constants/protocolTypes';
import { getStatusLabel, getStatusBadgeClass } from '../../constants/protocolStatus';

const MyProtocols = () => {
  const [protocols, setProtocols] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProtocols();
  }, []);

  const fetchProtocols = async () => {
    try {
      const response = await api.get('/my/protocols');
      setProtocols(response.data);
    } catch (error) {
      console.error('Failed to fetch protocols:', error);
    } finally {
      setLoading(false);
    }
  };

  const getTrainerLabel = (trainer) => {
    return [trainer?.firstName, trainer?.lastName].filter(Boolean).join(' ')
      || trainer?.name
      || trainer?.email
      || 'N/A';
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-text">Carregando...</div>
      </div>
    );
  }

  return (
    <div>
      <header className="ds-page-header">
        <div className="ds-page-header__heading">
          <ClipboardList size={24} strokeWidth={2} aria-hidden="true" />
          <h1 className="ds-page-header__title type-h1">Minhas rotinas</h1>
        </div>
      </header>

      {protocols.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon empty-state-icon--accent">
            <ClipboardList size={32} strokeWidth={2} />
          </div>
          <p className="empty-state-title">Nenhuma rotina atribuída ainda</p>
          <p>Seu treinador irá atribuir rotinas de treino a você.</p>
        </div>
      ) : (
        <div className="grid-cards">
          {protocols.map((protocol) => (
            <Link
              key={protocol.id}
              to={`/my/protocols/${protocol.id}`}
              className="card-link"
            >
              <div className="card-header-start">
                <h3 className="card-subtitle">Rotina de treino</h3>
                <div className="card-header-badges">
                  {protocol.type && (
                    <Badge tone="brand" variant="tag">{getProtocolTypeLabel(protocol.type)}</Badge>
                  )}
                  <span className={getStatusBadgeClass(protocol.status)}>
                    {getStatusLabel(protocol.status)}
                  </span>
                </div>
              </div>

              <div className="protocol-meta">
                <div>
                  <span className="font-medium">Treinador:</span>{' '}
                  {getTrainerLabel(protocol.trainer)}
                </div>
                <div className="date-display">
                  <Calendar size={14} strokeWidth={2} aria-hidden="true" />
                  {formatDateForDisplay(protocol.startDate)}
                  <span className="date-display__divider">→</span>
                  {formatDateForDisplay(protocol.expirationDate || protocol.endDate)}
                </div>
              </div>

              <div className="protocol-detail-link">Ver detalhes <ArrowRight size={16} strokeWidth={2} aria-hidden="true" /></div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyProtocols;
