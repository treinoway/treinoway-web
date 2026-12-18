import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor, within } from '../test/test-utils';
import { CollaborationProvider, useCollaboration } from './CollaborationContext';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import api from '../api/axios';
import { ACTIVE_COLLABORATION_KEY, makeCollaboration } from '../test/collaborationFixtures';

vi.mock('./AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('./ToastContext', () => ({ useToast: vi.fn() }));

const mockAdapter = vi.fn();
const ANA = makeCollaboration({ id: 'collab-1', owner: { name: 'Ana Costa', avatarUrl: null } });
const CARLA = makeCollaboration({ id: 'collab-2', owner: { name: 'Carla Mendes', avatarUrl: null } });

// Adapter answer for `config` with `status` and `data`; non-2xx rejects like an HTTP error.
const answer = (config, status, data) => {
  if (status < 400) return Promise.resolve({ data, status, statusText: 'OK', headers: {}, config });
  const error = new Error(`HTTP ${status}`);
  error.response = { status, data, headers: {}, config };
  error.config = config;
  return Promise.reject(error);
};

// Whether the adapter call is a GET of the user's collaborations list.
const isMyCollaborationsList = (config) => config.url === '/my/collaborations' && (config.method ?? 'get').toLowerCase() === 'get';

// Routes the adapter: /my/collaborations lists Ana and Carla until /trainer/students is refused with `studentsError`, then only Carla.
const mockServer = (studentsError) => {
  let revoked = false;
  mockAdapter.mockImplementation((config) => {
    if (isMyCollaborationsList(config)) return answer(config, 200, { items: revoked ? [CARLA] : [ANA, CARLA], invites: [] });
    if (config.url.startsWith('/trainer/students')) {
      revoked = true;
      return answer(config, 403, studentsError);
    }
    return answer(config, 200, {});
  });
};

// GETs of /my/collaborations sent so far.
const collaborationListRequests = () => mockAdapter.mock.calls.filter(([config]) => isMyCollaborationsList(config));

// Lists the owners the switcher offers and loads the students list on demand.
const Probe = () => {
  const { activeCollaboration, collaborations } = useCollaboration();
  const handleLoad = () => api.get('/trainer/students').catch(() => undefined);
  return (
    <div>
      <output aria-label="active">{activeCollaboration ? activeCollaboration.owner.name : 'none'}</output>
      <ul aria-label="Contas disponíveis">
        {collaborations.map((item) => <li key={item.id}>{item.owner.name}</li>)}
      </ul>
      <button type="button" onClick={handleLoad}>Carregar alunos</button>
    </div>
  );
};

// Renders the provider around the probe on the students page, acting for Ana.
const renderActing = () => render(
  <MemoryRouter initialEntries={['/trainer/students']}>
    <CollaborationProvider>
      <Routes>
        <Route path="*" element={<Probe />} />
      </Routes>
    </CollaborationProvider>
  </MemoryRouter>,
);

// Owners currently listed by the probe.
const listedOwners = () => within(screen.getByRole('list', { name: 'Contas disponíveis' })).queryAllByRole('listitem').map((item) => item.textContent);

// deviation: real axios with a mocked adapter (not vi.mock('../api/axios')), like the locked CollaborationContext.accessRevoked test, so the interceptor-to-context bridge runs end to end.
describe('CollaborationContext — the collaborations list is reloaded after the service revokes acting', () => {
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
  ])('on a 403 %s requests /my/collaborations again and stops listing the revoked owner', async (messageCode) => {
    const user = userEvent.setup();
    mockServer({ error: 'FORBIDDEN', messageCode, message: 'Acesso de colaborador encerrado.' });
    renderActing();
    await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));
    expect(listedOwners()).toEqual(['Ana Costa', 'Carla Mendes']);
    const requestsBefore = collaborationListRequests().length;

    await user.click(screen.getByRole('button', { name: 'Carregar alunos' }));

    await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('none'));
    await waitFor(() => expect(collaborationListRequests().length).toBeGreaterThan(requestsBefore));
    await waitFor(() => expect(listedOwners()).toEqual(['Carla Mendes']));
  });

  it('still names the revoked owner in the toast after the reload', async () => {
    const user = userEvent.setup();
    mockServer({ error: 'FORBIDDEN', messageCode: 'collaborator.accessDenied', message: 'Acesso de colaborador encerrado.' });
    renderActing();
    await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));

    await user.click(screen.getByRole('button', { name: 'Carregar alunos' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledTimes(1));
    expect(showToast).toHaveBeenCalledWith('Seu acesso à conta de Ana Costa terminou. Você voltou ao seu perfil.', 'error');
  });

  it('does not reload the list on a 403 collaborator.permissionDenied', async () => {
    const user = userEvent.setup();
    mockServer({ error: 'FORBIDDEN', messageCode: 'collaborator.permissionDenied', details: { area: 'students', required: 'edit' } });
    renderActing();
    await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));
    const requestsBefore = collaborationListRequests().length;

    await user.click(screen.getByRole('button', { name: 'Carregar alunos' }));

    await waitFor(() => expect(mockAdapter.mock.calls.some(([config]) => config.url === '/trainer/students')).toBe(true));
    expect(collaborationListRequests()).toHaveLength(requestsBefore);
    expect(listedOwners()).toEqual(['Ana Costa', 'Carla Mendes']);
  });
});
