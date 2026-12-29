import { MemoryRouter } from 'react-router-dom';
import { renderHook, waitFor } from '../test/test-utils';
import useOnboardingChecklist from './useOnboardingChecklist';
import api from '../api/axios';
import { useAuth } from '../contexts/AuthContext';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../utils/analytics', () => ({
  track: vi.fn(),
}));

const ME = {
  id: 1,
  roles: ['TRAINER'],
  firstName: 'Ana',
  lastName: 'Silva',
  phone: '+5511999998888',
  trainerOnboarding: { profileCompleted: true, firstStudentLinked: false, firstProtocolCreated: false },
};

// Renders the checklist hook inside a router, which it needs for navigation.
const renderChecklist = (enabled = true) => renderHook(() => useOnboardingChecklist(enabled), { wrapper: MemoryRouter });

describe('useOnboardingChecklist', () => {
  beforeEach(() => {
    api.get.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    vi.mocked(useAuth).mockReturnValue({ hasRole: (role) => role === 'TRAINER', user: { id: 1 } });
  });

  it('exposes loading while /me is in flight and the fetched payload once it resolves', async () => {
    let resolveMe;
    api.get.mockImplementation(() => new Promise((resolve) => { resolveMe = resolve; }));

    const { result } = renderChecklist();

    expect(result.current.loading).toBe(true);
    expect(result.current.me).toBeNull();

    resolveMe({ data: ME });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.me).toEqual(ME);
    expect(api.get).toHaveBeenCalledWith('/me?include=trainerOnboarding,address');
  });

  it('is not loading and has no payload when disabled', async () => {
    const { result } = renderChecklist(false);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.me).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });
});
