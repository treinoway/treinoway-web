import { describe, it, expect, vi } from 'vitest';
import { renderWithRouter, screen } from '../../test/test-utils';
import StudentsTable from './StudentsTable';

const STUDENTS = [
  { id: 's1', firstName: 'Gabriel', lastName: 'Almeida', email: 'gabriel@example.com', billingStatus: 'ok' },
  { id: 's2', firstName: 'Bruna', lastName: 'Costa', email: 'bruna@example.com', billingStatus: 'ok' },
];

// Renders the table, with or without `onUnlink`.
const renderTable = (onUnlink) => renderWithRouter(<StudentsTable students={STUDENTS} onOpen={vi.fn()} onUnlink={onUnlink} />);

describe('StudentsTable without onUnlink (view-only collaborator)', () => {
  it('lists every student with no row menu', () => {
    renderTable(undefined);

    expect(screen.getByText('Gabriel Almeida')).toBeInTheDocument();
    expect(screen.getByText('Bruna Costa')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ações de/ })).not.toBeInTheDocument();
  });

  it('gives each student a row menu when onUnlink is given', () => {
    renderTable(vi.fn());

    expect(screen.getByRole('button', { name: 'Ações de Gabriel Almeida' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ações de Bruna Costa' })).toBeInTheDocument();
  });
});
