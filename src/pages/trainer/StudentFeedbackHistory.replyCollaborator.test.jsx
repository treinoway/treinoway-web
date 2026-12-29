import userEvent from '@testing-library/user-event';
import { renderWithRoute, screen } from '../../test/test-utils';
import { actingAs, makeCollaboration, makePermissions } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));

import api from '../../api/axios';
import StudentFeedbackHistory from './StudentFeedbackHistory';

const HISTORY_URL = '/trainer/students/student-1/feedbacks';
const REPLY_TEXT = 'Vamos ajustar o seu treino.';

// Answered feedback of the given milestone day with the given reply
const buildFeedback = (day, trainerReply) => ({
  id: `fb-${day}`,
  milestone: `D${day}`,
  milestoneLabel: `D${day}`,
  status: 'answered',
  statusLabel: 'Respondido',
  sentAt: '2026-12-01T12:00:00.000Z',
  expiresAt: '2026-12-04T12:00:00.000Z',
  submittedAt: '2026-12-02T15:00:00.000Z',
  readAt: '2026-12-02T18:00:00.000Z',
  overallIndex: 55,
  band: 'stable',
  bandLabel: 'Estável',
  pillars: [],
  openAnswers: [],
  trainerReply,
});

// Acts inside a collaboration whose feedbacks access is `level`; every other area is fully granted or closed so only `feedbacks` can decide
const actWithFeedbacks = (level, otherAreas) => {
  const permissions = makePermissions({ students: otherAreas, library: otherAreas, anamneses: otherAreas, feedbacks: level });
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions })));
};

// Renders the history with one replied and one unreplied feedback and waits for the reply to show
const renderPage = async () => {
  renderWithRoute(<StudentFeedbackHistory />, { route: HISTORY_URL, path: '/trainer/students/:id/feedbacks' });
  await screen.findByRole('heading', { level: 1, name: 'Feedback de Ana Souza' });
  expect(screen.getByText(REPLY_TEXT)).toBeInTheDocument();
};

describe('StudentFeedbackHistory: reply while acting as a collaborator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const replied = buildFeedback(7, { text: REPLY_TEXT, createdAt: '2026-12-22T15:00:00.000Z', updatedAt: null, seenAt: null });
    const data = { student: { id: 'student-1', name: 'Ana Souza', avatarUrl: null }, hasPending: false, feedbacks: [replied, buildFeedback(15, null)] };
    api.get.mockImplementation((url) => (url === HISTORY_URL ? Promise.resolve({ data }) : Promise.reject(new Error(`unexpected GET ${url}`))));
  });

  it('shows the replies without a way to write or edit one with feedbacks: view', async () => {
    actWithFeedbacks('view', 'edit');
    await renderPage();

    expect(screen.queryByRole('button', { name: /^Responder/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Editar resposta/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('lets the collaborator write and edit replies with feedbacks: edit', async () => {
    actWithFeedbacks('edit', 'none');
    const user = userEvent.setup();
    await renderPage();

    expect(screen.getByRole('button', { name: /^Editar resposta/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Responder/ }));
    expect(screen.getByRole('textbox', { name: /^Resposta ao feedback 15 dias/ })).toBeInTheDocument();
  });
});
