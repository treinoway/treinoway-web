import userEvent from '@testing-library/user-event';
import { act, fireEvent, screen, waitFor } from '../../test/test-utils';
import {
  buildFeedback, buildReply, deferred, historyResponse, historyUrlOf, renderHistory, savedResponse, submitReply,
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

const PHOTO_NAME = 'Lado esquerdo, 7 dias';
const OLD_REPLY = buildReply('Texto antigo.', { createdAt: '2026-12-20T15:00:00.000Z' });
const NEW_REPLY = buildReply('Texto novo.');

// Signed URL of the photo; `signature` changes each time the service signs it again
const photoUrl = (signature) => `https://files.test/left.jpg?sig=${signature}`;

// Feedback with one photo, the given signature of its URL and the given reply
const feedbackWithPhoto = (signature, trainerReply) => buildFeedback({
  photos: [{ pose: 'left', poseLabel: 'Lado esquerdo', url: photoUrl(signature), source: 'camera', takenAt: '2026-12-02T14:50:00.000Z' }],
  trainerReply,
});

// Routes the history: the first load carries `reply`, the second waits for the returned request and any later one carries the saved reply
const mockHistory = (reply) => {
  const reload = deferred();
  const loads = [Promise.resolve(historyResponse([feedbackWithPhoto(1, reply)])), reload.promise];
  let calls = 0;
  api.get.mockImplementation((url) => {
    if (url !== historyUrlOf('student-1')) return Promise.reject(new Error(`unexpected GET ${url}`));
    calls += 1;
    return loads[calls - 1] ?? Promise.resolve(historyResponse([feedbackWithPhoto(3, NEW_REPLY)]));
  });
  return { land: () => act(async () => reload.resolve(historyResponse([feedbackWithPhoto(2, reply)]))) };
};

// How many times the history was requested
const historyRequests = () => api.get.mock.calls.filter(([url]) => url === historyUrlOf('student-1')).length;

// Fails the photo, which starts the silent reload of the history
const startReload = async () => {
  fireEvent.error(screen.getByAltText(PHOTO_NAME));
  await waitFor(() => expect(historyRequests()).toBe(2));
};

// Saved reply on the screen
const savedReply = () => screen.findByText(NEW_REPLY.text, { selector: 'p' });

describe('StudentFeedbackHistory: reply saved during a silent reload', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.put.mockResolvedValue(savedResponse('fb-1', NEW_REPLY));
  });

  it.each([
    ['the first reply', null],
    ['the edited reply', OLD_REPLY],
  ])('keeps %s when the older response lands after the save', async (_, reply) => {
    const reload = mockHistory(reply);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);
    await startReload();
    await submitReply(user, '7 dias', 'Texto novo.');
    expect(await savedReply()).toBeInTheDocument();

    await reload.land();

    expect(screen.getByText(NEW_REPLY.text, { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByText(OLD_REPLY.text)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Responder/ })).not.toBeInTheDocument();
  });

  it('keeps the reply when the reload started while it was being saved', async () => {
    const reload = mockHistory(null);
    const save = deferred();
    api.put.mockReturnValue(save.promise);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);
    await submitReply(user, '7 dias', 'Texto novo.');
    await startReload();
    await act(async () => save.resolve(savedResponse('fb-1', NEW_REPLY)));
    expect(await savedReply()).toBeInTheDocument();

    await reload.land();

    expect(screen.getByText(NEW_REPLY.text, { selector: 'p' })).toBeInTheDocument();
  });

  it('still recovers the photo with a newly signed URL', async () => {
    const reload = mockHistory(null);
    const user = userEvent.setup();
    await renderHistory(<StudentFeedbackHistory />);
    await startReload();
    await submitReply(user, '7 dias', 'Texto novo.');
    expect(await savedReply()).toBeInTheDocument();

    await reload.land();

    await waitFor(() => expect(screen.getByAltText(PHOTO_NAME).getAttribute('src')).toMatch(/sig=[23]$/));
  });
});
