import { useState, useEffect, useId, useMemo } from 'react';
import PropTypes from 'prop-types';
import ConfirmDialog from './ds/ConfirmDialog';
import ExerciseIdentitySection from './exerciseTemplate/ExerciseIdentitySection';
import ExerciseVideoSection from './exerciseTemplate/ExerciseVideoSection';
import ExerciseVisibilitySection from './exerciseTemplate/ExerciseVisibilitySection';
import ExerciseTechniquesSection from './exerciseTemplate/ExerciseTechniquesSection';
import { useToast } from '../contexts/ToastContext';
import { translateError } from '../i18n';
import api from '../api/axios';
import { getGifUrlError } from '../utils/gif';
import { isCoarsePointer } from '../utils/pointer';
import { haveSameTechniqueIds, sortTechniquesByOrder, toTechniqueIds, withoutDeletedTechniques } from '../utils/advancedTechniques';

const EMPTY_FORM = {
  name: '',
  type: 'strength',
  videoUrl: '',
  gifUrl: '',
  videoFileKey: null,
  videoFilePreviewUrl: null,
  isPublic: false,
  advancedTechniques: [],
};

const buildPayload = (data, { includeVisibility, hadGif, initialTechniques, initialVideoFileKey }) => {
  const payload = { name: data.name, type: data.type };
  if (includeVisibility) payload.isPublic = data.isPublic;
  if (data.videoUrl?.trim()) payload.videoUrl = data.videoUrl.trim();
  const gifUrl = data.gifUrl?.trim();
  if (gifUrl) payload.gifUrl = gifUrl;
  else if (hadGif) payload.gifUrl = null;
  // why: an untouched uploaded video is left out so the API keeps it; a removal sends null
  if ((data.videoFileKey ?? null) !== (initialVideoFileKey ?? null)) payload.videoFileKey = data.videoFileKey ?? null;
  // why: comparing the live list to the raw initial one also resends when only deleted techniques were dropped
  if (!haveSameTechniqueIds(withoutDeletedTechniques(data.advancedTechniques), initialTechniques)) payload.advancedTechniqueIds = toTechniqueIds(data.advancedTechniques);
  return payload;
};

const buildInitialForm = (template) => {
  if (!template) return EMPTY_FORM;
  return {
    name: template.name || '',
    type: template.type || '',
    videoUrl: template.videoUrl || '',
    gifUrl: template.gifUrl || '',
    videoFileKey: template.videoFileKey ?? null,
    videoFilePreviewUrl: template.videoFileUrl ?? null,
    isPublic: template.isPublic || false,
    advancedTechniques: sortTechniquesByOrder(template.advancedTechniques),
  };
};

/**
 * Create/edit form of an exercise template (one component for both).
 * `variant="page"` renders each section as a `section-card` (editor page); the default
 * `"sheet"` renders them flat inside a dialog. `onDirtyChange(bool)` reports unsaved edits.
 * `renderFrame({ form, actions, saving })` places the Cancelar/Salvar actions outside the form (e.g. a modal footer).
 */
const ExerciseTemplateForm = ({ exerciseTemplate, onSuccess, onCancel, onNameChange, onDirtyChange, variant = 'sheet', isAdmin = false, renderFrame }) => {
  const { showToast } = useToast();
  const formId = useId();
  const initialForm = useMemo(() => buildInitialForm(exerciseTemplate), [exerciseTemplate]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formData, setFormData] = useState(initialForm);
  const [nameError, setNameError] = useState('');
  const [gifUrlError, setGifUrlError] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [publicConfirmedThisSession, setPublicConfirmedThisSession] = useState(false);

  const isEditing = !!exerciseTemplate?.id;
  const sectionClass = variant === 'page' ? 'section-card editor-page__section' : 'editor-page__section';
  const isDirty = JSON.stringify(formData) !== JSON.stringify(initialForm);

  useEffect(() => {
    setFormData(initialForm);
    setPublicConfirmedThisSession(false);
    onNameChange?.(initialForm.name);
  }, [initialForm, onNameChange]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const updateField = (field, value) => setFormData((prev) => ({ ...prev, [field]: value }));

  const handleNameChange = (value) => {
    updateField('name', value);
    setNameError('');
    onNameChange?.(value);
  };

  const closeDialog = () => setConfirmDialog(null);

  const handlePublicToggle = (checked) => {
    if (!checked || publicConfirmedThisSession) {
      updateField('isPublic', checked);
      return;
    }
    setConfirmDialog({
      message: 'Tornar público? Outros treinadores podem usar este exercício na biblioteca compartilhada. Você pode reverter a qualquer momento.',
      confirmTone: 'primary',
      onConfirm: () => {
        closeDialog();
        setPublicConfirmedThisSession(true);
        updateField('isPublic', true);
      },
    });
  };

  const handleRemoveVideo = () => {
    setConfirmDialog({
      message: 'Remover vídeo? O link do vídeo será removido deste exercício.',
      confirmTone: 'danger',
      onConfirm: () => {
        closeDialog();
        updateField('videoUrl', '');
      },
    });
  };

  const persist = async (payload) => {
    if (isEditing) {
      const response = await api.patch(`/trainer/exercise-templates/${exerciseTemplate.id}`, payload);
      showToast('Exercício atualizado com sucesso!', 'success');
      return response;
    }
    const response = await api.post('/trainer/exercise-templates', payload);
    showToast('Exercício criado com sucesso!', 'success');
    return response;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setNameError('Informe o nome do exercício.');
      return;
    }
    const gifError = getGifUrlError(formData.gifUrl);
    setGifUrlError(gifError);
    if (gifError) return;
    if (uploading) return;
    setSaving(true);
    try {
      const response = await persist(buildPayload(formData, { includeVisibility: isAdmin, hadGif: !!initialForm.gifUrl, initialTechniques: initialForm.advancedTechniques, initialVideoFileKey: initialForm.videoFileKey }));
      onSuccess?.(response.data);
    } catch (error) {
      showToast(error.userMessage || translateError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const actions = (
    <>
      <button type="button" onClick={onCancel} className="btn btn--secondary" disabled={saving}>
        Cancelar
      </button>
      <button type="submit" form={formId} disabled={saving || uploading} className="btn btn--primary">
        {saving ? 'Salvando…' : 'Salvar'}
      </button>
    </>
  );

  const form = (
    <form id={formId} onSubmit={handleSubmit} className="editor-page__form" noValidate>
      <div className="editor-page__split">
        <div className="editor-page__col">
        <ExerciseIdentitySection
          className={sectionClass}
          name={formData.name}
          type={formData.type}
          nameError={nameError}
          autoFocusName={!isEditing && !isCoarsePointer()}
          onNameChange={handleNameChange}
          onTypeChange={(value) => updateField('type', value)}
        />
        {isAdmin && (
          <ExerciseVisibilitySection className={sectionClass} isPublic={formData.isPublic} onToggle={handlePublicToggle} />
        )}
        </div>
        <div className="editor-page__col">
        <ExerciseVideoSection
          className={sectionClass}
          videoUrl={formData.videoUrl}
          onVideoUrlChange={(value) => updateField('videoUrl', value)}
          gifUrl={formData.gifUrl}
          onGifUrlChange={(value) => { setGifUrlError(null); updateField('gifUrl', value); }}
          gifError={gifUrlError}
          onRemoveVideo={handleRemoveVideo}
          videoFileKey={formData.videoFileKey}
          videoFilePreviewUrl={formData.videoFilePreviewUrl}
          onVideoFileChange={(key, previewUrl) => setFormData((prev) => ({ ...prev, videoFileKey: key, videoFilePreviewUrl: previewUrl }))}
          onUploadingChange={setUploading}
        />
        <ExerciseTechniquesSection
          className={sectionClass}
          value={formData.advancedTechniques}
          onChange={(value) => updateField('advancedTechniques', value)}
        />
        </div>
      </div>

      {!renderFrame && <div className="editor-page__footer">{actions}</div>}
    </form>
  );

  return (
    <>
      {renderFrame ? renderFrame({ form, actions, saving }) : form}
      {confirmDialog && (
        <ConfirmDialog
          message={confirmDialog.message}
          confirmLabel="Confirmar"
          confirmTone={confirmDialog.confirmTone}
          onConfirm={confirmDialog.onConfirm}
          onCancel={closeDialog}
        />
      )}
    </>
  );
};

ExerciseTemplateForm.propTypes = {
  exerciseTemplate: PropTypes.object,
  onSuccess: PropTypes.func,
  onCancel: PropTypes.func.isRequired,
  onNameChange: PropTypes.func,
  onDirtyChange: PropTypes.func,
  variant: PropTypes.oneOf(['sheet', 'page']),
  /** Only admins set visibility (`isPublic`). */
  isAdmin: PropTypes.bool,
  renderFrame: PropTypes.func,
};

export default ExerciseTemplateForm;
