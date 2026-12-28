import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Dashboard from './Dashboard';
import { CollaborationProvider } from '../contexts/CollaborationContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { apiError, makeCollaboration, makePendingInvite } from '../test/collaborationFixtures';
import { callsTo } from '../test/collaboratorsServer';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../utils/getGreeting', () => ({ default: vi.fn(() => 'Bom dia') }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const CARLA = makePendingInvite({ id: 'collab-9', owner: { name: 'Carla Mendes', avatarUrl: null } });
const DIEGO = makePendingInvite({ id: 'collab-8', owner: { name: 'Diego Reis', avatarUrl: null } });

// Signs in a user with `roles` and a verified e-mail.
const signIn = (roles) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'user-2', firstName: 'Bruno', email: 'bruno@exemplo.com', emailVerified: true, status: 'active', roles, betaAccess: true },
    isAuthenticated: true,
    hasRole: (role) => roles.includes(role),
    refreshUser: vi.fn().mockResolvedValue(null),
    updateTokens: vi.fn(),
  });
};

// Fakes /my/collaborations with `invites`; accepting or declining one removes it from the next read.
const mockInvites = (invites) => {
  let pending = [...invites];
  api.get.mockImplementation((url) => {
    if (String(url).startsWith('/my/collaborations')) return Promise.resolve({ data: { items: [], invites: pending } });
    if (url === '/banners') return Promise.resolve({ data: { items: [] } });
    return Promise.resolve({ data: [] });
  });
  api.post.mockImplementation((url) => {
    const [, id, action] = String(url).match(/^\/my\/collaborations\/([^/]+)\/(accept|decline)$/) ?? [];
    pending = pending.filter((invite) => invite.id !== id);
    const status = action === 'accept' ? 'ACTIVE' : 'DECLINED';
    return Promise.resolve({ data: makeCollaboration({ id, status }) });
  });
};

// Renders the dashboard inside the collaboration provider.
const renderDashboard = () => renderWithRouter(
  <CollaborationProvider>
    <Dashboard />
  </CollaborationProvider>,
);

// The DS Callout of the invite from `ownerName`, once it is shown.
const findInviteCallout = async (ownerName) => {
  const callout = (await screen.findByText(new RegExp(ownerName))).closest('.ds-callout');
  expect(callout).not.toBeNull();
  return callout;
};

describe('Dashboard — pending collaboration invites (criterion 28)', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    signIn([]);
  });

  it('shows a DS Callout with "Aceitar" and "Recusar" for a pending invite', async () => {
    mockInvites([CARLA]);
    renderDashboard();

    const callout = await findInviteCallout('Carla Mendes');

    expect(callout).toHaveAttribute('role', 'status');
    expect(within(callout).getByRole('button', { name: 'Aceitar' })).toBeInTheDocument();
    expect(within(callout).getByRole('button', { name: 'Recusar' })).toBeInTheDocument();
  });

  it('shows one Callout per pending invite, on a trainer dashboard too', async () => {
    signIn(['TRAINER']);
    mockInvites([CARLA, DIEGO]);
    renderDashboard();

    const carla = await findInviteCallout('Carla Mendes');
    const diego = await findInviteCallout('Diego Reis');

    expect(carla).not.toBe(diego);
  });

  it('accepts with POST /my/collaborations/:id/accept and drops the Callout', async () => {
    const user = userEvent.setup();
    mockInvites([CARLA]);
    renderDashboard();

    await user.click(within(await findInviteCallout('Carla Mendes')).getByRole('button', { name: 'Aceitar' }));

    await waitFor(() => expect(callsTo(api.post, '/my/collaborations/collab-9/accept')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText(/Carla Mendes/)).not.toBeInTheDocument());
  });

  it('declines with POST /my/collaborations/:id/decline and drops the Callout', async () => {
    const user = userEvent.setup();
    mockInvites([CARLA]);
    renderDashboard();

    await user.click(within(await findInviteCallout('Carla Mendes')).getByRole('button', { name: 'Recusar' }));

    await waitFor(() => expect(callsTo(api.post, '/my/collaborations/collab-9/decline')).toHaveLength(1));
    expect(callsTo(api.post, '/my/collaborations/collab-9/accept')).toHaveLength(0);
    await waitFor(() => expect(screen.queryByText(/Carla Mendes/)).not.toBeInTheDocument());
  });

  it('keeps the Callout and shows the API message when accepting fails', async () => {
    const user = userEvent.setup();
    mockInvites([CARLA]);
    renderDashboard();
    api.post.mockRejectedValueOnce(apiError(403, 'collaborator.invite.emailNotVerified', 'Confirme seu e-mail para aceitar o convite.'));

    await user.click(within(await findInviteCallout('Carla Mendes')).getByRole('button', { name: 'Aceitar' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Confirme seu e-mail para aceitar o convite.', 'error'));
    expect(screen.getByText(/Carla Mendes/)).toBeInTheDocument();
  });

  it('shows no invite Callout when nothing is pending', async () => {
    mockInvites([]);
    renderDashboard();

    await waitFor(() => expect(callsTo(api.get, '/my/collaborations').length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument();
  });
});
