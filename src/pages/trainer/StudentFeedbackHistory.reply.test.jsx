import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';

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

const HISTORY_URL = '/trainer/students/student-1/feedbacks';
const NOTE = /recebe um e-mail.*app/i;
const SAVE_FAILED = 'Não foi possível salvar a resposta.';
const SAVED_REPLY = { text: 'Texto devolvido pelo serviço.', createdAt: '2026-12-24T15:00:00.000Z', updatedAt: null, seenAt: null };
const OLD_REPLY = { text: 'Vamos ajustar o seu treino.', createdAt: '2026-12-22T15:00:00.000Z', updatedAt: null, seenAt: null };
const EDITED_REPLY = { ...OLD_REPLY, text: 'Treino ajustado, confira.', updatedAt: '2026-12-26T15:00:00.000Z' };

// Answered feedback with scores only and no reply yet; overrides replace any field
const buildFeedback = (overrides = {}) => ({
  id: 'fb-1',
  milestone: 'D7',
  milestoneLabel: 'D7',
  status: 'answered',
  statusLabel: 'Respondido',
  sentAt: '2026-12-01T12:00:00.000Z',
  expiresAt: '2026-12-04T12:00:00.000Z',
  submittedAt: '2026-12-02T15:00:00.000Z',
  readAt: '2026-12-02T18:00:00.000Z',
  overallIndex: 55,
  band: 'stable',
  bandLabel: 'Estável',
  pillars: [{ pillar: 'sleep', pillarLabel: 'Sono', score: 50 }],
  openAnswers: [],
  trainerReply: null,
  ...overrides,
});

// Open answer with the fields of the trainer API
const openAnswer = (text) => ({ questionId: 'q-8', question: 'Quer contar mais alguma coisa?', pillar: 'report', pillarLabel: 'Relato', text });

// Feedback the student did not answer, in the given status
const buildUnanswered = (overrides) =>
  buildFeedback({ submittedAt: null, readAt: null, overallIndex: null, band: null, bandLabel: null, pillars: [], ...overrides });

const DAY_7 = buildFeedback();
const DAY_15 = buildFeedback({
  id: 'fb-2',
  milestone: 'D15',
  milestoneLabel: 'D15',
  sentAt: '2026-12-09T12:00:00.000Z',
  submittedAt: '2026-12-10T15:00:00.000Z',
  openAnswers: [openAnswer('Dormi mal por causa do trabalho.')],
});
const DAY_21_EXPIRED = buildUnanswered({ id: 'fb-3', milestone: 'D21', milestoneLabel: 'D21', status: 'expired', statusLabel: 'Expirado', sentAt: '2026-12-15T12:00:00.000Z' });
const ADHOC_PENDING = buildUnanswered({ id: 'fb-4', milestone: 'ADHOC', milestoneLabel: 'Avulso', status: 'pending', statusLabel: 'Pendente', sentAt: '2026-12-23T12:00:00.000Z' });

let history = [];

// Routes the requests of the page; a saved reply is `saved` whatever was typed, and later loads of the history carry it
const mockApi = (feedbacks, saved = SAVED_REPLY) => {
  history = [...feedbacks];
  api.get.mockImplementation((url) => {
    if (url !== HISTORY_URL) return Promise.reject(new Error(`unexpected GET ${url}`));
    const hasPending = history.some((feedback) => feedback.status === 'pending');
    return Promise.resolve({ data: { student: { id: 'student-1', name: 'Ana Souza', avatarUrl: null }, hasPending, feedbacks: history } });
  });
  api.put.mockImplementation((url) => {
    const id = url.split('/').at(-2);
    history = history.map((feedback) => (feedback.id === id ? { ...feedback, trainerReply: saved } : feedback));
    return Promise.resolve({ data: { id, readAt: '2026-12-02T18:00:00.000Z', trainerReply: saved } });
  });
};

// Renders the history of student-1 and waits for it to load
const renderPage = async () => {
  const view = render(
    <MemoryRouter initialEntries={[HISTORY_URL]}>
      <Routes>
        <Route path="/trainer/students/:id/feedbacks" element={<StudentFeedbackHistory />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Feedback de Ana Souza' });
  return view;
};

// Section with one group per answered feedback
const answersSection = () => screen.getByRole('region', { name: 'Respostas abertas' });

// "Responder" buttons in the order shown
const replyButtons = () => screen.getAllByRole('button', { name: /^Responder/ });

// "Editar resposta" button of the only replied feedback
const editButton = () => screen.getByRole('button', { name: /^Editar resposta/ });

// Textarea of the open reply form
const replyField = () => screen.getByRole('textbox', { name: /^Resposta ao feedback/ });

// Whether `first` comes before `second` in the document
const comesBefore = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

// Opens the first-reply form of the only feedback and types the text
const typeFirstReply = async (user, text) => {
  await user.click(replyButtons()[0]);
  await user.type(replyField(), text);
};

// Replaces the text of the open form
const retype = async (user, text) => {
  await user.clear(replyField());
  await user.type(replyField(), text);
};

describe('StudentFeedbackHistory: groups of the answered feedbacks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows every answered feedback, also with scores only, most recent first, and none that was not answered', async () => {
    mockApi([DAY_7, DAY_15, DAY_21_EXPIRED, ADHOC_PENDING]);
    await renderPage();

    const section = within(answersSection());
    expect(comesBefore(section.getByText('15 dias'), section.getByText('7 dias'))).toBe(true);
    expect(section.queryByText('21 dias')).not.toBeInTheDocument();
    expect(section.queryByText('Envio manual')).not.toBeInTheDocument();
    expect(replyButtons()).toHaveLength(2);
  });

  it('puts the reply block of a feedback after its open answers', async () => {
    mockApi([DAY_7, DAY_15]);
    await renderPage();

    const answer = screen.getByText('Dormi mal por causa do trabalho.');
    const [latest] = replyButtons();
    expect(comesBefore(answer, latest)).toBe(true);
    expect(comesBefore(latest, within(answersSection()).getByText('7 dias'))).toBe(true);
  });

  it('offers the reply on a history whose only feedback has scores only', async () => {
    mockApi([DAY_7]);
    await renderPage();

    expect(within(answersSection()).getByText('02/12/2026')).toBeInTheDocument();
    expect(replyButtons()).toHaveLength(1);
  });
});

describe('StudentFeedbackHistory: first reply', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi([DAY_7]);
  });

  it('keeps the form closed behind a secondary "Responder" button, with no primary button on the page', async () => {
    const { container } = await renderPage();

    expect(replyButtons()[0]).toHaveClass('btn', 'btn--secondary');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(container.querySelector('.btn--primary')).not.toBeInTheDocument();
  });

  it('treats a feedback without the trainerReply field as one without a reply', async () => {
    const withoutField = buildFeedback();
    delete withoutField.trainerReply;
    mockApi([withoutField]);
    await renderPage();

    expect(replyButtons()).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Editar resposta/ })).not.toBeInTheDocument();
    expect(answersSection()).not.toHaveTextContent(/Respondido em|Editado em/);
  });

  it('opens an empty textarea that names the feedback, limited to 2000 characters, with the only primary button of the page', async () => {
    const user = userEvent.setup();
    const { container } = await renderPage();

    await user.click(replyButtons()[0]);

    const field = screen.getByRole('textbox', { name: /^Resposta ao feedback 7 dias de 02\/12/ });
    expect(field).toHaveClass('input');
    expect(field.tagName).toBe('TEXTAREA');
    expect(field).toHaveValue('');
    expect(field).toHaveAttribute('maxlength', '2000');
    expect(screen.getByRole('button', { name: 'Enviar resposta' })).toHaveClass('btn', 'btn--primary');
    expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
  });

  it('says that the student gets an e-mail and sees the reply in the app', async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();

    await user.click(replyButtons()[0]);

    expect(comesBefore(replyField(), screen.getByText(NOTE))).toBe(true);
  });

  it('keeps "Enviar resposta" disabled while the text is blank', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(replyButtons()[0]);
    const submit = screen.getByRole('button', { name: 'Enviar resposta' });
    expect(submit).toBeDisabled();

    await user.type(replyField(), '   ');
    expect(submit).toBeDisabled();

    await user.type(replyField(), 'Oi');
    expect(submit).toBeEnabled();
  });

  it('has a single form open: opening another feedback closes the first one', async () => {
    mockApi([DAY_7, DAY_15]);
    const user = userEvent.setup();
    const { container } = await renderPage();

    await user.click(replyButtons()[0]);
    expect(replyField()).toHaveAccessibleName(/15 dias de 10\/12/);
    await user.click(replyButtons().at(-1));

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(replyField()).toHaveAccessibleName(/7 dias de 02\/12/);
    expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
  });

  it('sends the trimmed text, shows the reply the service returned, tells the trainer and closes the form', async () => {
    const user = userEvent.setup();
    await renderPage();

    await typeFirstReply(user, '  Boa semana!  ');
    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }));

    expect(await screen.findByText(SAVED_REPLY.text)).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.put).toHaveBeenCalledWith('/trainer/student-feedbacks/fb-1/reply', { text: 'Boa semana!' });
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/resposta/i), 'success');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Responder/ })).not.toBeInTheDocument();
    expect(answersSection()).toHaveTextContent(/Respondido em 24\/12/);
    expect(editButton()).toBeInTheDocument();
  });

  it('saves on the feedback whose form is open and leaves the others without a reply', async () => {
    mockApi([DAY_7, DAY_15]);
    const user = userEvent.setup();
    await renderPage();

    await user.click(replyButtons()[1]);
    await user.type(replyField(), 'Boa!');
    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }));

    const reply = await screen.findByText(SAVED_REPLY.text);
    expect(api.put).toHaveBeenCalledWith('/trainer/student-feedbacks/fb-1/reply', { text: 'Boa!' });
    expect(comesBefore(within(answersSection()).getByText('7 dias'), reply)).toBe(true);
    expect(replyButtons()).toHaveLength(1);
  });

  it('shows "Carregando..." disabled and locks the text while saving', async () => {
    api.put.mockImplementation(() => new Promise(() => {}));
    const user = userEvent.setup();
    await renderPage();

    await typeFirstReply(user, 'Boa semana!');
    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }));

    const saving = await screen.findByRole('button', { name: 'Carregando...' });
    expect(saving).toBeDisabled();
    expect(saving).toHaveClass('btn--primary');
    expect(replyField()).toBeDisabled();
    expect(replyField()).toHaveValue('Boa semana!');
    expect(showToast).not.toHaveBeenCalled();
  });

  it('shows the API message and keeps the form open with the typed text when the save fails, ready to try again', async () => {
    api.put.mockRejectedValueOnce({ userMessage: SAVE_FAILED });
    const user = userEvent.setup();
    await renderPage();

    await typeFirstReply(user, 'Boa semana!');
    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith(SAVE_FAILED, 'error'));
    expect(showToast).not.toHaveBeenCalledWith(expect.anything(), 'success');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Enviar resposta' })).toBeEnabled());
    expect(replyField()).toHaveValue('Boa semana!');

    await user.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    expect(await screen.findByText(SAVED_REPLY.text)).toBeInTheDocument();
  });
});

describe('StudentFeedbackHistory: existing reply', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi([buildFeedback({ trainerReply: OLD_REPLY })], EDITED_REPLY);
  });

  it('shows the text, when it was written and a secondary "Editar resposta", without an edit date', async () => {
    await renderPage();

    expect(within(answersSection()).getByText(OLD_REPLY.text)).toBeInTheDocument();
    expect(answersSection()).toHaveTextContent(/Respondido em 22\/12/);
    expect(answersSection()).not.toHaveTextContent(/Editado em/);
    expect(editButton()).toHaveClass('btn', 'btn--secondary');
    expect(screen.queryByRole('button', { name: /^Responder/ })).not.toBeInTheDocument();
  });

  it('shows when the reply was edited', async () => {
    mockApi([buildFeedback({ trainerReply: EDITED_REPLY })]);
    await renderPage();

    expect(answersSection()).toHaveTextContent(/Respondido em 22\/12/);
    expect(answersSection()).toHaveTextContent(/Editado em 26\/12/);
  });

  it('opens the form prefilled, with "Salvar" primary, "Cancelar" secondary and no e-mail note', async () => {
    const user = userEvent.setup();
    const { container } = await renderPage();

    await user.click(editButton());

    expect(replyField()).toHaveValue(OLD_REPLY.text);
    expect(replyField()).toHaveClass('input');
    expect(replyField()).toHaveAttribute('maxlength', '2000');
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveClass('btn', 'btn--primary');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveClass('btn', 'btn--secondary');
    expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  it('disables "Salvar" while the text is blank', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(editButton());

    await retype(user, '  ');

    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('restores the old text and saves nothing on "Cancelar"', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(editButton());
    await retype(user, 'Outro texto');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText(OLD_REPLY.text)).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
    await user.click(editButton());
    expect(replyField()).toHaveValue(OLD_REPLY.text);
  });

  it('saves the new text and shows the returned reply with its edit date', async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(editButton());
    await retype(user, ' Novo texto ');

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText(EDITED_REPLY.text)).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith('/trainer/student-feedbacks/fb-1/reply', { text: 'Novo texto' });
    expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/resposta/i), 'success');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText(OLD_REPLY.text)).not.toBeInTheDocument();
    expect(answersSection()).toHaveTextContent(/Editado em 26\/12/);
  });

  it('keeps the edited text in the open form when the save fails', async () => {
    api.put.mockRejectedValueOnce({ userMessage: SAVE_FAILED });
    const user = userEvent.setup();
    await renderPage();
    await user.click(editButton());
    await retype(user, 'Novo texto');

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith(SAVE_FAILED, 'error'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    expect(replyField()).toHaveValue('Novo texto');
  });
});
