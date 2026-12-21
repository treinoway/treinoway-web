import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import FeedbackPhotos from './FeedbackPhotos';

const DS = { Segmented: 'segmented' };
const PAIR_SELECTOR = { name: 'Envios a comparar' };
const MILESTONE_LABEL = { D7: '7 dias', D15: '15 dias', D30: '30 dias', RECURRING: 'A cada 30 dias', ADHOC: 'Envio manual' };

const recovery = { report: vi.fn(), hasFailed: vi.fn() };

// Photo of the left side taken at noon UTC of the day given
const leftPhoto = (name, day) => ({
  pose: 'left',
  poseLabel: 'Lado esquerdo',
  url: `https://files.test/${name}.jpg?sig=1`,
  source: 'camera',
  takenAt: `${day}T12:00:00.000Z`,
});

// Answered feedback of a milestone sent at noon UTC of the day given, with one photo
const sent = (id, milestone, day) => ({
  id,
  milestone,
  milestoneLabel: MILESTONE_LABEL[milestone],
  status: 'answered',
  sentAt: `${day}T12:00:00.000Z`,
  photos: [leftPhoto(id, day)],
});

// The same feedback without any photo
const sentWithoutPhotos = (id, milestone, day) => ({ ...sent(id, milestone, day), photos: [] });

// Renders the photos section of the student "Ana" for the feedbacks given, oldest first
const renderPhotos = (feedbacks) => render(<FeedbackPhotos feedbacks={feedbacks} studentName="Ana" recovery={recovery} />);

// Pair selector of the photos section
const pairSelector = () => within(screen.getByRole('region', { name: 'Fotos' })).getByRole('tablist', PAIR_SELECTOR);

// Text of each tab of the pair selector, in document order
const pairNames = () => within(pairSelector()).getAllByRole('tab').map((tab) => tab.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  recovery.hasFailed.mockReturnValue(false);
});

describe('FeedbackPhotos: labels of the pair selector', () => {
  it('keeps the milestones bare when every feedback with photos has a different one', () => {
    renderPhotos([sent('fb-1', 'D7', '2026-11-03'), sent('fb-2', 'D15', '2026-11-11'), sent('fb-3', 'D30', '2026-11-26')]);

    expect(pairSelector()).toHaveClass(DS.Segmented);
    expect(pairNames()).toEqual(['15 dias x 30 dias', '7 dias x 30 dias']);
  });

  it('appends the send date to every feedback of a repeated milestone and leaves the unique one bare', () => {
    renderPhotos([sent('fb-1', 'D30', '2026-10-27'), sent('fb-2', 'RECURRING', '2026-11-26'), sent('fb-3', 'RECURRING', '2026-12-26')]);

    expect(pairSelector()).toHaveClass(DS.Segmented);
    expect(pairNames()).toEqual([
      'A cada 30 dias (26/11) x A cada 30 dias (26/12)',
      '30 dias x A cada 30 dias (26/12)',
    ]);
    expect(within(pairSelector()).getByRole('tab', { name: 'A cada 30 dias (26/11) x A cada 30 dias (26/12)' })).toHaveAttribute('aria-selected', 'true');
    expect(within(pairSelector()).getByRole('tab', { name: '30 dias x A cada 30 dias (26/12)' })).toHaveAttribute('aria-selected', 'false');
  });

  it('takes the date from when the feedback was sent, not from when its photo was taken', () => {
    const first = { ...sent('fb-1', 'RECURRING', '2026-11-26'), photos: [leftPhoto('fb-1', '2026-11-28')] };
    const second = { ...sent('fb-2', 'RECURRING', '2026-12-26'), photos: [leftPhoto('fb-2', '2026-12-29')] };
    renderPhotos([first, second]);

    expect(pairNames()).toEqual(['A cada 30 dias (26/11) x A cada 30 dias (26/12)']);
  });

  it('shows a single tab with both dates when the only two feedbacks with photos are manual sends', () => {
    renderPhotos([sent('fb-1', 'ADHOC', '2026-11-05'), sent('fb-2', 'ADHOC', '2026-11-19')]);

    expect(pairNames()).toEqual(['Envio manual (05/11) x Envio manual (19/11)']);
    expect(within(pairSelector()).getByRole('tab', { name: 'Envio manual (05/11) x Envio manual (19/11)' })).toHaveAttribute('aria-selected', 'true');
  });

  it('never gives two tabs the same name in a history with one 30 days and three recurring feedbacks', () => {
    renderPhotos([
      sent('fb-1', 'D30', '2026-09-27'),
      sent('fb-2', 'RECURRING', '2026-10-27'),
      sent('fb-3', 'RECURRING', '2026-11-26'),
      sent('fb-4', 'RECURRING', '2026-12-26'),
    ]);

    const names = pairNames();
    expect(names).toEqual([
      'A cada 30 dias (26/11) x A cada 30 dias (26/12)',
      'A cada 30 dias (27/10) x A cada 30 dias (26/12)',
      '30 dias x A cada 30 dias (26/12)',
    ]);
    expect(new Set(names).size).toBe(names.length);
    within(pairSelector()).getAllByRole('tab').forEach((tab) => expect(tab).toHaveAccessibleName(tab.textContent));
  });

  it('selects the pair the trainer picks by its dated name', async () => {
    const user = userEvent.setup();
    renderPhotos([
      sent('fb-1', 'D30', '2026-09-27'),
      sent('fb-2', 'RECURRING', '2026-10-27'),
      sent('fb-3', 'RECURRING', '2026-11-26'),
      sent('fb-4', 'RECURRING', '2026-12-26'),
    ]);

    await user.click(screen.getByRole('tab', { name: 'A cada 30 dias (27/10) x A cada 30 dias (26/12)' }));

    expect(screen.getByRole('tab', { name: 'A cada 30 dias (27/10) x A cada 30 dias (26/12)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'A cada 30 dias (26/11) x A cada 30 dias (26/12)' })).toHaveAttribute('aria-selected', 'false');
  });

  it('ignores a feedback without photos when deciding whether a milestone repeats', () => {
    renderPhotos([
      sent('fb-1', 'D30', '2026-10-27'),
      sentWithoutPhotos('fb-2', 'RECURRING', '2026-11-26'),
      sent('fb-3', 'RECURRING', '2026-12-26'),
    ]);

    expect(pairNames()).toEqual(['30 dias x A cada 30 dias']);
  });
});
