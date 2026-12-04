import { describe, it, expect } from 'vitest';
import { buildPhotoPoseRows, feedbacksWithPhotos, photoOfPose } from './studentFeedbackPhotos';

const POSE_LABEL = { left: 'Lado esquerdo', right: 'Lado direito', front: 'Frente', back: 'Costas', free: 'Pose livre' };

// Photo of a feedback with the fields of the trainer API; `poseLabel` replaces the known label
const photo = (pose, name, poseLabel = POSE_LABEL[pose]) => ({
  pose,
  poseLabel,
  url: `https://files.test/${name}.jpg`,
  source: 'camera',
  takenAt: '2026-11-03T12:00:00.000Z',
});

// Feedback of the history with the given photos
const feedback = (id, photos) => ({ id, milestone: 'D7', photos });

// Feedback answered before the service sent photos: the field is absent
const feedbackBeforePhotos = (id) => ({ id, milestone: 'D7' });

describe('feedbacksWithPhotos', () => {
  it('keeps only the feedbacks with at least one photo, in the order given', () => {
    const day7 = feedback('fb-1', [photo('left', 'd7-left')]);
    const day15 = feedback('fb-2', []);
    const day21 = feedbackBeforePhotos('fb-3');
    const day30 = feedback('fb-4', [photo('front', 'd30-front')]);

    expect(feedbacksWithPhotos([day7, day15, day21, day30])).toEqual([day7, day30]);
  });

  it('is empty when no feedback has photos or there is no feedback', () => {
    expect(feedbacksWithPhotos([feedback('fb-1', []), feedbackBeforePhotos('fb-2')])).toEqual([]);
    expect(feedbacksWithPhotos([])).toEqual([]);
  });

  it('counts a photo without URL as a photo', () => {
    const withoutUrl = feedback('fb-1', [{ ...photo('left', 'd7-left'), url: null }]);

    expect(feedbacksWithPhotos([withoutUrl])).toEqual([withoutUrl]);
  });
});

describe('photoOfPose', () => {
  it('finds the photo of the pose', () => {
    const front = photo('front', 'd7-front');

    expect(photoOfPose(feedback('fb-1', [photo('left', 'd7-left'), front]), 'front')).toBe(front);
  });

  it('is null when the feedback has no photo of the pose, no photo, or no photos field', () => {
    expect(photoOfPose(feedback('fb-1', [photo('left', 'd7-left')]), 'back')).toBeNull();
    expect(photoOfPose(feedback('fb-1', []), 'left')).toBeNull();
    expect(photoOfPose(feedbackBeforePhotos('fb-1'), 'left')).toBeNull();
  });
});

describe('buildPhotoPoseRows: one feedback', () => {
  it('has one row per pose in the capture order (left, right, front, back, free), whatever the order of the photos', () => {
    const only = feedback('fb-1', [
      photo('free', 'free'),
      photo('back', 'back'),
      photo('front', 'front'),
      photo('right', 'right'),
      photo('left', 'left'),
    ]);

    const rows = buildPhotoPoseRows([only]);

    expect(rows.map((row) => row.pose)).toEqual(['left', 'right', 'front', 'back', 'free']);
    expect(rows.map((row) => row.label)).toEqual(['Lado esquerdo', 'Lado direito', 'Frente', 'Costas', 'Pose livre']);
  });

  it('has no row for a pose without photo and one cell per row, holding the feedback and its photo', () => {
    const left = photo('left', 'left');
    const only = feedback('fb-1', [left]);

    expect(buildPhotoPoseRows([only])).toEqual([{ pose: 'left', label: 'Lado esquerdo', cells: [{ feedback: only, photo: left }] }]);
  });

  it('puts the poses the app does not know after the known ones, in the order they came, with the label of the service', () => {
    const only = feedback('fb-1', [
      photo('side_twist', 'twist', 'Torção lateral'),
      photo('free', 'free'),
      photo('overhead', 'overhead', 'De cima'),
      photo('left', 'left'),
    ]);

    const rows = buildPhotoPoseRows([only]);

    expect(rows.map((row) => row.pose)).toEqual(['left', 'free', 'side_twist', 'overhead']);
    expect(rows.map((row) => row.label)).toEqual(['Lado esquerdo', 'Pose livre', 'Torção lateral', 'De cima']);
  });
});

describe('buildPhotoPoseRows: two feedbacks', () => {
  it('has a row for every pose either of them has, with one cell per feedback in the order given and null where one has no photo', () => {
    const earlierLeft = photo('left', 'd7-left');
    const earlierBack = photo('back', 'd7-back');
    const latestLeft = photo('left', 'd30-left');
    const latestFront = photo('front', 'd30-front');
    const earlier = feedback('fb-1', [earlierBack, earlierLeft]);
    const latest = feedback('fb-4', [latestFront, latestLeft]);

    expect(buildPhotoPoseRows([earlier, latest])).toEqual([
      { pose: 'left', label: 'Lado esquerdo', cells: [{ feedback: earlier, photo: earlierLeft }, { feedback: latest, photo: latestLeft }] },
      { pose: 'front', label: 'Frente', cells: [{ feedback: earlier, photo: null }, { feedback: latest, photo: latestFront }] },
      { pose: 'back', label: 'Costas', cells: [{ feedback: earlier, photo: earlierBack }, { feedback: latest, photo: null }] },
    ]);
  });

  it('lists each pose once, with the label of the first feedback that has it', () => {
    const earlier = feedback('fb-1', [photo('left', 'd7-left', 'Lado esquerdo')]);
    const latest = feedback('fb-4', [photo('left', 'd30-left', 'Esquerda')]);

    const rows = buildPhotoPoseRows([earlier, latest]);

    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe('Lado esquerdo');
  });

  it('has null cells for a feedback without the photos field', () => {
    const left = photo('left', 'd30-left');
    const earlier = feedbackBeforePhotos('fb-1');
    const latest = feedback('fb-4', [left]);

    expect(buildPhotoPoseRows([earlier, latest])[0].cells).toEqual([{ feedback: earlier, photo: null }, { feedback: latest, photo: left }]);
  });
});

describe('buildPhotoPoseRows: nothing to compare', () => {
  it('has no rows without feedbacks or when none has photos', () => {
    expect(buildPhotoPoseRows([])).toEqual([]);
    expect(buildPhotoPoseRows([feedback('fb-1', []), feedbackBeforePhotos('fb-2')])).toEqual([]);
  });
});
