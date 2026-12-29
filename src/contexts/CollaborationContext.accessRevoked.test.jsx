import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor } from '../test/test-utils';
import { CollaborationProvider, useCollaboration } from './CollaborationContext';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import api from '../api/axios';
import { ACTIVE_COLLABORATION_KEY, makeCollaboration } from '../test/collaborationFixtures';

vi.mock('./AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('./ToastContext', () => ({ useToast: vi.fn() }));

const mockAdapter = vi.fn();
const ANA = makeCollaboration({ id: 'collab-1', owner: { name: 'Ana Costa', avatarUrl: null } });

// Adapter answer for `config` with `status` and `data`; non-2xx rejects like an HTTP error.
const answer = (config, status, data) => {
  if (status < 400) return Promise.resolve({ data, status, statusText: 'OK', headers: {}, config });
  const error = new Error(`HTTP ${status}`);
  error.response = { status, data, headers: {}, config };
  error.config = config;
  return Promise.reject(error);
};

// Routes the adapter: /my/collaborations lists Ana's collaboration; /trainer/students answers `studentsError`.
const mockServer = (studentsError) => {
  mockAdapter.mockImplementation((config) => {
    if (config.url.startsWith('/my/collaborations')) return answer(config, 200, { items: [ANA], invites: [] });
    if (config.url.startsWith('/trainer/students')) return answer(config, 403, studentsError);
    return answer(config, 200, {});
  });
};

// Shows who the user is acting for and loads the students list on demand.
const Probe = () => {
  const { activeCollaboration } = useCollaboration();
  const handleLoad = () => api.get('/trainer/students').catch(() => undefined);
  return (
    <div>
      <output aria-label="active">{activeCollaboration ? activeCollaboration.owner.name : 'none'}</output>
      <output aria-label="location">{useLocation().pathname}</output>
      <button type="button" onClick={handleLoad}>Carregar alunos</button>
    </div>
  );
};

// Renders the provider around the probe on the students page.
const renderActing = () => render(
  <MemoryRouter initialEntries={['/trainer/students']}>
    <CollaborationProvider>
      <Routes>
        <Route path="*" element={<Probe />} />
      </Routes>
    </CollaborationProvider>
  </MemoryRouter>,
);

// deviation: real axios with a mocked adapter (not vi.mock('../api/axios')), so the bridge from the response interceptor to the context is tested end to end whatever its shape.
describe('CollaborationContext — acting revoked by the service (criterion 26)', () => {
  let showToast;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'user-1', firstName: 'Bruno', roles: ['TRAINER'] },
      isAuthenticated: true,
      hasRole: (role) => role === 'TRAINER',
    });
    api.defaults.adapter = mockAdapter;
    localStorage.setItem('accessToken', 'token-abc');
    localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
  });

  it.each([
    ['collaborator.accessDenied'],
    ['collaborator.ownerPlanInactive'],
  ])('on a 403 %s clears acting, explains it in a toast and lands on the own dashboard', async (messageCode) => {
    const user = userEvent.setup();
    mockServer({ error: 'FORBIDDEN', messageCode, message: 'Acesso de colaborador encerrado.' });
    renderActing();
    await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));

    await user.click(screen.getByRole('button', { name: 'Carregar alunos' }));

    await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('none'));
    expect(screen.getByLabelText('location')).toHaveTextContent(/^\/$/);
    expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBeNull();
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast.mock.calls[0][0]).toEqual(expect.stringMatching(/\S/));
  });

  it('keeps acting and stays on the page on a 403 collaborator.permissionDenied', async () => {
    const user = userEvent.setup();
    mockServer({ error: 'FORBIDDEN', messageCode: 'collaborator.permissionDenied', details: { area: 'students', required: 'edit' } });
    renderActing();
    await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));

    await user.click(screen.getByRole('button', { name: 'Carregar alunos' }));

    await waitFor(() => expect(mockAdapter.mock.calls.some(([config]) => config.url === '/trainer/students')).toBe(true));
    expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa');
    expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/students');
    expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBe('collab-1');
  });
});
