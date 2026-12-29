import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import ProtocolTemplates from './ProtocolTemplates';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const ROUTINE = { id: 1, name: 'Modelo Força', defaultDurationWeeks: 12, trainingLevel: 'intermediate', type: 'strength', scheduleTemplatesCount: 3 };

// Acts inside a collaboration whose library access is `level`.
const actWithLibrary = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ library: level }) })));
};

// Renders Rotinas and waits for the routine row.
const renderPage = async () => {
  renderWithRouter(<ProtocolTemplates />, { route: '/trainer/routines' });
  await screen.findByText(ROUTINE.name);
};

describe('Rotinas while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockImplementation((url) => Promise.resolve(url === '/trainer/protocol-templates'
      ? { data: { data: [ROUTINE], total: 1, page: 1, limit: 20 } }
      : { data: [] }));
  });

  it('hides "Nova rotina" and the row actions with library: view', async () => {
    actWithLibrary('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /Nova rotina/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Ações da rotina ${ROUTINE.name}` })).not.toBeInTheDocument();
  });

  it('shows "Nova rotina" and the row actions with library: edit', async () => {
    actWithLibrary('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /Nova rotina/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Ações da rotina ${ROUTINE.name}` })).toBeInTheDocument();
  });

  it('shows them on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /Nova rotina/ })).toBeInTheDocument();
  });
});
