import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, within } from '../../test/test-utils';
import { cellUnder, expectCellParity, expectColumnHeaders } from '../../test/libraryTable';
import ChargesTable from './ChargesTable';
import { useAuth } from '../../contexts/AuthContext';
import {
  DUAL_ROLE,
  NUTRITIONIST_ONLY,
  TRAINER_ONLY,
  authAs,
  makePayment,
  overduePayment,
  paidPayment,
  pinFinanceClock,
  voidPayment,
} from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const HISTORY_PATH_EXACT = /^\/financeiro\/alunos\/student-1$/;

const ALL_MENU_ITEMS = [
  'Marcar pago em outra data…',
  'Editar cobrança',
  'Anular cobrança',
  'Voltar para pendente',
  'Registrar pagamento…',
];

// Builds a fresh set of handler mocks for the table.
const buildHandlers = () => ({
  onMarkPaid: vi.fn(),
  onMarkPaidOnDate: vi.fn(),
  onEdit: vi.fn(),
  onRevert: vi.fn(),
  onVoid: vi.fn(),
});

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// Shows the student name carried in the router state of the history route.
const HistoryStateProbe = () => {
  const location = useLocation();
  return <output aria-label="history state">{location.state?.studentName}</output>;
};

// Renders the table at "/" inside a router that also knows the student finance history route.
const renderTable = (payments, { mutatingId, handlers = buildHandlers() } = {}) => {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route
          path="/"
          element={<><ChargesTable payments={payments} mutatingId={mutatingId} handlers={handlers} /><LocationProbe /></>}
        />
        <Route
          path="/financeiro/alunos/:studentId"
          element={<><LocationProbe /><HistoryStateProbe /></>}
        />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
  return handlers;
};

// Finds the body row whose accessible name contains the given text.
const getRow = (text) => screen.getByRole('row', { name: new RegExp(text) });

// Lists the menu items present, in DOM order (queried by role + name).
const menuItemNames = () => ALL_MENU_ITEMS
  .map((name) => screen.queryByRole('button', { name }))
  .filter(Boolean)
  .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  .map((button) => button.textContent);

// Opens the only charge menu on screen.
const openMenu = async (user) => {
  await user.click(screen.getByRole('button', { name: /^Ações da cobrança/ }));
};

// Asserts that the router is still on the table route.
const expectNoNavigation = () => expect(screen.getByLabelText('location')).toHaveTextContent(/^\/$/);

describe('ChargesTable', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });
  afterEach(() => vi.useRealTimers());

  describe('structure', () => {
    it('renders a design-system table inside a table card', () => {
      renderTable([overduePayment()]);

      const table = screen.getByRole('table');
      expect(table).toHaveClass('table', 'library-table');
      expect(table.closest('.table-card')).not.toBeNull();
    });

    it('renders the headers Aluno, Status, Plano, Vencimento, Valor, Ação and Ações, without a selection column', () => {
      renderTable([overduePayment()]);

      expectColumnHeaders(['Aluno', 'Status', 'Plano', 'Vencimento', 'Valor', 'Ação', 'Ações']);
      expect(screen.queryByRole('columnheader', { name: 'Selecionar' })).not.toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('renders one body row per payment, in the given order, with one cell per header', () => {
      renderTable([overduePayment(), paidPayment(), voidPayment({ student: { id: 'student-4', name: 'Caio Reis', avatarUrl: null } })]);

      const [head, body] = within(screen.getByRole('table')).getAllByRole('rowgroup');
      expect(within(head).getAllByRole('row')).toHaveLength(1);
      const rows = within(body).getAllByRole('row');
      expect(rows).toHaveLength(3);
      expect(rows[0]).toHaveTextContent('Maria Silva');
      expect(rows[1]).toHaveTextContent('Ana Costa');
      expect(rows[2]).toHaveTextContent('Caio Reis');
      rows.forEach((row) => {
        expectCellParity(row);
        within(row).getAllByRole('cell').forEach((cell) => expect(cell.tagName).toBe('TD'));
      });
    });

    it('renders every piece of a row exactly once in the DOM', () => {
      renderTable([overduePayment()]);

      expect(screen.getAllByText('Maria Silva')).toHaveLength(1);
      expect(screen.getAllByText('Atrasada · 5 dias')).toHaveLength(1);
      expect(screen.getAllByText('Consultoria Mensal')).toHaveLength(1);
      expect(screen.getAllByText('Venceu 01/10')).toHaveLength(1);
      expect(screen.getAllByText(/R\$\s?99,90/)).toHaveLength(1);
      expect(screen.getAllByRole('button', { name: /Marcar pago: Maria Silva/ })).toHaveLength(1);
      expect(screen.getAllByRole('button', { name: /^Ações da cobrança/ })).toHaveLength(1);
    });
  });

  describe('cells', () => {
    it('shows student, overdue badge with days, plan, due date and amount under their columns', () => {
      renderTable([overduePayment()]);

      const row = getRow('Maria Silva');
      const nameCell = cellUnder(row, 'Aluno');
      expect(within(nameCell).getByText('Maria Silva')).toBeInTheDocument();
      expect(within(nameCell).getByText('MS')).toBeInTheDocument();
      expect(nameCell).toHaveTextContent(/^MSMaria Silva$/);
      expect(cellUnder(row, 'Status')).toHaveTextContent(/^Atrasada · 5 dias$/);
      expect(cellUnder(row, 'Plano')).toHaveTextContent(/^Consultoria Mensal$/);
      expect(cellUnder(row, 'Vencimento')).toHaveTextContent(/^Venceu 01\/10$/);
      expect(cellUnder(row, 'Valor')).toHaveTextContent(/^R\$\s?99,90$/);
    });

    it('renders the status as a design-system badge', () => {
      renderTable([overduePayment()]);

      const badge = within(cellUnder(getRow('Maria Silva'), 'Status')).getByText('Atrasada · 5 dias');
      expect(badge).toHaveClass('badge', 'badge--status', 'badge--error');
    });

    it('uses "Vence" for a future pending charge, shown as PENDENTE', () => {
      renderTable([makePayment({ dueDate: '2026-10-10' })]);

      const row = getRow('Maria Silva');
      expect(cellUnder(row, 'Vencimento')).toHaveTextContent(/^Vence 10\/10$/);
      expect(cellUnder(row, 'Status')).toHaveTextContent(/^Pendente$/);
    });

    it('uses "Venceu" for a pending charge inside the grace window, still PENDENTE', () => {
      renderTable([makePayment({ dueDate: '2026-10-04' })]);

      const row = getRow('Maria Silva');
      expect(cellUnder(row, 'Vencimento')).toHaveTextContent(/^Venceu 04\/10$/);
      expect(cellUnder(row, 'Status')).toHaveTextContent(/^Pendente$/);
    });

    it('formats paidAt in São Paulo time: 23:30 BRT on 03/10 stays 03/10', () => {
      renderTable([paidPayment({ paidAt: '2026-10-04T02:30:00.000Z' })]);

      const row = getRow('Ana Costa');
      expect(cellUnder(row, 'Vencimento')).toHaveTextContent(/^Paga em 03\/10$/);
      expect(cellUnder(row, 'Status')).toHaveTextContent(/^Paga$/);
    });

    it('shows a voided charge as Anulada with the "Venc." date', () => {
      renderTable([voidPayment()]);

      const row = getRow('Maria Silva');
      expect(cellUnder(row, 'Status')).toHaveTextContent(/^Anulada$/);
      expect(cellUnder(row, 'Vencimento')).toHaveTextContent(/^Venc\. 01\/10$/);
    });

    it('flags debt from a cancelled plan in the Plano cell', () => {
      renderTable([overduePayment({ subscriptionStatus: 'cancelled' })]);

      expect(cellUnder(getRow('Maria Silva'), 'Plano')).toHaveTextContent(/^Consultoria Mensal · plano cancelado$/);
    });

    it('falls back to "Aluno sem nome" when the API name is empty', () => {
      renderTable([makePayment({ student: { id: 's', name: '', avatarUrl: null } })]);

      const row = getRow('Aluno sem nome');
      expect(within(cellUnder(row, 'Aluno')).getByText('Aluno sem nome')).toBeInTheDocument();
      expect(within(row).getByRole('button', { name: /Marcar pago: Aluno sem nome/ })).toBeInTheDocument();
      expect(within(row).getByRole('button', { name: /^Ações da cobrança de Aluno sem nome/ })).toBeInTheDocument();
    });
  });

  describe('action cell', () => {
    it.each([
      ['overdue', () => overduePayment()],
      ['pending', () => makePayment({ dueDate: '2026-10-10' })],
    ])('shows "Marcar pago" with an accessible label on an %s charge', (_status, build) => {
      renderTable([build()]);

      const button = within(cellUnder(getRow('Maria Silva'), 'Ação'))
        .getByRole('button', { name: /^Marcar pago: Maria Silva, R\$\s?99,90$/ });
      expect(button).toHaveTextContent(/^Marcar pago$/);
      expect(button).toBeEnabled();
    });

    it('calls onMarkPaid once with the payment and does not navigate', async () => {
      const user = userEvent.setup();
      const payment = overduePayment();
      const handlers = renderTable([payment]);

      await user.click(screen.getByRole('button', { name: /Marcar pago: Maria Silva, R\$\s?99,90/ }));

      expect(handlers.onMarkPaid).toHaveBeenCalledTimes(1);
      expect(handlers.onMarkPaid).toHaveBeenCalledWith(payment);
      expectNoNavigation();
    });

    it.each([
      ['paid', () => paidPayment({ student: { id: 'student-1', name: 'Maria Silva', avatarUrl: null } })],
      ['voided', () => voidPayment()],
    ])('shows "—" and no inline button on a %s charge', (_status, build) => {
      renderTable([build()]);

      const row = getRow('Maria Silva');
      expect(cellUnder(row, 'Ação')).toHaveTextContent(/^—$/);
      expect(within(row).queryByRole('button', { name: /Marcar pago/ })).not.toBeInTheDocument();
    });
  });

  describe('mutating state', () => {
    it('shows "Carregando..." and disables the button and menu of the mutating row, which is busy', () => {
      renderTable([overduePayment()], { mutatingId: 'pay-overdue' });

      const row = getRow('Maria Silva');
      expect(within(cellUnder(row, 'Ação')).getByRole('button', { name: 'Carregando...' })).toBeDisabled();
      expect(within(cellUnder(row, 'Ações')).getByRole('button', { name: /^Ações da cobrança/ })).toBeDisabled();
      expect(row).toHaveAttribute('aria-busy', 'true');
      expect(screen.queryByRole('button', { name: /Marcar pago/ })).not.toBeInTheDocument();
    });

    it('does not call onMarkPaid while mutating', async () => {
      const user = userEvent.setup();
      const handlers = renderTable([overduePayment()], { mutatingId: 'pay-overdue' });

      await user.click(screen.getByRole('button', { name: 'Carregando...' }));

      expect(handlers.onMarkPaid).not.toHaveBeenCalled();
    });

    it('leaves the other rows idle', () => {
      const other = overduePayment({ id: 'pay-other', student: { id: 's2', name: 'João Lima', avatarUrl: null } });
      renderTable([overduePayment(), other], { mutatingId: 'pay-overdue' });

      const row = getRow('João Lima');
      expect(row).not.toHaveAttribute('aria-busy');
      expect(within(row).getByRole('button', { name: /Marcar pago: João Lima/ })).toBeEnabled();
      expect(within(row).getByRole('button', { name: /^Ações da cobrança de João Lima/ })).toBeEnabled();
    });

    it('has no busy row when nothing is mutating', () => {
      renderTable([overduePayment()]);

      expect(getRow('Maria Silva')).not.toHaveAttribute('aria-busy');
    });
  });

  describe('muted rows', () => {
    it('mutes only the voided charge row', () => {
      renderTable([
        voidPayment({ student: { id: 'student-4', name: 'Caio Reis', avatarUrl: null } }),
        overduePayment(),
        paidPayment(),
      ]);

      expect(getRow('Caio Reis')).toHaveClass('library-table__row--muted');
      expect(getRow('Maria Silva')).not.toHaveClass('library-table__row--muted');
      expect(getRow('Ana Costa')).not.toHaveClass('library-table__row--muted');
    });
  });

  describe('opening the student history', () => {
    it('renders the student name as a button labelled "Ver histórico de {name}" in the name cell', () => {
      renderTable([overduePayment()]);

      const button = within(cellUnder(getRow('Maria Silva'), 'Aluno'))
        .getByRole('button', { name: 'Ver histórico de Maria Silva' });
      expect(button).toHaveTextContent(/^Maria Silva$/);
      expect(screen.getByRole('row', { name: 'Ver histórico de Maria Silva' })).toContainElement(button);
    });

    it('navigates to the subscription history with the name in router state from the name button', async () => {
      const user = userEvent.setup();
      renderTable([overduePayment()]);

      await user.click(screen.getByRole('button', { name: 'Ver histórico de Maria Silva' }));

      expect(screen.getByLabelText('location')).toHaveTextContent(HISTORY_PATH_EXACT);
      expect(screen.getByLabelText('history state')).toHaveTextContent(/^Maria Silva$/);
    });

    it.each(['Status', 'Plano', 'Vencimento', 'Valor'])(
      'navigates to the subscription history when the %s cell of the row is clicked',
      async (column) => {
        const user = userEvent.setup();
        renderTable([overduePayment()]);

        await user.click(cellUnder(getRow('Maria Silva'), column));

        expect(screen.getByLabelText('location')).toHaveTextContent(HISTORY_PATH_EXACT);
        expect(screen.getByLabelText('history state')).toHaveTextContent(/^Maria Silva$/);
      },
    );

    it('navigates to the history of the clicked row only', async () => {
      const user = userEvent.setup();
      renderTable([overduePayment(), paidPayment()]);

      await user.click(cellUnder(getRow('Ana Costa'), 'Valor'));

      expect(screen.getByLabelText('location')).toHaveTextContent(/^\/financeiro\/alunos\/student-3$/);
      expect(screen.getByLabelText('history state')).toHaveTextContent(/^Ana Costa$/);
    });

    it('uses the fallback name in the button label and in the router state when the API name is empty', async () => {
      const user = userEvent.setup();
      renderTable([makePayment({ student: { id: 's', name: '', avatarUrl: null } })]);

      await user.click(screen.getByRole('button', { name: 'Ver histórico de Aluno sem nome' }));

      expect(screen.getByLabelText('location')).toHaveTextContent(/^\/financeiro\/alunos\/s$/);
      expect(screen.getByLabelText('history state')).toHaveTextContent(/^Aluno sem nome$/);
    });

    it('renders plain text and a non-clickable row when the student id is missing', async () => {
      const user = userEvent.setup();
      renderTable([makePayment({ student: { name: 'Sem Id', avatarUrl: null } })]);
      const row = getRow('Sem Id');

      expect(within(cellUnder(row, 'Aluno')).getByText('Sem Id')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Ver histórico/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();

      await user.click(within(row).getByText('Sem Id'));
      await user.click(cellUnder(row, 'Plano'));

      expectNoNavigation();
      expect(within(row).getByRole('button', { name: /Marcar pago: Sem Id/ })).toBeInTheDocument();
    });

    it('does not navigate when a column header is clicked', async () => {
      const user = userEvent.setup();
      renderTable([overduePayment()]);

      await user.click(screen.getByRole('columnheader', { name: 'Plano' }));

      expectNoNavigation();
    });
  });

  describe('audience wording', () => {
    it('trainer only: names the first column "Aluno" and falls back to "Aluno sem nome"', () => {
      renderTable([makePayment({ student: { id: 's', name: '', avatarUrl: null } })]);

      expectColumnHeaders(['Aluno', 'Status', 'Plano', 'Vencimento', 'Valor', 'Ação', 'Ações']);
      const row = getRow('Aluno sem nome');
      expect(within(cellUnder(row, 'Aluno')).getByRole('button', { name: 'Ver histórico de Aluno sem nome' }))
        .toHaveTextContent(/^Aluno sem nome$/);
      expect(within(cellUnder(row, 'Ação')).getByRole('button', { name: /^Marcar pago: Aluno sem nome, R\$\s?99,90$/ }))
        .toBeInTheDocument();
    });

    it('nutritionist only: names the first column "Paciente"', () => {
      vi.mocked(useAuth).mockReturnValue(authAs(NUTRITIONIST_ONLY));
      renderTable([overduePayment()]);

      expectColumnHeaders(['Paciente', 'Status', 'Plano', 'Vencimento', 'Valor', 'Ação', 'Ações']);
      expect(screen.queryByRole('columnheader', { name: 'Aluno' })).not.toBeInTheDocument();
    });

    it('nutritionist only: falls back to "Paciente sem nome" in the name cell and in the "Marcar pago" label', async () => {
      const user = userEvent.setup();
      vi.mocked(useAuth).mockReturnValue(authAs(NUTRITIONIST_ONLY));
      renderTable([makePayment({ student: { id: 's', name: '', avatarUrl: null } })]);

      const row = getRow('Paciente sem nome');
      const nameButton = within(cellUnder(row, 'Paciente')).getByRole('button', { name: 'Ver histórico de Paciente sem nome' });
      expect(nameButton).toHaveTextContent(/^Paciente sem nome$/);
      expect(within(cellUnder(row, 'Ação')).getByRole('button', { name: /^Marcar pago: Paciente sem nome, R\$\s?99,90$/ }))
        .toBeInTheDocument();
      expect(screen.queryByText(/Aluno sem nome/)).not.toBeInTheDocument();

      await user.click(nameButton);
      expect(screen.getByLabelText('location')).toHaveTextContent(/^\/financeiro\/alunos\/s$/);
      expect(screen.getByLabelText('history state')).toHaveTextContent(/^Paciente sem nome$/);
    });

    it('nutritionist only: a nutrition charge of a patient opens the same /financeiro/alunos/:id history', async () => {
      const user = userEvent.setup();
      vi.mocked(useAuth).mockReturnValue(authAs(NUTRITIONIST_ONLY));
      renderTable([overduePayment({
        serviceType: 'nutrition',
        student: { id: 'patient-1', name: 'Luiza Andrade', avatarUrl: null },
      })]);

      await user.click(screen.getByRole('button', { name: 'Ver histórico de Luiza Andrade' }));

      expect(screen.getByLabelText('location')).toHaveTextContent(/^\/financeiro\/alunos\/patient-1$/);
      expect(screen.getByLabelText('history state')).toHaveTextContent(/^Luiza Andrade$/);
    });

    it('dual role: names the first column "Nome", never "Aluno", "Paciente" or "Cliente"', () => {
      vi.mocked(useAuth).mockReturnValue(authAs(DUAL_ROLE));
      renderTable([overduePayment()]);

      expectColumnHeaders(['Nome', 'Status', 'Plano', 'Vencimento', 'Valor', 'Ação', 'Ações']);
      expect(screen.queryAllByRole('columnheader', { name: /aluno|paciente|cliente/i })).toHaveLength(0);
    });

    it('dual role: falls back to "Sem nome" and never says "aluno", "paciente" or "cliente"', async () => {
      const user = userEvent.setup();
      vi.mocked(useAuth).mockReturnValue(authAs(DUAL_ROLE));
      renderTable([makePayment({ student: { id: 's', name: '', avatarUrl: null } })]);

      const row = getRow('Sem nome');
      const nameButton = within(cellUnder(row, 'Nome')).getByRole('button', { name: 'Ver histórico de Sem nome' });
      expect(nameButton).toHaveTextContent(/^Sem nome$/);
      expect(within(cellUnder(row, 'Ação')).getByRole('button', { name: /^Marcar pago: Sem nome, R\$\s?99,90$/ }))
        .toBeInTheDocument();
      expect(screen.getByRole('table')).not.toHaveTextContent(/aluno|paciente|cliente/i);
      expect(screen.queryAllByRole('button', { name: /aluno|paciente|cliente/i })).toHaveLength(0);

      await user.click(nameButton);
      expect(screen.getByLabelText('location')).toHaveTextContent(/^\/financeiro\/alunos\/s$/);
      expect(screen.getByLabelText('history state')).toHaveTextContent(/^Sem nome$/);
    });
  });

  describe('row menu', () => {
    it('renders the menu trigger in the actions cell, labelled with student and due date', () => {
      renderTable([overduePayment()]);

      const trigger = within(cellUnder(getRow('Maria Silva'), 'Ações'))
        .getByRole('button', { name: 'Ações da cobrança de Maria Silva, vencimento 01/10' });
      expect(trigger).toBeEnabled();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it('opens the menu without navigating', async () => {
      const user = userEvent.setup();
      renderTable([overduePayment()]);

      await openMenu(user);

      expect(screen.getByRole('button', { name: /^Ações da cobrança/ })).toHaveAttribute('aria-expanded', 'true');
      expectNoNavigation();
    });

    it('menu for open charges: date, edit, void (last), with no "Ver histórico"', async () => {
      const user = userEvent.setup();
      renderTable([overduePayment()]);

      await openMenu(user);

      expect(menuItemNames()).toEqual(['Marcar pago em outra data…', 'Editar cobrança', 'Anular cobrança']);
      expect(within(cellUnder(getRow('Maria Silva'), 'Ações')).queryByRole('button', { name: /Ver histórico/ })).not.toBeInTheDocument();
    });

    it.each([
      ['Marcar pago em outra data…', 'onMarkPaidOnDate'],
      ['Editar cobrança', 'onEdit'],
      ['Anular cobrança', 'onVoid'],
    ])('open charge: "%s" calls %s once with the payment and does not navigate', async (item, handlerName) => {
      const user = userEvent.setup();
      const payment = overduePayment();
      const handlers = renderTable([payment]);

      await openMenu(user);
      await user.click(screen.getByRole('button', { name: item }));

      expect(handlers[handlerName]).toHaveBeenCalledTimes(1);
      expect(handlers[handlerName]).toHaveBeenCalledWith(payment);
      Object.keys(handlers)
        .filter((name) => name !== handlerName)
        .forEach((name) => expect(handlers[name]).not.toHaveBeenCalled());
      expectNoNavigation();
    });

    it('pending charges offer the same items as overdue ones', async () => {
      const user = userEvent.setup();
      renderTable([makePayment({ dueDate: '2026-10-10' })]);

      await openMenu(user);

      expect(menuItemNames()).toEqual(['Marcar pago em outra data…', 'Editar cobrança', 'Anular cobrança']);
    });

    it('paid rows offer edit and revert, never "Anular"', async () => {
      const user = userEvent.setup();
      const payment = paidPayment();
      const handlers = renderTable([payment]);

      await openMenu(user);
      expect(menuItemNames()).toEqual(['Editar cobrança', 'Voltar para pendente']);

      await user.click(screen.getByRole('button', { name: 'Voltar para pendente' }));
      expect(handlers.onRevert).toHaveBeenCalledTimes(1);
      expect(handlers.onRevert).toHaveBeenCalledWith(payment);
      expectNoNavigation();
    });

    it('paid rows edit through the menu', async () => {
      const user = userEvent.setup();
      const payment = paidPayment();
      const handlers = renderTable([payment]);

      await openMenu(user);
      await user.click(screen.getByRole('button', { name: 'Editar cobrança' }));

      expect(handlers.onEdit).toHaveBeenCalledWith(payment);
      expect(handlers.onRevert).not.toHaveBeenCalled();
    });

    it('anulada rows only offer "Registrar pagamento…"', async () => {
      const user = userEvent.setup();
      const payment = voidPayment();
      const handlers = renderTable([payment]);

      await openMenu(user);
      expect(menuItemNames()).toEqual(['Registrar pagamento…']);

      await user.click(screen.getByRole('button', { name: 'Registrar pagamento…' }));
      expect(handlers.onMarkPaidOnDate).toHaveBeenCalledTimes(1);
      expect(handlers.onMarkPaidOnDate).toHaveBeenCalledWith(payment);
      expectNoNavigation();
    });

    it('opens the menu of the last row and reaches "Marcar pago em outra data…"', async () => {
      const user = userEvent.setup();
      const lastPayment = overduePayment({ id: 'pay-last', student: { id: 's2', name: 'João Lima', avatarUrl: null } });
      const handlers = renderTable([overduePayment(), lastPayment]);
      const lastRow = getRow('João Lima');
      const trigger = within(lastRow).getByRole('button', { name: /^Ações da cobrança de João Lima/ });

      await user.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');

      await user.click(within(lastRow).getByRole('button', { name: 'Marcar pago em outra data…' }));
      expect(handlers.onMarkPaidOnDate).toHaveBeenCalledTimes(1);
      expect(handlers.onMarkPaidOnDate).toHaveBeenCalledWith(lastPayment);
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expectNoNavigation();
    });
  });
});
