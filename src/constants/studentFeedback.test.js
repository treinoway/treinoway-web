import { describe, it, expect } from 'vitest';
import { FEEDBACK_PHOTO_POSE_ORDER } from './studentFeedback';

describe('FEEDBACK_PHOTO_POSE_ORDER', () => {
  it('lists the poses in the capture order: left, right, front, back, free', () => {
    expect(FEEDBACK_PHOTO_POSE_ORDER).toEqual(['left', 'right', 'front', 'back', 'free']);
  });

  it('cannot be changed', () => {
    expect(Object.isFrozen(FEEDBACK_PHOTO_POSE_ORDER)).toBe(true);
  });
});
