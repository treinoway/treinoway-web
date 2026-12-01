import { render, screen, within } from '../../test/test-utils';
import StudentInvitesPanel from './StudentInvitesPanel';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';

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

// Pending invite as the service serializes it.
const buildInvite = (overrides = {}) => ({
  id: 'inv-1',
  email: 'ana@example.com',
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

describe('StudentInvitesPanel — table headers', () => {
  beforeEach(() => {
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockReset();
    api.get.mockImplementation((url) =>
      url === '/trainer/student-invites'
        ? Promise.resolve(listResponse([buildInvite()]))
        : Promise.resolve({ data: {} }),
    );
  });

  it('labels the status column "Status"', async () => {
    render(<StudentInvitesPanel />);
    const row = (await screen.findByText('ana@example.com')).closest('tr');
    const table = row.closest('table');

    const headers = within(table).getAllByRole('columnheader');
    expect(headers[1]).toHaveTextContent(/^Status$/);
    expect(within(table).getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
  });

  it('renders no blank visible header besides the actions column', async () => {
    render(<StudentInvitesPanel />);
    const table = (await screen.findByText('ana@example.com')).closest('table');

    const unnamed = within(table)
      .getAllByRole('columnheader')
      .filter((header) => !header.textContent.trim() && !header.getAttribute('aria-label'));
    expect(unnamed).toHaveLength(0);
  });
});
