import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import { cellUnder, expectCellParity, expectColumnHeaders } from '../../test/libraryTable';
import StudentsTable from './StudentsTable';

const DAY_MS = 24 * 60 * 60 * 1000;

const baseStudent = {
  id: 's1',
  firstName: 'Gabriel',
  lastName: 'Almeida',
  email: 'gabriel@example.com',
  billingStatus: 'ok',
  adherence: 75,
  adherenceCompleted: 3,
  adherenceExpected: 4,
  lastWorkoutAt: new Date(Date.now() - 2 * DAY_MS).toISOString(),
};

const secondStudent = {
  id: 's2',
  firstName: 'Bruna',
  lastName: 'Costa',
  email: 'bruna@example.com',
  billingStatus: 'due_soon',
  adherence: 92,
  adherenceCompleted: 11,
  adherenceExpected: 12,
  lastWorkoutAt: new Date().toISOString(),
};

// Renders the table with the given students and fresh handler mocks (overridable).
const renderTable = (students = [baseStudent], handlers = {}) => {
  const props = { onOpen: vi.fn(), onUnlink: vi.fn(), ...handlers };
  renderWithRouter(<StudentsTable students={students} {...props} />);
  return props;
};

// Finds the body row whose accessible name contains the given text.
const getRow = (text) => screen.getByRole('row', { name: new RegExp(text) });

describe('StudentsTable structure', () => {
  it('renders a design-system table inside a table card', () => {
    renderTable();

    const table = screen.getByRole('table');
    expect(table).toHaveClass('table', 'library-table');
    expect(table.closest('.table-card')).not.toBeNull();
  });

  it('renders the headers Aluno, Status, Aderência, Último treino and Ações, without a selection column', () => {
    renderTable();

    expectColumnHeaders(['Aluno', 'Status', 'Aderência', 'Último treino', 'Ações']);
    expect(screen.queryByRole('columnheader', { name: 'Selecionar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('renders one body row per student, in the given order, with one cell per header', () => {
    renderTable([baseStudent, secondStudent]);

    const [head, body] = within(screen.getByRole('table')).getAllByRole('rowgroup');
    expect(within(head).getAllByRole('row')).toHaveLength(1);
    const rows = within(body).getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Gabriel Almeida');
    expect(rows[1]).toHaveTextContent('Bruna Costa');
    rows.forEach((row) => {
      expectCellParity(row);
      within(row).getAllByRole('cell').forEach((cell) => expect(cell.tagName).toBe('TD'));
    });
  });

  it('shows the Aderência and Último treino labels once, as column headers, even with several rows', () => {
    renderTable([baseStudent, secondStudent]);

    expect(screen.getAllByText('Aderência')).toHaveLength(1);
    expect(screen.getByText('Aderência')).toBe(screen.getByRole('columnheader', { name: 'Aderência' }));
    expect(screen.getAllByText('Último treino')).toHaveLength(1);
    expect(screen.getByText('Último treino')).toBe(screen.getByRole('columnheader', { name: 'Último treino' }));
  });

  it('renders every piece of a row exactly once in the DOM', () => {
    renderTable();

    expect(screen.getAllByText('Gabriel Almeida')).toHaveLength(1);
    expect(screen.getAllByText('gabriel@example.com')).toHaveLength(1);
    expect(screen.getAllByText('Ativo')).toHaveLength(1);
    expect(screen.getAllByText('75%')).toHaveLength(1);
    expect(screen.getAllByText('3/4 treinos')).toHaveLength(1);
    expect(screen.getAllByText('Há 2 dias')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Ações de Gabriel Almeida' })).toHaveLength(1);
  });
});

describe('StudentsTable name cell', () => {
  it('shows the avatar, the name as the profile button and the email', () => {
    renderTable();

    const nameCell = cellUnder(getRow('Gabriel Almeida'), 'Aluno');
    const avatar = within(nameCell).getByText('GA');
    const button = within(nameCell).getByRole('button', { name: 'Ver perfil de Gabriel Almeida.' });

    expect(button).toHaveTextContent(/^Gabriel Almeida$/);
    expect(avatar.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(nameCell).getByText('gabriel@example.com')).toBeInTheDocument();
    expect(nameCell).toHaveTextContent(/^GAGabriel Almeidagabriel@example\.com$/);
  });

  it('falls back to the email as the name', () => {
    renderTable([{ id: 's2', email: 'sem.nome@example.com', billingStatus: 'ok' }]);

    const button = screen.getByRole('button', { name: 'Ver perfil de sem.nome@example.com.' });
    expect(button).toHaveTextContent(/^sem\.nome@example\.com$/);
    expect(cellUnder(getRow('sem.nome@example.com'), 'Aluno')).toContainElement(button);
  });

  it('renders blocker tags in the name cell, in backend order, and folds them into the button label', () => {
    renderTable([{
      ...baseStudent,
      blockers: ['no_active_protocol', 'blocked_on_plan'],
      blockersLabel: ['Sem rotina ativa', 'Bloqueado pela sua cota'],
    }]);

    const nameCell = cellUnder(getRow('Gabriel Almeida'), 'Aluno');
    const button = within(nameCell).getByRole('button', {
      name: 'Gabriel Almeida — Sem rotina ativa, Bloqueado pela sua cota. Ver perfil.',
    });
    const studentTag = within(nameCell).getByText('Sem rotina ativa');
    const platformTag = within(nameCell).getByText('Bloqueado pela sua cota');

    expect(button).toHaveTextContent(/^Gabriel Almeida$/);
    expect(studentTag).toHaveClass('badge--tag', 'badge--warning');
    expect(platformTag).toHaveClass('badge--tag', 'badge--neutral');
    expect(studentTag.compareDocumentPosition(platformTag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(nameCell).getByText('gabriel@example.com').compareDocumentPosition(studentTag)
        & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getAllByText('Sem rotina ativa')).toHaveLength(1);
  });

  it('renders no tags and the plain profile label when blockers is empty or missing', () => {
    renderTable([
      { ...baseStudent, blockers: [], blockersLabel: [] },
      secondStudent,
    ]);

    expect(screen.getByRole('button', { name: 'Ver perfil de Gabriel Almeida.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver perfil de Bruna Costa.' })).toBeInTheDocument();
    expect(cellUnder(getRow('Gabriel Almeida'), 'Aluno')).toHaveTextContent(/^GAGabriel Almeidagabriel@example\.com$/);
  });
});

describe('StudentsTable status cell', () => {
  it.each([
    ['ok', 'Ativo', 'badge--success'],
    ['none', 'Ativo', 'badge--success'],
    ['due_soon', 'Pendente', 'badge--warning'],
    ['overdue', 'Vencido', 'badge--error'],
  ])('shows billingStatus %s as the %s badge in the Status cell, not under the name', (billingStatus, label, toneClass) => {
    renderTable([{ ...baseStudent, billingStatus }]);

    const row = getRow('Gabriel Almeida');
    const statusCell = cellUnder(row, 'Status');
    expect(statusCell).toHaveTextContent(new RegExp(`^${label}$`));
    expect(within(statusCell).getByText(label)).toHaveClass('badge--status', toneClass);
    expect(within(cellUnder(row, 'Aluno')).queryByText(label)).not.toBeInTheDocument();
  });

  it('shows Ativo when billingStatus is missing', () => {
    const { billingStatus: _omit, ...withoutBilling } = baseStudent;
    renderTable([withoutBilling]);

    expect(within(cellUnder(getRow('Gabriel Almeida'), 'Status')).getByText('Ativo')).toHaveClass('badge--success');
  });
});

describe('StudentsTable adherence cell', () => {
  it('shows the rounded percent and the completed/expected support text', () => {
    renderTable([{ ...baseStudent, adherence: 84.6, adherenceCompleted: 11, adherenceExpected: 13 }]);

    const cell = cellUnder(getRow('Gabriel Almeida'), 'Aderência');
    expect(within(cell).getByText('85%')).toBeInTheDocument();
    expect(within(cell).getByText('11/13 treinos')).toBeInTheDocument();
    expect(cell).toHaveTextContent(/^85%\s*11\/13 treinos$/);
  });

  it('shows only the percent when the counts are missing', () => {
    renderTable([{ ...baseStudent, adherenceCompleted: null, adherenceExpected: null }]);

    const cell = cellUnder(getRow('Gabriel Almeida'), 'Aderência');
    expect(cell).toHaveTextContent(/^75%$/);
    expect(screen.queryByText(/treinos/)).not.toBeInTheDocument();
  });

  it('shows the "–" fallback when there is no adherence', () => {
    renderTable([{ id: 's2', email: 'sem.nome@example.com', billingStatus: 'ok' }]);

    const cell = cellUnder(getRow('sem.nome@example.com'), 'Aderência');
    expect(cell).toHaveTextContent(/^–$/);
    expect(within(cell).getByText('–')).toHaveClass('kpi-value--muted');
  });

  it('shows a neutral "–" with no counts when no workouts were expected (0/0)', () => {
    renderTable([{ ...baseStudent, adherence: 0, adherenceCompleted: 0, adherenceExpected: 0 }]);

    const cell = cellUnder(getRow('Gabriel Almeida'), 'Aderência');
    const value = within(cell).getByText('–');
    expect(cell).toHaveTextContent(/^–$/);
    expect(value).toHaveClass('kpi-value--muted');
    expect(value).not.toHaveClass('kpi-value--error');
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
    expect(screen.queryByText('0/0 treinos')).not.toBeInTheDocument();
  });

  it.each([
    [92, 'kpi-value--success'],
    [78, 'kpi-value--warning'],
    [20, 'kpi-value--error'],
  ])('tones %s%% adherence as %s', (adherence, toneClass) => {
    renderTable([{ ...baseStudent, adherence }]);

    expect(within(cellUnder(getRow('Gabriel Almeida'), 'Aderência')).getByText(`${adherence}%`)).toHaveClass(toneClass);
  });
});

describe('StudentsTable last workout cell', () => {
  it('shows the relative date with a neutral tone for recent days', () => {
    renderTable();

    const cell = cellUnder(getRow('Gabriel Almeida'), 'Último treino');
    expect(cell).toHaveTextContent(/^Há 2 dias$/);
    expect(within(cell).getByText('Há 2 dias')).not.toHaveClass(
      'kpi-value--success',
      'kpi-value--warning',
      'kpi-value--error',
    );
  });

  it('labels today as "Hoje" in success tone', () => {
    renderTable([{ ...baseStudent, lastWorkoutAt: new Date().toISOString() }]);

    const cell = cellUnder(getRow('Gabriel Almeida'), 'Último treino');
    expect(cell).toHaveTextContent(/^Hoje$/);
    expect(within(cell).getByText('Hoje')).toHaveClass('kpi-value--success');
  });

  it('tones a 10-day gap as warning', () => {
    renderTable([{ ...baseStudent, lastWorkoutAt: new Date(Date.now() - 10 * DAY_MS).toISOString() }]);

    expect(within(cellUnder(getRow('Gabriel Almeida'), 'Último treino')).getByText('Há 10 dias')).toHaveClass('kpi-value--warning');
  });

  it('shows "Nunca" in error tone when the student never trained', () => {
    renderTable([{ id: 's2', email: 'sem.nome@example.com', billingStatus: 'ok' }]);

    const cell = cellUnder(getRow('sem.nome@example.com'), 'Último treino');
    expect(cell).toHaveTextContent(/^Nunca$/);
    expect(within(cell).getByText('Nunca')).toHaveClass('kpi-value--error');
  });
});

describe('StudentsTable opening a student', () => {
  it('calls onOpen once with the student when the name button is clicked', async () => {
    const user = userEvent.setup();
    const { onOpen, onUnlink } = renderTable();

    await user.click(screen.getByRole('button', { name: 'Ver perfil de Gabriel Almeida.' }));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(baseStudent);
    expect(onUnlink).not.toHaveBeenCalled();
  });

  it('calls onOpen once when Enter is pressed on the name button', async () => {
    const user = userEvent.setup();
    const { onOpen } = renderTable();

    screen.getByRole('button', { name: 'Ver perfil de Gabriel Almeida.' }).focus();
    await user.keyboard('{Enter}');

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(baseStudent);
  });

  it.each(['Status', 'Aderência', 'Último treino'])(
    'calls onOpen once with the student when the %s cell is clicked',
    async (column) => {
      const user = userEvent.setup();
      const { onOpen } = renderTable();

      await user.click(cellUnder(getRow('Gabriel Almeida'), column));

      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(onOpen).toHaveBeenCalledWith(baseStudent);
    },
  );

  it('calls onOpen once when the email or a blocker tag is clicked', async () => {
    const user = userEvent.setup();
    const blocked = { ...baseStudent, blockers: ['no_active_protocol'], blockersLabel: ['Sem rotina ativa'] };
    const { onOpen } = renderTable([blocked]);

    await user.click(screen.getByText('gabriel@example.com'));
    expect(onOpen).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText('Sem rotina ativa'));
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenLastCalledWith(blocked);
  });

  it('opens only the clicked student', async () => {
    const user = userEvent.setup();
    const { onOpen } = renderTable([baseStudent, secondStudent]);

    await user.click(cellUnder(getRow('Bruna Costa'), 'Aderência'));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(secondStudent);
  });

  it('does not call onOpen when a column header is clicked', async () => {
    const user = userEvent.setup();
    const { onOpen } = renderTable();

    await user.click(screen.getByRole('columnheader', { name: 'Aderência' }));

    expect(onOpen).not.toHaveBeenCalled();
  });
});

describe('StudentsTable row menu', () => {
  it('renders the menu trigger in the actions cell and opens it without opening the student', async () => {
    const user = userEvent.setup();
    const { onOpen, onUnlink } = renderTable();
    const actionsCell = cellUnder(getRow('Gabriel Almeida'), 'Ações');
    const trigger = within(actionsCell).getByRole('button', { name: 'Ações de Gabriel Almeida' });

    await user.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(within(actionsCell).getByRole('button', { name: 'Desvincular' })).toBeInTheDocument();
    expect(within(actionsCell).queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(onOpen).not.toHaveBeenCalled();
    expect(onUnlink).not.toHaveBeenCalled();
  });

  it('calls onUnlink once with the student from "Desvincular" and does not open the student', async () => {
    const user = userEvent.setup();
    const { onOpen, onUnlink } = renderTable();

    await user.click(screen.getByRole('button', { name: 'Ações de Gabriel Almeida' }));
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));

    expect(onUnlink).toHaveBeenCalledTimes(1);
    expect(onUnlink).toHaveBeenCalledWith(baseStudent);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('unlinks the student of the row whose menu was used', async () => {
    const user = userEvent.setup();
    const { onUnlink } = renderTable([baseStudent, secondStudent]);

    await user.click(screen.getByRole('button', { name: 'Ações de Bruna Costa' }));
    await user.click(within(getRow('Bruna Costa')).getByRole('button', { name: 'Desvincular' }));

    expect(onUnlink).toHaveBeenCalledTimes(1);
    expect(onUnlink).toHaveBeenCalledWith(secondStudent);
  });

  it('names the menu after the email when the student has no name', () => {
    renderTable([{ id: 's2', email: 'sem.nome@example.com', billingStatus: 'ok' }]);

    expect(screen.getByRole('button', { name: 'Ações de sem.nome@example.com' })).toBeInTheDocument();
  });
});
