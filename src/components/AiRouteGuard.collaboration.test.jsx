import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen } from '../test/test-utils';
import AiRouteGuard from './AiRouteGuard';
import { useAuth } from '../contexts/AuthContext';
import { resetAiAccessReporting } from '../hooks/useAiAccess';
import { actingAs, makeCollaboration, makeOwnerPlan, makePermissions, notActing } from '../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../lib/sentry', () => ({ captureAnomaly: vi.fn() }));

// Signs in a user with `roles` whose own plan allows `aiActionsPerStudent` (0 = no AI, null = unlimited).
const signIn = ({ roles, aiActionsPerStudent }) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'collaborator-1', platformPlan: { tier: 'X', limits: { aiActionsPerStudent } } },
    isAuthenticated: true,
    hasRole: (role) => roles.includes(role),
  });
};

// Acts inside a collaboration with the given iArnold level and owner AI limit.
const actWith = ({ ai, ownerAiActionsPerStudent }) => {
  const ownerPlan = makeOwnerPlan({ limits: { ...makeOwnerPlan().limits, aiActionsPerStudent: ownerAiActionsPerStudent } });
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ ai }), ownerPlan })));
};

// Renders the guarded iArnold route at its URL.
const renderAt = () => render(
  <MemoryRouter initialEntries={['/trainer/ai-assistant']}>
    <Routes>
      <Route path="/" element={<div>Dashboard Page</div>} />
      <Route path="/trainer/ai-assistant" element={<AiRouteGuard><div>iArnold Page</div></AiRouteGuard>} />
    </Routes>
  </MemoryRouter>,
);

describe('AiRouteGuard with collaborators', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiAccessReporting();
  });

  describe('while acting in an owner account', () => {
    it('opens iArnold for a collaborator without the trainer role when ai is "edit" and the owner plan has AI', () => {
      signIn({ roles: [], aiActionsPerStudent: 0 });
      actWith({ ai: 'edit', ownerAiActionsPerStudent: null });

      renderAt();

      expect(screen.getByText('iArnold Page')).toBeInTheDocument();
    });

    it('sends the collaborator to the dashboard when ai is "none", even with AI on the own plan', () => {
      signIn({ roles: ['TRAINER'], aiActionsPerStudent: null });
      actWith({ ai: 'none', ownerAiActionsPerStudent: null });

      renderAt();

      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
      expect(screen.queryByText('iArnold Page')).not.toBeInTheDocument();
    });

    it('sends the collaborator to the dashboard when the owner plan has no AI, even with ai "edit"', () => {
      signIn({ roles: ['TRAINER'], aiActionsPerStudent: null });
      actWith({ ai: 'edit', ownerAiActionsPerStudent: 0 });

      renderAt();

      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
      expect(screen.queryByText('iArnold Page')).not.toBeInTheDocument();
    });

    it('opens iArnold when the owner plan has a positive AI limit and ai is "edit"', () => {
      signIn({ roles: [], aiActionsPerStudent: 0 });
      actWith({ ai: 'edit', ownerAiActionsPerStudent: 3 });

      renderAt();

      expect(screen.getByText('iArnold Page')).toBeInTheDocument();
    });
  });

  describe('on the own profile (not acting)', () => {
    beforeEach(() => {
      mockUseCollaboration.mockReturnValue(notActing());
    });

    it('sends a user without the trainer role to the dashboard, as before', () => {
      signIn({ roles: [], aiActionsPerStudent: null });

      renderAt();

      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
      expect(screen.queryByText('iArnold Page')).not.toBeInTheDocument();
    });

    it('opens iArnold for a trainer whose own plan has AI, as before', () => {
      signIn({ roles: ['TRAINER'], aiActionsPerStudent: null });

      renderAt();

      expect(screen.getByText('iArnold Page')).toBeInTheDocument();
    });

    it('sends a trainer whose own plan has no AI to the dashboard, as before', () => {
      signIn({ roles: ['TRAINER'], aiActionsPerStudent: 0 });

      renderAt();

      expect(screen.getByText('Dashboard Page')).toBeInTheDocument();
    });
  });
});
