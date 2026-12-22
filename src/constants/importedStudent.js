// Status of an imported student in the "Importados" tab, as GET /trainer/imported-students returns it.
export const ImportedStatus = Object.freeze({
  NOT_INVITED: 'not_invited',
  INVITED: 'invited',
  FAILED: 'failed',
});

// Reason the service gives for a student it did not import (POST /trainer/imported-students → skipped[].reason).
export const ImportSkipReason = Object.freeze({
  LINKED: 'linked',
  INVITED: 'invited',
  IMPORTED: 'imported',
  INVALID: 'invalid',
});

// Service limits per request: students per import and ids per invite batch.
export const IMPORT_CHUNK_SIZE = 500;
export const INVITE_CHUNK_SIZE = 100;

// Rows the service reads from one sheet; the preview flags `summary.truncated` past it.
export const IMPORT_MAX_ROWS = 2000;

// PrimeCoaching "Status do plano" of a finished plan (a former client); the preview leaves these rows unselected.
export const PRIMECOACHING_FINISHED_STATUS = 'Concluído';
