import useMediaQuery from '../../hooks/useMediaQuery';
import { td } from '../../utils/studentCockpit';
import { studentSectionsShape } from './studentSectionsShape';

const TWO_COLUMNS_QUERY = '(min-width: 1024px)';

// Sections of the student page in UI next: training plus a side column from 1024px, else one column in the classic order; the markup follows, so reading and focus do too.
const StudentSectionsNext = ({ sections }) => {
  const hasTwoColumns = useMediaQuery(TWO_COLUMNS_QUERY);

  const main = (
    <section key="main" className="student-sections-next__main" aria-labelledby="student-training-heading">
      <h2 id="student-training-heading" className="visually-hidden">{td('sections.training')}</h2>
      {sections.volume}
      {!hasTwoColumns && sections.note}
      {sections.sessions}
      {sections.progression}
    </section>
  );
  const side = (
    <div key="side" className="student-sections-next__side">
      {sections.subscription}
      <section className="student-sections-next__group" aria-labelledby="student-diagnosis-heading">
        <h2 id="student-diagnosis-heading" className="visually-hidden">{td('sections.diagnosis')}</h2>
        {sections.routines}
        {sections.anamneses}
        {sections.feedback}
        {sections.nutrition}
      </section>
      {hasTwoColumns && sections.note}
    </div>
  );

  return <div className="student-sections-next">{hasTwoColumns ? [main, side] : [side, main]}</div>;
};

StudentSectionsNext.propTypes = { sections: studentSectionsShape };

export default StudentSectionsNext;
