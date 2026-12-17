import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor } from '../test/test-utils';
import Signup from './Signup';
import { useAuth } from '../contexts/AuthContext';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const TOKEN = 'tok-123';
const mockSignupDirect = vi.fn();

// Shows the current path and query so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{`${location.pathname}${location.search}`}</output>;
};

// Renders Signup at `route`, with a probe on every other route.
const renderSignup = (route) => render(
  <MemoryRouter initialEntries={[route]}>
    <Routes>
      <Route path="/signup" element={<Signup />} />
      <Route path="*" element={<LocationProbe />} />
    </Routes>
  </MemoryRouter>,
);

// Mocks the auth state of the page.
const mockAuth = (isAuthenticated = false) => {
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated,
    user: null,
    signupDirect: mockSignupDirect,
    loginWithGoogle: vi.fn(),
  });
};

// Fills the signup form and submits it.
const submitSignup = async (user) => {
  await user.type(screen.getByLabelText('Nome'), 'Bruno Lima');
  await user.type(screen.getByLabelText('E-mail'), 'bruno@exemplo.com');
  await user.type(screen.getByLabelText('Senha'), 'pass1234');
  await user.click(screen.getByRole('button', { name: 'Criar conta' }));
};

describe('Signup keeps the collaborator invite token (criterion 27)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth();
    mockSignupDirect.mockResolvedValue({ success: true, user: { id: 'user-2', email: 'bruno@exemplo.com', roles: [] } });
  });

  it('goes back to the invite after the account is created', async () => {
    const user = userEvent.setup();
    renderSignup(`/signup?collaborationToken=${TOKEN}`);

    await submitSignup(user);

    await waitFor(() => expect(mockSignupDirect).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByLabelText('location')).toHaveTextContent(`/colaborar?token=${TOKEN}`));
  });

  it('carries the token on the "Entrar" link', () => {
    renderSignup(`/signup?collaborationToken=${TOKEN}`);

    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', `/login?collaborationToken=${TOKEN}`);
  });

  it('sends an already signed-in user straight to the invite', async () => {
    mockAuth(true);
    renderSignup(`/signup?collaborationToken=${TOKEN}`);

    await waitFor(() => expect(screen.getByLabelText('location')).toHaveTextContent(`/colaborar?token=${TOKEN}`));
  });

  it('still lands on "/" without a token', async () => {
    const user = userEvent.setup();
    renderSignup('/signup');

    await submitSignup(user);

    await waitFor(() => expect(screen.getByLabelText('location')).toHaveTextContent(/^\/$/));
  });
});
