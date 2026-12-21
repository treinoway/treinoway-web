import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within, waitFor, fireEvent } from '../test/test-utils';
import Layout from './Layout';
import api from '../api/axios';
import { useAuth } from '../contexts/AuthContext';
import { useAiChat } from '../contexts/AiChatContext';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

const ORIGINAL_URL = window.location.href;
const UNREAD_COUNT_URL = '/trainer/student-feedbacks/unread-count';
const FEEDBACK_PATH = '/trainer/student-feedbacks';
const mockLogout = vi.fn();
let unreadCount = 0;

// Mocks an authenticated user with the given roles; `ai` false puts the trainer on a plan without iArnold.
const mockRoles = (roles, { ai = true } = {}) => {
  useAuth.mockReturnValue({
    user: { id: 1, firstName: 'Ana', lastName: 'Lima', email: 'ana@example.com', roles, platformPlan: { limits: { aiActionsPerStudent: ai ? 3 : 0 } } },
    logout: mockLogout,
    hasRole: (role) => roles.includes(role.toUpperCase()),
  });
};

// Answers every GET the layout makes on mount (unread count, finance summary, manager pending).
const mockApi = () => {
  api.get.mockImplementation((url) => {
    if (url === UNREAD_COUNT_URL) return Promise.resolve({ data: { count: unreadCount } });
    if (url === '/professional/finance/summary') return Promise.resolve({ data: { overdueCount: 0, overdueAmount: '0.00' } });
    if (url === '/admin/manager/pending') return Promise.resolve({ data: { pendingInvites: 0, newFeedbacks: 0 } });
    return Promise.resolve({ data: {} });
  });
};

// Renders the layout on `route` and returns the mobile bottom navigation.
const renderLayout = (route = '/') => {
  renderWithRouter(<Layout><span>Content</span></Layout>, { route });
  return screen.getByRole('navigation', { name: 'Navegação principal' });
};

// Taps Perfil in the bottom nav and returns the sheet that opens.
const openProfileSheet = async (user, bottomNav) => {
  await user.click(within(bottomNav).getByRole('button', { name: 'Perfil' }));
  return screen.findByRole('dialog');
};

beforeEach(() => {
  vi.clearAllMocks();
  unreadCount = 0;
  useAiChat.mockReturnValue({ loading: false, hasNewResponse: false });
  mockApi();
});

afterEach(() => {
  vi.unstubAllEnvs();
  globalThis.jsdom.reconfigure({ url: ORIGINAL_URL });
});

describe('Layout mobile Perfil menu: DS Drawer sheet', () => {
  it('opens a Drawer sheet outside the bottom nav instead of the popover menu', async () => {
    mockRoles(['TRAINER']);
    const user = userEvent.setup();
    const bottomNav = renderLayout();
    const perfil = within(bottomNav).getByRole('button', { name: 'Perfil' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const drawer = await openProfileSheet(user, bottomNav);

    expect(drawer).toHaveClass('ds-drawer');
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(bottomNav).not.toContainElement(drawer);
    expect(within(bottomNav).queryByRole('menu')).not.toBeInTheDocument();
    expect(perfil).toHaveAttribute('aria-expanded', 'true');
  });

  it('lists Meu Perfil, Como usar, Financeiro, Feedback and Sair for a trainer', async () => {
    mockRoles(['TRAINER']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    expect(within(drawer).getByRole('link', { name: 'Meu Perfil' })).toHaveAttribute('href', '/profile');
    expect(within(drawer).getByRole('link', { name: 'Como usar' })).toHaveAttribute('href', '/trainer/tutorials');
    expect(within(drawer).getByRole('link', { name: /^Financeiro/ })).toHaveAttribute('href', '/financeiro');
    expect(await within(drawer).findByRole('link', { name: /^Feedback(,|$)/ })).toHaveAttribute('href', FEEDBACK_PATH);
    expect(within(drawer).getByRole('button', { name: /^Sair/ })).toBeInTheDocument();
    expect(within(drawer).queryByRole('link', { name: /^Manager/ })).not.toBeInTheDocument();
    expect(within(drawer).queryByRole('link', { name: 'Meus alimentos' })).not.toBeInTheDocument();
  });

  it('shows the unread student feedback count on the Feedback entry', async () => {
    unreadCount = 3;
    mockRoles(['TRAINER']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    const feedback = await within(drawer).findByRole('link', { name: 'Feedback, 3 não lidos' });
    expect(feedback).toHaveAttribute('href', FEEDBACK_PATH);
    expect(within(feedback).getByText('3')).toBeInTheDocument();
  });

  it('leaves Feedback out of the sheet while the student feedback rollout is closed', async () => {
    vi.stubEnv('DEV', false);
    globalThis.jsdom.reconfigure({ url: 'https://app.teufit.com.br/' });
    mockRoles(['TRAINER']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    expect(within(drawer).getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();
    expect(within(drawer).queryByRole('link', { name: /^Feedback(,|$)/ })).not.toBeInTheDocument();
    expect(api.get.mock.calls.some(([url]) => url === UNREAD_COUNT_URL)).toBe(false);
  });

  it('lists Manager for an admin', async () => {
    mockRoles(['ADMIN']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    expect(within(drawer).getByRole('link', { name: /^Manager/ })).toHaveAttribute('href', '/manager');
    expect(within(drawer).getByRole('link', { name: 'Meu Perfil' })).toHaveAttribute('href', '/profile');
    expect(within(drawer).getByRole('button', { name: /^Sair/ })).toBeInTheDocument();
    expect(within(drawer).queryByRole('link', { name: 'Como usar' })).not.toBeInTheDocument();
  });

  it('lists Meus alimentos and Financeiro for a nutritionist, without trainer entries', async () => {
    mockRoles(['NUTRITIONIST']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    expect(within(drawer).getByRole('link', { name: 'Meus alimentos' })).toHaveAttribute('href', '/nutritionist/foods');
    expect(within(drawer).getByRole('link', { name: /^Financeiro/ })).toHaveAttribute('href', '/financeiro');
    expect(within(drawer).getByRole('link', { name: 'Meu Perfil' })).toHaveAttribute('href', '/profile');
    expect(within(drawer).queryByRole('link', { name: 'Como usar' })).not.toBeInTheDocument();
    expect(within(drawer).queryByRole('link', { name: /^Feedback(,|$)/ })).not.toBeInTheDocument();
    expect(within(drawer).queryByRole('link', { name: /^Manager/ })).not.toBeInTheDocument();
  });

  it('lists every destination once for a trainer who is also a nutritionist with iArnold', async () => {
    mockRoles(['TRAINER', 'NUTRITIONIST']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    expect(within(drawer).getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();
    expect(within(drawer).getByRole('link', { name: 'Como usar' })).toBeInTheDocument();
    expect(within(drawer).getAllByRole('link', { name: /^Financeiro/ })).toHaveLength(1);
    expect(within(drawer).getByRole('link', { name: 'Meus alimentos' })).toBeInTheDocument();
    expect(await within(drawer).findByRole('link', { name: /^Feedback(,|$)/ })).toBeInTheDocument();
  });

  it('logs out and goes to /login from Sair', async () => {
    mockRoles(['TRAINER']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    await user.click(within(drawer).getByRole('button', { name: /^Sair/ }));

    expect(mockLogout).toHaveBeenCalledOnce();
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });

  it('closes the sheet after choosing a destination', async () => {
    mockRoles(['TRAINER']);
    const user = userEvent.setup();
    const drawer = await openProfileSheet(user, renderLayout());

    await user.click(within(drawer).getByRole('link', { name: 'Como usar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes the sheet from Fechar without logging out', async () => {
    mockRoles(['TRAINER']);
    const user = userEvent.setup();
    const bottomNav = renderLayout();
    const drawer = await openProfileSheet(user, bottomNav);

    await user.click(within(drawer).getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(bottomNav).getByRole('button', { name: 'Perfil' })).toHaveAttribute('aria-expanded', 'false');
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('closes the sheet on Escape', async () => {
    mockRoles(['NUTRITIONIST']);
    const user = userEvent.setup();
    await openProfileSheet(user, renderLayout());

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Layout bottom nav items per role', () => {
  it('renders the six entries of a trainer who is also a nutritionist with iArnold, in order', () => {
    mockRoles(['TRAINER', 'NUTRITIONIST']);
    const bottomNav = renderLayout();

    const names = [...bottomNav.querySelectorAll('a, button')].map((el) => el.getAttribute('aria-label'));
    expect(names).toEqual(['Painel', 'Meus Alunos', 'Pacientes', 'iArnold', 'Biblioteca', 'Perfil']);
  });

  it('turns Perfil into the sheet trigger for a nutritionist too', () => {
    mockRoles(['NUTRITIONIST']);
    const bottomNav = renderLayout();

    expect(within(bottomNav).getByRole('button', { name: 'Perfil' })).toBeInTheDocument();
    expect(within(bottomNav).queryByRole('link', { name: 'Meu Perfil' })).not.toBeInTheDocument();
  });
});

describe('Layout Biblioteca popover outside tap', () => {
  it('closes on a pointerdown outside and stays open on a pointerdown inside', async () => {
    mockRoles(['TRAINER'], { ai: false });
    const user = userEvent.setup();
    const bottomNav = renderLayout();

    await user.click(within(bottomNav).getByRole('button', { name: 'Biblioteca' }));
    fireEvent.pointerDown(within(bottomNav).getByRole('menuitem', { name: 'Rotinas' }));
    expect(within(bottomNav).getByRole('menu')).toBeInTheDocument();

    fireEvent.pointerDown(screen.getByText('Content'));

    await waitFor(() => expect(within(bottomNav).queryByRole('menu')).not.toBeInTheDocument());
    expect(within(bottomNav).getByRole('button', { name: 'Biblioteca' })).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Layout mobile top bar logo', () => {
  it('renders the existing blue F with the inverse modifier so it shows on the blue gradient', () => {
    mockRoles(['TRAINER']);
    renderLayout();

    // deviation: the top bar has no landmark role, so it is located by its shell class like the existing Layout tests do.
    const topBar = document.querySelector('.top-app-bar');
    const logo = within(topBar).getByRole('img', { name: 'TeuFit' });
    expect(logo).toHaveClass('top-app-bar-logo', 'top-app-bar-logo--inverse');
    expect(logo).toHaveAttribute('src', '/img/teufit-f-blue.png');
  });
});
