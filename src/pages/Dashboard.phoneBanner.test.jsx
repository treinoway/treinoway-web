import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Dashboard from './Dashboard';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { cascadedStyle, viewportOf } from '../test/responsive/cascade';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../utils/getGreeting', () => ({ default: vi.fn(() => 'Bom dia') }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const ME_URL = '/me?include=trainerOnboarding,address';
const PHONE = '+5511999998888';
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-28T12:00:00.000Z').getTime();

const zeroDashboardData = {
  plans: { expiredCount: 0, renewingSoonCount: 0 },
  routines: { expiredCount: 0, expiringSoonCount: 0 },
  finance: { monthReceived: 0, totalReceived: 0, overdueCount: 0, overdueAmount: 0 },
  engagement: { inactiveStudentsCount: 0, adherenceMonthPct: 0, adherenceDeltaPp: null, weekPrCount: 0 },
  generatedAt: '2026-12-28T12:00:00.000Z',
};

const completedOnboarding = {
  profileCompletedAt: '2026-06-01T10:00:00.000Z',
  firstStudentLinkedAt: '2026-06-02T10:00:00.000Z',
  firstProtocolCreatedAt: '2026-06-03T10:00:00.000Z',
  firstAnamnesisSentAt: '2026-06-04T10:00:00.000Z',
  profileCompleted: true,
  firstStudentLinked: true,
  firstProtocolCreated: true,
  firstAnamnesisSent: true,
};

const profilePendingOnboarding = {
  ...completedOnboarding,
  profileCompletedAt: null,
  profileCompleted: false,
};

// The logged user (auth context and /me) with the given roles, phone and onboarding.
const buildUser = ({ roles, phone, trainerOnboarding }) => ({
  id: 7,
  email: 'joao@example.com',
  firstName: 'João',
  lastName: 'Lima',
  avatarUrl: 'https://cdn.example.com/joao.png',
  status: 'active',
  roles,
  phone,
  trainerOnboarding,
});

// Mocks useAuth and every GET the dashboard makes for the given user.
const setupUser = ({ roles = ['TRAINER'], phone = null, trainerOnboarding = completedOnboarding } = {}) => {
  const user = buildUser({ roles, phone, trainerOnboarding: roles.includes('TRAINER') ? trainerOnboarding : null });
  vi.mocked(useAuth).mockReturnValue({
    user,
    hasRole: (role) => roles.includes(role),
    refreshUser: vi.fn().mockResolvedValue(user),
    updateTokens: vi.fn(),
  });
  api.get.mockImplementation((url) => {
    if (url === ME_URL || url.startsWith('/me')) return Promise.resolve({ data: user });
    if (url === '/trainer/dashboard') return Promise.resolve({ data: zeroDashboardData });
    if (url === '/banners') return Promise.resolve({ data: { items: [] } });
    return Promise.resolve({ data: [] });
  });
};

// Exposes the current URL to assertions.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// Renders the dashboard next to a location probe.
const renderDashboard = () => renderWithRouter(
  <>
    <Dashboard />
    <LocationProbe />
  </>,
  { route: '/' },
);

// The DS banner asking for the phone, or undefined when it is not on screen.
const queryPhoneBanner = () => Array.from(document.querySelectorAll('.ds-banner'))
  .find((element) => /telefone/i.test(element.textContent));

// Waits for the phone banner to appear and returns it.
const findPhoneBanner = async () => {
  await waitFor(() => expect(queryPhoneBanner()).toBeDefined());
  return queryPhoneBanner();
};

// The banner's call-to-action that leads to the profile.
const getBannerAction = (banner) => within(banner).getByText(/telefone|perfil/i, { selector: 'button, a' });

// Vertical gaps the stylesheet leaves after the banner: its own or a wrapper's bottom margin, or the gap of a stack around it.
const gapsAfter = (banner, viewport) => {
  const gaps = [];
  for (let node = banner; node && node !== document.body; node = node.parentElement) {
    gaps.push(cascadedStyle(node, viewport)['margin-bottom']);
    if (node.nextElementSibling) {
      const parentStyle = cascadedStyle(node.parentElement, viewport);
      gaps.push(parentStyle['row-gap'] ?? parentStyle.gap);
      break;
    }
  }
  return gaps;
};

// Reads a value as an epoch timestamp (number, numeric string or ISO date), or null.
const toTimestamp = (value) => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return null;
  if (/^\d+$/.test(value)) return Number(value);
  const parsedDate = Date.parse(value);
  return Number.isNaN(parsedDate) ? null : parsedDate;
};

// Every epoch timestamp a stored value carries: the value itself, or the fields of a stored JSON object.
const readTimestamps = (raw) => {
  const direct = toTimestamp(raw);
  if (direct !== null) return [direct];
  try {
    const parsed = JSON.parse(raw);
    const values = parsed !== null && typeof parsed === 'object' ? Object.values(parsed) : [parsed];
    return values.map(toTimestamp).filter((timestamp) => timestamp !== null);
  } catch {
    return [];
  }
};

// Every localStorage entry as a key → value map.
const snapshotLocalStorage = () => Object.fromEntries(
  Array.from({ length: localStorage.length }, (_, index) => {
    const key = localStorage.key(index);
    return [key, localStorage.getItem(key)];
  }),
);

// Waits until the dashboard has loaded the onboarding status and the banners feed.
const waitForDashboardData = async () => {
  await waitFor(() => expect(api.get.mock.calls.some(([url]) => url === '/banners')).toBe(true));
};

describe('Dashboard — banner asking a trainer for the phone (criterion 11)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the DS Banner to a trainer with a completed profile and no phone', async () => {
    setupUser();
    renderDashboard();

    const banner = await findPhoneBanner();
    expect(banner).toHaveClass('ds-banner');
    expect(getBannerAction(banner)).toHaveClass('btn--secondary');
    expect(within(banner).getByRole('button', { name: 'Fechar aviso' })).toBeInTheDocument();
  });

  it.each([375, 1280])('leaves --spacing-xl between the banner and the next block at %ipx', async (width) => {
    setupUser();
    renderDashboard();

    expect(gapsAfter(await findPhoneBanner(), viewportOf(width))).toContain('var(--spacing-xl)');
  });

  it('drops the action to its own line below the text on a phone and keeps it inline from 768px', async () => {
    setupUser();
    renderDashboard();

    const actions = getBannerAction(await findPhoneBanner()).closest('.ds-banner__actions');
    expect(actions).toBeInTheDocument();
    expect(cascadedStyle(actions, viewportOf(375))).toMatchObject({ order: '1', 'flex-basis': '100%' });
    expect(cascadedStyle(actions, viewportOf(768))).toMatchObject({ order: '0', 'flex-basis': 'auto' });
  });

  it('takes the trainer to the profile from the banner action', async () => {
    const user = userEvent.setup();
    setupUser();
    renderDashboard();

    const banner = await findPhoneBanner();
    await user.click(getBannerAction(banner));

    await waitFor(() => expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent(/^\/profile$/));
  });

  it('hides the banner when dismissed and stores the dismissal time in localStorage', async () => {
    const user = userEvent.setup();
    setupUser();
    renderDashboard();

    const banner = await findPhoneBanner();
    const before = snapshotLocalStorage();
    await user.click(within(banner).getByRole('button', { name: 'Fechar aviso' }));

    await waitFor(() => expect(queryPhoneBanner()).toBeUndefined());
    const after = snapshotLocalStorage();
    const storedTimestamps = Object.keys(after)
      .filter((key) => after[key] !== before[key])
      .flatMap((key) => readTimestamps(after[key]));
    expect(storedTimestamps).toContain(NOW);
  });

  it('keeps the banner hidden on later visits within 7 days of the dismissal', async () => {
    const user = userEvent.setup();
    setupUser();
    const first = renderDashboard();
    await user.click(within(await findPhoneBanner()).getByRole('button', { name: 'Fechar aviso' }));
    await waitFor(() => expect(queryPhoneBanner()).toBeUndefined());
    first.unmount();

    vi.setSystemTime(NOW + 6 * DAY_MS);
    api.get.mockClear();
    renderDashboard();
    await waitForDashboardData();
    expect(await screen.findByText('Tudo pronto!')).toBeInTheDocument();

    expect(queryPhoneBanner()).toBeUndefined();
  });

  it('shows the banner again once 7 days have passed since the dismissal', async () => {
    const user = userEvent.setup();
    setupUser();
    const first = renderDashboard();
    await user.click(within(await findPhoneBanner()).getByRole('button', { name: 'Fechar aviso' }));
    await waitFor(() => expect(queryPhoneBanner()).toBeUndefined());
    first.unmount();

    vi.setSystemTime(NOW + 8 * DAY_MS);
    renderDashboard();

    expect(await findPhoneBanner()).toHaveClass('ds-banner');
  });

  it('does not show the banner to a trainer who has a phone', async () => {
    setupUser({ phone: PHONE });
    renderDashboard();

    await waitForDashboardData();
    expect(await screen.findByText('Tudo pronto!')).toBeInTheDocument();
    expect(queryPhoneBanner()).toBeUndefined();
  });

  it('leaves the request to the checklist while the trainer profile is not completed yet', async () => {
    setupUser({ trainerOnboarding: profilePendingOnboarding });
    renderDashboard();

    await waitForDashboardData();
    expect(await screen.findByText('Complete seu perfil')).toBeInTheDocument();
    expect(queryPhoneBanner()).toBeUndefined();
  });

  it.each([
    ['student', ['STUDENT']],
    ['nutritionist', ['NUTRITIONIST']],
  ])('never shows the banner to a %s without phone', async (_label, roles) => {
    setupUser({ roles });
    renderDashboard();

    await waitForDashboardData();
    expect(screen.getByRole('heading', { level: 1, name: 'Bom dia, João' })).toBeInTheDocument();
    expect(queryPhoneBanner()).toBeUndefined();
  });
});
