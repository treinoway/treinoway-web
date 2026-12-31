import { useState, useEffect } from 'react';
import PhoneInput from './PhoneInput';
import { ProfileEmptySummary, ProfileInfoGrid, ProfileSectionHeader } from './ProfileInfo';
import Select from './Select';
import Badge from './ds/Badge';
import { getServiceModeLabel } from '../constants/serviceMode';
import { useToast } from '../contexts/ToastContext';
import { t, translateError } from '../i18n';
import { formatPhone, toE164 } from '../utils/phone';
import api from '../api/axios';

// WhatsApp for PATCH /trainer: the saved text when untouched, otherwise E.164 or, if unusable, the text as typed.
const resolveWhatsapp = (typed, saved) => {
  if (typed === formatPhone(saved)) return saved || '';
  return toE164(typed) ?? typed;
};

const TrainerProfileSection = () => {
  const { showToast } = useToast();
  const [profileLoading, setProfileLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [trainer, setTrainer] = useState(null);

  const [formData, setFormData] = useState({
    serviceMode: 'hybrid',
    instagram: '',
    facebook: '',
    whatsapp: '',
  });

  useEffect(() => {
    fetchTrainerProfile();
  }, []);

  const fetchTrainerProfile = async () => {
    setProfileLoading(true);
    try {
      const response = await api.get('/trainer');
      const data = response.data;
      setTrainer(data);
      setFormData({
        serviceMode: data.serviceMode || 'hybrid',
        instagram: data.socialNetworks?.instagram || '',
        facebook: data.socialNetworks?.facebook || '',
        whatsapp: formatPhone(data.socialNetworks?.whatsapp),
      });
    } catch (error) {
      console.error('Failed to fetch trainer profile:', error);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleCancel = () => {
    if (trainer) {
      setFormData({
        serviceMode: trainer.serviceMode || 'hybrid',
        instagram: trainer.socialNetworks?.instagram || '',
        facebook: trainer.socialNetworks?.facebook || '',
        whatsapp: formatPhone(trainer.socialNetworks?.whatsapp),
      });
    }
    setEditing(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await api.patch('/trainer', {
        trainer: { serviceMode: formData.serviceMode },
        socials: {
          instagram: formData.instagram,
          facebook: formData.facebook,
          whatsapp: resolveWhatsapp(formData.whatsapp, trainer?.socialNetworks?.whatsapp),
        },
      });
      setTrainer(response.data);
      setFormData({
        serviceMode: response.data.serviceMode || 'hybrid',
        instagram: response.data.socialNetworks?.instagram || '',
        facebook: response.data.socialNetworks?.facebook || '',
        whatsapp: formatPhone(response.data.socialNetworks?.whatsapp),
      });
      showToast('Perfil do treinador atualizado com sucesso!', 'success');
      setEditing(false);
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setLoading(false);
    }
  };

  if (profileLoading) {
    return (
      <div className="card card--mb">
        <div className="loading-screen">
          <span className="loading-text">Carregando...</span>
        </div>
      </div>
    );
  }

  const socialFields = [
    trainer?.socialNetworks?.instagram,
    trainer?.socialNetworks?.facebook,
    trainer?.socialNetworks?.whatsapp,
  ];
  const socialEmptyCount = socialFields.filter((val) => !val).length;

  const modeLabel = getServiceModeLabel(trainer?.serviceMode);

  return (
    <div className="card card--mb">
      <div className="card-header card-header--inline">
        <div className="card-title-group">
          <h2 className="type-h3">Informações do treinador</h2>
          {!editing && modeLabel && <Badge tone="brand" variant="tag">{modeLabel}</Badge>}
        </div>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="btn btn--secondary">
            Editar
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSubmit} className="form fade-in">
          <div className="field">
            <label className="field-label type-caption-strong" htmlFor="trainer-service-mode">Modo de atendimento</label>
            <Select
              id="trainer-service-mode"
              value={formData.serviceMode}
              onChange={(e) => setFormData({ ...formData, serviceMode: e.target.value })}
              disabled={loading}
            >
              <option value="online">Online</option>
              <option value="in_person">Presencial</option>
              <option value="hybrid">Híbrido</option>
            </Select>
          </div>

          <div className="field">
            <label className="field-label type-caption-strong" htmlFor="trainer-instagram">Instagram</label>
            <input
              id="trainer-instagram"
              type="text"
              value={formData.instagram}
              onChange={(e) => setFormData({ ...formData, instagram: e.target.value })}
              className="input"
              placeholder="@usuario"
              disabled={loading}
            />
          </div>

          <div className="field">
            <label className="field-label type-caption-strong" htmlFor="trainer-facebook">Facebook</label>
            <input
              id="trainer-facebook"
              type="text"
              value={formData.facebook}
              onChange={(e) => setFormData({ ...formData, facebook: e.target.value })}
              className="input"
              placeholder="facebook.com/usuario"
              disabled={loading}
            />
          </div>

          <div className="field">
            <label className="field-label type-caption-strong" htmlFor="trainer-whatsapp">WhatsApp</label>
            <PhoneInput
              id="trainer-whatsapp"
              value={formData.whatsapp}
              onChange={(whatsapp) => setFormData({ ...formData, whatsapp })}
              className="input"
              placeholder={t('profile.phone.placeholder')}
              disabled={loading}
            />
          </div>

          <div className="btn-group">
            <button type="submit" disabled={loading} className="btn btn--primary">
              {loading ? 'Salvando...' : 'Salvar'}
            </button>
            <button type="button" onClick={handleCancel} disabled={loading} className="btn btn--secondary">
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="fade-in">
          <div className="profile-section">
            <ProfileSectionHeader title="Redes sociais e contato" emptyCount={socialEmptyCount} />
            <ProfileInfoGrid
              items={[
                { label: 'Instagram', value: trainer?.socialNetworks?.instagram },
                { label: 'Facebook', value: trainer?.socialNetworks?.facebook },
                { label: 'WhatsApp', value: formatPhone(trainer?.socialNetworks?.whatsapp) },
              ]}
            />
            <ProfileEmptySummary count={socialEmptyCount} />
          </div>
        </div>
      )}
    </div>
  );
};

export default TrainerProfileSection;
