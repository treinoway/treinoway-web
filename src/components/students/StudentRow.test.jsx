import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import ListTable from '../ds/ListTable';
import StudentRow from './StudentRow';
import { STUDENT_COLUMNS } from '../../constants/student';

const STUDENT = {
  id: 's1',
  firstName: 'Gabriel',
  lastName: 'Almeida',
  email: 'gabriel@example.com',
  billingStatus: 'ok',
  adherence: 75,
  adherenceCompleted: 3,
  adherenceExpected: 4,
  lastWorkoutAt: null,
};

// Renders one StudentRow inside its DS ListTable, with or without `onUnlink`.
const renderRow = ({ onUnlink } = {}) => {
  const onOpen = vi.fn();
  render(
    <ListTable nameLabel="Aluno" columns={STUDENT_COLUMNS}>
      <StudentRow student={STUDENT} onOpen={onOpen} onUnlink={onUnlink} />
    </ListTable>,
  );
  return onOpen;
};

describe('StudentRow', () => {
  it('has no row menu without onUnlink (view-only collaborator), and still opens the student', async () => {
    const user = userEvent.setup();
    const onOpen = renderRow();

    expect(screen.queryByRole('button', { name: 'Ações de Gabriel Almeida' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Gabriel Almeida/ }));

    expect(onOpen).toHaveBeenCalledWith(STUDENT);
  });

  it('unlinks from the row menu when onUnlink is given', async () => {
    const user = userEvent.setup();
    const onUnlink = vi.fn();
    renderRow({ onUnlink });

    await user.click(screen.getByRole('button', { name: 'Ações de Gabriel Almeida' }));
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));

    expect(onUnlink).toHaveBeenCalledWith(STUDENT);
  });
});
