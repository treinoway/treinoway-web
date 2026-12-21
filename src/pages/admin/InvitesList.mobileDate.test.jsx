import { renderWithRouter, screen, within } from '../../test/test-utils';
import InvitesList from './InvitesList';
import { useToast } from '../../contexts/ToastContext';
import { listTrainerInvites } from '../../api/admin';
import { formatDateForDisplay } from '../../utils/dateFormat';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/admin', () => ({
  createTrainerInvite: vi.fn(),
  listTrainerInvites: vi.fn(),
  revokeTrainerInvite: vi.fn(),
}));

// deviation: RULE 7 pins the responsive markup (table-col-mobile-only), so these tests query that class.

const mockShowToast = vi.fn();

// Paginated admin response with the given items.
const page = (items) => ({ items, total: items.length, page: 1, pageSize: 20 });

const revokedInvite = {
  id: 'inv-3',
  email: 'carla@example.com',
  status: 'revoked',
  statusLabel: 'Revogado',
  createdAt: '2026-04-03T12:00:00.000Z',
  expiresAt: '2026-05-22T12:00:00.000Z',
  acceptedAt: null,
};

const expiredInvite = {
  id: 'inv-4',
  email: 'diego@example.com',
  status: 'expired',
  statusLabel: 'Expirado',
  createdAt: '2026-02-10T12:00:00.000Z',
  expiresAt: '2026-03-12T12:00:00.000Z',
  acceptedAt: null,
};

// Text of every table-col-mobile-only element in the first cell of the row that contains `email`.
const mobileLineOf = (email) => {
  const mainCell = within(screen.getByText(email).closest('tr')).getAllByRole('cell')[0];
  return Array.from(mainCell.querySelectorAll('.table-col-mobile-only'))
    .map((element) => element.textContent)
    .join(' ');
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
  vi.mocked(listTrainerInvites).mockResolvedValue(page([revokedInvite, expiredInvite]));
});

describe('InvitesList mobile date line for closed invites', () => {
  it('shows the send date of a revoked invite under the email on mobile', async () => {
    renderWithRouter(<InvitesList />);
    await screen.findByText(revokedInvite.email);

    expect(mobileLineOf(revokedInvite.email)).toBe(`Enviado em ${formatDateForDisplay(revokedInvite.createdAt)}`);
  });

  it('shows the send date of an expired invite instead of its past expiry date', async () => {
    renderWithRouter(<InvitesList />);
    await screen.findByText(expiredInvite.email);

    const line = mobileLineOf(expiredInvite.email);
    expect(line).toBe(`Enviado em ${formatDateForDisplay(expiredInvite.createdAt)}`);
    expect(line).not.toContain('Expira em');
  });
});
