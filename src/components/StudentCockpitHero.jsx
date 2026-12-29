import PropTypes from 'prop-types';
import { MessageCircle } from 'lucide-react';
import Avatar from './ds/Avatar';
import SkeletonText from './ds/SkeletonText';
import { getStudentDisplayName } from '../utils/studentRow';
import { td } from '../utils/studentCockpit';
import { formatPhone } from '../utils/phone';
import { buildWhatsappUrl } from '../utils/whatsappLink';

/** Name slot: the known name, or a heading-sized placeholder that still reads as "Carregando…". */
const HeroName = ({ name }) => (
  <h1 className="student-hero__name type-h1">
    {name || (
      <>
        <SkeletonText typeClass="type-h1" />
        <span className="visually-hidden">{td('loading.student')}</span>
      </>
    )}
  </h1>
);

HeroName.propTypes = { name: PropTypes.string };

// Student phone with a shortcut to the WhatsApp conversation, or "Sem telefone".
const HeroContact = ({ phone }) => {
  if (!phone) return <span className="student-hero__meta type-body">{td('hero.noPhone')}</span>;
  return (
    <div className="student-hero__contact">
      <span className="student-hero__meta type-body">{formatPhone(phone)}</span>
      <a className="btn btn--secondary" href={buildWhatsappUrl(phone)} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={16} strokeWidth={2} aria-hidden="true" />
        {td('hero.openWhatsapp')}
      </a>
    </div>
  );
};

HeroContact.propTypes = { phone: PropTypes.string };

const buildContextLine = (routineName, planName) =>
  [routineName || td('hero.noRoutine'), planName].filter(Boolean).join(' · ');

/**
 * Student detail header: identity (avatar, name, email, phone + WhatsApp), the active routine and
 * plan, and the trainer responsible for the student (the logged-in trainer).
 *
 * While `loading`, any identity already known (router state) shows; the rest keeps
 * its slot with a same-height placeholder. The context line always renders (with a
 * "no routine" fallback) so the header never changes height after load.
 */
const StudentCockpitHero = ({ student, routineName, planName, trainerName, loading = false }) => {
  const knownName = student ? getStudentDisplayName(student) : '';
  const studentName = knownName || (loading ? '' : '—');
  const showEmail = Boolean(student?.email) && student.email !== studentName;
  const showEmailPlaceholder = loading && !student;
  const showContact = Boolean(student) && (!loading || Boolean(student.phone));
  const showContactPlaceholder = loading && !student?.phone;

  return (
    <header className="student-hero" aria-busy={loading}>
      {studentName
        ? <Avatar name={studentName} src={student?.avatarUrl ?? undefined} size="lg" />
        : <span className="avatar avatar--lg avatar--skeleton" aria-hidden="true" />}
      <div className="student-hero__identity">
        <HeroName name={studentName} />
        {showEmail && <span className="student-hero__meta type-body">{student.email}</span>}
        {showEmailPlaceholder && <SkeletonText typeClass="type-body" width="long" />}
        {showContact && <HeroContact phone={student.phone} />}
        {showContactPlaceholder && <SkeletonText typeClass="type-body" />}
        {loading
          ? <SkeletonText typeClass="type-caption" />
          : <span className="student-hero__meta type-caption">{buildContextLine(routineName, planName)}</span>}
      </div>
      {trainerName && (
        <div className="student-hero__trainer kpi">
          <span className="kpi-label type-overline">{td('trainerInCharge')}</span>
          <span className="type-body-strong">{trainerName}</span>
        </div>
      )}
    </header>
  );
};

StudentCockpitHero.propTypes = {
  student: PropTypes.shape({
    firstName: PropTypes.string,
    lastName: PropTypes.string,
    email: PropTypes.string,
    avatarUrl: PropTypes.string,
    phone: PropTypes.string,
  }),
  routineName: PropTypes.string,
  planName: PropTypes.string,
  trainerName: PropTypes.string,
  loading: PropTypes.bool,
};

export default StudentCockpitHero;
