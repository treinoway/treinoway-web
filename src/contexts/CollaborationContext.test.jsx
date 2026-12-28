import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor } from '../test/test-utils';
import { CollaborationProvider, useCollaboration } from './CollaborationContext';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import api from '../api/axios';
import { TRAINER_DASHBOARD_CACHE_KEY, TRAINER_ROSTER_CACHE_KEY } from '../utils/trainerCaches';
import {
  ACTIVE_COLLABORATION_KEY,
  makeCollaboration,
  makePendingInvite,
  makePermissions,
} from '../test/collaborationFixtures';

vi.mock('./AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('./ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const ANA = makeCollaboration({
  id: 'collab-1',
  owner: { name: 'Ana Costa', avatarUrl: null },
  permissions: makePermissions({ students: 'view', library: 'edit' }),
});
const DIEGO = makeCollaboration({
  id: 'collab-2',
  owner: { name: 'Diego Reis', avatarUrl: null },
  permissions: makePermissions({ anamneses: 'view', finance: 'edit' }),
});
const LEFT = makeCollaboration({ id: 'collab-3', status: 'LEFT', owner: { name: 'Eva Ramos', avatarUrl: null } });
const INVITE = makePendingInvite();

const PROBED_GRANTS = [
  ['students', 'view'],
  ['students', 'edit'],
  ['library', 'edit'],
  ['finance', 'view'],
];

// Prints what useCollaboration exposes and offers buttons that call switchTo/exit.
const Probe = () => {
  const { activeCollaboration, collaborations, invites, can, switchTo, exit } = useCollaboration();
  return (
    <div>
      <output aria-label="active">{activeCollaboration ? activeCollaboration.owner.name : 'none'}</output>
      <output aria-label="collaborations">{collaborations.map((item) => item.owner.name).join(', ')}</output>
      <output aria-label="invites">{invites.map((item) => item.owner.name).join(', ')}</output>
      <ul aria-label="grants">
        {PROBED_GRANTS.map(([area, level]) => <li key={`${area}:${level}`}>{`${area}:${level}=${can(area, level)}`}</li>)}
      </ul>
      <button type="button" onClick={() => switchTo('collab-2')}>switch</button>
      <button type="button" onClick={() => exit()}>exit</button>
    </div>
  );
};

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => <output aria-label="location">{useLocation().pathname}</output>;

// Renders the provider around the probe at `route`.
const renderProvider = (route = '/trainer/students') => render(
  <MemoryRouter initialEntries={[route]}>
    <CollaborationProvider>
      <Routes>
        <Route path="*" element={<><Probe /><LocationProbe /></>} />
      </Routes>
    </CollaborationProvider>
  </MemoryRouter>,
);

// Signs a user in (or out).
const signIn = (isAuthenticated = true) => {
  vi.mocked(useAuth).mockReturnValue({
    user: isAuthenticated ? { id: 'user-1', firstName: 'Bruno', email: 'bruno@exemplo.com', roles: ['TRAINER'] } : null,
    isAuthenticated,
    hasRole: (role) => isAuthenticated && role === 'TRAINER',
  });
};

// Answers GET /my/collaborations with the given lists.
const mockMyCollaborations = ({ items = [ANA, DIEGO, LEFT], invites = [INVITE] } = {}) => {
  api.get.mockImplementation((url) => (String(url).startsWith('/my/collaborations')
    ? Promise.resolve({ data: { items, invites } })
    : Promise.resolve({ data: [] })));
};

// Calls of GET /my/collaborations.
const myCollaborationsCalls = () => api.get.mock.calls.filter(([url]) => String(url).startsWith('/my/collaborations'));

// Seeds the per-user trainer caches the switch must clear.
const seedTrainerCaches = () => {
  localStorage.setItem(`${TRAINER_ROSTER_CACHE_KEY}:user-1`, JSON.stringify({ total: 3 }));
  localStorage.setItem(`${TRAINER_DASHBOARD_CACHE_KEY}:user-1`, JSON.stringify({ pulse: [] }));
};

// Whether any trainer cache entry is still stored.
const hasTrainerCaches = () => [TRAINER_ROSTER_CACHE_KEY, TRAINER_DASHBOARD_CACHE_KEY]
  .some((key) => localStorage.getItem(`${key}:user-1`) !== null);

describe('CollaborationContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    signIn();
    mockMyCollaborations();
  });

  describe('loading', () => {
    it('reads GET /my/collaborations once and lists only active collaborations and the pending invites', async () => {
      renderProvider();

      expect(await screen.findByLabelText('collaborations')).toHaveTextContent('Ana Costa, Diego Reis');
      expect(screen.getByLabelText('invites')).toHaveTextContent('Carla Mendes');
      expect(myCollaborationsCalls()).toHaveLength(1);
    });

    it('asks nothing while signed out', async () => {
      signIn(false);
      renderProvider('/login');

      await screen.findByLabelText('active');
      expect(myCollaborationsCalls()).toHaveLength(0);
      expect(screen.getByLabelText('collaborations')).toHaveTextContent('');
    });
  });

  describe('own profile (criterion 22)', () => {
    it('is not acting and allows every area at every level', async () => {
      renderProvider();
      await waitFor(() => expect(screen.getByLabelText('collaborations')).toHaveTextContent('Ana Costa'));

      expect(screen.getByLabelText('active')).toHaveTextContent('none');
      PROBED_GRANTS.forEach(([area, level]) => expect(screen.getByText(`${area}:${level}=true`)).toBeInTheDocument());
    });
  });

  describe('acting (criteria 22, 24, 25)', () => {
    it('resumes the stored collaboration and answers can() from its permissions (edit includes view)', async () => {
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
      renderProvider();

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));
      expect(screen.getByText('students:view=true')).toBeInTheDocument();
      expect(screen.getByText('students:edit=false')).toBeInTheDocument();
      expect(screen.getByText('library:edit=true')).toBeInTheDocument();
      expect(screen.getByText('finance:view=false')).toBeInTheDocument();
    });

    it('switchTo stores the id, clears the trainer caches and lands on the first allowed area', async () => {
      const user = userEvent.setup();
      seedTrainerCaches();
      renderProvider('/');
      await waitFor(() => expect(screen.getByLabelText('collaborations')).toHaveTextContent('Diego Reis'));

      await user.click(screen.getByRole('button', { name: 'switch' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Diego Reis'));
      expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBe('collab-2');
      expect(hasTrainerCaches()).toBe(false);
      expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/anamneses');
    });

    it('switchTo a collaboration accepted after the load re-reads /my/collaborations and then switches', async () => {
      const user = userEvent.setup();
      mockMyCollaborations({ items: [ANA] });
      renderProvider('/');
      await waitFor(() => expect(screen.getByLabelText('collaborations')).toHaveTextContent('Ana Costa'));
      mockMyCollaborations({ items: [ANA, DIEGO] });

      await user.click(screen.getByRole('button', { name: 'switch' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Diego Reis'));
      expect(myCollaborationsCalls().length).toBeGreaterThanOrEqual(2);
      expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBe('collab-2');
      expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/anamneses');
    });

    it('exit drops the stored id, clears the trainer caches and lands on the own dashboard', async () => {
      const user = userEvent.setup();
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
      renderProvider('/trainer/routines');
      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));
      seedTrainerCaches();

      await user.click(screen.getByRole('button', { name: 'exit' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('none'));
      expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBeNull();
      expect(hasTrainerCaches()).toBe(false);
      expect(screen.getByLabelText('location')).toHaveTextContent(/^\/$/);
    });
  });

  describe('without a provider', () => {
    it('answers as the own profile, so screens rendered alone keep every action', () => {
      render(
        <MemoryRouter>
          <Probe />
        </MemoryRouter>,
      );

      expect(screen.getByLabelText('active')).toHaveTextContent('none');
      expect(screen.getByText('students:edit=true')).toBeInTheDocument();
      expect(screen.getByText('finance:view=true')).toBeInTheDocument();
    });
  });
});
