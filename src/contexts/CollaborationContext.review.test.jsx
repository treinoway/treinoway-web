import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { render, screen, waitFor } from '../test/test-utils';
import { CollaborationProvider, useCollaboration } from './CollaborationContext';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import api from '../api/axios';
import { isStudentFeedbackVisible } from '../utils/featureAccess';
import {
  getBroadcastOverdueCount,
  getSummaryOverdueCount,
  loadSummaryOverdueCount,
  setBroadcastOverdueCount,
} from '../utils/financeSummaryCache';
import { ACTIVE_COLLABORATION_KEY, apiError, makeCollaboration, makePermissions } from '../test/collaborationFixtures';

vi.mock('./AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('./ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../utils/featureAccess', async (importOriginal) => ({
  ...(await importOriginal()),
  isStudentFeedbackVisible: vi.fn(),
}));

const USER = { id: 'user-1', firstName: 'Bruno', email: 'bruno@exemplo.com', roles: ['TRAINER'] };

const ANA = makeCollaboration({
  id: 'collab-1',
  owner: { name: 'Ana Costa', avatarUrl: null },
  permissions: makePermissions({ students: 'view' }),
});
const FEEDBACKS_AND_FINANCE = makeCollaboration({
  id: 'collab-3',
  owner: { name: 'Fabio Nunes', avatarUrl: null },
  permissions: makePermissions({ feedbacks: 'view', finance: 'edit' }),
});
const FEEDBACKS_ONLY = makeCollaboration({
  id: 'collab-4',
  owner: { name: 'Gina Prado', avatarUrl: null },
  permissions: makePermissions({ feedbacks: 'view' }),
});

const OVERDUE_COUNT = 4;

// Prints the acting owner, whether the list is loading and the path; offers buttons for switchTo, exit and refresh.
const Probe = () => {
  const { activeCollaboration, loading, switchTo, exit, refresh } = useCollaboration();
  return (
    <div>
      <output aria-label="active">{activeCollaboration ? activeCollaboration.owner.name : 'none'}</output>
      <output aria-label="loading">{String(loading)}</output>
      <output aria-label="location">{useLocation().pathname}</output>
      <button type="button" onClick={() => switchTo('collab-1')}>switch Ana</button>
      <button type="button" onClick={() => switchTo('collab-3')}>switch Fabio</button>
      <button type="button" onClick={() => switchTo('collab-4')}>switch Gina</button>
      <button type="button" onClick={() => exit()}>exit</button>
      <button type="button" onClick={() => refresh()}>refresh</button>
    </div>
  );
};

// Renders the provider around the probe at `route`.
const renderProvider = (route = '/') => render(
  <MemoryRouter initialEntries={[route]}>
    <CollaborationProvider>
      <Routes>
        <Route path="*" element={<Probe />} />
      </Routes>
    </CollaborationProvider>
  </MemoryRouter>,
);

// Answers GET /my/collaborations with `items` (or the rejection `failure`) and the finance summary with OVERDUE_COUNT.
const mockServer = ({ items = [ANA, FEEDBACKS_AND_FINANCE, FEEDBACKS_ONLY], failure = null } = {}) => {
  api.get.mockImplementation((url) => {
    const path = String(url).split('?')[0];
    if (path === '/my/collaborations') return failure ? Promise.reject(failure) : Promise.resolve({ data: { items, invites: [] } });
    if (path === '/professional/finance/summary') return Promise.resolve({ data: { overdueCount: OVERDUE_COUNT } });
    return Promise.resolve({ data: {} });
  });
};

// Calls of GET /my/collaborations.
const myCollaborationsCalls = () => api.get.mock.calls.filter(([url]) => String(url).startsWith('/my/collaborations'));

// Loads the finance summary of USER into the cache and stores a broadcast count, as the Financeiro badge does.
const primeFinanceSummary = async () => {
  await loadSummaryOverdueCount(USER);
  setBroadcastOverdueCount(USER, OVERDUE_COUNT);
  expect(getSummaryOverdueCount(USER)).toBe(OVERDUE_COUNT);
  expect(getBroadcastOverdueCount(USER)).toBe(OVERDUE_COUNT);
};

// Waits until the first GET /my/collaborations has settled.
const waitForListSettled = async () => {
  await waitFor(() => expect(myCollaborationsCalls().length).toBeGreaterThan(0));
  await waitFor(() => expect(screen.getByLabelText('loading')).toHaveTextContent('false'));
};

describe('CollaborationContext — review fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({
      user: USER,
      isAuthenticated: true,
      hasRole: (role) => role.toUpperCase() === 'TRAINER',
    });
    vi.mocked(isStudentFeedbackVisible).mockReturnValue(true);
    mockServer();
  });

  describe('switchTo skips the Feedbacks area while its rollout flag is off', () => {
    it('lands a { feedbacks: view, finance: edit } collaboration on /financeiro', async () => {
      const user = userEvent.setup();
      vi.mocked(isStudentFeedbackVisible).mockReturnValue(false);
      renderProvider('/');
      await waitForListSettled();

      await user.click(screen.getByRole('button', { name: 'switch Fabio' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Fabio Nunes'));
      expect(screen.getByLabelText('location')).toHaveTextContent('/financeiro');
    });

    it('lands a feedbacks-only collaboration on the own profile page', async () => {
      const user = userEvent.setup();
      vi.mocked(isStudentFeedbackVisible).mockReturnValue(false);
      renderProvider('/');
      await waitForListSettled();

      await user.click(screen.getByRole('button', { name: 'switch Gina' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Gina Prado'));
      expect(screen.getByLabelText('location')).toHaveTextContent('/profile');
    });

    it('still lands on the feedbacks inbox when the flag is on', async () => {
      const user = userEvent.setup();
      renderProvider('/');
      await waitForListSettled();

      await user.click(screen.getByRole('button', { name: 'switch Fabio' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Fabio Nunes'));
      expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/student-feedbacks');
    });
  });

  describe('finance summary cache', () => {
    it('is dropped by switchTo, so the Financeiro badge is not carried into the owner account', async () => {
      const user = userEvent.setup();
      renderProvider('/');
      await waitForListSettled();
      await primeFinanceSummary();

      await user.click(screen.getByRole('button', { name: 'switch Fabio' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Fabio Nunes'));
      expect(getSummaryOverdueCount(USER)).toBeNull();
      expect(getBroadcastOverdueCount(USER)).toBeNull();
    });

    it('is dropped by exit, so the owner badge is not carried back into the own profile', async () => {
      const user = userEvent.setup();
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-3');
      renderProvider('/financeiro');
      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Fabio Nunes'));
      await primeFinanceSummary();

      await user.click(screen.getByRole('button', { name: 'exit' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('none'));
      expect(getSummaryOverdueCount(USER)).toBeNull();
      expect(getBroadcastOverdueCount(USER)).toBeNull();
    });
  });

  describe('stored collaboration when GET /my/collaborations fails', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('keeps the stored collaboration and the page after a 503', async () => {
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
      mockServer({ failure: apiError(503, 'server.unavailable', 'Serviço indisponível.') });
      renderProvider('/trainer/students');

      await waitForListSettled();

      expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBe('collab-1');
      expect(screen.getByLabelText('location')).toHaveTextContent('/trainer/students');
    });

    it('resumes acting once a later load lists the collaboration', async () => {
      const user = userEvent.setup();
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
      mockServer({ failure: apiError(503, 'server.unavailable', 'Serviço indisponível.') });
      renderProvider('/trainer/students');
      await waitForListSettled();
      mockServer({ items: [ANA] });

      await user.click(screen.getByRole('button', { name: 'refresh' }));

      await waitFor(() => expect(screen.getByLabelText('active')).toHaveTextContent('Ana Costa'));
      expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBe('collab-1');
    });

    it('drops the stored collaboration after a successful load that no longer lists it', async () => {
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
      mockServer({ items: [FEEDBACKS_AND_FINANCE] });
      renderProvider('/trainer/students');

      await waitForListSettled();

      await waitFor(() => expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBeNull());
      expect(screen.getByLabelText('active')).toHaveTextContent('none');
    });
  });
});
