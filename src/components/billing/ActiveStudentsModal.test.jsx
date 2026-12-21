import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import ActiveStudentsModal from './ActiveStudentsModal';

const DS = { Modal: 'ds-modal' };

const STUDENTS = [
  { id: 's1', name: 'Ana Beatriz Lima', active: true },
  { id: 's2', name: 'Carlos Menezes', active: true },
  { id: 's3', name: 'Fernanda Rocha', active: true },
  { id: 's4', name: 'João Pedro Alves', active: false },
  { id: 's5', name: 'Luiza Prado', active: false },
];

// Renders the modal with three of five students active on a cap of three, unless overridden.
const renderModal = (props = {}) => {
  const onClose = vi.fn();
  const onSave = vi.fn();
  render(<ActiveStudentsModal students={STUDENTS} cap={3} saving={false} onClose={onClose} onSave={onSave} {...props} />);
  return { onClose, onSave, dialog: screen.getByRole('dialog') };
};

// Checkbox of one student, found by the student name.
const boxOf = (name) => screen.getByRole('checkbox', { name });

describe('ActiveStudentsModal', () => {
  it('is a dialog that lists every student with a checkbox, active ones checked', () => {
    const { dialog } = renderModal();

    expect(dialog).toHaveAccessibleName('Escolha quem continua ativo');
    expect(dialog).toHaveClass(DS.Modal);
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(5);
    expect(boxOf('Ana Beatriz Lima')).toBeChecked();
    expect(boxOf('Carlos Menezes')).toBeChecked();
    expect(boxOf('Fernanda Rocha')).toBeChecked();
    expect(boxOf('João Pedro Alves')).not.toBeChecked();
    expect(boxOf('Luiza Prado')).not.toBeChecked();
  });

  it('explains the cap and counts the selection against it', () => {
    const { dialog } = renderModal();

    expect(dialog).toHaveTextContent('3 alunos ativos');
    expect(within(dialog).getByText('3 de 3 selecionados')).toBeInTheDocument();
  });

  it('enforces the cap: with the cap reached, the unchecked students cannot be picked', () => {
    renderModal();

    expect(boxOf('João Pedro Alves')).toBeDisabled();
    expect(boxOf('Luiza Prado')).toBeDisabled();
    expect(boxOf('Ana Beatriz Lima')).toBeEnabled();
  });

  it('frees a slot when a student is unchecked and locks again when it is taken', async () => {
    const user = userEvent.setup();
    const { dialog } = renderModal();

    await user.click(boxOf('Fernanda Rocha'));

    expect(within(dialog).getByText('2 de 3 selecionados')).toBeInTheDocument();
    expect(boxOf('João Pedro Alves')).toBeEnabled();
    expect(boxOf('Luiza Prado')).toBeEnabled();

    await user.click(boxOf('João Pedro Alves'));

    expect(within(dialog).getByText('3 de 3 selecionados')).toBeInTheDocument();
    expect(boxOf('João Pedro Alves')).toBeChecked();
    expect(boxOf('Fernanda Rocha')).toBeDisabled();
    expect(boxOf('Luiza Prado')).toBeDisabled();
  });

  it('saves exactly the checked students from its only primary button', async () => {
    const user = userEvent.setup();
    const { dialog, onSave, onClose } = renderModal();

    await user.click(boxOf('Fernanda Rocha'));
    await user.click(boxOf('Luiza Prado'));
    const save = within(dialog).getByRole('button', { name: 'Salvar' });
    expect(save).toHaveClass('btn', 'btn--primary');
    expect(dialog.querySelectorAll('.btn--primary')).toHaveLength(1);
    await user.click(save);

    expect(onSave).toHaveBeenCalledTimes(1);
    expect([...onSave.mock.calls[0][0]].sort()).toEqual(['s1', 's2', 's5']);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not let a selection above the cap be saved', async () => {
    const user = userEvent.setup();
    const allActive = STUDENTS.map((student) => ({ ...student, active: true }));
    const { dialog, onSave } = renderModal({ students: allActive });

    expect(within(dialog).getByText('5 de 3 selecionados')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Salvar' })).toBeDisabled();

    await user.click(boxOf('Luiza Prado'));
    await user.click(boxOf('João Pedro Alves'));

    expect(within(dialog).getByText('3 de 3 selecionados')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Salvar' })).toBeEnabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('closes from "Cancelar" without saving', async () => {
    const user = userEvent.setup();
    const { dialog, onSave, onClose } = renderModal();

    await user.click(boxOf('Fernanda Rocha'));
    const cancel = within(dialog).getByRole('button', { name: 'Cancelar' });
    expect(cancel).toHaveClass('btn--secondary');
    await user.click(cancel);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('locks the form and shows "Carregando..." while saving', () => {
    const { dialog } = renderModal({ saving: true });

    expect(within(dialog).getByRole('button', { name: 'Carregando...' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    within(dialog).getAllByRole('checkbox').forEach((box) => expect(box).toBeDisabled());
  });
});
