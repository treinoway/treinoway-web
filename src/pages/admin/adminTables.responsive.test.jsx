import { renderWithRouter, screen, within } from '../../test/test-utils';
import TrainersList from './TrainersList';
import InvitesList from './InvitesList';
import AiUsage from './AiUsage';
import FeedbackList from './FeedbackList';
import { useToast } from '../../contexts/ToastContext';
import { listTrainers, listTrainerInvites, getAiUsage, listFeedbacks } from '../../api/admin';
import { formatDateForDisplay } from '../../utils/dateFormat';
import { breaksLongWords, computedValue, lengthPx, viewportOf } from '../../test/responsive/cascade';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/admin', () => ({
  listTrainers: vi.fn(),
  changeTrainerPlan: vi.fn(),
  createTrainerInvite: vi.fn(),
  listTrainerInvites: vi.fn(),
  revokeTrainerInvite: vi.fn(),
  getAiUsage: vi.fn(),
  listFeedbacks: vi.fn(),
  updateFeedbackStatus: vi.fn(),
}));

// deviation: AC13/AC16 name the responsive markup (.admin-table-wrap, table-col-mobile-only), so these tests query those classes.

const MOBILE = viewportOf(375);
const LONG_EMAIL = 'maria.fernanda.albuquerque.silva@academiaexemplo.com.br';
const READABLE_MESSAGE_MIN_PX = 120;
const mockShowToast = vi.fn();

// Paginated admin response with the given items.
const page = (items) => ({ items, total: items.length, page: 1, pageSize: 20 });

// Trainer row of GET /admin/trainers with a long email.
const trainerRow = {
  userId: 'u1',
  trainerId: 't1',
  accountType: 'trainer',
  firstName: 'Maria',
  lastName: 'Fernanda',
  email: LONG_EMAIL,
  tier: 'PRO',
  subscriptionStatus: 'ACTIVE',
  hasAsaasSubscription: false,
  activeStudents: 3,
  studentCap: 10,
  inviteStatus: 'accepted',
};

const pendingInvite = {
  id: 'inv-1',
  email: LONG_EMAIL,
  status: 'pending',
  statusLabel: 'Pendente',
  createdAt: '2026-04-01T12:00:00.000Z',
  expiresAt: '2026-05-20T12:00:00.000Z',
  acceptedAt: null,
  code: 'TF-1',
};

const acceptedInvite = {
  id: 'inv-2',
  email: 'bruno@example.com',
  status: 'accepted',
  statusLabel: 'Aceito',
  createdAt: '2026-04-02T12:00:00.000Z',
  expiresAt: '2026-05-21T12:00:00.000Z',
  acceptedAt: '2026-04-09T12:00:00.000Z',
};

const usage = {
  totals: { inputTokens: 10, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 40, totalTokens: 100, turns: 5 },
  trainers: [
    { trainerId: 't1', firstName: 'Maria', lastName: 'Fernanda', email: LONG_EMAIL, tier: 'PRO', totalTokens: 100, inputTokens: 10, outputTokens: 20, turns: 5 },
  ],
};

const feedback = {
  id: 'f1',
  category: 'BUG',
  categoryLabel: 'Problema',
  message: 'O botão de salvar não responde na tela de rotinas.',
  pagePath: '/trainer/routines/abc-123/edit',
  status: 'NEW',
  createdAt: '2026-11-03T14:30:00.000Z',
  trainer: { id: 't1', name: 'Maria Fernanda', email: LONG_EMAIL, tier: 'BETA' },
};

// Text of every table-col-mobile-only element inside `cell`, joined with spaces.
const mobileOnlyText = (cell) =>
  Array.from(cell.querySelectorAll('.table-col-mobile-only'))
    .map((element) => element.textContent)
    .join(' ');

// First (main) cell of the table row that contains `text`.
const mainCellOfRow = (text) => within(screen.getByText(text).closest('tr')).getAllByRole('cell')[0];

// Asserts the admin table sits in an .admin-table-wrap that scrolls horizontally on phones.
const expectScrollableWrap = (table) => {
  const wrap = table.closest('.admin-table-wrap');
  expect(wrap).not.toBeNull();
  expect(['auto', 'scroll']).toContain(computedValue(wrap, 'overflow-x', MOBILE));
};

// Largest of min-width and width (px) set on the element at 375px; 0 when neither is set.
const minimumWidthPx = (element) =>
  Math.max(
    ...['min-width', 'width'].map((prop) => {
      const value = computedValue(element, prop, MOBILE);
      return value === undefined ? 0 : lengthPx(value) || 0;
    })
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
  vi.mocked(listTrainers).mockResolvedValue(page([trainerRow]));
  vi.mocked(listTrainerInvites).mockResolvedValue(page([pendingInvite, acceptedInvite]));
  vi.mocked(getAiUsage).mockResolvedValue(usage);
  vi.mocked(listFeedbacks).mockResolvedValue(page([feedback]));
});

describe('admin tables at 375px — TrainersList', () => {
  it('renders the table inside admin-table-wrap', async () => {
    renderWithRouter(<TrainersList />);
    await screen.findByText(LONG_EMAIL);

    expect(screen.getByRole('table').closest('.admin-table-wrap')).not.toBeNull();
  });

  it('scrolls the admin-table-wrap horizontally instead of clipping the table', async () => {
    renderWithRouter(<TrainersList />);
    await screen.findByText(LONG_EMAIL);

    expectScrollableWrap(screen.getByRole('table'));
  });

  it('breaks the long email sub-line instead of pushing the row menu off-screen', async () => {
    renderWithRouter(<TrainersList />);
    const email = await screen.findByText(LONG_EMAIL);

    expect(breaksLongWords(email, MOBILE, email.closest('table'))).toBe(true);
    expect(screen.getByRole('button', { name: /Maria Fernanda/ })).toBeInTheDocument();
  });
});

describe('admin tables at 375px — InvitesList', () => {
  it('renders the table inside a horizontally scrolling admin-table-wrap', async () => {
    renderWithRouter(<InvitesList />);
    await screen.findByText(LONG_EMAIL);

    expect(screen.getByRole('table').closest('.admin-table-wrap')).not.toBeNull();
    expectScrollableWrap(screen.getByRole('table'));
  });

  it('breaks the long invite email in the main cell', async () => {
    renderWithRouter(<InvitesList />);
    const email = await screen.findByText(LONG_EMAIL);

    expect(breaksLongWords(email, MOBILE, email.closest('table'))).toBe(true);
  });

  it('repeats the expiry date of a pending invite under the email on mobile', async () => {
    renderWithRouter(<InvitesList />);
    await screen.findByText(LONG_EMAIL);

    expect(mobileOnlyText(mainCellOfRow(LONG_EMAIL))).toContain(formatDateForDisplay(pendingInvite.expiresAt));
  });

  it('repeats the acceptance date of an accepted invite under the email on mobile', async () => {
    renderWithRouter(<InvitesList />);
    await screen.findByText('bruno@example.com');

    expect(mobileOnlyText(mainCellOfRow('bruno@example.com'))).toContain(formatDateForDisplay(acceptedInvite.acceptedAt));
  });
});

describe('admin tables at 375px — AiUsage', () => {
  it('renders the usage table inside a horizontally scrolling admin-table-wrap', async () => {
    renderWithRouter(<AiUsage />);
    await screen.findByText(LONG_EMAIL);

    expect(screen.getByRole('table').closest('.admin-table-wrap')).not.toBeNull();
    expectScrollableWrap(screen.getByRole('table'));
  });

  it('breaks the long trainer email sub-line', async () => {
    renderWithRouter(<AiUsage />);
    const email = await screen.findByText(LONG_EMAIL);

    expect(breaksLongWords(email, MOBILE, email.closest('table'))).toBe(true);
  });
});

describe('admin tables at 375px — FeedbackList', () => {
  it('renders the feedback table inside a horizontally scrolling admin-table-wrap', async () => {
    renderWithRouter(<FeedbackList />);
    await screen.findByText(LONG_EMAIL);

    expect(screen.getByRole('table').closest('.admin-table-wrap')).not.toBeNull();
    expectScrollableWrap(screen.getByRole('table'));
  });

  it('breaks the long trainer email sub-line', async () => {
    renderWithRouter(<FeedbackList />);
    const email = await screen.findByText(LONG_EMAIL);

    expect(breaksLongWords(email, MOBILE, email.closest('table'))).toBe(true);
  });

  it('keeps the message column at a readable minimum width instead of a one-letter strip', async () => {
    renderWithRouter(<FeedbackList />);
    const message = await screen.findByText(feedback.message);
    const cell = message.closest('td');

    expect(minimumWidthPx(cell)).toBeGreaterThanOrEqual(READABLE_MESSAGE_MIN_PX);
  });

  it('repeats the page path under the trainer on mobile', async () => {
    renderWithRouter(<FeedbackList />);
    await screen.findByText(LONG_EMAIL);

    expect(mobileOnlyText(mainCellOfRow('Maria Fernanda'))).toContain(feedback.pagePath);
  });
});
