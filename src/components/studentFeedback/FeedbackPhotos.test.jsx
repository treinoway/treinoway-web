import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen, within } from '../../test/test-utils';
import FeedbackPhotos from './FeedbackPhotos';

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

const recovery = { report: vi.fn(), hasFailed: vi.fn() };

// Signed URL of a photo
const photoUrl = (name) => `https://files.test/${name}.jpg?sig=1`;

// Photo of a feedback with the fields of the trainer API; overrides replace any of them
const photo = (pose, name, takenAt, overrides = {}) => ({
  pose,
  poseLabel: POSE_LABEL[pose],
  url: photoUrl(name),
  source: 'camera',
  takenAt,
  ...overrides,
});

// Answered feedback with the fields the photos section reads
const feedback = (id, milestone, photos) => ({ id, milestone, milestoneLabel: milestone, status: 'answered', photos });

// Feedback of day 7 with the left side and the front
const day7 = () => feedback('fb-1', 'D7', [
  photo('front', 'd7-front', '2026-11-03T12:00:00.000Z', { source: 'gallery' }),
  photo('left', 'd7-left', '2026-11-03T12:00:00.000Z'),
]);

// Feedback of day 15 with the left side only
const day15 = () => feedback('fb-2', 'D15', [photo('left', 'd15-left', '2026-11-11T12:00:00.000Z')]);

// Feedback of day 30 with the left side, the front and the back
const day30 = () => feedback('fb-4', 'D30', [
  photo('back', 'd30-back', '2026-11-26T12:00:00.000Z'),
  photo('front', 'd30-front', '2026-11-26T12:00:00.000Z'),
  photo('left', 'd30-left', '2026-11-26T12:00:00.000Z'),
]);

// Renders the photos section of the student "Ana" for the feedbacks given, oldest first
const renderPhotos = (feedbacks) => render(<FeedbackPhotos feedbacks={feedbacks} studentName="Ana" recovery={recovery} />);

// Section of the photos
const photosSection = () => screen.getByRole('region', { name: 'Fotos' });

// Names of the poses shown, in document order
const poseTitles = () => within(photosSection()).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

// What each frame of the section shows, in document order: the alt of its image, "Sem foto" for an empty one, the failure text for one that failed
const frameSummaries = () =>
  within(photosSection()).getAllByRole('figure').map((frame) => {
    const image = within(frame).queryByAltText(/.+/);
    if (image) return image.getAttribute('alt');
    if (within(frame).queryByText(EMPTY_FRAME)) return EMPTY_FRAME;
    return within(frame).queryByText(LOAD_FAILED) ? LOAD_FAILED : null;
  });

// Frame of the section that holds the image with the given alt
const frameOf = (alt) => within(photosSection()).getByAltText(alt).closest('figure');

beforeEach(() => {
  vi.clearAllMocks();
  recovery.hasFailed.mockReturnValue(false);
});

describe('FeedbackPhotos: nothing to show', () => {
  it('renders nothing when no feedback has photos, with the list empty or absent', () => {
    const withoutField = feedback('fb-0', 'D7', []);
    delete withoutField.photos;
    const { container } = renderPhotos([withoutField, feedback('fb-3', 'D21', [])]);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing without feedbacks', () => {
    const { container } = renderPhotos([]);

    expect(container).toBeEmptyDOMElement();
  });
});

describe('FeedbackPhotos: single feedback with photos', () => {
  it('shows one PhotoFrame per pose in pose order, without a pair selector or an empty frame', () => {
    renderPhotos([day7(), feedback('fb-3', 'D21', [])]);

    expect(within(photosSection()).getByRole('heading', { level: 2, name: 'Fotos' })).toBeInTheDocument();
    expect(poseTitles()).toEqual(['Lado esquerdo', 'Frente']);
    expect(frameSummaries()).toEqual(['Lado esquerdo, 7 dias', 'Frente, 7 dias']);
    expect(frameOf('Frente, 7 dias')).toHaveClass(DS.PhotoFrame);
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByText(EMPTY_FRAME)).not.toBeInTheDocument();
  });

  it('captions a photo with the milestone, the day and month, and where it came from', () => {
    renderPhotos([day7()]);

    expect(frameOf('Lado esquerdo, 7 dias')).toHaveTextContent(/^7 dias · 03\/11 · câmera do app$/);
    expect(frameOf('Frente, 7 dias')).toHaveTextContent(/^7 dias · 03\/11 · galeria$/);
  });

  it('leaves a source the app does not know out of the caption', () => {
    renderPhotos([feedback('fb-1', 'D7', [photo('left', 'd7-left', '2026-11-03T12:00:00.000Z', { source: 'whatsapp' })])]);

    expect(frameOf('Lado esquerdo, 7 dias')).toHaveTextContent(/^7 dias · 03\/11$/);
    expect(photosSection()).not.toHaveTextContent('whatsapp');
  });

  it('lists a pose the app does not know after the known ones, with the label of the service', () => {
    renderPhotos([feedback('fb-1', 'D7', [
      photo('side_twist', 'd7-twist', '2026-11-03T12:00:00.000Z', { poseLabel: 'Torção lateral' }),
      photo('free', 'd7-free', '2026-11-03T12:00:00.000Z'),
      photo('left', 'd7-left', '2026-11-03T12:00:00.000Z'),
    ])]);

    expect(poseTitles()).toEqual(['Lado esquerdo', 'Pose livre', 'Torção lateral']);
    expect(frameSummaries()).toEqual(['Lado esquerdo, 7 dias', 'Pose livre, 7 dias', 'Torção lateral, 7 dias']);
  });

  it('shows the privacy note with the name of the student', () => {
    renderPhotos([day7()]);

    expect(within(photosSection()).getByText(PRIVACY_NOTE)).toBeInTheDocument();
  });

  it('never puts the name of the student in the alt of a photo or in the name of its button', () => {
    renderPhotos([day7(), day15(), day30()]);

    const images = within(photosSection()).getAllByAltText(/.+/);
    expect(images).toHaveLength(4);
    images.forEach((image) => expect(image.getAttribute('alt')).not.toMatch(/Ana/));
    within(photosSection()).getAllByRole('button').forEach((button) => expect(button).not.toHaveAccessibleName(/Ana/));
  });
});

describe('FeedbackPhotos: load failures', () => {
  it('shows a photo without URL as failed, with its caption, without asking for a reload', () => {
    renderPhotos([feedback('fb-1', 'D7', [
      photo('left', 'd7-left', '2026-11-03T12:00:00.000Z', { url: null }),
      photo('front', 'd7-front', '2026-11-03T12:00:00.000Z'),
    ])]);

    expect(frameSummaries()).toEqual([LOAD_FAILED, 'Frente, 7 dias']);
    const failedFrame = within(photosSection()).getByText(LOAD_FAILED).closest('figure');
    expect(failedFrame).toHaveClass(DS.PhotoFrame);
    expect(failedFrame).toHaveTextContent(/7 dias · 03\/11 · câmera do app$/);
    expect(screen.queryByRole('button', { name: 'Ampliar foto: Lado esquerdo, 7 dias' })).not.toBeInTheDocument();
    expect(recovery.report).not.toHaveBeenCalled();
  });

  it('reports the URL of an image that fails to load', () => {
    renderPhotos([day7()]);

    fireEvent.error(within(photosSection()).getByAltText('Frente, 7 dias'));

    expect(recovery.report).toHaveBeenCalledTimes(1);
    expect(recovery.report).toHaveBeenCalledWith(photoUrl('d7-front'));
  });

  it('shows as failed only the photo whose URL the recovery marks as failed', () => {
    recovery.hasFailed.mockImplementation((url) => url === photoUrl('d7-front'));
    renderPhotos([day7()]);

    expect(frameSummaries()).toEqual(['Lado esquerdo, 7 dias', LOAD_FAILED]);
  });
});

describe('FeedbackPhotos: comparing two feedbacks', () => {
  it('offers, in a Segmented, the latest feedback with photos against each earlier one, the most recent first and selected', () => {
    renderPhotos([day7(), day15(), feedback('fb-3', 'D21', []), day30()]);

    const selector = within(photosSection()).getByRole('tablist', PAIR_SELECTOR);
    expect(selector).toHaveClass(DS.Segmented);
    expect(within(selector).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['15 dias x 30 dias', '7 dias x 30 dias']);
    expect(within(selector).getByRole('tab', { name: '15 dias x 30 dias' })).toHaveAttribute('aria-selected', 'true');
    expect(within(selector).getByRole('tab', { name: '7 dias x 30 dias' })).toHaveAttribute('aria-selected', 'false');
  });

  it('shows each pose of the pair with the earlier feedback first, and "Sem foto" where one has none', () => {
    renderPhotos([day7(), day15(), day30()]);

    expect(poseTitles()).toEqual(['Lado esquerdo', 'Frente', 'Costas']);
    expect(frameSummaries()).toEqual([
      'Lado esquerdo, 15 dias', 'Lado esquerdo, 30 dias',
      EMPTY_FRAME, 'Frente, 30 dias',
      EMPTY_FRAME, 'Costas, 30 dias',
    ]);
  });

  it('captions a "Sem foto" frame with the milestone only', () => {
    renderPhotos([day15(), day30()]);

    const emptyFrames = within(photosSection()).getAllByText(EMPTY_FRAME).map((label) => label.closest('figure'));
    expect(emptyFrames).toHaveLength(2);
    emptyFrames.forEach((frame) => {
      expect(frame).toHaveClass(DS.PhotoFrame);
      expect(frame).toHaveTextContent(/^Sem foto\s*15 dias$/);
      expect(within(frame).queryByRole('img')).not.toBeInTheDocument();
      expect(within(frame).queryByRole('button')).not.toBeInTheDocument();
    });
  });

  it('compares the pair the trainer picks', async () => {
    const user = userEvent.setup();
    renderPhotos([day7(), day15(), day30()]);

    await user.click(screen.getByRole('tab', { name: '7 dias x 30 dias' }));

    expect(screen.getByRole('tab', { name: '7 dias x 30 dias' })).toHaveAttribute('aria-selected', 'true');
    expect(frameSummaries()).toEqual([
      'Lado esquerdo, 7 dias', 'Lado esquerdo, 30 dias',
      'Frente, 7 dias', 'Frente, 30 dias',
      EMPTY_FRAME, 'Costas, 30 dias',
    ]);
  });
});

describe('FeedbackPhotos: enlarged photo', () => {
  it('opens the photo in a Modal named after the pose, with the same URL, alt and caption', async () => {
    const user = userEvent.setup();
    renderPhotos([day7()]);

    await user.click(screen.getByRole('button', { name: 'Ampliar foto: Frente, 7 dias' }));

    const dialog = screen.getByRole('dialog', { name: 'Frente' });
    expect(dialog).toHaveClass(DS.Modal);
    const image = within(dialog).getByAltText('Frente, 7 dias');
    expect(image).toHaveAttribute('src', photoUrl('d7-front'));
    expect(image.closest('figure')).toHaveClass(DS.PhotoFrame);
    expect(image.closest('figure')).toHaveTextContent(/^7 dias · 03\/11 · galeria$/);
  });

  it('closes the Modal with the Escape key', async () => {
    const user = userEvent.setup();
    renderPhotos([day7()]);
    await user.click(screen.getByRole('button', { name: 'Ampliar foto: Frente, 7 dias' }));
    expect(screen.getByRole('dialog', { name: 'Frente' })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reports the URL when the enlarged image fails to load', async () => {
    const user = userEvent.setup();
    renderPhotos([day7()]);
    await user.click(screen.getByRole('button', { name: 'Ampliar foto: Frente, 7 dias' }));

    fireEvent.error(within(screen.getByRole('dialog', { name: 'Frente' })).getByAltText('Frente, 7 dias'));

    expect(recovery.report).toHaveBeenCalledWith(photoUrl('d7-front'));
  });
});
