import PropTypes from 'prop-types';
import Modal from './ds/Modal';
import ExerciseTemplateForm from './ExerciseTemplateForm';

// DS Modal that creates or edits an exercise template; the form's Cancelar/Salvar sit in the fixed modal footer.
const CreateExerciseTemplateModal = ({ open, onClose, onSuccess, exerciseTemplate, isAdmin = false }) => {
  if (!open) return null;

  const modalTitle = exerciseTemplate?.id ? 'Editar exercício' : 'Criar exercício';

  const handleSuccess = (result) => {
    onClose();
    onSuccess?.(result);
  };

  return (
    <ExerciseTemplateForm
      exerciseTemplate={exerciseTemplate}
      onSuccess={handleSuccess}
      onCancel={onClose}
      isAdmin={isAdmin}
      renderFrame={({ form, actions }) => (
        <Modal title={modalTitle} onClose={onClose} footer={actions}>
          {form}
        </Modal>
      )}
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
