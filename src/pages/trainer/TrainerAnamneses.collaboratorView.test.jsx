import { screen } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import TrainerAnamneses from './TrainerAnamneses';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { actingAs, makeCollaboration, makePermissions, notActing } from '../../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const ANAMNESIS = {
  id: 'anamnesis-1',
  title: 'Anamnese Saúde Geral',
  description: null,
  isGeneral: false,
  parentId: null,
  version: 1,
  sections: [],
  updatedAt: '2026-04-08T10:00:00Z',
  createdAt: '2026-03-01T10:00:00Z',
};

// Acts inside a collaboration whose anamneses access is `level`.
const actWithAnamneses = (level) => {
  mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ anamneses: level }) })));
};

// Renders Anamneses and waits for the anamnesis row.
const renderPage = async () => {
  renderWithRouter(<TrainerAnamneses />, { route: '/trainer/anamneses' });
  await screen.findByText(ANAMNESIS.title);
};

describe('Anamneses while acting as a collaborator (criterion 25)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockResolvedValue({ data: [ANAMNESIS] });
  });

  it('hides "Nova anamnese" with anamneses: view', async () => {
    actWithAnamneses('view');
    await renderPage();

    expect(screen.queryByRole('button', { name: /Nova anamnese/ })).not.toBeInTheDocument();
  });

  it('shows "Nova anamnese" with anamneses: edit', async () => {
    actWithAnamneses('edit');
    await renderPage();

    expect(screen.getByRole('button', { name: /Nova anamnese/ })).toBeInTheDocument();
  });

  it('shows it on the own profile', async () => {
    mockUseCollaboration.mockReturnValue(notActing());
    await renderPage();

    expect(screen.getByRole('button', { name: /Nova anamnese/ })).toBeInTheDocument();
  });
});
