import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import ImportPreviewTable from './ImportPreviewTable';

// Builds one preview student as the service returns it.
const buildStudent = (overrides = {}) => ({
  fullName: 'Nova Aluna',
  firstName: 'Nova',
  lastName: 'Aluna',
  email: 'nova@example.com',
  plan: 'Mensal',
  status: 'Entregue',
  expirationDate: '01/10/2026',
  duplicateEmail: false,
  existing: null,
  ...overrides,
});

const students = [
  buildStudent(),
  buildStudent({ fullName: 'Linked Aluno', email: 'linked@example.com', existing: 'linked' }),
  buildStudent({ fullName: 'Invited Aluno', email: 'invited@example.com', existing: 'invited' }),
  buildStudent({ fullName: 'Imported Aluno', email: 'imported@example.com', existing: 'imported' }),
];

// Returns the table row that shows the given text.
const rowOf = (text) => screen.getAllByRole('row').find((row) => within(row).queryByText(text));

// Renders the preview table with the given selection.
const renderTable = (selected = ['nova@example.com']) => {
  const onToggleStudent = vi.fn();
  const onToggleAll = vi.fn();
  render(
    <ImportPreviewTable
      students={students}
      selectedEmails={new Set(selected)}
      onToggleStudent={onToggleStudent}
      onToggleAll={onToggleAll}
    />,
  );
  return { onToggleStudent, onToggleAll };
};

describe('ImportPreviewTable', () => {
  it('C12 shows the existing reason as a design-system Badge on each row', () => {
    renderTable();

    expect(within(rowOf('Linked Aluno')).getByText('Já é aluno')).toHaveClass('badge');
    expect(within(rowOf('Invited Aluno')).getByText('Convite pendente')).toHaveClass('badge');
    expect(within(rowOf('Imported Aluno')).getByText('Já importado')).toHaveClass('badge');
    expect(within(rowOf('Nova Aluna')).queryByText(/já é aluno|convite pendente|já importado/i)).not.toBeInTheDocument();
  });

  it('C12 disables the checkbox of rows with an existing reason', () => {
    renderTable();

    expect(screen.getByRole('checkbox', { name: /selecionar linked aluno/i })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /selecionar invited aluno/i })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /selecionar imported aluno/i })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /selecionar nova aluna/i })).toBeEnabled();
  });

  it('C12 shows rows with an existing reason unchecked even when their e-mail is in the selection', () => {
    renderTable(['nova@example.com', 'linked@example.com']);

    expect(screen.getByRole('checkbox', { name: /selecionar linked aluno/i })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /selecionar nova aluna/i })).toBeChecked();
  });

  it('C12 "Selecionar todos" is checked when every selectable row is selected, ignoring existing ones', () => {
    renderTable(['nova@example.com']);

    expect(screen.getByRole('checkbox', { name: /selecionar todos/i })).toBeChecked();
  });

  it('C12 clicking a disabled existing row does not toggle it', async () => {
    const user = userEvent.setup();
    const { onToggleStudent } = renderTable();

    await user.click(screen.getByRole('checkbox', { name: /selecionar invited aluno/i }));

    expect(onToggleStudent).not.toHaveBeenCalled();
  });
});
