import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '../test/test-utils';
import useAiAccess, { resetAiAccessReporting } from './useAiAccess';
import { useAuth } from '../contexts/AuthContext';
import { actingAs, makeCollaboration, makeOwnerPlan, makePermissions, notActing } from '../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../lib/sentry', () => ({ captureAnomaly: vi.fn() }));

// Signs in a trainer whose own plan allows `aiActionsPerStudent` AI actions (0 = FREE, null = unlimited).
const signInTrainer = (aiActionsPerStudent) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'collaborator-1', platformPlan: { tier: 'PRO', limits: { aiActionsPerStudent } } },
    hasRole: (role) => role === 'TRAINER',
  });
};

// Acts inside a collaboration with the given AI level and owner AI limit.
const actWith = ({ ai, ownerAiActionsPerStudent }) => {
  const ownerPlan = makeOwnerPlan({ limits: { ...makeOwnerPlan().limits, aiActionsPerStudent: ownerAiActionsPerStudent } });
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ ai }), ownerPlan })));
};

describe('useAiAccess while acting as a collaborator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiAccessReporting();
  });

  it("shows iArnold from the owner's unlimited plan with ai: edit, even when the collaborator's own plan has no AI", () => {
    signInTrainer(0);
    actWith({ ai: 'edit', ownerAiActionsPerStudent: null });

    const { result } = renderHook(() => useAiAccess());

    expect(result.current).toBe(true);
  });

  it("hides iArnold with ai: none, even when the collaborator's own plan has AI", () => {
    signInTrainer(null);
    actWith({ ai: 'none', ownerAiActionsPerStudent: null });

    const { result } = renderHook(() => useAiAccess());

    expect(result.current).toBe(false);
  });

  it("hides iArnold with ai: edit when the owner's plan has no AI", () => {
    signInTrainer(null);
    actWith({ ai: 'edit', ownerAiActionsPerStudent: 0 });

    const { result } = renderHook(() => useAiAccess());

    expect(result.current).toBe(false);
  });

  it('keeps reading the own plan on the own profile', () => {
    signInTrainer(0);
    mockUseCollaboration.mockReturnValue(notActing());

    const { result } = renderHook(() => useAiAccess());

    expect(result.current).toBe(false);
  });
});
