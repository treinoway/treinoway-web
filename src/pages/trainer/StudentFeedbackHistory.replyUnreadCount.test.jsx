import userEvent from '@testing-library/user-event';
import { act, screen, waitFor } from '../../test/test-utils';
import {
  UNREAD_COUNT_URL, buildFeedback, buildReply, deferred, historyResponse, historyUrlOf, renderHistory, savedResponse, submitReply,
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
import { STUDENT_FEEDBACK_UNREAD_EVENT } from '../../constants/studentFeedback';
import useStudentFeedbackUnreadCount from '../../hooks/useStudentFeedbackUnreadCount';
import StudentFeedbackHistory from './StudentFeedbackHistory';

const REPLY = buildReply('Boa semana!');
const UNREAD = buildFeedback({ readAt: null });
const onAnnounce = vi.fn();

let unreadCount;

// Stand-in for the sidebar: the count its own hook answers
const SidebarCount = () => <output aria-label="Não lidos">{useStudentFeedbackUnreadCount(true)}</output>;

// Routes the requests of the page; saving a reply leaves 2 unread feedbacks and `answerCount` answers the unread count
const mockApi = (feedback, answerCount = () => Promise.resolve({ data: { count: unreadCount } })) => {
  unreadCount = 3;
  api.get.mockImplementation((url) => {
    if (url === historyUrlOf('student-1')) return Promise.resolve(historyResponse([feedback]));
    if (url === UNREAD_COUNT_URL) return answerCount();
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  api.put.mockImplementation(async () => {
    unreadCount = 2;
    return savedResponse('fb-1', REPLY);
  });
};

// How many times the unread count was requested
const countRequests = () => api.get.mock.calls.filter(([url]) => url === UNREAD_COUNT_URL).length;

// Waits for the saved reply to show and lets anything the save started settle
const waitForSavedReply = async () => {
  expect(await screen.findByText(REPLY.text, { selector: 'p' })).toBeInTheDocument();
  await act(async () => {});
};

describe('StudentFeedbackHistory: unread count after a reply', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.addEventListener(STUDENT_FEEDBACK_UNREAD_EVENT, onAnnounce);
  });

  afterEach(() => {
    window.removeEventListener(STUDENT_FEEDBACK_UNREAD_EVENT, onAnnounce);
  });

  it('refreshes the count of the sidebar when the replied feedback was unread', async () => {
    mockApi(UNREAD);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />, <SidebarCount />);
    await waitFor(() => expect(screen.getByRole('status', { name: 'Não lidos' })).toHaveTextContent('3'));

    await submitReply(user, '7 dias', 'Boa semana!');

    await waitFor(() => expect(screen.getByRole('status', { name: 'Não lidos' })).toHaveTextContent('2'));
  });

  it('asks for the count only after the reply was saved', async () => {
    mockApi(UNREAD);
    const save = deferred();
    api.put.mockReturnValue(save.promise);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);
    await submitReply(user, '7 dias', 'Boa semana!');
    expect(countRequests()).toBe(0);

    unreadCount = 2;
    await act(async () => save.resolve(savedResponse('fb-1', REPLY)));

    await waitFor(() => expect(onAnnounce).toHaveBeenCalledTimes(1));
    expect(onAnnounce.mock.calls[0][0].detail).toEqual({ count: 2 });
    expect(countRequests()).toBe(1);
  });

  it('announces once: editing the reply that marked the feedback as read triggers nothing more', async () => {
    mockApi(UNREAD);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);
    await submitReply(user, '7 dias', 'Boa semana!');
    await waitFor(() => expect(onAnnounce).toHaveBeenCalledTimes(1));

    await submitReply(user, '7 dias', 'Outro texto');
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    await waitForSavedReply();

    expect(countRequests()).toBe(1);
    expect(onAnnounce).toHaveBeenCalledTimes(1);
  });

  it('triggers nothing when the feedback was already read', async () => {
    mockApi(buildFeedback());
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);

    await submitReply(user, '7 dias', 'Boa semana!');
    await waitForSavedReply();

    expect(countRequests()).toBe(0);
    expect(onAnnounce).not.toHaveBeenCalled();
  });

  it('triggers nothing when the reply fails to save', async () => {
    mockApi(UNREAD);
    api.put.mockRejectedValue({ userMessage: 'Falha ao salvar.' });
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);

    await submitReply(user, '7 dias', 'Boa semana!');
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Falha ao salvar.', 'error'));
    await act(async () => {});

    expect(countRequests()).toBe(0);
    expect(onAnnounce).not.toHaveBeenCalled();
  });

  it.each([
    ['fails', () => Promise.reject({ userMessage: 'Falha na contagem.' })],
    ['never answers', () => new Promise(() => {})],
  ])('keeps the saved reply and shows only the success when the count request %s', async (_, answerCount) => {
    mockApi(UNREAD, answerCount);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);

    await submitReply(user, '7 dias', 'Boa semana!');
    await waitFor(() => expect(countRequests()).toBe(1));
    await waitForSavedReply();

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(showToast.mock.calls).toEqual([['Resposta enviada.', 'success']]);
    expect(onAnnounce).not.toHaveBeenCalled();
  });
});
