import { MemoryRouter, Link, Routes, Route } from 'react-router-dom';
import { render, screen } from './test-utils';

export const UNREAD_COUNT_URL = '/trainer/student-feedbacks/unread-count';
export const READ_AT = '2026-12-24T15:00:00.000Z';

// URL of the history of a student, the same in the app and in the API
export const historyUrlOf = (studentId) => `/trainer/students/${studentId}/feedbacks`;

// URL a reply is saved at
export const replyUrlOf = (feedbackId) => `/trainer/student-feedbacks/${feedbackId}/reply`;

// Reply with the fields of the trainer API
export const buildReply = (text, overrides = {}) => ({ text, createdAt: READ_AT, updatedAt: null, seenAt: null, ...overrides });

// Read feedback of day 7 answered with scores only and without a reply; overrides replace any field
export const buildFeedback = (overrides = {}) => ({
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
  photos: [],
  trainerReply: null,
  ...overrides,
});

// Response of the history request of a student
export const historyResponse = (feedbacks, student = { id: 'student-1', name: 'Ana Souza' }) => ({
  data: { student: { avatarUrl: null, ...student }, hasPending: false, feedbacks },
});

// Response of a saved reply
export const savedResponse = (id, trainerReply, readAt = READ_AT) => ({ data: { id, readAt, trainerReply } });

// Promise settled by the test through `resolve` and `reject`
export const deferred = () => {
  const settle = {};
  const promise = new Promise((resolve, reject) => Object.assign(settle, { resolve, reject }));
  return { promise, ...settle };
};

// Renders `page` at the history of student-1, beside a link to the history of student-2 and any `aside`, and waits for it to load
export const renderHistory = async (page, aside = null) => {
  const view = render(
    <MemoryRouter initialEntries={[historyUrlOf('student-1')]}>
      <Link to={historyUrlOf('student-2')}>Outro aluno</Link>
      {aside}
      <Routes>
        <Route path="/trainer/students/:id/feedbacks" element={page} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Feedback de Ana Souza' });
  return view;
};

// "Responder" or "Editar resposta" button of the feedback of the given milestone
export const triggerOf = (milestone) => screen.getByRole('button', { name: new RegExp(`^(Responder|Editar resposta) ao feedback ${milestone} de`) });

// Textarea of the open reply form
export const replyField = () => screen.getByRole('textbox', { name: /^Resposta ao feedback/ });

// Opens the form of a feedback, replaces its text and submits it
export const submitReply = async (user, milestone, text) => {
  await user.click(triggerOf(milestone));
  await user.clear(replyField());
  await user.type(replyField(), text);
  await user.click(screen.getByRole('button', { name: /^(Enviar resposta|Salvar)$/ }));
};
