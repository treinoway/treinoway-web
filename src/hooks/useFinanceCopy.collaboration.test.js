import { renderHook } from '../test/test-utils';
import useFinanceCopy from './useFinanceCopy';
import { useAuth } from '../contexts/AuthContext';
import { DUAL_ROLE, NUTRITIONIST_ONLY, TRAINER_ONLY, authAs } from '../test/financeFixtures';
import { actingAs, notActing } from '../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));

// Audience and dual flag of the hook for a user with `roles`.
const copyFor = (roles) => {
  vi.mocked(useAuth).mockReturnValue(authAs(roles));
  return renderHook(() => useFinanceCopy()).result.current;
};

describe('useFinanceCopy — collaboration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('while acting uses the trainer audience even for a nutritionist-only user', () => {
    mockUseCollaboration.mockReturnValue(actingAs());

    const copy = copyFor(NUTRITIONIST_ONLY);

    expect(copy.audience).toBe('trainer');
    expect(copy.isDualRole).toBe(false);
    expect(copy.ft('finance.unnamedStudent')).toBe('Aluno sem nome');
  });

  it('while acting uses the trainer audience for a dual-role user (no service-type filter)', () => {
    mockUseCollaboration.mockReturnValue(actingAs());

    const copy = copyFor(DUAL_ROLE);

    expect(copy.audience).toBe('trainer');
    expect(copy.isDualRole).toBe(false);
  });

  it('on the own profile follows the roles: nutritionist only', () => {
    mockUseCollaboration.mockReturnValue(notActing());

    expect(copyFor(NUTRITIONIST_ONLY).audience).toBe('nutritionist');
  });

  it('on the own profile follows the roles: both roles are dual', () => {
    mockUseCollaboration.mockReturnValue(notActing());

    const copy = copyFor(DUAL_ROLE);

    expect(copy.audience).toBe('dual');
    expect(copy.isDualRole).toBe(true);
  });

  it('on the own profile follows the roles: trainer only', () => {
    mockUseCollaboration.mockReturnValue(notActing());

    expect(copyFor(TRAINER_ONLY).audience).toBe('trainer');
  });
});
