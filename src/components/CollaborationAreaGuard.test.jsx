import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { render, screen } from '../test/test-utils';
import CollaborationAreaGuard from './CollaborationAreaGuard';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));

// Shows the current pathname so redirects can be asserted through the router.
const LocationProbe = () => <output aria-label="location">{useLocation().pathname}</output>;

// Renders the guard around the app routes, starting at `path`.
const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <CollaborationAreaGuard>
      <Routes>
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </CollaborationAreaGuard>
  </MemoryRouter>,
);

// Path the router ended on.
const currentPath = () => screen.getByLabelText('location').textContent;

// Acts inside a collaboration with the given area levels (others none).
const actWith = (levels) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions(levels) })));
};

describe('CollaborationAreaGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('while acting in an owner account', () => {
    it('redirects a page of a "none" area to the landing page of the first allowed area', () => {
      actWith({ students: 'none', anamneses: 'view', finance: 'edit' });

      renderAt('/trainer/students');

      expect(currentPath()).toBe('/trainer/anamneses');
    });

    it('follows the nav order to pick the first allowed area', () => {
      actWith({ library: 'view', finance: 'view' });

      renderAt('/trainer/challenges');

      expect(currentPath()).toBe('/trainer/routines');
    });

    it('keeps a page of an area granted with "view"', () => {
      actWith({ finance: 'view' });

      renderAt('/financeiro');

      expect(currentPath()).toBe('/financeiro');
    });

    it('keeps a page of an area granted with "edit"', () => {
      actWith({ students: 'edit' });

      renderAt('/trainer/students/s-1');

      expect(currentPath()).toBe('/trainer/students/s-1');
    });

    it("guards a student's anamneses by the anamneses area, not by students", () => {
      actWith({ students: 'edit', anamneses: 'none' });

      renderAt('/trainer/students/s-1/anamneses');

      expect(currentPath()).toBe('/trainer/students');
    });

    it('redirects owner-only pages (plan, collaborators, own dashboard) to the first allowed area', () => {
      actWith({ students: 'view' });

      renderAt('/colaboradores');

      expect(currentPath()).toBe('/trainer/students');
    });

    it('redirects the own dashboard to the first allowed area', () => {
      actWith({ feedbacks: 'view' });

      renderAt('/');

      expect(currentPath()).toBe('/trainer/student-feedbacks');
    });

    it('lands on the own profile page when no area is granted at all', () => {
      actWith({});

      renderAt('/trainer/students');

      expect(currentPath()).toBe('/profile');
    });

    it('leaves pages outside every area alone', () => {
      actWith({ students: 'view' });

      renderAt('/profile');

      expect(currentPath()).toBe('/profile');
    });
  });

  describe('while the stored collaboration is being resumed', () => {
    it('shows "Carregando..." instead of the guarded page', () => {
      mockUseCollaboration.mockReturnValue(notActing({ resuming: true }));

      renderAt('/trainer/students');

      expect(screen.getByText('Carregando...')).toBeInTheDocument();
      expect(screen.queryByLabelText('location')).not.toBeInTheDocument();
    });

    it('does not hold back pages outside every area', () => {
      mockUseCollaboration.mockReturnValue(notActing({ resuming: true }));

      renderAt('/profile');

      expect(currentPath()).toBe('/profile');
    });
  });

  describe('on the own profile (not acting)', () => {
    beforeEach(() => {
      mockUseCollaboration.mockReturnValue(notActing());
    });

    it.each(['/trainer/students', '/financeiro', '/colaboradores', '/', '/trainer/ai-assistant'])('lets %s through', (path) => {
      renderAt(path);

      expect(currentPath()).toBe(path);
    });
  });
});
