import { useState } from 'react';
import PropTypes from 'prop-types';
import Modal from './ds/Modal';
import ConfirmDialog from './ds/ConfirmDialog';
import ExerciseTemplateForm from './ExerciseTemplateForm';

// Ignores close requests (Escape, scrim) while the save is in flight.
const noop = () => {};

// Open modal body: tracks unsaved edits so Escape/scrim/Fechar/Cancelar ask before discarding them, and blocks closing while saving.
const ExerciseTemplateModalContent = ({ onClose, onSuccess, exerciseTemplate, isAdmin }) => {
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const modalTitle = exerciseTemplate?.id ? 'Editar exercício' : 'Criar exercício';

  const requestClose = () => {
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const handleConfirmDiscard = () => {
    setConfirmDiscard(false);
    onClose();
  };

  const handleSuccess = (result) => {
    onClose();
    onSuccess?.(result);
  };

  return (
    <>
      <ExerciseTemplateForm
        exerciseTemplate={exerciseTemplate}
        onSuccess={handleSuccess}
        onCancel={requestClose}
        onDirtyChange={setDirty}
        isAdmin={isAdmin}
        renderFrame={({ form, actions, saving }) => (
          <Modal title={modalTitle} onClose={saving ? noop : requestClose} closeDisabled={saving} footer={actions}>
            {form}
          </Modal>
        )}
      />
      {confirmDiscard && (
        <ConfirmDialog
          message="Descartar alterações?"
          confirmLabel="Descartar"
          cancelLabel="Continuar editando"
          onConfirm={handleConfirmDiscard}
          onCancel={() => setConfirmDiscard(false)}
        />
      )}
    </>
  );
};

ExerciseTemplateModalContent.propTypes = {
  onClose: PropTypes.func.isRequired,
  onSuccess: PropTypes.func,
  exerciseTemplate: PropTypes.object,
  isAdmin: PropTypes.bool,
};

// DS Modal that creates or edits an exercise template; the form's Cancelar/Salvar sit in the fixed modal footer.
const CreateExerciseTemplateModal = ({ open, onClose, onSuccess, exerciseTemplate, isAdmin = false }) => {
  if (!open) return null;
  return (
    <ExerciseTemplateModalContent
      onClose={onClose}
      onSuccess={onSuccess}
      exerciseTemplate={exerciseTemplate}
      isAdmin={isAdmin}
    />
  );
};

CreateExerciseTemplateModal.propTypes = {
  open: PropTypes.bool.isRequired,
  isAdmin: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSuccess: PropTypes.func,
  exerciseTemplate: PropTypes.object,
};

export default CreateExerciseTemplateModal;
