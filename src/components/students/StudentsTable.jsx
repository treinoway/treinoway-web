import PropTypes from 'prop-types';
import ListTable from '../ds/ListTable';
import StudentRow from './StudentRow';
import { STUDENT_COLUMNS } from '../../constants/student';

// Meus Alunos list as a design-system table: one StudentRow per student, in the given order.
const StudentsTable = ({ students, onOpen, onUnlink }) => (
  <ListTable nameLabel="Aluno" columns={STUDENT_COLUMNS}>
    {students.map((student) => (
      <StudentRow key={student.id} student={student} onOpen={onOpen} onUnlink={onUnlink} />
    ))}
  </ListTable>
);

StudentsTable.propTypes = {
  students: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  onOpen: PropTypes.func.isRequired,
  onUnlink: PropTypes.func.isRequired,
};

export default StudentsTable;
