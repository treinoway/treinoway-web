import { IMPORT_CHUNK_SIZE, IMPORT_MAX_ROWS, INVITE_CHUNK_SIZE, ImportedStatus } from './importedStudent';

describe('ImportedStatus', () => {
  it('keeps the service status values', () => {
    expect(ImportedStatus).toEqual({ NOT_INVITED: 'not_invited', INVITED: 'invited', FAILED: 'failed' });
    expect(Object.isFrozen(ImportedStatus)).toBe(true);
  });

  it('matches the service limits per request and per sheet', () => {
    expect(IMPORT_CHUNK_SIZE).toBe(500);
    expect(INVITE_CHUNK_SIZE).toBe(100);
    expect(IMPORT_MAX_ROWS).toBe(2000);
  });
});
