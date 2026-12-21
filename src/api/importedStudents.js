import api from './axios';

// All student-import endpoints (admin only) live here so contract changes stay in one file.

export const IMPORT_SOURCE_PRIMECOACHING = 'primecoaching';

/**
 * Parses a PrimeCoaching XLSX export without saving anything: POST /trainer/import/primecoaching/preview → { students, summary }.
 * @param {File} file - the XLSX exported from PrimeCoaching
 * @returns {Promise<object>} the preview, with `existing` per student
 */
export const previewPrimeCoaching = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post('/trainer/import/primecoaching/preview', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

/**
 * Saves the chosen students as imported, sending no invite: POST /trainer/imported-students → { imported, skipped }.
 * @param {object} payload - `{ source, students: [{ email, fullName, firstName, lastName, plan, status, expirationDate }] }`
 * @returns {Promise<object>} the imported students and the skipped e-mails with their reason
 */
export const importStudents = async (payload) => {
  const response = await api.post('/trainer/imported-students', payload);
  return response.data;
};

/**
 * Lists the trainer's imported students, newest first: GET /trainer/imported-students → { items }.
 * @returns {Promise<Array>} the trainer's imported students
 */
export const listImportedStudents = async () => {
  const response = await api.get('/trainer/imported-students');
  return response.data?.items ?? [];
};

/**
 * Sends the TeuFit invite to imported students: POST /trainer/imported-students/invite → { results: [{ id, outcome, messageCode? }] }.
 * @param {string[]} ids - imported student ids
 * @returns {Promise<Array>} the outcome per id
 */
export const inviteImportedStudents = async (ids) => {
  const response = await api.post('/trainer/imported-students/invite', { ids });
  return response.data?.results ?? [];
};

/**
 * Removes one imported student from the list: DELETE /trainer/imported-students/:id → 204.
 * @param {string} id - imported student id
 * @returns {Promise<void>}
 */
export const removeImportedStudent = async (id) => {
  await api.delete(`/trainer/imported-students/${id}`);
};
