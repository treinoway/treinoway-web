import { FEEDBACK_PHOTO_POSE_ORDER } from '../constants/studentFeedback';
import { tf } from '../i18n';
import { formatDayMonthForDisplay } from './dateFormat';
import { milestoneLabelOf } from './studentFeedback';

// Photos of a feedback; one answered before the service sent photos has none
const photosOf = (feedback) => feedback.photos ?? [];

// Feedbacks that came with at least one photo, in the order given (oldest first)
export const feedbacksWithPhotos = (feedbacks) => feedbacks.filter((feedback) => photosOf(feedback).length > 0);

// Photo of the feedback for the pose, or null when the student sent none
export const photoOfPose = (feedback, pose) => photosOf(feedback).find((photo) => photo.pose === pose) ?? null;

// Position of a pose in the capture order; poses the app does not know go last
const poseRank = (pose) => {
  const rank = FEEDBACK_PHOTO_POSE_ORDER.indexOf(pose);
  return rank === -1 ? FEEDBACK_PHOTO_POSE_ORDER.length : rank;
};

// Every pose photographed in at least one of the feedbacks, once each, in capture order
const posesOf = (feedbacks) => {
  const labels = new Map();
  feedbacks.forEach((feedback) => photosOf(feedback).forEach((photo) => {
    if (!labels.has(photo.pose)) labels.set(photo.pose, photo.poseLabel);
  }));
  return [...labels].map(([pose, label]) => ({ pose, label })).sort((a, b) => poseRank(a.pose) - poseRank(b.pose));
};

// Rows of the photo comparison: one per pose that any of the feedbacks has, with one cell per feedback (photo null when that one has none)
export const buildPhotoPoseRows = (feedbacks) =>
  posesOf(feedbacks).map(({ pose, label }) => ({
    pose,
    label,
    cells: feedbacks.map((feedback) => ({ feedback, photo: photoOfPose(feedback, pose) })),
  }));

// Milestone label of a feedback among those with photos: when another one shares the label, the day it was sent is appended as " (dd/MM)"
export const photoMilestoneLabelOf = (feedback, withPhotos) => {
  const label = milestoneLabelOf(feedback);
  const isRepeated = withPhotos.some((other) => other.id !== feedback.id && milestoneLabelOf(other) === label);
  return isRepeated ? `${label} (${formatDayMonthForDisplay(feedback.sentAt)})` : label;
};

// Label of a compared pair, "earlier x latest", with each side told apart from the feedbacks that share its milestone label
export const photoPairLabelOf = (earlier, latest, withPhotos) =>
  tf('studentFeedback.history.photos.pair', {
    earlier: photoMilestoneLabelOf(earlier, withPhotos),
    latest: photoMilestoneLabelOf(latest, withPhotos),
  });
