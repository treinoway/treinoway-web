import userEvent from '@testing-library/user-event';
import { act, screen, waitFor } from '../../test/test-utils';
import {
  buildFeedback, buildReply, deferred, historyResponse, historyUrlOf, renderHistory, replyField, replyUrlOf, savedResponse, submitReply, triggerOf,
} from '../../test/studentFeedbackReplyFixtures';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const showToast = vi.fn();
vi.mock('../../contexts/ToastContext', () => ({
  ToastProvider: ({ children }) => children,
  useToast: () => ({ showToast }),
}));

import api from '../../api/axios';
import StudentFeedbackHistory from './StudentFeedbackHistory';

const NO_OPEN_ANSWERS = 'O aluno não escreveu respostas neste feedback.';
const REPLY = buildReply('Boa semana!');
const DAY_7 = buildFeedback();
const DAY_15 = buildFeedback({
  id: 'fb-2',
  milestone: 'D15',
  milestoneLabel: 'D15',
  submittedAt: '2026-12-10T15:00:00.000Z',
  openAnswers: [{ questionId: 'q-8', question: 'Quer contar mais alguma coisa?', pillar: 'report', pillarLabel: 'Relato', text: 'Dormi mal.' }],
});
const OTHER_STUDENT = historyResponse([buildFeedback({ id: 'fb-9' })], { id: 'student-2', name: 'Bruno Lima' });

// Routes the history of student-1 to `feedbacks` and the one of student-2 to the given request
const mockApi = (feedbacks, otherStudent = Promise.resolve(OTHER_STUDENT)) => {
  api.get.mockImplementation((url) => {
    if (url === historyUrlOf('student-1')) return Promise.resolve(historyResponse(feedbacks));
    if (url === historyUrlOf('student-2')) return otherStudent;
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  api.put.mockResolvedValue(savedResponse('fb-1', REPLY));
};

// Title of the history of student-2
const findOtherStudentTitle = () => screen.findByRole('heading', { level: 1, name: 'Feedback de Bruno Lima' });

// Saves a reply of student-1 that stays in flight and follows the link to student-2; answers the request of the save
const leaveDuringSave = async (user) => {
  const save = deferred();
  api.put.mockReturnValue(save.promise);
  await renderHistory(<StudentFeedbackHistory />);
  await submitReply(user, '7 dias', 'Boa semana!');
  expect(api.put).toHaveBeenCalledWith(replyUrlOf('fb-1'), { text: 'Boa semana!' });
  await user.click(screen.getByRole('link', { name: 'Outro aluno' }));
  return save;
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('StudentFeedbackHistory: draft of a reply', () => {
  it('keeps the draft of each form when switching between them', async () => {
    mockApi([DAY_7, DAY_15]);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);

    await user.click(triggerOf('7 dias'));
    await user.type(replyField(), 'Rascunho do dia 7');
    await user.click(triggerOf('15 dias'));
    expect(replyField()).toHaveValue('');
    await user.type(replyField(), 'Rascunho do dia 15');

    await user.click(triggerOf('7 dias'));
    expect(replyField()).toHaveValue('Rascunho do dia 7');
    await user.click(triggerOf('15 dias'));
    expect(replyField()).toHaveValue('Rascunho do dia 15');
  });

  it('closes a first reply and drops its draft on "Cancelar", saving nothing', async () => {
    mockApi([DAY_7]);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);
    await user.click(triggerOf('7 dias'));
    await user.type(replyField(), 'Rascunho');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
    await user.click(triggerOf('7 dias'));
    expect(replyField()).toHaveValue('');
  });
});

describe('StudentFeedbackHistory: note of a feedback without open answers', () => {
  it('shows the note on a feedback with scores only', async () => {
    mockApi([DAY_7]);
    await renderHistory(<StudentFeedbackHistory />);

    expect(screen.getByText(NO_OPEN_ANSWERS)).toBeInTheDocument();
  });

  it('shows no note on a feedback with open answers', async () => {
    mockApi([DAY_15]);
    await renderHistory(<StudentFeedbackHistory />);

    expect(screen.getByText('Dormi mal.')).toBeInTheDocument();
    expect(screen.queryByText(NO_OPEN_ANSWERS)).not.toBeInTheDocument();
  });
});

describe('StudentFeedbackHistory: focus of the reply form', () => {
  beforeEach(() => {
    mockApi([DAY_7, DAY_15]);
  });

  it('moves to the textarea on open and back to the button on "Cancelar"', async () => {
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);

    await user.click(triggerOf('7 dias'));
    expect(replyField()).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(triggerOf('7 dias')).toHaveFocus();
  });

  it('goes to "Editar resposta" after the reply is saved', async () => {
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);

    await submitReply(user, '7 dias', 'Boa semana!');

    await waitFor(() => expect(screen.getByRole('button', { name: /^Editar resposta ao feedback 7 dias/ })).toHaveFocus());
  });

  it('stays in the textarea of the form that was opened instead', async () => {
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);

    await user.click(triggerOf('7 dias'));
    await user.click(triggerOf('15 dias'));

    expect(replyField()).toHaveAccessibleName(/15 dias/);
    expect(replyField()).toHaveFocus();
  });
});

describe('StudentFeedbackHistory: switching student while a reply is being saved', () => {
  it.each([
    ['is saved', (save) => save.resolve(savedResponse('fb-1', REPLY))],
    ['fails', (save) => save.reject({ userMessage: 'Falha ao salvar.' })],
  ])('leaves the open form of the other student as it is when the reply %s', async (_, settle) => {
    mockApi([DAY_7]);
    const user = userEvent.setup();
    const save = await leaveDuringSave(user);
    await findOtherStudentTitle();
    await user.click(triggerOf('7 dias'));
    await user.type(replyField(), 'Oi, Bruno');

    await act(async () => settle(save));

    expect(replyField()).toHaveValue('Oi, Bruno');
    expect(replyField()).toBeEnabled();
    expect(replyField()).toHaveFocus();
    expect(screen.queryByText(REPLY.text)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Feedback de Bruno Lima' })).toBeInTheDocument();
  });

  it('still loads the other student when the reply is saved during that load', async () => {
    const load = deferred();
    mockApi([DAY_7], load.promise);
    const user = userEvent.setup();
    const save = await leaveDuringSave(user);
    await act(async () => save.resolve(savedResponse('fb-1', REPLY)));

    await act(async () => load.resolve(OTHER_STUDENT));

    expect(await findOtherStudentTitle()).toBeInTheDocument();
    expect(triggerOf('7 dias')).toHaveTextContent('Responder');
    expect(screen.queryByText(REPLY.text)).not.toBeInTheDocument();
  });
});
