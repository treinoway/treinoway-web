import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor, within } from '../test/test-utils';
import CollaboratorInviteAccept from './CollaboratorInviteAccept';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { apiError, makeCollaboration, notActing } from '../test/collaborationFixtures';
import { callsTo } from '../test/collaboratorsServer';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const TOKEN = 'tok-123';
const PREVIEW_PATH = '/collaborator-invites/preview';
const ACCEPTED = makeCollaboration({ id: 'collab-9', owner: { name: 'Carla Mendes', avatarUrl: null } });

// Shows the current path and query so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{`${location.pathname}${location.search}`}</output>;
};

// Renders the accept page at /colaborar?token=TOKEN, with a probe on every other route.
const renderPage = () => render(
  <MemoryRouter initialEntries={[`/colaborar?token=${TOKEN}`]}>
    <Routes>
      <Route path="/colaborar" element={<CollaboratorInviteAccept />} />
      <Route path="*" element={<LocationProbe />} />
    </Routes>
  </MemoryRouter>,
);

// Signs a user in (verified e-mail) or leaves the visitor signed out.
const signIn = (isAuthenticated) => {
  vi.mocked(useAuth).mockReturnValue({
    user: isAuthenticated ? { id: 'user-2', firstName: 'Bruno', email: 'bruno@exemplo.com', emailVerified: true, roles: [] } : null,
    isAuthenticated,
    hasRole: () => false,
  });
};

// Answers the public preview with `preview`, or rejects with it when it is an Error.
const mockPreview = (preview) => {
  api.get.mockImplementation((url) => {
    if (!String(url).startsWith(PREVIEW_PATH)) return Promise.resolve({ data: {} });
    return preview instanceof Error ? Promise.reject(preview) : Promise.resolve({ data: preview });
  });
};

// Preview of a pending invite from Carla.
const makePreview = (overrides = {}) => ({
  ownerName: 'Carla Mendes',
  emailMasked: 'b***@exemplo.com',
  accountExists: true,
  status: 'PENDING',
  ...overrides,
});

// Token the preview request sent, from its params or its query string.
const previewToken = () => {
  const [url, config] = callsTo(api.get, PREVIEW_PATH)[0];
  return config?.params?.token ?? new URL(String(url), 'http://test.local').searchParams.get('token');
};

// The action named `name`, whether a link or a button.
const actionNamed = (name) => screen.queryByRole('link', { name }) ?? screen.getByRole('button', { name });

describe('CollaboratorInviteAccept (criterion 27)', () => {
  let collaboration;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    collaboration = notActing();
    mockUseCollaboration.mockReturnValue(collaboration);
    mockPreview(makePreview());
  });

  describe('signed out', () => {
    beforeEach(() => signIn(false));

    it('previews the invite in a DS card with the owner name, reading the token from the link', async () => {
      renderPage();

      const card = (await screen.findByText(/Carla Mendes/)).closest('.card');
      expect(card).not.toBeNull();
      expect(previewToken()).toBe(TOKEN);
      expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument();
    });

    it('sends an existing account to "Entrar", keeping the token through the login', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByText(/Carla Mendes/);

      await user.click(actionNamed('Entrar'));

      expect(screen.getByLabelText('location')).toHaveTextContent(`/login?collaborationToken=${TOKEN}`);
    });

    it('sends a new e-mail to "Criar conta", keeping the token through the signup', async () => {
      const user = userEvent.setup();
      mockPreview(makePreview({ accountExists: false }));
      renderPage();
      await screen.findByText(/Carla Mendes/);

      await user.click(actionNamed('Criar conta'));

      expect(screen.getByLabelText('location')).toHaveTextContent(`/signup?collaborationToken=${TOKEN}`);
    });

    it('shows nothing to act on before the preview answers', () => {
      api.get.mockImplementation(() => new Promise(() => {}));
      renderPage();

      expect(screen.queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument();
    });

    it.each([
      [410, 'collaborator.invite.expired', 'Este convite expirou.'],
      [404, 'collaborator.invite.notFound', 'Convite não encontrado.'],
    ])('shows the API message on a %s %s preview, with no way forward', async (status, messageCode, userMessage) => {
      mockPreview(apiError(status, messageCode, userMessage));
      renderPage();

      expect(await screen.findByText(userMessage)).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument();
    });
  });

  describe('signed in', () => {
    beforeEach(() => {
      signIn(true);
      api.post.mockResolvedValue({ data: ACCEPTED });
    });

    it('offers "Aceitar" and a DS secondary "Recusar" in the invite card', async () => {
      renderPage();

      const card = (await screen.findByText(/Carla Mendes/)).closest('.card');
      expect(within(card).getByRole('button', { name: 'Aceitar' })).toHaveClass('btn--primary');
      expect(within(card).getByRole('button', { name: 'Recusar' })).toHaveClass('btn--secondary');
    });

    it('accepts with POST /my/collaborations/accept { token } and switches into the collaboration', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Aceitar' }));

      await waitFor(() => expect(api.post).toHaveBeenCalledWith('/my/collaborations/accept', { token: TOKEN }));
      await waitFor(() => expect(collaboration.switchTo).toHaveBeenCalledWith('collab-9'));
    });

    it.each([
      ['collaborator.invite.emailMismatch', 'Este convite foi enviado para outro e-mail.'],
      ['collaborator.invite.emailNotVerified', 'Confirme seu e-mail para aceitar o convite.'],
    ])('shows the API message on a 403 %s and stays on the own profile', async (messageCode, userMessage) => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(apiError(403, messageCode, userMessage));
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Aceitar' }));

      expect(await screen.findByText(userMessage)).toBeInTheDocument();
      expect(collaboration.switchTo).not.toHaveBeenCalled();
    });

    it('declines with a decline request and does not switch', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { ...ACCEPTED, status: 'DECLINED' } });
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Recusar' }));

      await waitFor(() => expect(api.post.mock.calls.some(([url]) => /^\/my\/collaborations\b.*decline/.test(url))).toBe(true));
      expect(callsTo(api.post, '/my/collaborations/accept')).toHaveLength(0);
      expect(collaboration.switchTo).not.toHaveBeenCalled();
    });
  });
});
