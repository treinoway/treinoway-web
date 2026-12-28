import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from './test/test-utils';
import App from './App';
import { useAuth } from './contexts/AuthContext';
import api from './api/axios';
import { COLLABORATION_HEADER, collaborationHeadersFor } from './api/activeCollaboration';
import { isStudentFeedbackVisible } from './utils/featureAccess';
import { makePlan } from './test/platformPlanFixtures';
import { ACTIVE_COLLABORATION_KEY, makeCollaboration, makePermissions } from './test/collaborationFixtures';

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
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('./utils/featureAccess', async (importOriginal) => ({
  ...(await importOriginal()),
  isStudentFeedbackVisible: vi.fn(),
}));

// Stub page that prints its name and the path it was mounted on.
const PageStub = ({ name }) => <div>{`${name} ${useLocation().pathname}`}</div>;

PageStub.propTypes = { name: PropTypes.string.isRequired };

// Stub of the students page: reads GET /trainer/students once, when it mounts, and lists the first names.
const StudentsPageStub = () => {
  const [names, setNames] = useState([]);
  useEffect(() => {
    api.get('/trainer/students').then(({ data }) => setNames(data.map((student) => student.firstName)));
  }, []);
  return (
    <ul aria-label="Lista de alunos">
      {names.map((name) => <li key={name}>{name}</li>)}
    </ul>
  );
};

vi.mock('./pages/Dashboard', () => ({ default: () => <PageStub name="Dashboard Page" /> }));
vi.mock('./pages/Profile', () => ({ default: () => <PageStub name="Profile Page" /> }));
vi.mock('./pages/trainer/Financeiro', () => ({ default: () => <PageStub name="Finance Page" /> }));
vi.mock('./pages/trainer/StudentFeedbacks', () => ({ default: () => <PageStub name="Feedbacks Page" /> }));
vi.mock('./pages/trainer/Students', () => ({ default: () => <StudentsPageStub /> }));

const FEEDBACK_PATH = '/trainer/student-feedbacks';

const ANA = makeCollaboration({
  id: 'collab-1',
  owner: { name: 'Ana Costa', avatarUrl: null },
  permissions: makePermissions({ students: 'view' }),
});
const DIEGO = makeCollaboration({
  id: 'collab-2',
  owner: { name: 'Diego Reis', avatarUrl: null },
  permissions: makePermissions({ students: 'edit' }),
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

// Students each account answers on GET /trainer/students, by the acting header the request carries.
const STUDENTS_BY_ACCOUNT = {
  own: [{ id: 's-own', firstName: 'Meu Aluno' }],
  'collab-1': [{ id: 's-ana', firstName: 'Aluno da Ana' }],
  'collab-2': [{ id: 's-diego', firstName: 'Aluno do Diego' }],
};

let requests = [];
let historyUrls = [];

// Path of a request URL without its query string.
const pathOf = (url) => String(url).split('?')[0];

// Fake server: lists `collaborations` on /my/collaborations and answers /trainer/students per acting header, recording every GET.
const mockServer = (collaborations) => {
  api.get.mockImplementation((url) => {
    const path = pathOf(url);
    const acting = collaborationHeadersFor(path)[COLLABORATION_HEADER] ?? null;
    requests.push({ path, acting });
    if (path === '/my/collaborations') return Promise.resolve({ data: { items: collaborations, invites: [] } });
    if (path === '/trainer/students') return Promise.resolve({ data: STUDENTS_BY_ACCOUNT[acting ?? 'own'] ?? [] });
    return Promise.resolve({ data: {} });
  });
};

// GETs of the students list, with the collaboration each one acted in (null on the own profile).
const studentsRequests = () => requests.filter((request) => request.path === '/trainer/students');

// Asserts the list was first read in `before` and every later read (at least one) acted in `after`.
const expectListReadAgainIn = (before, after) => {
  const [first, ...later] = studentsRequests().map((request) => request.acting);
  expect(first).toBe(before);
  expect(later.length).toBeGreaterThan(0);
  expect(later.every((acting) => acting === after)).toBe(true);
};

// Signs a trainer in.
const signIn = () => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'user-1', firstName: 'Bruno', email: 'bruno@exemplo.com', emailVerified: true, betaAccess: true, roles: ['TRAINER'], platformPlan: makePlan({ tier: 'DIAMOND' }) },
    isAuthenticated: true,
    hasRole: (role) => role.toUpperCase() === 'TRAINER',
    logout: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(null),
  });
};

// Records every URL the router pushes or replaces, so a redirect loop shows up as repeated entries.
const recordHistory = () => {
  const originalPush = window.history.pushState.bind(window.history);
  const originalReplace = window.history.replaceState.bind(window.history);
  vi.spyOn(window.history, 'pushState').mockImplementation((state, title, url) => {
    historyUrls.push(String(url));
    originalPush(state, title, url);
  });
  vi.spyOn(window.history, 'replaceState').mockImplementation((state, title, url) => {
    historyUrls.push(String(url));
    originalReplace(state, title, url);
  });
};

// Renders the app at `path`, recording the navigations that follow.
const renderAt = (path) => {
  window.history.pushState({}, '', path);
  recordHistory();
  render(<App />);
};

// Desktop sidebar of the layout.
const sidebar = () => screen.getByRole('complementary');

// Chooses `owner` in the sidebar profile switcher.
const switchToOwner = async (user, owner) => {
  await user.click(await within(sidebar()).findByRole('button', { name: /trocar perfil/i }));
  const popover = await screen.findByRole('dialog');
  await user.click(within(popover).getByRole('button', { name: new RegExp(owner) }));
};

describe('App — collaborators review fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    requests = [];
    historyUrls = [];
    vi.mocked(isStudentFeedbackVisible).mockReturnValue(true);
    signIn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Feedbacks rollout flag while acting', () => {
    it('hides the Feedback entry when the flag is off, even with feedbacks: view', async () => {
      vi.mocked(isStudentFeedbackVisible).mockReturnValue(false);
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-3');
      mockServer([FEEDBACKS_AND_FINANCE]);
      renderAt('/financeiro');

      expect(await screen.findByText('Finance Page /financeiro')).toBeInTheDocument();
      await within(sidebar()).findByRole('link', { name: /Financeiro/ });
      expect(within(sidebar()).queryByRole('link', { name: /^Feedback/ })).not.toBeInTheDocument();

      const user = userEvent.setup();
      const bottomNav = screen.getByRole('navigation', { name: 'Navegação principal' });
      await user.click(within(bottomNav).getByRole('button', { name: 'Perfil' }));
      const sheet = await screen.findByRole('dialog');
      expect(within(sheet).queryByRole('link', { name: /^Feedback/ })).not.toBeInTheDocument();
    });

    it('lands a { feedbacks: view, finance: edit } collaborator on /financeiro with the flag off, without bouncing back to the feedbacks', async () => {
      vi.mocked(isStudentFeedbackVisible).mockReturnValue(false);
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-3');
      mockServer([FEEDBACKS_AND_FINANCE]);
      renderAt(FEEDBACK_PATH);

      expect(await screen.findByText('Finance Page /financeiro')).toBeInTheDocument();
      expect(window.location.pathname).toBe('/financeiro');
      expect(historyUrls.filter((url) => url === FEEDBACK_PATH)).toHaveLength(0);
      expect(historyUrls.filter((url) => url === '/').length).toBeLessThanOrEqual(1);
      expect(screen.queryByText(/^Feedbacks Page/)).not.toBeInTheDocument();
    });

    it('lands a feedbacks-only collaborator on the own profile page with the flag off, with no redirect loop', async () => {
      vi.mocked(isStudentFeedbackVisible).mockReturnValue(false);
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-4');
      mockServer([FEEDBACKS_ONLY]);
      renderAt(FEEDBACK_PATH);

      expect(await screen.findByText('Profile Page /profile')).toBeInTheDocument();
      expect(window.location.pathname).toBe('/profile');
      expect(historyUrls.filter((url) => url === FEEDBACK_PATH)).toHaveLength(0);
      expect(historyUrls.filter((url) => url === '/').length).toBeLessThanOrEqual(1);
    });

    it('keeps the Feedback entry and page for a feedbacks: view collaborator when the flag is on', async () => {
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-3');
      mockServer([FEEDBACKS_AND_FINANCE]);
      renderAt(FEEDBACK_PATH);

      expect(await screen.findByText(`Feedbacks Page ${FEEDBACK_PATH}`)).toBeInTheDocument();
      expect(within(sidebar()).getByRole('link', { name: /^Feedback/ })).toHaveAttribute('href', FEEDBACK_PATH);
    });
  });

  describe('switching accounts on the same landing page remounts it', () => {
    it("own profile → owner A on /trainer/students: reads the list again acting in A and shows A's students", async () => {
      const user = userEvent.setup();
      mockServer([ANA, DIEGO]);
      renderAt('/trainer/students');
      expect(await screen.findByText('Meu Aluno')).toBeInTheDocument();

      await switchToOwner(user, 'Ana Costa');

      expect(await screen.findByText('Aluno da Ana')).toBeInTheDocument();
      expect(screen.queryByText('Meu Aluno')).not.toBeInTheDocument();
      expect(window.location.pathname).toBe('/trainer/students');
      expectListReadAgainIn(null, 'collab-1');
    });

    it("owner A → owner B on /trainer/students: reads the list again acting in B and shows B's students", async () => {
      const user = userEvent.setup();
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
      mockServer([ANA, DIEGO]);
      renderAt('/trainer/students');
      expect(await screen.findByText('Aluno da Ana')).toBeInTheDocument();

      await switchToOwner(user, 'Diego Reis');

      expect(await screen.findByText('Aluno do Diego')).toBeInTheDocument();
      expect(screen.queryByText('Aluno da Ana')).not.toBeInTheDocument();
      expect(window.location.pathname).toBe('/trainer/students');
      expectListReadAgainIn('collab-1', 'collab-2');
    });

    it('exit from owner A lands on the own dashboard, out of the owner account', async () => {
      const user = userEvent.setup();
      localStorage.setItem(ACTIVE_COLLABORATION_KEY, 'collab-1');
      mockServer([ANA, DIEGO]);
      renderAt('/trainer/students');
      expect(await screen.findByText('Aluno da Ana')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Voltar ao meu perfil' }));

      expect(await screen.findByText('Dashboard Page /')).toBeInTheDocument();
      expect(screen.queryByText('Aluno da Ana')).not.toBeInTheDocument();
      expect(localStorage.getItem(ACTIVE_COLLABORATION_KEY)).toBeNull();
    });
  });
});
