import PropTypes from 'prop-types';
import { MessageCircle } from 'lucide-react';
import Avatar from './ds/Avatar';
import SkeletonText from './ds/SkeletonText';
import { useUiVersion } from '../contexts/UiVersionContext';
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

// Opens the WhatsApp conversation with the student in a new tab.
const WhatsappLink = ({ phone, variant }) => (
  <a className={`btn btn--${variant}`} href={buildWhatsappUrl(phone)} target="_blank" rel="noopener noreferrer">
    <MessageCircle size={16} strokeWidth={2} aria-hidden="true" />
    {td('hero.openWhatsapp')}
  </a>
);

WhatsappLink.propTypes = { phone: PropTypes.string.isRequired, variant: PropTypes.oneOf(['secondary', 'conversion']).isRequired };

// Student phone with a shortcut to the WhatsApp conversation, or "Sem telefone".
const HeroContact = ({ phone }) => {
  if (!phone) return <span className="student-hero__meta type-body">{td('hero.noPhone')}</span>;
  return (
    <div className="student-hero__contact">
      <span className="student-hero__meta type-body">{formatPhone(phone)}</span>
      <WhatsappLink phone={phone} variant="secondary" />
    </div>
  );
};

HeroContact.propTypes = { phone: PropTypes.string };

const buildContextLine = (routineName, planName) =>
  [routineName || td('hero.noRoutine'), planName].filter(Boolean).join(' · ');

// What each slot of the header shows: the known name, and whether the e-mail and the contact are known, absent or still loading.
const resolveIdentity = (student, loading) => {
  const knownName = student ? getStudentDisplayName(student) : '';
  const studentName = knownName || (loading ? '' : '—');
  return {
    studentName,
    showEmail: Boolean(student?.email) && student.email !== studentName,
    showEmailPlaceholder: loading && !student,
    showContact: Boolean(student) && (!loading || Boolean(student.phone)),
    showContactPlaceholder: loading && !student?.phone,
  };
};

// Avatar of the student, or its placeholder until the name is known.
const HeroAvatar = ({ name, src }) => (name
  ? <Avatar name={name} src={src} size="lg" />
  : <span className="avatar avatar--lg avatar--skeleton" aria-hidden="true" />);

HeroAvatar.propTypes = { name: PropTypes.string, src: PropTypes.string };

// "e-mail · phone" on one line (UI next), with a placeholder while neither is known.
const ContactLineNext = ({ student, identity }) => {
  const { showEmail, showContact } = identity;
  if (!showEmail && !showContact) return <SkeletonText typeClass="type-body" width="long" />;
  return (
    <span className="student-hero__meta type-body">
      {showEmail && student.email}
      {showEmail && showContact && ' · '}
      {showContact && (
        <span className="student-hero-next__phone">{student.phone ? formatPhone(student.phone) : td('hero.noPhone')}</span>
      )}
    </span>
  );
};

ContactLineNext.propTypes = { student: PropTypes.object, identity: PropTypes.object.isRequired };

// Header in UI next: who the student is at the left, `action` (iArnold) and the WhatsApp conversion at the right.
const StudentCockpitHeroNext = ({ student, routineName, planName, trainerName, loading = false, action }) => {
  const identity = resolveIdentity(student, loading);
  return (
    <header className="student-hero student-hero-next" aria-busy={loading}>
      <HeroAvatar name={identity.studentName} src={student?.avatarUrl ?? undefined} />
      <div className="student-hero__identity">
        <HeroName name={identity.studentName} />
        <ContactLineNext student={student} identity={identity} />
        {loading
          ? <SkeletonText typeClass="type-body" />
          : <span className="student-hero__meta type-body">{buildContextLine(routineName, planName)}</span>}
        {trainerName && <span className="student-hero__meta type-body">{`${td('trainerInCharge')}: ${trainerName}`}</span>}
      </div>
      {(action || student?.phone) && (
        <div className="student-hero-next__actions">
          {action}
          {student?.phone && <WhatsappLink phone={student.phone} variant="conversion" />}
        </div>
      )}
    </header>
  );
};

/**
 * Student detail header: identity (avatar, name, email, phone + WhatsApp), the active routine and
 * plan, and the trainer responsible for the student (the logged-in trainer).
 *
 * While `loading`, any identity already known (router state) shows; the rest keeps
 * its slot with a same-height placeholder. The context line always renders (with a
 * "no routine" fallback) so the header never changes height after load.
 */
const StudentCockpitHeroClassic = ({ student, routineName, planName, trainerName, loading = false }) => {
  const { studentName, showEmail, showEmailPlaceholder, showContact, showContactPlaceholder } = resolveIdentity(student, loading);

  return (
    <header className="student-hero" aria-busy={loading}>
      <HeroAvatar name={studentName} src={student?.avatarUrl ?? undefined} />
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

const heroPropTypes = {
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

StudentCockpitHeroClassic.propTypes = heroPropTypes;
StudentCockpitHeroNext.propTypes = { ...heroPropTypes, action: PropTypes.node };

// Student header in the current look; `action` only shows in UI next.
const StudentCockpitHero = ({ action, ...props }) => {
  const { isNext } = useUiVersion();
  return isNext ? <StudentCockpitHeroNext action={action} {...props} /> : <StudentCockpitHeroClassic {...props} />;
};

StudentCockpitHero.propTypes = { ...heroPropTypes, action: PropTypes.node };

export default StudentCockpitHero;
