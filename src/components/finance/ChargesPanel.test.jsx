import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import { cellUnder, expectCellParity, expectColumnHeaders } from '../../test/libraryTable';
import ChargesPanel from './ChargesPanel';
import { useAuth } from '../../contexts/AuthContext';
import {
  TRAINER_ONLY,
  authAs,
  makePayment,
  overduePayment,
  paidPayment,
  pinFinanceClock,
} from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const HEADERS = ['Aluno', 'Status', 'Plano', 'Vencimento', 'Valor', 'Ação', 'Ações'];

const pendingPayment = makePayment({
  id: 'pay-pending',
  dueDate: '2026-10-10',
  student: { id: 'student-2', name: 'João Pereira', avatarUrl: null },
});

const secondOverdue = overduePayment({
  id: 'pay-overdue-2',
  daysOverdue: 9,
  student: { id: 'student-5', name: 'Caio Reis', avatarUrl: null },
});

// Builds a fresh set of row handler mocks.
const buildHandlers = () => ({
  onMarkPaid: vi.fn(),
  onMarkPaidOnDate: vi.fn(),
  onEdit: vi.fn(),
  onRevert: vi.fn(),
  onVoid: vi.fn(),
});

// Renders the panel with the three default charges and no search (overridable through props).
const renderPanel = (props = {}) => {
  const rowHandlers = buildHandlers();
  renderWithRouter(
    <ChargesPanel
      payments={[overduePayment(), pendingPayment, paidPayment()]}
      filter="all"
      onFilterChange={vi.fn()}
      searchValue=""
      onSearchChange={vi.fn()}
      searchQuery=""
      rowHandlers={rowHandlers}
      {...props}
    />,
  );
  return rowHandlers;
};

// Matches a section heading such as "Em atraso · 1", tolerating how the separator spacing is computed.
const sectionName = (label, count) => new RegExp(`^${label}\\s*·\\s*${count}$`);

// Finds the status section (a labelled region) by its heading label and row count.
const getSection = (label, count) => screen.getByRole('region', { name: sectionName(label, count) });

describe('ChargesPanel tables', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });
  afterEach(() => vi.useRealTimers());

  it('renders one design-system table per status section, under the section heading', () => {
    renderPanel();

    expect(screen.getAllByRole('table')).toHaveLength(3);
    ['Em atraso', 'Pendentes', 'Pagas'].forEach((label) => {
      const section = getSection(label, 1);
      const heading = within(section).getByRole('heading', { level: 2, name: sectionName(label, 1) });
      const tables = within(section).getAllByRole('table');

      expect(tables).toHaveLength(1);
      expect(tables[0]).toHaveClass('table', 'library-table');
      expect(tables[0].closest('.table-card')).not.toBeNull();
      expect(section).toContainElement(tables[0].closest('.table-card'));
      expect(heading.compareDocumentPosition(tables[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  it('gives every section table the same headers and one cell per header in each row', () => {
    renderPanel();

    screen.getAllByRole('table').forEach((table) => {
      const headers = within(table).getAllByRole('columnheader');
      expect(headers).toHaveLength(HEADERS.length);
      HEADERS.forEach((name, index) => expect(headers[index]).toHaveAccessibleName(name));

      const [, body] = within(table).getAllByRole('rowgroup');
      within(body).getAllByRole('row').forEach((row) => {
        expect(within(row).getAllByRole('cell')).toHaveLength(HEADERS.length);
      });
    });
  });

  it('puts each charge in the table of its own status section', () => {
    renderPanel();

    const tableOf = (label) => within(getSection(label, 1)).getByRole('table');
    expect(within(tableOf('Em atraso')).getByRole('row', { name: /Maria Silva/ })).toBeInTheDocument();
    expect(within(tableOf('Pendentes')).getByRole('row', { name: /João Pereira/ })).toBeInTheDocument();
    expect(within(tableOf('Pagas')).getByRole('row', { name: /Ana Costa/ })).toBeInTheDocument();
    expect(within(tableOf('Em atraso')).queryByRole('row', { name: /João Pereira/ })).not.toBeInTheDocument();
    expect(within(tableOf('Pagas')).queryByRole('row', { name: /Maria Silva/ })).not.toBeInTheDocument();
  });

  it('renders a single table with the section rows, most overdue first, when a status filter is active', () => {
    renderPanel({ payments: [overduePayment(), secondOverdue, pendingPayment], filter: 'overdue' });

    expectColumnHeaders(HEADERS);
    const section = getSection('Em atraso', 2);
    const [, body] = within(within(section).getByRole('table')).getAllByRole('rowgroup');
    const rows = within(body).getAllByRole('row');

    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Caio Reis');
    expect(rows[1]).toHaveTextContent('Maria Silva');
    rows.forEach(expectCellParity);
    expect(screen.queryByText('João Pereira')).not.toBeInTheDocument();
  });

  it('renders the cells of a charge row under their columns', () => {
    renderPanel({ filter: 'overdue' });

    const row = screen.getByRole('row', { name: /Maria Silva/ });
    expect(within(cellUnder(row, 'Aluno')).getByRole('button', { name: 'Ver histórico de Maria Silva' })).toBeInTheDocument();
    expect(cellUnder(row, 'Status')).toHaveTextContent(/^Atrasada · 5 dias$/);
    expect(cellUnder(row, 'Plano')).toHaveTextContent(/^Consultoria Mensal$/);
    expect(cellUnder(row, 'Vencimento')).toHaveTextContent(/^Venceu 01\/10$/);
    expect(cellUnder(row, 'Valor')).toHaveTextContent(/^R\$\s?99,90$/);
    expect(within(cellUnder(row, 'Ação')).getByRole('button', { name: /^Marcar pago: Maria Silva/ })).toBeInTheDocument();
    expect(within(cellUnder(row, 'Ações')).getByRole('button', { name: 'Ações da cobrança de Maria Silva, vencimento 01/10' })).toBeInTheDocument();
  });

  it('shows "—" in the action cell of a paid charge', () => {
    renderPanel({ filter: 'paid' });

    expect(cellUnder(screen.getByRole('row', { name: /Ana Costa/ }), 'Ação')).toHaveTextContent(/^—$/);
  });

  it('marks only the row of mutatingId as busy and loading', () => {
    renderPanel({ payments: [overduePayment(), secondOverdue], filter: 'overdue', mutatingId: 'pay-overdue' });

    const busyRow = screen.getByRole('row', { name: /Maria Silva/ });
    const idleRow = screen.getByRole('row', { name: /Caio Reis/ });
    expect(busyRow).toHaveAttribute('aria-busy', 'true');
    expect(within(cellUnder(busyRow, 'Ação')).getByRole('button', { name: 'Carregando...' })).toBeDisabled();
    expect(within(busyRow).getByRole('button', { name: /^Ações da cobrança/ })).toBeDisabled();
    expect(idleRow).not.toHaveAttribute('aria-busy');
    expect(within(cellUnder(idleRow, 'Ação')).getByRole('button', { name: /^Marcar pago: Caio Reis/ })).toBeEnabled();
  });

  it('forwards rowHandlers to the table: inline button and menu items receive the payment', async () => {
    const user = userEvent.setup();
    const rowHandlers = renderPanel({ payments: [secondOverdue], filter: 'overdue' });
    const row = screen.getByRole('row', { name: /Caio Reis/ });

    await user.click(within(cellUnder(row, 'Ação')).getByRole('button', { name: /^Marcar pago: Caio Reis/ }));
    expect(rowHandlers.onMarkPaid).toHaveBeenCalledTimes(1);
    expect(rowHandlers.onMarkPaid).toHaveBeenCalledWith(secondOverdue);

    await user.click(within(cellUnder(row, 'Ações')).getByRole('button', { name: /^Ações da cobrança de Caio Reis/ }));
    await user.click(within(cellUnder(row, 'Ações')).getByRole('button', { name: 'Anular cobrança' }));
    expect(rowHandlers.onVoid).toHaveBeenCalledTimes(1);
    expect(rowHandlers.onVoid).toHaveBeenCalledWith(secondOverdue);
    expect(rowHandlers.onEdit).not.toHaveBeenCalled();
  });

  it('filters the table rows by the search query', () => {
    renderPanel({ searchQuery: 'joao' });

    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(within(getSection('Pendentes', 1)).getByRole('row', { name: /João Pereira/ })).toBeInTheDocument();
    expect(screen.queryByText('Maria Silva')).not.toBeInTheDocument();
  });
});

describe('ChargesPanel without rows', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });
  afterEach(() => vi.useRealTimers());

  it('shows the empty filter notice and no table', () => {
    renderPanel({ payments: [pendingPayment], filter: 'overdue' });

    expect(screen.getByText('Ninguém em atraso.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the no-results block and no table when the search matches nothing', () => {
    renderPanel({ searchQuery: 'zzz' });

    expect(screen.getByText('Nenhum aluno encontrado para "zzz".')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('keeps the search field and the status filter with counts', () => {
    renderPanel();

    expect(screen.getByRole('textbox', { name: 'Buscar cobranças por aluno' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Todas (3)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Em atraso (1)' })).toBeInTheDocument();
  });
});
