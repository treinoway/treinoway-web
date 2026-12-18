import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import SubscriptionHistory from './SubscriptionHistory';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, overduePayment, paidPayment, pinFinanceClock } from '../../test/financeFixtures';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const HISTORY = {
  student: { id: 'student-1', name: 'Maria Silva', avatarUrl: null },
  summary: { totalReceived: '598.80', receivedCount: 6, customerSince: '2026-01-31' },
  payments: [
    overduePayment(),
    paidPayment({ id: 'pay-2025', cycleStartDate: '2025-12-01', cycleEndDate: '2025-12-31', dueDate: '2025-12-01' }),
  ],
};
const OPEN_MENU_ITEMS = ['Marcar pago em outra data…', 'Editar cobrança', 'Anular cobrança'];
const PAID_MENU_ITEMS = ['Editar cobrança', 'Voltar para pendente'];

// Acts inside a collaboration whose finance access is `level`.
const actWithFinance = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ finance: level }) })));
};

// Renders the history of student-1 and waits for its charges.
const renderHistory = async () => {
  render(
    <MemoryRouter initialEntries={['/financeiro/alunos/student-1']}>
      <Routes>
        <Route path="/financeiro/alunos/:studentId" element={<SubscriptionHistory />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Maria Silva' });
  await screen.findByRole('heading', { level: 2, name: '2025' });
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

describe('Subscription history while acting as a collaborator', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
    api.get.mockResolvedValue({ data: HISTORY });
  });

  afterEach(() => vi.useRealTimers());

  it('with finance: view lists the charges but offers no "Marcar pago"', async () => {
    actWithFinance('view');
    await renderHistory();

    expect(screen.getByRole('region', { name: 'Resumo do histórico' })).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /^Marcar pago/ })).toHaveLength(0);
  });

  it('with finance: view offers no write item in the menu of an open charge', async () => {
    const user = userEvent.setup();
    actWithFinance('view');
    await renderHistory();

    await openMenuIfPresent(user, 'Ações da cobrança de 01/10');
    expectNoButtons(OPEN_MENU_ITEMS);
    expect(api.post).not.toHaveBeenCalled();
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('with finance: view offers no write item in the menu of a paid charge', async () => {
    const user = userEvent.setup();
    actWithFinance('view');
    await renderHistory();

    await openMenuIfPresent(user, /^Ações da cobrança de 01\/12/);
    expectNoButtons(PAID_MENU_ITEMS);
  });

  it('with finance: edit offers "Marcar pago" and the write items of the row menu', async () => {
    const user = userEvent.setup();
    actWithFinance('edit');
    await renderHistory();

    expect(screen.getByRole('button', { name: 'Marcar pago: cobrança de 01/10' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ações da cobrança de 01/10' }));
    expectButtons(OPEN_MENU_ITEMS);
  });

  it('on the own profile offers "Marcar pago" and the write items of the row menu', async () => {
    const user = userEvent.setup();
    mockUseCollaboration.mockReturnValue(notActing());
    await renderHistory();

    expect(screen.getByRole('button', { name: 'Marcar pago: cobrança de 01/10' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ações da cobrança de 01/10' }));
    expectButtons(OPEN_MENU_ITEMS);
  });
});
