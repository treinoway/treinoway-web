import { useState } from 'react';
import PropTypes from 'prop-types';
import { Lock } from 'lucide-react';
import Modal from '../ds/Modal';
import PhotoFrame from '../ds/PhotoFrame';
import Segmented from '../ds/Segmented';
import { formatDayMonthForDisplay } from '../../utils/dateFormat';
import { milestoneLabelOf } from '../../utils/studentFeedback';
import { buildPhotoPoseRows, feedbacksWithPhotos, photoMilestoneLabelOf, photoOfPose, photoPairLabelOf } from '../../utils/studentFeedbackPhotos';
import { t, tf } from '../../i18n';

const HEADING_ID = 'student-feedback-photos-heading';

// Text of the photos section under the `studentFeedback.history.photos` namespace
const tp = (key) => t(`studentFeedback.history.photos.${key}`);

// Alternative text of a photo: the pose and the milestone (dated when another feedback with photos shares it), never the student
const photoAltOf = (poseLabel, feedback, withPhotos) =>
  tf('studentFeedback.history.photos.alt', { pose: poseLabel, milestone: photoMilestoneLabelOf(feedback, withPhotos) });

// Where a photo came from, as "câmera do app" or "galeria"; null for a source the app does not know
const sourceLabelOf = (photo) => {
  const label = tp(`source.${photo.source}`);
  return typeof label === 'string' ? label : null;
};

// Caption of one side: the milestone and, when there is a photo, the day it was taken and where it came from
const PhotoCaption = ({ feedback, photo }) => {
  const details = photo ? [formatDayMonthForDisplay(photo.takenAt), sourceLabelOf(photo)].filter(Boolean) : [];
  return (
    <>
      <strong>{milestoneLabelOf(feedback)}</strong>
      {details.map((detail) => ` · ${detail}`).join('')}
    </>
  );
};

PhotoCaption.propTypes = {
  feedback: PropTypes.object.isRequired,
  photo: PropTypes.object,
};

// One side of a pose: the photo of that feedback, or the empty frame when the student sent none
const PoseSide = ({ poseLabel, feedback, photo, withPhotos, recovery, onOpen }) => {
  const caption = <PhotoCaption feedback={feedback} photo={photo} />;
  const alt = photoAltOf(poseLabel, feedback, withPhotos);
  if (!photo) return <PhotoFrame alt={alt} emptyLabel={tp('empty')} caption={caption} />;
  return (
    <PhotoFrame
      src={photo.url ?? undefined}
      alt={alt}
      caption={caption}
      failed={!photo.url || recovery.hasFailed(photo.url)}
      onOpen={() => onOpen({ feedbackId: feedback.id, pose: photo.pose })}
      onError={() => recovery.report(photo.url)}
    />
  );
};

PoseSide.propTypes = {
  poseLabel: PropTypes.string.isRequired,
  feedback: PropTypes.object.isRequired,
  photo: PropTypes.object,
  withPhotos: PropTypes.array.isRequired,
  recovery: PropTypes.shape({ report: PropTypes.func.isRequired, hasFailed: PropTypes.func.isRequired }).isRequired,
  onOpen: PropTypes.func.isRequired,
};

// One group per pose with the photo of each compared feedback side by side, the earlier one first
const PoseGrid = ({ rows, withPhotos, recovery, onOpen }) => {
  const isSingle = rows[0].cells.length === 1;
  return (
    <div className={`student-feedback-photos__grid${isSingle ? ' student-feedback-photos__grid--single' : ''}`}>
      {rows.map((row) => (
        <div key={row.pose} className="student-feedback-photos__pose">
          <h3 className="type-h4 student-feedback-photos__pose-title">{row.label}</h3>
          <div className="student-feedback-photos__sides">
            {row.cells.map(({ feedback, photo }) => (
              <PoseSide key={feedback.id} poseLabel={row.label} feedback={feedback} photo={photo} withPhotos={withPhotos} recovery={recovery} onOpen={onOpen} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

PoseGrid.propTypes = {
  rows: PropTypes.array.isRequired,
  withPhotos: PropTypes.array.isRequired,
  recovery: PropTypes.object.isRequired,
  onOpen: PropTypes.func.isRequired,
};

// Dialog with one photo larger, whole, under the name of its pose
const PhotoViewer = ({ feedback, photo, withPhotos, recovery, onClose }) => (
  <Modal title={photo.poseLabel} wide onClose={onClose}>
    <div className="student-feedback-photos__viewer">
      <PhotoFrame
        src={photo.url ?? undefined}
        alt={photoAltOf(photo.poseLabel, feedback, withPhotos)}
        caption={<PhotoCaption feedback={feedback} photo={photo} />}
        fit="contain"
        failed={!photo.url || recovery.hasFailed(photo.url)}
        onError={() => recovery.report(photo.url)}
      />
    </div>
  </Modal>
);

PhotoViewer.propTypes = {
  feedback: PropTypes.object.isRequired,
  photo: PropTypes.object.isRequired,
  withPhotos: PropTypes.array.isRequired,
  recovery: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
};

// Feedback and photo the trainer opened, read from the current history so a refreshed URL reaches the dialog; null when nothing is open
const openedPhotoOf = (withPhotos, opened) => {
  const feedback = opened ? withPhotos.find((item) => item.id === opened.feedbackId) : null;
  const photo = feedback ? photoOfPose(feedback, opened.pose) : null;
  return photo ? { feedback, photo } : null;
};

// Options of the pair selector: the latest feedback with photos against each earlier one, the most recent earlier one first
const pairItemsOf = (earlier, latest, withPhotos) =>
  earlier.map((feedback) => ({ id: feedback.id, label: photoPairLabelOf(feedback, latest, withPhotos) }));

// Evolution photos of the student: the latest feedback with photos beside an earlier one the trainer picks, per pose; renders nothing when no feedback has photos
const FeedbackPhotos = ({ feedbacks, studentName, recovery }) => {
  const [pickedId, setPickedId] = useState(null);
  const [opened, setOpened] = useState(null);
  const withPhotos = feedbacksWithPhotos(feedbacks);
  if (withPhotos.length === 0) return null;

  const latest = withPhotos.at(-1);
  const earlier = withPhotos.slice(0, -1).reverse();
  const picked = earlier.find((feedback) => feedback.id === pickedId) ?? earlier[0] ?? null;
  const rows = buildPhotoPoseRows(picked ? [picked, latest] : [latest]);
  const openedPhoto = openedPhotoOf(withPhotos, opened);

  return (
    <>
      <section className="section-card student-feedback-section" aria-labelledby={HEADING_ID}>
        <div className="student-feedback-section__head">
          <h2 id={HEADING_ID} className="type-h3 student-feedback-section__title">{tp('title')}</h2>
          {picked && <Segmented ariaLabel={tp('pairAria')} items={pairItemsOf(earlier, latest, withPhotos)} value={picked.id} onChange={setPickedId} />}
        </div>
        <PoseGrid rows={rows} withPhotos={withPhotos} recovery={recovery} onOpen={setOpened} />
        <p className="type-caption student-feedback-photos__note">
          <Lock size={16} strokeWidth={2} aria-hidden="true" />
          <span>{tf('studentFeedback.history.photos.privacy', { name: studentName })}</span>
        </p>
      </section>
      {openedPhoto && <PhotoViewer feedback={openedPhoto.feedback} photo={openedPhoto.photo} withPhotos={withPhotos} recovery={recovery} onClose={() => setOpened(null)} />}
    </>
  );
};

FeedbackPhotos.propTypes = {
  feedbacks: PropTypes.arrayOf(PropTypes.object).isRequired,
  studentName: PropTypes.string.isRequired,
  recovery: PropTypes.shape({ report: PropTypes.func.isRequired, hasFailed: PropTypes.func.isRequired }).isRequired,
};

export default FeedbackPhotos;
