import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, renderWithRoute } from '../../test/test-utils';
import userEvent from '@testing-library/user-event';
import { KeyboardSensor, MouseSensor, PointerSensor, TouchSensor, useSensor } from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import api from '../../api/axios';
import useRoutineBuilder from '../../hooks/useRoutineBuilder';
import useRoutineDraft from '../../hooks/useRoutineDraft';
import useProtocolDraft from '../../hooks/useProtocolDraft';
import useBisetCreate from '../../hooks/useBisetCreate';
import { useToast } from '../../contexts/ToastContext';
import RoutineBuilder from './RoutineBuilder';

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useSensor: vi.fn(actual.useSensor) };
});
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

const MOVE_UP = 'Mover para cima';
const MOVE_DOWN = 'Mover para baixo';
const TOUCH_DELAY_MS = 250;
const TOUCH_TOLERANCE_PX = 5;

// Builds a minimal exercise fixture.
const makeExercise = (id, name, extra = {}) => ({
  id,
  name,
  type: 'strength',
  sets: 4,
  repetitions: { min: 8, max: 12 },
  restInterval: 60,
  hasLoad: true,
  ...extra,
});

// Builds the template-builder hook state around the given exercises (reorder resolves).
const buildState = (exercises) => ({
  loading: false,
  saving: false,
  error: null,
  data: {
    id: null,
    name: 'Rotina',
    type: '',
    trainingLevel: '',
    defaultDurationWeeks: '',
    genderOrdination: '',
    description: '',
    startDate: '',
    expirationDate: '',
    trainings: [{ id: 'training-1', name: 'Treino A', category: 'strength', weekDay: 'monday', exercises }],
  },
  student: null,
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
  reorderExercises: vi.fn().mockResolvedValue(undefined),
  saveExerciseAsTemplate: vi.fn(),
  restoreSessionTracking: vi.fn(),
  hydrateFromDraft: vi.fn(),
  loadFromTemplate: vi.fn(),
  createLocalSuperset: vi.fn(),
  dissolveLocalSuperset: vi.fn(),
  setLocalSupersetRest: vi.fn(),
});

const THREE = [
  makeExercise('ex-1', 'Supino reto'),
  makeExercise('ex-2', 'Crucifixo'),
  makeExercise('ex-3', 'Tríceps corda'),
];

const BISET = { supersetGroupId: 'group-1', supersetRestInterval: 90 };
const WITH_BISET = [
  makeExercise('ex-a', 'Agachamento'),
  makeExercise('ex-b1', 'Rosca direta', { ...BISET, supersetOrder: 1 }),
  makeExercise('ex-b2', 'Tríceps testa', { ...BISET, supersetOrder: 2 }),
  makeExercise('ex-c', 'Prancha'),
];

// Renders the template builder (new routine) with the given exercises and returns the hook state.
const renderBuilder = (exercises) => {
  const state = buildState(exercises);
  useRoutineBuilder.mockReturnValue(state);
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/routines/new', path: '/trainer/routines/new' });
  return state;
};

// Expands the training card and waits for its exercise list.
const expand = async (user) => {
  await user.click(screen.getByRole('button', { name: /Expandir treino/i }));
  await screen.findByRole('list', { name: /Exercícios/i });
};

// Opens the kebab menu of the named exercise.
const openRowMenu = async (user, name) => {
  await user.click(screen.getByRole('button', { name: `Ações de ${name}` }));
  await screen.findAllByRole('menuitem');
};

// Exercise names in the order the rows are rendered.
const rowOrder = () =>
  screen.getAllByRole('button', { name: /^Editar / }).map((row) => row.getAttribute('aria-label').replace(/^Editar /, ''));

// Activation constraint passed to useSensor for each sensor class, in call order.
const sensorCalls = () => useSensor.mock.calls.map(([sensor, options]) => ({ sensor, options: options ?? {} }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  useToast.mockReturnValue({ showToast: vi.fn() });
  useRoutineDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useProtocolDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useBisetCreate.mockReturnValue({ createBiset: vi.fn(), dissolveBiset: vi.fn(), saving: false, error: null });
  api.get.mockResolvedValue({ data: { data: [], total: 0 } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RoutineBuilder — "Mover para cima/baixo" in the exercise row menu', () => {
  it('the first exercise offers both items as row-menu items, with "Mover para cima" disabled', async () => {
    const user = userEvent.setup();
    renderBuilder(THREE);
    await expand(user);

    await openRowMenu(user, 'Supino reto');

    const up = screen.getByRole('menuitem', { name: MOVE_UP });
    const down = screen.getByRole('menuitem', { name: MOVE_DOWN });
    expect(up).toHaveClass('row-menu-item');
    expect(down).toHaveClass('row-menu-item');
    expect(up).toBeDisabled();
    expect(down).toBeEnabled();
  });

  it('the last exercise has "Mover para baixo" disabled', async () => {
    const user = userEvent.setup();
    renderBuilder(THREE);
    await expand(user);

    await openRowMenu(user, 'Tríceps corda');

    expect(screen.getByRole('menuitem', { name: MOVE_UP })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: MOVE_DOWN })).toBeDisabled();
  });

  it('"Mover para baixo" swaps the exercise with the next one and persists the new order', async () => {
    const user = userEvent.setup();
    const state = renderBuilder(THREE);
    await expand(user);

    await openRowMenu(user, 'Supino reto');
    await user.click(screen.getByRole('menuitem', { name: MOVE_DOWN }));

    await waitFor(() => expect(rowOrder()).toEqual(['Crucifixo', 'Supino reto', 'Tríceps corda']));
    expect(state.reorderExercises).toHaveBeenCalledWith('training-1', ['ex-2', 'ex-1', 'ex-3'], expect.any(Array));
  });

  it('"Mover para cima" swaps the exercise with the previous one and persists the new order', async () => {
    const user = userEvent.setup();
    const state = renderBuilder(THREE);
    await expand(user);

    await openRowMenu(user, 'Tríceps corda');
    await user.click(screen.getByRole('menuitem', { name: MOVE_UP }));

    await waitFor(() => expect(rowOrder()).toEqual(['Supino reto', 'Tríceps corda', 'Crucifixo']));
    expect(state.reorderExercises).toHaveBeenCalledWith('training-1', ['ex-1', 'ex-3', 'ex-2'], expect.any(Array));
  });

  it('rolls back the order and shows an error toast when persisting fails', async () => {
    const user = userEvent.setup();
    const showToast = vi.fn();
    useToast.mockReturnValue({ showToast });
    const state = buildState(THREE);
    state.reorderExercises.mockRejectedValue({ userMessage: 'Falha ao reordenar' });
    useRoutineBuilder.mockReturnValue(state);
    renderWithRoute(<RoutineBuilder />, { route: '/trainer/routines/new', path: '/trainer/routines/new' });
    await expand(user);

    await openRowMenu(user, 'Supino reto');
    await user.click(screen.getByRole('menuitem', { name: MOVE_DOWN }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Falha ao reordenar', 'error'));
    await waitFor(() => expect(rowOrder()).toEqual(['Supino reto', 'Crucifixo', 'Tríceps corda']));
  });

  it('a training with a single exercise offers no move items (nothing to reorder)', async () => {
    const user = userEvent.setup();
    renderBuilder([makeExercise('ex-1', 'Supino reto')]);
    await expand(user);

    await openRowMenu(user, 'Supino reto');

    expect(screen.queryByRole('menuitem', { name: MOVE_UP })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: MOVE_DOWN })).not.toBeInTheDocument();
  });
});

describe('RoutineBuilder — moving bi-sets with the row menu', () => {
  it('a bi-set member menu offers the move items as row-menu items', async () => {
    const user = userEvent.setup();
    renderBuilder(WITH_BISET);
    await expand(user);

    await openRowMenu(user, 'Tríceps testa');

    expect(screen.getByRole('menuitem', { name: MOVE_UP })).toHaveClass('row-menu-item');
    expect(screen.getByRole('menuitem', { name: MOVE_DOWN })).toHaveClass('row-menu-item');
  });

  it('"Mover para cima" on a bi-set member moves the whole bi-set above the previous exercise', async () => {
    const user = userEvent.setup();
    const state = renderBuilder(WITH_BISET);
    await expand(user);

    await openRowMenu(user, 'Rosca direta');
    await user.click(screen.getByRole('menuitem', { name: MOVE_UP }));

    await waitFor(() => expect(rowOrder()).toEqual(['Rosca direta', 'Tríceps testa', 'Agachamento', 'Prancha']));
    expect(state.reorderExercises).toHaveBeenCalledWith('training-1', ['ex-b1', 'ex-b2', 'ex-a', 'ex-c'], expect.any(Array));
  });

  it('"Mover para cima" below a bi-set jumps over the whole bi-set, keeping its members together', async () => {
    const user = userEvent.setup();
    const state = renderBuilder(WITH_BISET);
    await expand(user);

    await openRowMenu(user, 'Prancha');
    await user.click(screen.getByRole('menuitem', { name: MOVE_UP }));

    await waitFor(() => expect(rowOrder()).toEqual(['Agachamento', 'Prancha', 'Rosca direta', 'Tríceps testa']));
    expect(state.reorderExercises).toHaveBeenCalledWith('training-1', ['ex-a', 'ex-c', 'ex-b1', 'ex-b2'], expect.any(Array));
  });
});

describe('RoutineBuilder — drag sensors for touch and keyboard', () => {
  it('registers a keyboard sensor with sortable coordinates', async () => {
    const user = userEvent.setup();
    renderBuilder(THREE);
    await expand(user);

    const keyboard = sensorCalls().filter(({ sensor }) => sensor === KeyboardSensor);
    expect(keyboard.length).toBeGreaterThan(0);
    expect(keyboard.every(({ options }) => options.coordinateGetter === sortableKeyboardCoordinates)).toBe(true);
  });

  it('touch starts a drag only after a 250ms long press with 5px tolerance', async () => {
    const user = userEvent.setup();
    renderBuilder(THREE);
    await expand(user);

    const touchHandlers = sensorCalls().filter(({ sensor }) => sensor === TouchSensor || sensor === PointerSensor);
    expect(touchHandlers.length).toBeGreaterThan(0);
    touchHandlers.forEach(({ options }) => {
      expect(options.activationConstraint).toEqual(expect.objectContaining({ delay: TOUCH_DELAY_MS, tolerance: TOUCH_TOLERANCE_PX }));
    });
  });

  it('a mouse sensor, when used, keeps a small distance threshold so a click still opens the row', async () => {
    const user = userEvent.setup();
    renderBuilder(THREE);
    await expand(user);

    sensorCalls()
      .filter(({ sensor }) => sensor === MouseSensor)
      .forEach(({ options }) => expect(options.activationConstraint?.distance).toBeGreaterThan(0));
  });
});
