import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, within } from '../../test/test-utils';
import SubscriptionHistory from './SubscriptionHistory';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, overduePayment, paidPayment, pinFinanceClock, voidPayment } from '../../test/financeFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// History payload with open, paid and voided charges, so the filter has its four options.
const buildHistory = () => ({
  student: { id: 'student-1', name: 'Maria Silva', avatarUrl: null },
  summary: { totalReceived: '99.90', receivedCount: 1, customerSince: '2026-01-31' },
  payments: [
    overduePayment(),
    paidPayment({ id: 'pay-paid-2', cycleStartDate: '2026-08-01', cycleEndDate: '2026-08-31', dueDate: '2026-08-01' }),
    voidPayment({ id: 'v1', cycleStartDate: '2026-09-01', cycleEndDate: '2026-09-30', dueDate: '2026-09-01' }),
  ],
});

// Renders the history page of student-1.
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/financeiro/alunos/student-1']}>
      <Routes>
        <Route path="/financeiro/alunos/:studentId" element={<SubscriptionHistory />} />
      </Routes>
    </MemoryRouter>
  );

describe('SubscriptionHistory filter at 375px', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
    api.get.mockResolvedValue({ data: buildHistory() });
  });
  afterEach(() => vi.useRealTimers());

  it('renders the history Segmented with wrap when "Anuladas" makes it four options', async () => {
    renderPage();
    await screen.findByRole('tab', { name: /Anuladas/ });

    const segmented = screen.getByRole('tablist', { name: 'Filtrar cobranças' });
    expect(within(segmented).getAllByRole('tab')).toHaveLength(4);
    expect(segmented).toHaveClass('segmented');
    expect(segmented).toHaveClass('segmented--wrap');
  });

  it('selects the wrapped "Anuladas" option', async () => {
    const user = userEvent.setup();
    renderPage();
    const voided = await screen.findByRole('tab', { name: /Anuladas/ });

    await user.click(voided);

    expect(screen.getByRole('tab', { name: /Anuladas/ })).toHaveAttribute('aria-selected', 'true');
  });
});
