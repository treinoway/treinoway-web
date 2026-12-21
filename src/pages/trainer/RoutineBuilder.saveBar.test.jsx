import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, within, renderWithRoute } from '../../test/test-utils';
import userEvent from '@testing-library/user-event';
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
const NAME_HINT = 'Para salvar, informe: nome da rotina.';

const HOOK_STATE = {
  loading: false,
  saving: false,
  error: null,
  data: {
    id: null,
    name: '',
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

// Stubs matchMedia for a phone: min-width queries above the width fail, coarse pointer matches.
const stubPhone = () => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    const matches = Number.isFinite(min) ? PHONE_WIDTH >= min : /pointer:\s*coarse/.test(query);
    return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
  }));
};

// Renders the template builder in create mode (new routine).
const renderCreate = () =>
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/routines/new', path: '/trainer/routines/new' });

// The mobile save bar that holds the hint and the Salvar button.
const saveBar = () => {
  // deviation: class query; the bar is a layout container with no role, and its class is the only way to tell the mobile hint and Salvar apart from the topbar's copies.
  return document.querySelector('.builder-save-bar');
};

beforeEach(() => {
  vi.clearAllMocks();
  stubPhone();
  vi.stubGlobal('innerWidth', PHONE_WIDTH);
  vi.stubGlobal('innerHeight', 667);
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  useToast.mockReturnValue({ showToast: vi.fn() });
  useRoutineDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useProtocolDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useBisetCreate.mockReturnValue({ createBiset: vi.fn(), dissolveBiset: vi.fn(), saving: false, error: null });
  api.get.mockResolvedValue({ data: { data: [], total: 0 } });
  useRoutineBuilder.mockReturnValue({ ...HOOK_STATE });
  useProtocolBuilder.mockReturnValue({ ...HOOK_STATE });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RoutineBuilder on a phone — save bar', () => {
  it('without a name shows the hint and a disabled Salvar together inside the save bar', () => {
    renderCreate();

    const bar = saveBar();
    expect(bar).toBeInTheDocument();
    const hint = within(bar).getByRole('note');
    const save = within(bar).getByRole('button', { name: 'Salvar rotina' });
    expect(hint).toHaveTextContent(NAME_HINT);
    expect(save).toHaveTextContent('Salvar');
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription(NAME_HINT);
  });

  it('once a name is typed the hint leaves the save bar and Salvar is enabled', async () => {
    const user = userEvent.setup();
    renderCreate();

    await user.click(screen.getByText('Nomear rotina…'));
    await user.type(screen.getByRole('textbox', { name: 'Nome da rotina' }), 'Rotina Hipertrofia');

    const bar = saveBar();
    expect(within(bar).queryByRole('note')).not.toBeInTheDocument();
    expect(within(bar).queryByText(/Para salvar, informe/)).not.toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Salvar rotina' })).toBeEnabled();
  });

  it('with a name loaded from the start shows no hint and an enabled Salvar', () => {
    useRoutineBuilder.mockReturnValue({ ...HOOK_STATE, data: { ...HOOK_STATE.data, name: 'Rotina Hipertrofia' } });
    renderCreate();

    const bar = saveBar();
    expect(within(bar).queryByRole('note')).not.toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Salvar rotina' })).toBeEnabled();
  });
});
