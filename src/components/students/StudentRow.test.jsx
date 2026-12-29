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

// Renders one StudentRow for the given student and returns the container, to reach the decorative avatar.
const renderStudent = (student) => {
  const { container } = render(
    <ListTable nameLabel="Aluno" columns={STUDENT_COLUMNS}>
      <StudentRow student={student} onOpen={vi.fn()} />
    </ListTable>,
  );
  return container;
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

  it('shows the student photo in the avatar when avatarUrl is set', () => {
    const container = renderStudent({ ...STUDENT, avatarUrl: 'https://cdn.example.com/a.png' });

    const avatar = container.querySelector('.avatar');
    expect(avatar.querySelector('img')).toHaveAttribute('src', 'https://cdn.example.com/a.png');
    expect(avatar).not.toHaveTextContent('GA');
  });

  it('falls back to the initials when avatarUrl is null', () => {
    const container = renderStudent({ ...STUDENT, avatarUrl: null });

    const avatar = container.querySelector('.avatar');
    expect(avatar).toHaveTextContent('GA');
    expect(avatar.querySelector('img')).not.toBeInTheDocument();
  });
});
