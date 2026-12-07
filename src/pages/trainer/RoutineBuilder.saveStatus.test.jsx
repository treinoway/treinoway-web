import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, renderWithRoute } from '../../test/test-utils';
import api from '../../api/axios';
import useRoutineBuilder from '../../hooks/useRoutineBuilder';
import useProtocolBuilder from '../../hooks/useProtocolBuilder';
import useRoutineDraft from '../../hooks/useRoutineDraft';
import useProtocolDraft from '../../hooks/useProtocolDraft';
import useBisetCreate from '../../hooks/useBisetCreate';
import { useToast } from '../../contexts/ToastContext';
import RoutineBuilder from './RoutineBuilder';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { uid: 'test-uid' }, loading: false }),
}));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock('../../hooks/useRoutineBuilder');
vi.mock('../../hooks/useProtocolBuilder');
vi.mock('../../hooks/useRoutineDraft', () => ({ default: vi.fn() }));
vi.mock('../../hooks/useProtocolDraft', () => ({ default: vi.fn() }));
vi.mock('../../hooks/useBisetCreate');

const PHONE_WIDTH = 375;
const DESKTOP_WIDTH = 1280;
const DRAFT_SAVED = 'Rascunho salvo agora';
const PROTOCOL_READY = 'Rotina do aluno · Pronto para salvar';
const PROTOCOL_EDITING = 'Editando rotina do aluno';

const HOOK_STATE = {
  loading: false,
  saving: false,
  error: null,
  data: {
    id: null,
    name: 'Rotina Hipertrofia',
    type: '',
    trainingLevel: '',
    defaultDurationWeeks: '',
    genderOrdination: '',
    description: '',
    startDate: '',
    expirationDate: '',
    trainings: [{ id: 'training-1', name: 'Treino A', category: 'strength', weekDay: 'monday', exercises: [] }],
  },
  student: { id: 'student-1', firstName: 'Ana', lastName: 'Lima', email: 'ana@example.com' },
  trainingTemplates: [],
  exerciseTemplates: [],
  protocolTemplates: [],
  createdTrainingIds: [],
  junctionsAddedToImported: [],
  updateMeta: vi.fn(),
  saveRoutine: vi.fn(),
  createTraining: vi.fn(),
  importTrainingsFromLibrary: vi.fn(),
  updateTraining: vi.fn(),
  updateTrainingWeekDay: vi.fn(),
  deleteTraining: vi.fn(),
  addExercise: vi.fn(),
  addExerciseFromTemplate: vi.fn(),
  updateExercise: vi.fn(),
  deleteExercise: vi.fn(),
  saveExerciseAsTemplate: vi.fn(),
  restoreSessionTracking: vi.fn(),
  hydrateFromDraft: vi.fn(),
  loadFromTemplate: vi.fn(),
};

// Stubs matchMedia for a viewport `width` wide: min-width queries up to it match, a phone also has a coarse pointer.
const stubViewport = (width) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    const matches = Number.isFinite(min) ? width >= min : width < 768 && /pointer:\s*coarse/.test(query);
    return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
  }));
  vi.stubGlobal('innerWidth', width);
};

// Renders the protocol builder creating a routine for student-1.
const renderProtocolCreate = () =>
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/protocols/new?studentId=student-1', path: '/trainer/protocols/new' });

// Renders the protocol builder editing protocol proto-1.
const renderProtocolEdit = () =>
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/protocols/proto-1/edit', path: '/trainer/protocols/:id/edit' });

// Renders the read-only protocol view of proto-1.
const renderProtocolView = () =>
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/protocols/proto-1', path: '/trainer/protocols/:id' });

// Renders the template builder (new routine).
const renderTemplate = () =>
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/routines/new', path: '/trainer/routines/new' });

beforeEach(() => {
  vi.clearAllMocks();
  stubViewport(PHONE_WIDTH);
  vi.stubGlobal('innerHeight', 667);
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  useToast.mockReturnValue({ showToast: vi.fn() });
  useRoutineDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useProtocolDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useBisetCreate.mockReturnValue({ createBiset: vi.fn(), dissolveBiset: vi.fn(), saving: false, error: null });
  api.get.mockResolvedValue({ data: { data: [], total: 0 } });
  useRoutineBuilder.mockReturnValue({ ...HOOK_STATE });
  useProtocolBuilder.mockReturnValue({ ...HOOK_STATE, data: { ...HOOK_STATE.data, id: 'proto-1' } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RoutineBuilder on a phone — save status badge in protocol mode', () => {
  it('shows "Rascunho salvo agora" once, as a success tag badge, after the protocol draft saves', () => {
    useProtocolDraft.mockReturnValue({ lastSaved: new Date().toISOString(), clearDraft: vi.fn() });
    renderProtocolCreate();

    const status = screen.getByText(DRAFT_SAVED);
    // deviation: the save status has no role; its Badge markup is asserted by class (DS Badge = span.badge--tag).
    expect(status).toHaveClass('badge', 'badge--tag', 'badge--success');
  });

  it('shows "Rotina do aluno · Pronto para salvar" once, as a neutral badge, before any draft is saved', () => {
    renderProtocolCreate();

    expect(screen.getByText(PROTOCOL_READY)).toHaveClass('badge', 'badge--neutral');
  });

  it('shows "Editando rotina do aluno" once when editing a student routine', () => {
    renderProtocolEdit();

    expect(screen.getAllByText(PROTOCOL_EDITING)).toHaveLength(1);
  });

  it('shows no save status in the read-only protocol view', () => {
    useProtocolDraft.mockReturnValue({ lastSaved: new Date().toISOString(), clearDraft: vi.fn() });
    renderProtocolView();

    expect(screen.getByText('Visualizando rotina')).toBeInTheDocument();
    expect(screen.queryByText(DRAFT_SAVED)).not.toBeInTheDocument();
    expect(screen.queryByText(PROTOCOL_READY)).not.toBeInTheDocument();
    expect(screen.queryByText(PROTOCOL_EDITING)).not.toBeInTheDocument();
  });

  it('shows the template draft status exactly once (no hidden desktop copy)', () => {
    useRoutineDraft.mockReturnValue({ lastSaved: new Date().toISOString(), clearDraft: vi.fn() });
    renderTemplate();

    expect(screen.getAllByText(DRAFT_SAVED)).toHaveLength(1);
  });
});

describe('RoutineBuilder on desktop — save status badge', () => {
  it('shows the protocol save status exactly once (no mobile copy)', () => {
    stubViewport(DESKTOP_WIDTH);
    renderProtocolCreate();

    expect(screen.getAllByText(PROTOCOL_READY)).toHaveLength(1);
  });

  it('shows no save status in the read-only protocol view', () => {
    stubViewport(DESKTOP_WIDTH);
    renderProtocolView();

    expect(screen.queryByText(PROTOCOL_READY)).not.toBeInTheDocument();
  });
});
