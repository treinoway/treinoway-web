import { useState, useCallback } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import ConfirmDialog from './ds/ConfirmDialog';
import Modal from './ds/Modal';
import useConfirmDialog from '../hooks/useConfirmDialog';
import WeeklyChampionshipForm from './challenge/WeeklyChampionshipForm';

const DISCARD_MESSAGE = 'Há mudanças não salvas. Descartar e sair?';

// Closing (close button, overlay, Escape and Cancelar) that first asks before discarding unsaved changes
const useDiscardGuard = (hasChanges, onClose) => {
  const { dialogProps, requestConfirm } = useConfirmDialog();
  const handleRequestClose = useCallback(() => {
    if (!hasChanges) {
      onClose();
      return;
    }
    requestConfirm({ message: DISCARD_MESSAGE, confirmLabel: 'Descartar', busyLabel: 'Saindo...', onConfirm: onClose });
  }, [hasChanges, onClose, requestConfirm]);
  return { dialogProps, handleRequestClose };
};

// "Novo campeonato" modal: the weekly championship form, opening the new championship once created
const CreateChampionshipModal = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [dirty, setDirty] = useState(false);
  const { dialogProps, handleRequestClose } = useDiscardGuard(dirty, onClose);

  if (!isOpen) return null;

  const handleCreate = async (body) => {
    const response = await api.post('/trainer/challenges', body);
    onClose();
    showToast('Campeonato criado!', 'success');
    navigate(`/trainer/challenges/${response.data.id}`);
  };

  return (
    <>
      <Modal title="Novo campeonato" onClose={handleRequestClose}>
        <WeeklyChampionshipForm onCreate={handleCreate} onCancel={handleRequestClose} onDirtyChange={setDirty} />
      </Modal>
      {dialogProps && <ConfirmDialog {...dialogProps} />}
    </>
  );
};

CreateChampionshipModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default CreateChampionshipModal;
