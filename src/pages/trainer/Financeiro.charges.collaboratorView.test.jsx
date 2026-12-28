import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import Financeiro from './Financeiro';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { makeKpis, makePayment, makePlan, overduePayment, paidPayment, pinFinanceClock } from '../../test/financeFixtures';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1 }, isAuthenticated: true, hasRole: (role) => role === 'TRAINER' }),
}));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const PENDING_CHARGE = makePayment({
  id: 'pay-pending',
  dueDate: '2026-10-10',
  student: { id: 'student-2', name: 'João Pereira', avatarUrl: null },
});
const OPEN_MENU_ITEMS = ['Marcar pago em outra data…', 'Editar cobrança', 'Anular cobrança'];
const PAID_MENU_ITEMS = ['Editar cobrança', 'Voltar para pendente'];

// Acts inside a collaboration whose finance access is `level`.
const actWithFinance = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ finance: level }) })));
};

// Renders the Cobranças tab of Financeiro and waits for the charges.
const renderChargesTab = async () => {
  render(
    <MemoryRouter initialEntries={['/financeiro']}>
      <Routes>
        <Route path="/financeiro" element={<Financeiro />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText('Maria Silva');
};

// Opens the row menu named `name` when the page renders one, so its items can be checked.
const openMenuIfPresent = async (user, name) => {
  const trigger = screen.queryByRole('button', { name });
  if (trigger) await user.click(trigger);
};

// Asserts that none of `labels` is offered as a button.
const expectNoButtons = (labels) => {
  labels.forEach((label) => {
    expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
  });
};

// Asserts that every one of `labels` is offered as a button.
const expectButtons = (labels) => {
  labels.forEach((label) => {
    expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
  });
};

describe('Financeiro charges tab while acting as a collaborator', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockImplementation((url) => {
      if (url === '/professional/subscription-plans') return Promise.resolve({ data: [makePlan()] });
      return Promise.resolve({
        data: { month: '2026-10', overdueGraceDays: 3, kpis: makeKpis(), payments: [overduePayment(), PENDING_CHARGE, paidPayment()] },
      });
    });
  });

  afterEach(() => vi.useRealTimers());

  it('with finance: view lists the charges but offers no "Marcar pago"', async () => {
    actWithFinance('view');
    await renderChargesTab();

    expect(screen.getByText('João Pereira')).toBeInTheDocument();
    expect(screen.getByText('Ana Costa')).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /^Marcar pago/ })).toHaveLength(0);
  });

  it('with finance: view offers no write item in the menu of an open charge', async () => {
    const user = userEvent.setup();
    actWithFinance('view');
    await renderChargesTab();

    await openMenuIfPresent(user, 'Ações da cobrança de Maria Silva, vencimento 01/10');
    expectNoButtons(OPEN_MENU_ITEMS);
    expect(api.post).not.toHaveBeenCalled();
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('with finance: view offers no write item in the menu of a paid charge', async () => {
    const user = userEvent.setup();
    actWithFinance('view');
    await renderChargesTab();

    await openMenuIfPresent(user, /^Ações da cobrança de Ana Costa/);
    expectNoButtons(PAID_MENU_ITEMS);
  });

  it('with finance: edit offers "Marcar pago" and the write items of the row menu', async () => {
    const user = userEvent.setup();
    actWithFinance('edit');
    await renderChargesTab();

    expect(screen.getByRole('button', { name: /^Marcar pago: Maria Silva/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ações da cobrança de Maria Silva, vencimento 01/10' }));
    expectButtons(OPEN_MENU_ITEMS);
  });

  it('on the own profile offers "Marcar pago" and the write items of the row menu', async () => {
    const user = userEvent.setup();
    mockUseCollaboration.mockReturnValue(notActing());
    await renderChargesTab();

    expect(screen.getByRole('button', { name: /^Marcar pago: Maria Silva/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ações da cobrança de Maria Silva, vencimento 01/10' }));
    expectButtons(OPEN_MENU_ITEMS);
  });
});
