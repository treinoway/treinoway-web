import { describe, it, expect, vi, beforeEach } from 'vitest';
import PropTypes from 'prop-types';
import { useLocation } from 'react-router-dom';
import { render, screen } from './test/test-utils';
import App from './App';
import { useAuth } from './contexts/AuthContext';
import api from './api/axios';
import { makePlan } from './test/platformPlanFixtures';
import { actingAs, makeCollaboration, makePermissions, notActing } from './test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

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
vi.mock('./contexts/CollaborationContext', () => ({
  CollaborationProvider: ({ children }) => children,
  useCollaboration: mockUseCollaboration,
}));
vi.mock('./api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// Stub page that prints its name and the path it was mounted on.
const PageStub = ({ name }) => <div>{`${name} ${useLocation().pathname}`}</div>;

PageStub.propTypes = { name: PropTypes.string.isRequired };

vi.mock('./pages/Dashboard', () => ({ default: () => <PageStub name="Dashboard Page" /> }));
vi.mock('./pages/Login', () => ({ default: () => <PageStub name="Login Page" /> }));
vi.mock('./pages/trainer/Financeiro', () => ({ default: () => <PageStub name="Finance Page" /> }));
vi.mock('./pages/trainer/Challenges', () => ({ default: () => <PageStub name="Challenges Page" /> }));
vi.mock('./pages/trainer/Students', () => ({ default: () => <PageStub name="Students Page" /> }));
vi.mock('./pages/trainer/ProtocolTemplates', () => ({ default: () => <PageStub name="Routines Page" /> }));
vi.mock('./pages/trainer/TrainerAnamneses', () => ({ default: () => <PageStub name="Anamneses Page" /> }));
vi.mock('./pages/trainer/Collaborators', () => ({ default: () => <PageStub name="Collaborators Page" /> }));
vi.mock('./pages/CollaboratorInviteAccept', () => ({ default: () => <PageStub name="Invite Accept Page" /> }));

// Signs a user in with `roles`, or signs out when `roles` is null.
const signIn = (roles = ['TRAINER']) => {
  const isAuthenticated = roles !== null;
  vi.mocked(useAuth).mockReturnValue({
    user: isAuthenticated
      ? { id: 'user-1', firstName: 'Bruno', email: 'bruno@exemplo.com', emailVerified: true, betaAccess: true, roles, platformPlan: makePlan({ tier: 'DIAMOND' }) }
      : null,
    isAuthenticated,
    hasRole: (role) => isAuthenticated && roles.includes(role.toUpperCase()),
    logout: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(null),
  });
};

// Acts inside a collaboration with the given area levels.
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

// Renders the app at `path`.
const renderAt = (path) => {
  window.history.pushState({}, '', path);
  render(<App />);
};

describe('App routes: collaborators', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    mockUseCollaboration.mockReturnValue(notActing());
    signIn();
  });

  describe('pages (criteria 19, 27)', () => {
    it('renders the collaborators page at /colaboradores for a trainer', async () => {
      renderAt('/colaboradores');

      expect(await screen.findByText('Collaborators Page /colaboradores')).toBeInTheDocument();
    });

    it('renders it for a user without the trainer role too (only "Onde colaboro")', async () => {
      signIn([]);
      renderAt('/colaboradores');

      expect(await screen.findByText('Collaborators Page /colaboradores')).toBeInTheDocument();
    });

    it('renders the invite accept page at /colaborar for a signed-out visitor, keeping the token', async () => {
      signIn(null);
      renderAt('/colaborar?token=tok-123');

      expect(await screen.findByText('Invite Accept Page /colaborar')).toBeInTheDocument();
      expect(window.location.search).toBe('?token=tok-123');
    });

    it('renders the invite accept page at /colaborar for a signed-in user', async () => {
      renderAt('/colaborar?token=tok-123');

      expect(await screen.findByText('Invite Accept Page /colaborar')).toBeInTheDocument();
    });
  });

  describe('area guard while acting (criterion 24)', () => {
    it('sends direct navigation to a "none" area to the first allowed area', async () => {
      actWith({ finance: 'view' });
      renderAt('/trainer/challenges');

      expect(await screen.findByText('Finance Page /financeiro')).toBeInTheDocument();
      expect(screen.queryByText(/^Challenges Page/)).not.toBeInTheDocument();
      expect(window.location.pathname).toBe('/financeiro');
    });

    it('guards anamneses apart from the rest of the library', async () => {
      actWith({ library: 'edit' });
      renderAt('/trainer/anamneses');

      expect(await screen.findByText('Routines Page /trainer/routines')).toBeInTheDocument();
      expect(window.location.pathname).toBe('/trainer/routines');
    });

    it('opens an area the collaborator can view', async () => {
      actWith({ challenges: 'view' });
      renderAt('/trainer/challenges');

      expect(await screen.findByText('Challenges Page /trainer/challenges')).toBeInTheDocument();
    });

    it('does not guard anything on the own profile', async () => {
      renderAt('/trainer/challenges');

      expect(await screen.findByText('Challenges Page /trainer/challenges')).toBeInTheDocument();
    });
  });
});
