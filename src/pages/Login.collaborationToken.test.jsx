import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor } from '../test/test-utils';
import Login from './Login';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/axios';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }));

const TOKEN = 'tok-123';
const mockLogin = vi.fn();

// Shows the current path and query so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{`${location.pathname}${location.search}`}</output>;
};

// Renders Login at `route`, with a probe on every other route.
const renderLogin = (route) => render(
  <MemoryRouter initialEntries={[route]}>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<LocationProbe />} />
    </Routes>
  </MemoryRouter>,
);

// Mocks the auth state of the page.
const mockAuth = (isAuthenticated = false) => {
  vi.mocked(useAuth).mockReturnValue({ isAuthenticated, login: mockLogin, loginWithGoogle: vi.fn() });
};

// Fills the e-mail form and submits it.
const submitLogin = async (user) => {
  await user.type(screen.getByLabelText(/e-mail/i), 'bruno@exemplo.com');
  await user.type(screen.getByLabelText(/^senha$/i), 'secret123');
  await user.click(screen.getByRole('button', { name: /^entrar$/i }));
};

describe('Login keeps the collaborator invite token (criterion 27)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth();
    mockLogin.mockResolvedValue({ success: true });
    vi.mocked(api.get).mockRejectedValue({ userMessage: 'Sem conexão.' });
  });

  it('goes back to the invite after signing in', async () => {
    const user = userEvent.setup();
    renderLogin(`/login?collaborationToken=${TOKEN}`);

    await submitLogin(user);

    await waitFor(() => expect(screen.getByLabelText('location')).toHaveTextContent(`/colaborar?token=${TOKEN}`));
  });

  it('carries the token on the "Criar conta" link', () => {
    renderLogin(`/login?collaborationToken=${TOKEN}`);

    expect(screen.getByRole('link', { name: /criar conta/i })).toHaveAttribute('href', `/signup?collaborationToken=${TOKEN}`);
  });

  it('sends an already signed-in user straight to the invite', async () => {
    mockAuth(true);
    renderLogin(`/login?collaborationToken=${TOKEN}`);

    await waitFor(() => expect(screen.getByLabelText('location')).toHaveTextContent(`/colaborar?token=${TOKEN}`));
  });

  it('still lands on "/" without a token', async () => {
    const user = userEvent.setup();
    renderLogin('/login');

    await submitLogin(user);

    await waitFor(() => expect(screen.getByLabelText('location')).toHaveTextContent(/^\/$/));
  });
});
