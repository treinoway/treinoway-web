import { describe, it, expect } from 'vitest';
import {
  accessSummary,
  areaOfPath,
  canAssignAnamnesis,
  collaboratorDisplayName,
  completePermissions,
  countSeats,
  firstAllowedPath,
  formatActivityMoment,
  grantsLevel,
  openAreaCheck,
} from './collaboration';
import {
  AREA_HOME_PATH,
  COLLABORATION_AREAS,
  NO_AREA_PATH,
  OWNER_ONLY,
} from '../constants/collaboration';

// Plain `can` stub that answers from a fixed map of "area:level" to boolean.
const stubCan = (answers) => (area, level = 'view') => answers[`${area}:${level}`] ?? false;

describe('grantsLevel', () => {
  it('grants view when the area is at view', () => {
    expect(grantsLevel({ students: 'view' }, 'students', 'view')).toBe(true);
  });

  it('defaults the requested level to view', () => {
    expect(grantsLevel({ students: 'view' }, 'students')).toBe(true);
  });

  it('treats edit as including view', () => {
    expect(grantsLevel({ students: 'edit' }, 'students', 'view')).toBe(true);
    expect(grantsLevel({ students: 'edit' }, 'students', 'edit')).toBe(true);
  });

  it('refuses edit when only view is granted', () => {
    expect(grantsLevel({ students: 'view' }, 'students', 'edit')).toBe(false);
  });

  it('refuses an area explicitly at none', () => {
    expect(grantsLevel({ finance: 'none' }, 'finance', 'view')).toBe(false);
  });

  it('treats a missing area as none', () => {
    expect(grantsLevel({ students: 'edit' }, 'finance', 'view')).toBe(false);
  });

  it('treats missing permissions as none', () => {
    expect(grantsLevel(undefined, 'students', 'view')).toBe(false);
    expect(grantsLevel(null, 'students', 'view')).toBe(false);
  });

  it('treats an unknown level value as none', () => {
    expect(grantsLevel({ students: 'admin' }, 'students', 'view')).toBe(false);
  });
});

describe('openAreaCheck', () => {
  it('allows a granted area that is open', () => {
    const can = openAreaCheck({ ai: 'edit' }, []);
    expect(can('ai', 'edit')).toBe(true);
    expect(can('ai')).toBe(true);
  });

  it('refuses a closed area even when it is granted at edit', () => {
    const can = openAreaCheck({ ai: 'edit', students: 'edit' }, ['ai']);
    expect(can('ai', 'view')).toBe(false);
    expect(can('ai', 'edit')).toBe(false);
    expect(can('students', 'edit')).toBe(true);
  });

  it('refuses an open area that is not granted', () => {
    const can = openAreaCheck({ students: 'view' }, []);
    expect(can('students', 'edit')).toBe(false);
    expect(can('finance', 'view')).toBe(false);
  });
});

describe('canAssignAnamnesis', () => {
  it('allows anamneses edit with students view (openAreaCheck)', () => {
    expect(canAssignAnamnesis(openAreaCheck({ anamneses: 'edit', students: 'view' }, []))).toBe(true);
  });

  it('allows anamneses edit with students edit (openAreaCheck)', () => {
    expect(canAssignAnamnesis(openAreaCheck({ anamneses: 'edit', students: 'edit' }, []))).toBe(true);
  });

  it('refuses anamneses view with students edit (openAreaCheck)', () => {
    expect(canAssignAnamnesis(openAreaCheck({ anamneses: 'view', students: 'edit' }, []))).toBe(false);
  });

  it('refuses anamneses edit with students none (openAreaCheck)', () => {
    expect(canAssignAnamnesis(openAreaCheck({ anamneses: 'edit', students: 'none' }, []))).toBe(false);
  });

  it('refuses anamneses edit when students is missing (openAreaCheck)', () => {
    expect(canAssignAnamnesis(openAreaCheck({ anamneses: 'edit' }, []))).toBe(false);
  });

  it('refuses when anamneses is a closed area (openAreaCheck)', () => {
    expect(canAssignAnamnesis(openAreaCheck({ anamneses: 'edit', students: 'edit' }, ['anamneses']))).toBe(false);
  });

  it('allows with a plain stub granting anamneses edit and students view', () => {
    expect(canAssignAnamnesis(stubCan({ 'anamneses:edit': true, 'students:view': true }))).toBe(true);
  });

  it('refuses with a plain stub missing anamneses edit', () => {
    expect(canAssignAnamnesis(stubCan({ 'anamneses:view': true, 'students:view': true }))).toBe(false);
  });

  it('refuses with a plain stub missing students view', () => {
    expect(canAssignAnamnesis(stubCan({ 'anamneses:edit': true }))).toBe(false);
  });
});

describe('areaOfPath', () => {
  it.each([
    ['/trainer/anamneses', 'anamneses'],
    ['/trainer/anamneses/x/assign', 'anamneses'],
    ['/trainer/students/abc/anamneses', 'anamneses'],
    ['/trainer/students/abc/feedbacks/1', 'feedbacks'],
    ['/trainer/students/abc/points', 'challenges'],
    ['/trainer/students', 'students'],
    ['/trainer/students/abc', 'students'],
    ['/trainer/protocols/p1', 'students'],
    ['/trainer/routines', 'library'],
    ['/trainer/exercise-templates/e1', 'library'],
    ['/trainer/student-feedbacks', 'feedbacks'],
    ['/trainer/championships/c1', 'challenges'],
    ['/trainer/ai-assistant', 'ai'],
    ['/financeiro', 'finance'],
    ['/trainer/financeiro/cobrancas', 'finance'],
    ['/colaboradores', OWNER_ONLY],
    ['/assinatura', OWNER_ONLY],
    ['/trainer/branding', OWNER_ONLY],
    ['/', OWNER_ONLY],
  ])('maps %s to %s', (pathname, area) => {
    expect(areaOfPath(pathname)).toBe(area);
  });

  it.each(['/profile', '/colaborar', '/trainer/studentsx', '/login'])('returns null for the unguarded path %s', (pathname) => {
    expect(areaOfPath(pathname)).toBeNull();
  });
});

describe('firstAllowedPath', () => {
  it('lands on the first granted area in nav order', () => {
    const can = openAreaCheck({ finance: 'view', library: 'edit' }, []);
    expect(firstAllowedPath(can)).toBe(AREA_HOME_PATH.library);
    expect(firstAllowedPath(can)).toBe('/trainer/routines');
  });

  it('lands on students when students is granted', () => {
    expect(firstAllowedPath(openAreaCheck({ students: 'view', finance: 'edit' }, []))).toBe('/trainer/students');
  });

  it('skips a granted area that is closed', () => {
    expect(firstAllowedPath(openAreaCheck({ ai: 'edit', finance: 'view' }, ['ai']))).toBe('/financeiro');
  });

  it('falls back to the own profile when no area is granted', () => {
    expect(firstAllowedPath(openAreaCheck({}, []))).toBe(NO_AREA_PATH);
    expect(firstAllowedPath(stubCan({}))).toBe('/profile');
  });
});

describe('completePermissions', () => {
  it('fills every area missing with none', () => {
    expect(completePermissions({ students: 'edit', ai: 'edit' })).toEqual({
      students: 'edit',
      library: 'none',
      anamneses: 'none',
      feedbacks: 'none',
      challenges: 'none',
      ai: 'edit',
      finance: 'none',
    });
  });

  it('returns every area at none when called without permissions', () => {
    const result = completePermissions();
    expect(Object.keys(result)).toEqual([...COLLABORATION_AREAS]);
    expect(Object.values(result).every((level) => level === 'none')).toBe(true);
  });

  it('returns every area at none for null permissions', () => {
    expect(Object.values(completePermissions(null)).every((level) => level === 'none')).toBe(true);
  });

  it('drops keys that are not collaboration areas', () => {
    expect(completePermissions({ nutrition: 'edit' })).not.toHaveProperty('nutrition');
  });
});

describe('countSeats', () => {
  it('counts pending and active collaborators only', () => {
    const collaborators = [
      { status: 'PENDING' },
      { status: 'ACTIVE' },
      { status: 'ACTIVE' },
      { status: 'DECLINED' },
      { status: 'EXPIRED' },
      { status: 'REVOKED' },
      { status: 'REMOVED' },
      { status: 'LEFT' },
    ];
    expect(countSeats(collaborators)).toBe(3);
  });

  it('returns zero for an empty list', () => {
    expect(countSeats([])).toBe(0);
  });
});

describe('collaboratorDisplayName', () => {
  it('uses the linked account name', () => {
    expect(collaboratorDisplayName({ email: 'ana@x.com', collaborator: { name: 'Ana Souza' } })).toBe('Ana Souza');
  });

  it('falls back to the invited e-mail without a linked account', () => {
    expect(collaboratorDisplayName({ email: 'ana@x.com', collaborator: null })).toBe('ana@x.com');
    expect(collaboratorDisplayName({ email: 'ana@x.com' })).toBe('ana@x.com');
  });

  it('falls back to the e-mail when the linked name is empty', () => {
    expect(collaboratorDisplayName({ email: 'ana@x.com', collaborator: { name: '' } })).toBe('ana@x.com');
  });
});

describe('accessSummary', () => {
  it('lists granted areas in nav order with their pt-BR level', () => {
    expect(accessSummary({ finance: 'view', students: 'edit' })).toBe('Alunos: editar · Financeiro: ver');
  });

  it('shows iArnold as "usar"', () => {
    expect(accessSummary({ ai: 'edit' })).toBe('iArnold: usar');
  });

  it('skips areas at none', () => {
    expect(accessSummary({ students: 'none', library: 'view' })).toBe('Biblioteca: ver');
  });

  it('shows "Sem acesso" when nothing is granted', () => {
    expect(accessSummary({})).toBe('Sem acesso');
    expect(accessSummary(completePermissions())).toBe('Sem acesso');
  });
});

describe('formatActivityMoment', () => {
  it('joins the local date and time', () => {
    expect(formatActivityMoment(new Date(2026, 11, 8, 10, 30).toISOString())).toBe('08/12/2026 10:30');
  });

  it('returns "-" for a missing value', () => {
    expect(formatActivityMoment(null)).toBe('-');
    expect(formatActivityMoment(undefined)).toBe('-');
  });

  it('returns "-" for an invalid value', () => {
    expect(formatActivityMoment('not-a-date')).toBe('-');
  });
});
