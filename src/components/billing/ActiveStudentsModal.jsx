import { useState } from 'react';
import PropTypes from 'prop-types';
import Modal from '../ds/Modal';
import { t, tf, tCount } from '../../i18n';

// Ids of the students that start checked: the ones active on the plan.
const initialSelection = (students) => students.filter((student) => student.active).map((student) => student.id);

// Lets the trainer choose which students stay active on the plan. The cap is enforced here: with the cap reached the unchecked students cannot be picked, and a selection above it cannot be saved.
const ActiveStudentsModal = ({ students, cap, saving, onClose, onSave }) => {
  const [selectedIds, setSelectedIds] = useState(() => initialSelection(students));
  const capReached = selectedIds.length >= cap;
  const overCap = selectedIds.length > cap;

  const handleToggle = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((selected) => selected !== id) : [...prev, id]));
  };

  const footer = (
    <>
      <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
        {t('billing.activeStudents.cancel')}
      </button>
      <button type="button" className="btn btn--primary" onClick={() => onSave(selectedIds)} disabled={saving || overCap}>
        {saving ? t('billing.activeStudents.loading') : t('billing.activeStudents.save')}
      </button>
    </>
  );

  return (
    <Modal title={t('billing.activeStudents.title')} onClose={onClose} closeDisabled={saving} footer={footer}>
      <div className="billing-form">
        <p className="billing-form__lead type-body">{tCount('billing.activeStudents.body', cap)}</p>
        <ul className="billing-students" aria-label={t('billing.activeStudents.listAria')}>
          {students.map((student) => {
            const checked = selectedIds.includes(student.id);
            return (
              <li key={student.id} className="billing-students__item">
                <label className="billing-students__row">
                  <span className="billing-students__name type-body-strong">{student.name}</span>
                  <input
                    type="checkbox"
                    className="billing-students__box"
                    checked={checked}
                    onChange={() => handleToggle(student.id)}
                    disabled={saving || (!checked && capReached)}
                  />
                </label>
              </li>
            );
          })}
        </ul>
        <p className="billing-students__count type-caption-strong" role="status">
          {tf('billing.activeStudents.count', { selected: selectedIds.length, cap })}
        </p>
      </div>
    </Modal>
  );
};

ActiveStudentsModal.propTypes = {
  students: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    active: PropTypes.bool.isRequired,
  })).isRequired,
  cap: PropTypes.number.isRequired,
  saving: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};

export default ActiveStudentsModal;
