export const StudentMessageCode = Object.freeze({
  NOT_LINKED: 'student.notLinked',
});

// Student list (Meus alunos) thresholds and paging.
export const STUDENTS_PAGE_SIZE = 20;

// Adherence (%) at or above → success; at or above WARNING_MIN → warning; below → error.
export const ADHERENCE_SUCCESS_MIN = 80;
export const ADHERENCE_WARNING_MIN = 60;

// Days since the last workout: from WARNING_DAYS → warning; from ERROR_DAYS (or never) → error.
export const LAST_WORKOUT_WARNING_DAYS = 7;
export const LAST_WORKOUT_ERROR_DAYS = 14;

// Data columns of the Meus alunos table, in display order, with their header labels.
export const STUDENT_COLUMN = Object.freeze({
  STATUS: 'status',
  ADHERENCE: 'adherence',
  LAST_WORKOUT: 'lastWorkout',
});

export const STUDENT_COLUMN_LABEL = Object.freeze({
  [STUDENT_COLUMN.STATUS]: 'Status',
  [STUDENT_COLUMN.ADHERENCE]: 'Aderência',
  [STUDENT_COLUMN.LAST_WORKOUT]: 'Último treino',
});

export const STUDENT_COLUMNS = Object.freeze(
  Object.values(STUDENT_COLUMN).map((key) => ({ key, label: STUDENT_COLUMN_LABEL[key] })),
);
