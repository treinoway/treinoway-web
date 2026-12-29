import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import Financeiro from './Financeiro';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { makeKpis, makePlan, pinFinanceClock } from '../../test/financeFixtures';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1 }, isAuthenticated: true, hasRole: (role) => role === 'TRAINER' }),
}));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const PLAN = makePlan({ name: 'Plano Mensal' });

// Acts inside a collaboration whose finance access is `level`.
const actWithFinance = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ finance: level }) })));
};

// Renders the Planos tab of Financeiro and waits for the plan.
const renderPlansTab = async () => {
  render(
    <MemoryRouter initialEntries={['/financeiro?tab=plans']}>
      <Routes>
        <Route path="/financeiro" element={<Financeiro />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText(PLAN.name);
};

describe('Financeiro while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockImplementation((url) => {
      if (url === '/professional/subscription-plans') return Promise.resolve({ data: [PLAN] });
      return Promise.resolve({ data: { month: '2026-10', overdueGraceDays: 3, kpis: makeKpis(), payments: [] } });
    });
  });

  afterEach(() => vi.useRealTimers());

  it('hides "Novo plano" with finance: view', async () => {
    actWithFinance('view');
    await renderPlansTab();

    expect(screen.queryByRole('button', { name: /Novo plano/ })).not.toBeInTheDocument();
  });

  it('shows "Novo plano" with finance: edit', async () => {
    actWithFinance('edit');
    await renderPlansTab();

    expect(screen.getByRole('button', { name: /Novo plano/ })).toBeInTheDocument();
  });

  it('shows it on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPlansTab();

    expect(screen.getByRole('button', { name: /Novo plano/ })).toBeInTheDocument();
  });
});
