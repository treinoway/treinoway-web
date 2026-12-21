import { renderWithRouter, screen, waitFor } from '../test/test-utils';
import Dashboard from './Dashboard';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../utils/getGreeting', () => ({ default: vi.fn(() => 'Bom dia') }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const mockHasRole = vi.fn();
const mockRefreshUser = vi.fn();
const mockUpdateTokens = vi.fn();
const showToast = vi.fn();

// Test helper: setup user.
const setupUser = ({ roles = [], betaAccess = true } = {}) => {
  mockHasRole.mockImplementation((role) => roles.includes(role));
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 1, firstName: 'João', status: 'active', roles, betaAccess },
    hasRole: mockHasRole,
    refreshUser: mockRefreshUser,
    updateTokens: mockUpdateTokens,
  });
};

// Test helper: card.
const card = () => screen.queryByRole('button', { name: /Seja nutricionista/ });

// Test helper: the "Comece a atender" section heading.
const activationHeading = () => screen.queryByRole('heading', { name: 'Comece a atender' });

describe('Dashboard — "Seja nutricionista" card is no longer offered', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRefreshUser.mockResolvedValue(null);
    vi.mocked(useToast).mockReturnValue({ showToast });
    api.get.mockResolvedValue({ data: [] });
  });

  it('shows the profession choice instead of the card to a user with no role', () => {
    setupUser({ roles: [], betaAccess: true });
    renderWithRouter(<Dashboard />);
    expect(card()).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Como você atende?' })).toBeInTheDocument();
  });

  it('hides the card and the "Comece a atender" heading from a trainer with beta access', () => {
    setupUser({ roles: ['TRAINER'], betaAccess: true });
    renderWithRouter(<Dashboard />);
    expect(card()).not.toBeInTheDocument();
    expect(screen.queryByText('Seja nutricionista')).not.toBeInTheDocument();
    expect(activationHeading()).not.toBeInTheDocument();
  });

  it('hides the card and the "Comece a atender" heading from a trainer without beta access', () => {
    setupUser({ roles: ['TRAINER'], betaAccess: false });
    renderWithRouter(<Dashboard />);
    expect(card()).not.toBeInTheDocument();
    expect(activationHeading()).not.toBeInTheDocument();
  });

  it('never calls /become-nutritionist from the trainer dashboard', async () => {
    setupUser({ roles: ['TRAINER'], betaAccess: true });
    renderWithRouter(<Dashboard />);
    await waitFor(() => expect(mockRefreshUser).toHaveBeenCalled());
    expect(card()).not.toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('keeps the "Nutrição" section and "Seja um Treinador" for a nutritionist without the trainer role', () => {
    setupUser({ roles: ['NUTRITIONIST'], betaAccess: true });
    renderWithRouter(<Dashboard />);
    expect(card()).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nutrição' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Meus pacientes/ })).toHaveAttribute('href', '/nutritionist/patients');
    expect(activationHeading()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Seja um Treinador/ })).toBeInTheDocument();
  });
});
