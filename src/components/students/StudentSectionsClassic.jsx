import PropTypes from 'prop-types';
import { td } from '../../utils/studentCockpit';
import { studentSectionsShape } from './studentSectionsShape';

/** Sections of the student page in the classic look: subscription, diagnosis cards and training cards, in grids. */
const StudentSectionsClassic = ({ sections, periodButton }) => (
  <>
    {sections.subscription}

    <section className="student-detail__section" aria-labelledby="student-diagnosis-heading">
      <h2 id="student-diagnosis-heading" className="student-detail__section-title type-body-lg-strong">
        {td('sections.diagnosis')}
      </h2>
      <div className="student-detail__grid">
        {sections.routines}
        {sections.anamneses}
        {sections.feedback}
        {sections.nutrition}
      </div>
    </section>

    <section className="student-detail__section" aria-labelledby="student-training-heading">
      <div className="student-detail__section-header">
        <h2 id="student-training-heading" className="student-detail__section-title type-body-lg-strong">
          {td('sections.training')}
        </h2>
        {periodButton}
      </div>
      <div className="student-detail__grid student-detail__grid--chart">
        {sections.volume}
        {sections.note}
      </div>
      <div className="student-detail__grid">
        {sections.sessions}
        {sections.progression}
      </div>
    </section>
  </>
);

StudentSectionsClassic.propTypes = { sections: studentSectionsShape, periodButton: PropTypes.node.isRequired };

export default StudentSectionsClassic;
