import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen } from '../test/test-utils';
import RequireRole from './RequireRole';
import { useAuth } from '../contexts/AuthContext';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));

// Signs in (or not) a user holding `roles`.
const signIn = ({ roles = [], isAuthenticated = true } = {}) => {
  vi.mocked(useAuth).mockReturnValue({ isAuthenticated, hasRole: (role) => roles.includes(role) });
};

// Acts inside a collaboration that grants finance.
const actInFinance = () => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ finance: 'view' }) })));
};

// Renders /financeiro guarded for trainers and nutritionists, with landing pages for the redirects.
const renderFinance = ({ allowCollaborator }) => render(
  <MemoryRouter initialEntries={['/financeiro']}>
    <Routes>
      <Route path="/login" element={<div>Login Page</div>} />
      <Route path="/dashboard" element={<div>Dashboard Page</div>} />
      <Route
        path="/financeiro"
        element={(
          <RequireRole roles={['TRAINER', 'NUTRITIONIST']} allowCollaborator={allowCollaborator}>
            <div>Finance Page</div>
          </RequireRole>
        )}
      />
    </Routes>
  </MemoryRouter>,
);

describe('RequireRole with collaborators', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('while acting in an owner account', () => {
    beforeEach(() => {
      actInFinance();
    });

    it('lets in a user without the required role when the route allows collaborators', () => {
      signIn({ roles: [] });

      renderFinance({ allowCollaborator: true });

      expect(screen.getByText('Finance Page')).toBeInTheDocument();
      expect(screen.queryByText('Dashboard Page')).not.toBeInTheDocument();
    });

    it('still sends a user without the required role to the dashboard when the route does not allow collaborators', () => {
      signIn({ roles: [] });

      renderFinance({ allowCollaborator: false });

      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
      expect(screen.queryByText('Finance Page')).not.toBeInTheDocument();
    });

    it('still sends a signed-out visitor to the login', () => {
      signIn({ roles: [], isAuthenticated: false });

      renderFinance({ allowCollaborator: true });

      expect(screen.getByText('Login Page')).toBeInTheDocument();
      expect(screen.queryByText('Finance Page')).not.toBeInTheDocument();
    });

    it('lets in a user who has the role anyway', () => {
      signIn({ roles: ['TRAINER'] });

      renderFinance({ allowCollaborator: true });

      expect(screen.getByText('Finance Page')).toBeInTheDocument();
    });
  });

  describe('on the own profile (not acting)', () => {
    beforeEach(() => {
      mockUseCollaboration.mockReturnValue(notActing());
    });

    it('sends a user without the role to the dashboard even when the route allows collaborators', () => {
      signIn({ roles: [] });

      renderFinance({ allowCollaborator: true });

      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
      expect(screen.queryByText('Finance Page')).not.toBeInTheDocument();
    });

    it('lets in a user with one of the roles, as before', () => {
      signIn({ roles: ['NUTRITIONIST'] });

      renderFinance({ allowCollaborator: true });

      expect(screen.getByText('Finance Page')).toBeInTheDocument();
    });

    it('sends a signed-out visitor to the login, as before', () => {
      signIn({ roles: ['TRAINER'], isAuthenticated: false });

      renderFinance({ allowCollaborator: false });

      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
  });
});
