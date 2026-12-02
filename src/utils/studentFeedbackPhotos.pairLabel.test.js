import { describe, it, expect } from 'vitest';
import { photoMilestoneLabelOf, photoPairLabelOf } from './studentFeedbackPhotos';

const MILESTONE_LABEL = { D7: '7 dias', D15: '15 dias', D30: '30 dias', RECURRING: 'A cada 30 dias', ADHOC: 'Envio manual' };

// Feedback with one photo, of a milestone, sent at noon UTC of the day given
const sent = (id, milestone, day) => ({
  id,
  milestone,
  milestoneLabel: MILESTONE_LABEL[milestone],
  sentAt: `${day}T12:00:00.000Z`,
  photos: [{ pose: 'left', poseLabel: 'Lado esquerdo', url: `https://files.test/${id}.jpg`, source: 'camera', takenAt: `${day}T12:00:00.000Z` }],
});

const DAY_7 = sent('fb-1', 'D7', '2026-09-03');
const DAY_15 = sent('fb-2', 'D15', '2026-09-11');
const DAY_30 = sent('fb-3', 'D30', '2026-09-27');
const RECURRING_OCT = sent('fb-4', 'RECURRING', '2026-10-27');
const RECURRING_NOV = sent('fb-5', 'RECURRING', '2026-11-26');
const RECURRING_DEC = sent('fb-6', 'RECURRING', '2026-12-26');
const ADHOC_EARLY = sent('fb-7', 'ADHOC', '2026-11-05');
const ADHOC_LATE = sent('fb-8', 'ADHOC', '2026-11-19');

describe('photoMilestoneLabelOf', () => {
  it('returns the bare milestone when no other feedback with photos shares it', () => {
    const withPhotos = [DAY_7, DAY_15, DAY_30];

    expect(withPhotos.map((feedback) => photoMilestoneLabelOf(feedback, withPhotos))).toEqual(['7 dias', '15 dias', '30 dias']);
  });

  it('returns the bare milestone for a feedback that is the only one with photos', () => {
    expect(photoMilestoneLabelOf(RECURRING_NOV, [RECURRING_NOV])).toBe('A cada 30 dias');
  });

  it('appends the send date to every feedback of a repeated milestone and to none of the others', () => {
    const withPhotos = [DAY_30, RECURRING_NOV, RECURRING_DEC];

    expect(withPhotos.map((feedback) => photoMilestoneLabelOf(feedback, withPhotos))).toEqual([
      '30 dias',
      'A cada 30 dias (26/11)',
      'A cada 30 dias (26/12)',
    ]);
  });

  it('dates each repeated milestone on its own when two of them repeat', () => {
    const withPhotos = [ADHOC_EARLY, RECURRING_NOV, ADHOC_LATE, RECURRING_DEC, DAY_30];

    expect(withPhotos.map((feedback) => photoMilestoneLabelOf(feedback, withPhotos))).toEqual([
      'Envio manual (05/11)',
      'A cada 30 dias (26/11)',
      'Envio manual (19/11)',
      'A cada 30 dias (26/12)',
      '30 dias',
    ]);
  });

  it('takes the date from when the feedback was sent, not from when its photo was taken', () => {
    const lateShot = { ...RECURRING_NOV, photos: [{ ...RECURRING_NOV.photos[0], takenAt: '2026-11-29T12:00:00.000Z' }] };

    expect(photoMilestoneLabelOf(lateShot, [lateShot, RECURRING_DEC])).toBe('A cada 30 dias (26/11)');
  });

  it('compares the labels shown, so a milestone the app does not know repeats by the label of the service', () => {
    const first = { ...sent('fb-9', 'D45', '2026-11-05'), milestoneLabel: '45 dias' };
    const second = { ...sent('fb-10', 'D45', '2026-12-20'), milestoneLabel: '45 dias' };

    expect(photoMilestoneLabelOf(first, [first, second])).toBe('45 dias (05/11)');
    expect(photoMilestoneLabelOf(second, [first, second])).toBe('45 dias (20/12)');
  });
});

describe('photoPairLabelOf', () => {
  it('joins two unique milestones as "earlier x latest" without dates', () => {
    const withPhotos = [DAY_7, DAY_15, DAY_30];

    expect(photoPairLabelOf(DAY_15, DAY_30, withPhotos)).toBe('15 dias x 30 dias');
    expect(photoPairLabelOf(DAY_7, DAY_30, withPhotos)).toBe('7 dias x 30 dias');
  });

  it('dates only the side whose milestone repeats', () => {
    const withPhotos = [DAY_30, RECURRING_NOV, RECURRING_DEC];

    expect(photoPairLabelOf(RECURRING_NOV, RECURRING_DEC, withPhotos)).toBe('A cada 30 dias (26/11) x A cada 30 dias (26/12)');
    expect(photoPairLabelOf(DAY_30, RECURRING_DEC, withPhotos)).toBe('30 dias x A cada 30 dias (26/12)');
  });

  it('dates both sides of a pair of manual sends', () => {
    expect(photoPairLabelOf(ADHOC_EARLY, ADHOC_LATE, [ADHOC_EARLY, ADHOC_LATE])).toBe('Envio manual (05/11) x Envio manual (19/11)');
  });

  it('gives every pair against the latest a different label in a history with three recurring feedbacks', () => {
    const withPhotos = [DAY_30, RECURRING_OCT, RECURRING_NOV, RECURRING_DEC];

    const labels = withPhotos.slice(0, -1).map((earlier) => photoPairLabelOf(earlier, RECURRING_DEC, withPhotos));

    expect(labels).toEqual([
      '30 dias x A cada 30 dias (26/12)',
      'A cada 30 dias (27/10) x A cada 30 dias (26/12)',
      'A cada 30 dias (26/11) x A cada 30 dias (26/12)',
    ]);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
