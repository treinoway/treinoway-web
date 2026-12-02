import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { fireEvent, render, screen, waitFor, within } from '../../test/test-utils';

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

const DS = {
  Segmented: 'segmented',
  PhotoFrame: 'photo-frame',
  Modal: 'ds-modal',
};

const POSE_LABEL = { left: 'Lado esquerdo', right: 'Lado direito', front: 'Frente', back: 'Costas', free: 'Pose livre' };
const PRIVACY_NOTE = 'Fotos privadas: só você e Ana veem. Nunca entram no ranking nem em compartilhamento.';
const EMPTY_FRAME = 'Sem foto';
const LOAD_FAILED = 'Não foi possível carregar a foto';
const PAIR_SELECTOR = { name: 'Envios a comparar' };
const PAIR_15_30 = { name: '15 dias x 30 dias' };
const PAIR_7_30 = { name: '7 dias x 30 dias' };
const PAIR_7_15 = { name: '7 dias x 15 dias' };

// Signed URL of a photo; `signature` changes each time the service signs it again
const photoUrl = (name, signature = 1) => `https://files.test/${name}.jpg?sig=${signature}`;

// Photo of a feedback with the fields of the trainer API
const photo = (pose, name, takenAt, { source = 'camera', signature = 1 } = {}) => ({
  pose,
  poseLabel: POSE_LABEL[pose],
  url: photoUrl(name, signature),
  source,
  takenAt,
});

// Answered feedback of the history with the fields of the trainer API; overrides replace any of them
const buildFeedback = (overrides = {}) => ({
  id: 'fb-1',
  milestone: 'D7',
  milestoneLabel: 'D7',
  status: 'answered',
  statusLabel: 'Respondido',
  sentAt: '2026-11-02T12:00:00.000Z',
  expiresAt: '2026-11-05T12:00:00.000Z',
  submittedAt: '2026-11-03T12:00:00.000Z',
  readAt: '2026-11-03T18:00:00.000Z',
  overallIndex: 62,
  band: 'stable',
  bandLabel: 'Estável',
  pillars: [{ pillar: 'sleep', pillarLabel: 'Sono', score: 50, band: 'stable', bandLabel: 'Estável', answers: [] }],
  openAnswers: [],
  photos: [],
  ...overrides,
});

// Feedback of day 7 with the front (from the gallery) and the left side, listed out of pose order
const day7 = (signature = 1) => buildFeedback({
  photos: [
    photo('front', 'd7-front', '2026-11-03T11:50:00.000Z', { source: 'gallery', signature }),
    photo('left', 'd7-left', '2026-11-03T11:48:00.000Z', { signature }),
  ],
});

// Feedback of day 15 with every pose but the free one, listed out of pose order
const day15 = () => buildFeedback({
  id: 'fb-2',
  milestone: 'D15',
  milestoneLabel: 'D15',
  sentAt: '2026-11-10T12:00:00.000Z',
  expiresAt: '2026-11-13T12:00:00.000Z',
  submittedAt: '2026-11-11T12:00:00.000Z',
  photos: [
    photo('back', 'd15-back', '2026-11-11T11:53:00.000Z'),
    photo('front', 'd15-front', '2026-11-11T11:52:00.000Z'),
    photo('right', 'd15-right', '2026-11-11T11:51:00.000Z'),
    photo('left', 'd15-left', '2026-11-11T11:50:00.000Z'),
  ],
});

// Feedback of day 21, answered without photos
const day21 = () => buildFeedback({
  id: 'fb-3',
  milestone: 'D21',
  milestoneLabel: 'D21',
  sentAt: '2026-11-17T12:00:00.000Z',
  expiresAt: '2026-11-20T12:00:00.000Z',
  submittedAt: '2026-11-18T12:00:00.000Z',
  photos: [],
});

// Feedback of day 30 with every pose but the back, listed out of pose order
const day30 = () => buildFeedback({
  id: 'fb-4',
  milestone: 'D30',
  milestoneLabel: 'D30',
  sentAt: '2026-11-25T12:00:00.000Z',
  expiresAt: '2026-11-28T12:00:00.000Z',
  submittedAt: '2026-11-26T12:00:00.000Z',
  photos: [
    photo('free', 'd30-free', '2026-11-26T11:53:00.000Z'),
    photo('front', 'd30-front', '2026-11-26T11:52:00.000Z'),
    photo('right', 'd30-right', '2026-11-26T11:51:00.000Z'),
    photo('left', 'd30-left', '2026-11-26T11:50:00.000Z'),
  ],
});

// Feedback answered before the service sent photos: the field is absent
const day7BeforePhotos = () => {
  const feedback = buildFeedback();
  delete feedback.photos;
  return feedback;
};

// Routes the requests of the page by URL; each history GET answers the next list of feedbacks given, the last one repeating
const mockApi = (...histories) => {
  let historyCalls = 0;
  api.get.mockImplementation((url) => {
    if (url !== HISTORY_URL) return Promise.reject(new Error(`unexpected GET ${url}`));
    const feedbacks = histories[Math.min(historyCalls, histories.length - 1)];
    historyCalls += 1;
    return Promise.resolve({
      data: { student: { id: 'student-1', name: 'Ana Souza', avatarUrl: null }, hasPending: false, autoSend: { enabled: false, next: null }, feedbacks },
    });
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

// The GET requests of the history sent so far
const historyGets = () => api.get.mock.calls.filter(([url]) => url === HISTORY_URL);

// Section of the photos
const photosSection = () => screen.getByRole('region', { name: 'Fotos' });

// What each frame of the section shows, in document order: the alt of its image, "Sem foto" for an empty one, the failure text for one that failed
const frameSummaries = () =>
  [...photosSection().querySelectorAll(`.${DS.PhotoFrame}`)].map((frame) => {
    const image = within(frame).queryByAltText(/.+/);
    if (image) return image.getAttribute('alt');
    if (within(frame).queryByText(EMPTY_FRAME)) return EMPTY_FRAME;
    return within(frame).queryByText(LOAD_FAILED) ? LOAD_FAILED : null;
  });

// Frame of the section that holds the image with the given alt
const frameOf = (alt) => within(photosSection()).getByAltText(alt).closest(`.${DS.PhotoFrame}`);

describe('StudentFeedbackHistory: photos section', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows no "Fotos" section when no feedback has photos, with the list empty or absent', async () => {
    mockApi([day7BeforePhotos(), day21()]);
    await renderPage();

    expect(screen.getByRole('heading', { level: 2, name: 'Evolução por envio' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Fotos' })).not.toBeInTheDocument();
    expect(screen.queryByText(PRIVACY_NOTE)).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', PAIR_SELECTOR)).not.toBeInTheDocument();
  });

  it('shows the "Fotos" section with a level 2 heading when one feedback has photos', async () => {
    mockApi([day7(), day21()]);
    await renderPage();

    const section = photosSection();
    expect(section.tagName).toBe('SECTION');
    expect(within(section).getByRole('heading', { level: 2, name: 'Fotos' })).toBeInTheDocument();
  });

  it('shows one PhotoFrame per pose of the only feedback with photos, in pose order, with no selector and no empty frame', async () => {
    mockApi([day7(), day21()]);
    await renderPage();

    expect(frameSummaries()).toEqual(['Lado esquerdo, 7 dias', 'Frente, 7 dias']);
    expect(frameOf('Frente, 7 dias')).toHaveClass(DS.PhotoFrame);
    expect(within(photosSection()).getByText('Lado esquerdo')).toBeInTheDocument();
    expect(within(photosSection()).getByText('Frente')).toBeInTheDocument();
    expect(within(photosSection()).queryByText('Lado direito')).not.toBeInTheDocument();
    expect(within(photosSection()).queryByText('Costas')).not.toBeInTheDocument();
    expect(within(photosSection()).queryByText('Pose livre')).not.toBeInTheDocument();
    expect(within(photosSection()).queryByText(EMPTY_FRAME)).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', PAIR_SELECTOR)).not.toBeInTheDocument();
  });

  it('loads each photo from its signed URL, lazily and without sending a referrer', async () => {
    mockApi([day7(), day21()]);
    await renderPage();

    const image = within(photosSection()).getByAltText('Lado esquerdo, 7 dias');
    expect(image.tagName).toBe('IMG');
    expect(image).toHaveAttribute('src', photoUrl('d7-left'));
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
  });

  it('captions each photo with the milestone, the day and month, and where it came from', async () => {
    mockApi([day7(), day21()]);
    await renderPage();

    expect(frameOf('Lado esquerdo, 7 dias')).toHaveTextContent(/7 dias.*03\/11.*câmera do app/);
    expect(frameOf('Frente, 7 dias')).toHaveTextContent(/7 dias.*03\/11.*galeria/);
    expect(frameOf('Frente, 7 dias')).not.toHaveTextContent('câmera do app');
  });

  it('shows the privacy note with the first name of the student', async () => {
    mockApi([day7(), day21()]);
    await renderPage();

    expect(within(photosSection()).getByText(PRIVACY_NOTE)).toBeInTheDocument();
  });

  it('never puts the name of the student in the alt of a photo', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    await renderPage();

    const images = within(photosSection()).getAllByAltText(/.+/);
    expect(images).toHaveLength(8);
    images.forEach((image) => expect(image.getAttribute('alt')).not.toMatch(/Ana|Souza/));
  });
});

describe('StudentFeedbackHistory: photos pair selector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('offers, in a Segmented, the latest feedback with photos against each earlier one with photos', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    await renderPage();

    const selector = within(photosSection()).getByRole('tablist', PAIR_SELECTOR);
    expect(selector).toHaveClass(DS.Segmented);
    expect(within(selector).getAllByRole('tab')).toHaveLength(2);
    expect(within(selector).getByRole('tab', PAIR_15_30)).toBeInTheDocument();
    expect(within(selector).getByRole('tab', PAIR_7_30)).toBeInTheDocument();
  });

  it('starts on the most recent earlier feedback against the latest', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    await renderPage();

    expect(screen.getByRole('tab', PAIR_15_30)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', PAIR_7_30)).toHaveAttribute('aria-selected', 'false');
  });

  it('shows the two feedbacks side by side per pose, the earlier one first, with "Sem foto" where one side has no photo', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    await renderPage();

    expect(frameSummaries()).toEqual([
      'Lado esquerdo, 15 dias', 'Lado esquerdo, 30 dias',
      'Lado direito, 15 dias', 'Lado direito, 30 dias',
      'Frente, 15 dias', 'Frente, 30 dias',
      'Costas, 15 dias', EMPTY_FRAME,
      EMPTY_FRAME, 'Pose livre, 30 dias',
    ]);
    expect(frameOf('Frente, 15 dias')).toHaveTextContent(/15 dias.*11\/11.*câmera do app/);
    expect(frameOf('Frente, 30 dias')).toHaveTextContent(/30 dias.*26\/11.*câmera do app/);
    expect(within(photosSection()).getByAltText('Frente, 30 dias')).toHaveAttribute('src', photoUrl('d30-front'));
  });

  it('shows the picked pair when the trainer chooses another one, leaving out a pose that neither side has', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole('tab', PAIR_7_30));

    expect(screen.getByRole('tab', PAIR_7_30)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', PAIR_15_30)).toHaveAttribute('aria-selected', 'false');
    expect(frameSummaries()).toEqual([
      'Lado esquerdo, 7 dias', 'Lado esquerdo, 30 dias',
      EMPTY_FRAME, 'Lado direito, 30 dias',
      'Frente, 7 dias', 'Frente, 30 dias',
      EMPTY_FRAME, 'Pose livre, 30 dias',
    ]);
    expect(within(photosSection()).queryByText('Costas')).not.toBeInTheDocument();
    expect(frameOf('Frente, 7 dias')).toHaveTextContent(/7 dias.*03\/11.*galeria/);
  });

  it('goes back to the first pair when the trainer picks it again', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole('tab', PAIR_7_30));
    await user.click(screen.getByRole('tab', PAIR_15_30));

    expect(screen.getByRole('tab', PAIR_15_30)).toHaveAttribute('aria-selected', 'true');
    expect(frameSummaries()).toHaveLength(10);
    expect(within(photosSection()).getByAltText('Costas, 15 dias')).toBeInTheDocument();
  });

  it('offers a single pair, already selected, when two feedbacks have photos', async () => {
    mockApi([day7(), day15(), day21()]);
    await renderPage();

    const selector = within(photosSection()).getByRole('tablist', PAIR_SELECTOR);
    expect(selector).toHaveClass(DS.Segmented);
    expect(within(selector).getAllByRole('tab')).toHaveLength(1);
    expect(within(selector).getByRole('tab', PAIR_7_15)).toHaveAttribute('aria-selected', 'true');
    expect(frameSummaries()).toEqual([
      'Lado esquerdo, 7 dias', 'Lado esquerdo, 15 dias',
      EMPTY_FRAME, 'Lado direito, 15 dias',
      'Frente, 7 dias', 'Frente, 15 dias',
      EMPTY_FRAME, 'Costas, 15 dias',
    ]);
  });
});

describe('StudentFeedbackHistory: enlarged photo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows no dialog until a photo is opened', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    await renderPage();

    expect(within(photosSection()).getByRole('button', { name: 'Ampliar foto: Frente, 30 dias' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the photo in a wide Modal titled with the pose, with the image, the milestone and the date', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    const user = userEvent.setup();
    await renderPage();

    await user.click(within(photosSection()).getByRole('button', { name: 'Ampliar foto: Frente, 30 dias' }));

    const dialog = screen.getByRole('dialog', { name: 'Frente' });
    expect(dialog).toHaveClass(DS.Modal, 'ds-modal--wide');
    expect(within(dialog).getByRole('heading', { name: 'Frente' })).toBeInTheDocument();
    expect(within(dialog).getByAltText(/.+/)).toHaveAttribute('src', photoUrl('d30-front'));
    expect(dialog).toHaveTextContent(/30 dias.*26\/11/);
  });

  it('opens the photo of the earlier feedback with its own milestone and date', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    const user = userEvent.setup();
    await renderPage();

    await user.click(within(photosSection()).getByRole('button', { name: 'Ampliar foto: Costas, 15 dias' }));

    const dialog = screen.getByRole('dialog', { name: 'Costas' });
    expect(within(dialog).getByAltText(/.+/)).toHaveAttribute('src', photoUrl('d15-back'));
    expect(dialog).toHaveTextContent(/15 dias.*11\/11/);
  });

  it('closes the dialog on "Fechar" and leaves the section as it was, without loading the history again', async () => {
    mockApi([day7(), day15(), day21(), day30()]);
    const user = userEvent.setup();
    await renderPage();
    await user.click(within(photosSection()).getByRole('button', { name: 'Ampliar foto: Frente, 30 dias' }));

    await user.click(within(screen.getByRole('dialog', { name: 'Frente' })).getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(frameSummaries()).toHaveLength(10);
    expect(screen.getByRole('tab', PAIR_15_30)).toHaveAttribute('aria-selected', 'true');
    expect(historyGets()).toHaveLength(1);
  });

  it('closes the dialog on Escape', async () => {
    mockApi([day7(), day21()]);
    const user = userEvent.setup();
    await renderPage();
    await user.click(within(photosSection()).getByRole('button', { name: 'Ampliar foto: Lado esquerdo, 7 dias' }));
    expect(screen.getByRole('dialog', { name: 'Lado esquerdo' })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(photosSection()).getByAltText('Lado esquerdo, 7 dias')).toBeInTheDocument();
  });
});

describe('StudentFeedbackHistory: photo that fails to load', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads the history once and shows no failure text while the photos load fine', async () => {
    mockApi([day7(), day21()]);
    await renderPage();

    expect(frameSummaries()).toEqual(['Lado esquerdo, 7 dias', 'Frente, 7 dias']);
    expect(historyGets()).toHaveLength(1);
    expect(screen.queryByText(LOAD_FAILED)).not.toBeInTheDocument();
  });

  it('loads the history again, without the loading screen, when a photo fails to load, and shows the photo from its new URL', async () => {
    mockApi([day7(1), day21()], [day7(2), day21()]);
    await renderPage();
    expect(historyGets()).toHaveLength(1);

    fireEvent.error(within(photosSection()).getByAltText('Lado esquerdo, 7 dias'));

    expect(screen.queryByText('Carregando...')).not.toBeInTheDocument();
    await waitFor(() => expect(historyGets()).toHaveLength(2));
    await waitFor(() => expect(within(photosSection()).getByAltText('Lado esquerdo, 7 dias')).toHaveAttribute('src', photoUrl('d7-left', 2)));
    expect(within(photosSection()).getByAltText('Frente, 7 dias')).toHaveAttribute('src', photoUrl('d7-front', 2));
    expect(screen.queryByText('Carregando...')).not.toBeInTheDocument();
    expect(screen.queryByText(LOAD_FAILED)).not.toBeInTheDocument();
  });

  it('shows "Não foi possível carregar a foto" in the frame, without a third load, when the photo fails again after the reload', async () => {
    mockApi([day7(1), day21()], [day7(2), day21()], [day7(3), day21()]);
    await renderPage();
    fireEvent.error(within(photosSection()).getByAltText('Lado esquerdo, 7 dias'));
    await waitFor(() => expect(within(photosSection()).getByAltText('Lado esquerdo, 7 dias')).toHaveAttribute('src', photoUrl('d7-left', 2)));
    expect(historyGets()).toHaveLength(2);

    fireEvent.error(within(photosSection()).getByAltText('Lado esquerdo, 7 dias'));

    expect(await within(photosSection()).findByText(LOAD_FAILED)).toBeInTheDocument();
    expect(frameSummaries()).toEqual([LOAD_FAILED, 'Frente, 7 dias']);
    expect(historyGets()).toHaveLength(2);
    expect(within(photosSection()).getByAltText('Frente, 7 dias')).toHaveAttribute('src', photoUrl('d7-front', 2));
  });

  it('does not load the history a third time when another photo fails after the reload, and marks that frame too', async () => {
    mockApi([day7(1), day21()], [day7(2), day21()], [day7(3), day21()]);
    await renderPage();
    fireEvent.error(within(photosSection()).getByAltText('Lado esquerdo, 7 dias'));
    await waitFor(() => expect(within(photosSection()).getByAltText('Frente, 7 dias')).toHaveAttribute('src', photoUrl('d7-front', 2)));

    fireEvent.error(within(photosSection()).getByAltText('Frente, 7 dias'));

    await waitFor(() => expect(frameSummaries()).toEqual(['Lado esquerdo, 7 dias', LOAD_FAILED]));
    expect(historyGets()).toHaveLength(2);
  });
});
