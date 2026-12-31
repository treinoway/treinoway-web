import { beforeEach, describe, expect, it, vi } from 'vitest';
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
vi.mock('./api/axios', () => ({
  default: { get: vi.fn(() => new Promise(() => {})), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('./components/ProtectedRoute', () => ({ default: ({ children }) => children }));
vi.mock('./components/Layout', () => ({ default: ({ children }) => children }));
vi.mock('./pages/trainer/Challenges', () => ({ default: () => <div>Challenges Page</div> }));

describe('App routes: the student points page moved to the challenges', () => {
  beforeEach(() => {
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'trainer-1', platformPlan: { tier: 'BETA', limits: {} } },
      isAuthenticated: true,
      hasRole: () => true,
    });
  });

  it('redirects /trainer/students/:studentId/points to /trainer/challenges, replacing the history entry', async () => {
    window.history.pushState({}, '', '/trainer/students/student-1/points');
    const entries = window.history.length;

    render(<App />);

    expect(await screen.findByText('Challenges Page')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/trainer/challenges');
    expect(window.history.length).toBe(entries);
  });
});
