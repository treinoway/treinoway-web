import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import StudentInvitesPanel from './StudentInvitesPanel';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { breaksLongWords, viewportOf } from '../../test/responsive/cascade';

vi.mock('../../contexts/ToastContext', () => ({
  useToast: vi.fn(),
}));

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const LONG_EMAIL = 'maria.fernanda.albuquerque.silva@academiaexemplo.com.br';

// Pending invite as the service serializes it.
const buildInvite = (overrides = {}) => ({
  id: 'inv-1',
  email: LONG_EMAIL,
  status: 'pending',
  statusLabel: 'Pendente',
  studentId: null,
  expiresAt: '2026-10-29T12:00:00.000Z',
  acceptedAt: null,
  revokedAt: null,
  lastSentAt: '2026-09-29T12:00:00.000Z',
  sendCount: 1,
  createdAt: '2026-09-29T12:00:00.000Z',
  canResend: true,
  resendAvailableAt: null,
  ...overrides,
});

// Paginated list body of GET /trainer/student-invites.
const listResponse = (items) => ({
  data: { items, total: items.length, page: 1, pageSize: 20 },
});

describe('StudentInvitesPanel at 375px', () => {
  beforeEach(() => {
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockReset();
    api.get.mockImplementation((url) =>
      url === '/trainer/student-invites'
        ? Promise.resolve(listResponse([buildInvite()]))
        : Promise.resolve({ data: {} }),
    );
  });

  it('renders the status filter Segmented with wrap so every option stays visible', async () => {
    render(<StudentInvitesPanel />);
    await screen.findByText(LONG_EMAIL);

    const segmented = screen.getByRole('tablist', { name: 'Filtrar convites por status' });
    expect(segmented).toHaveClass('segmented');
    expect(segmented).toHaveClass('segmented--wrap');
    expect(within(segmented).getAllByRole('tab').length).toBeGreaterThanOrEqual(4);
  });

  it('keeps filtering by status through the wrapped Segmented', async () => {
    const user = userEvent.setup();
    render(<StudentInvitesPanel />);
    await screen.findByText(LONG_EMAIL);
    const segmented = screen.getByRole('tablist', { name: 'Filtrar convites por status' });
    const lastTab = within(segmented).getAllByRole('tab').at(-1);

    await user.click(lastTab);

    expect(lastTab).toHaveAttribute('aria-selected', 'true');
  });

  it('breaks a long invite email inside the table instead of widening the row', async () => {
    render(<StudentInvitesPanel />);
    const email = await screen.findByText(LONG_EMAIL);

    expect(breaksLongWords(email, viewportOf(375), email.closest('table'))).toBe(true);
  });
});
