import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useLocation } from 'react-router-dom';
import { render, screen } from './test/test-utils';
import App from './App';
import { useAuth } from './contexts/AuthContext';

vi.mock('./contexts/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: vi.fn(),
}));
vi.mock('./contexts/AiChatContext', () => ({
  AiChatProvider: ({ children }) => children,
  useAiChat: () => ({ loading: false, hasNewResponse: false }),
}));
vi.mock('./contexts/ToastContext', () => ({
  ToastProvider: ({ children }) => children,
  useToast: () => ({ showToast: vi.fn() }),
}));
vi.mock('./components/ProtectedRoute', () => ({ default: ({ children }) => children }));
vi.mock('./components/Layout', () => ({ default: ({ children }) => <div aria-label="app layout">{children}</div> }));
vi.mock('./pages/Dashboard', () => ({ default: () => <div>Dashboard Page</div> }));

// Stub of the subscription page that prints where it was mounted.
const AssinaturaPageStub = () => {
  const location = useLocation();
  return <div>{`Assinatura Page ${location.pathname}`}</div>;
};

vi.mock('./pages/Assinatura', () => ({ default: () => <AssinaturaPageStub /> }));

// Test helper: sets the signed-in user roles; only trainers carry a platform plan.
const setRoles = (roles) => {
  const platformPlan = roles.includes('TRAINER') ? { tier: 'PRO', billingEnabled: true, limits: {} } : undefined;
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'u1', betaAccess: true, platformPlan },
    isAuthenticated: true,
    hasRole: (role) => roles.includes(role),
  });
};

// Test helper: renders the app at a path.
const renderAt = (path) => {
  window.history.pushState({}, '', path);
  render(<App />);
};

describe('App routes: /assinatura for trainers only', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['trainer-only', ['TRAINER']],
    ['dual-role', ['TRAINER', 'NUTRITIONIST']],
  ])('renders the subscription page inside the layout for a %s user', async (_label, roles) => {
    setRoles(roles);
    renderAt('/assinatura');

    const page = await screen.findByText('Assinatura Page /assinatura');
    expect(screen.getByLabelText('app layout')).toContainElement(page);
  });

  it('keeps a nutritionist-only user out of /assinatura', async () => {
    setRoles(['NUTRITIONIST']);
    renderAt('/assinatura');

    expect(await screen.findByText('Dashboard Page')).toBeInTheDocument();
    expect(screen.queryByText(/^Assinatura Page/)).not.toBeInTheDocument();
  });

  it('keeps a user with neither role out of /assinatura', async () => {
    setRoles([]);
    renderAt('/assinatura');

    expect(await screen.findByText('Dashboard Page')).toBeInTheDocument();
    expect(screen.queryByText(/^Assinatura Page/)).not.toBeInTheDocument();
  });
});
