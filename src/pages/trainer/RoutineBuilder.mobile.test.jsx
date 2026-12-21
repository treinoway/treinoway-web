import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, renderWithRoute } from '../../test/test-utils';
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
const POPOVER_WIDTH = 192;
const DESKTOP_ONLY_ACTIONS = '.builder-topbar-actions--responsive';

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

// Stubs matchMedia for a phone: min-width queries above the width fail, coarse pointer matches.
const stubPhone = () => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    const matches = Number.isFinite(min) ? PHONE_WIDTH >= min : /pointer:\s*coarse/.test(query);
    return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
  }));
};

// Renders the template builder (new routine).
const renderTemplate = () =>
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/routines/new', path: '/trainer/routines/new' });

// Renders the protocol builder in edit mode (identity strip with date chips).
const renderProtocolEdit = () =>
  renderWithRoute(<RoutineBuilder />, { route: '/trainer/protocols/proto-1/edit', path: '/trainer/protocols/:id/edit' });

// Places `trigger` near the right edge of a 375px viewport.
const anchorNearRightEdge = (trigger) => {
  const rect = { left: 300, right: 360, top: 60, bottom: 92, width: 60, height: 32, x: 300, y: 60 };
  trigger.getBoundingClientRect = () => ({ ...rect, toJSON: () => rect });
};

// Left edge (px) the anchored popover was given, from --popover-left or derived from --popover-right.
const popoverLeft = (popover) => {
  const left = popover.style.getPropertyValue('--popover-left');
  if (left) return parseFloat(left);
  const right = parseFloat(popover.style.getPropertyValue('--popover-right'));
  return PHONE_WIDTH - right - POPOVER_WIDTH;
};

let offsetWidthSpy;

beforeEach(() => {
  vi.clearAllMocks();
  stubPhone();
  vi.stubGlobal('innerWidth', PHONE_WIDTH);
  vi.stubGlobal('innerHeight', 667);
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  offsetWidthSpy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(POPOVER_WIDTH);
  useToast.mockReturnValue({ showToast: vi.fn() });
  useRoutineDraft.mockReturnValue({ lastSaved: new Date().toISOString(), clearDraft: vi.fn() });
  useProtocolDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useBisetCreate.mockReturnValue({ createBiset: vi.fn(), dissolveBiset: vi.fn(), saving: false, error: null });
  api.get.mockResolvedValue({ data: { data: [], total: 0 } });
  useRoutineBuilder.mockReturnValue({ ...HOOK_STATE });
  useProtocolBuilder.mockReturnValue({ ...HOOK_STATE });
});

afterEach(() => {
  offsetWidthSpy.mockRestore();
  vi.unstubAllGlobals();
});

describe('RoutineBuilder on a phone — save status', () => {
  it('shows "Rascunho salvo" outside the desktop-only action group', () => {
    renderTemplate();

    const statuses = screen.getAllByText(/^Rascunho salvo agora$/);
    const visibleOnPhone = statuses.filter((status) => !status.closest(DESKTOP_ONLY_ACTIONS) && !status.closest('[aria-hidden="true"]'));
    expect(visibleOnPhone).toHaveLength(1);
  });
});

describe('RoutineBuilder on a phone — identity chip popovers stay inside the viewport', () => {
  it('the option popover opened near the right edge is clamped inside 375px', async () => {
    const user = userEvent.setup();
    renderTemplate();
    const trigger = screen.getByRole('button', { name: 'Definir Gênero' });
    anchorNearRightEdge(trigger);

    await user.click(trigger);

    const left = popoverLeft(screen.getByRole('listbox', { name: 'Escolher Gênero' }));
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left + POPOVER_WIDTH).toBeLessThanOrEqual(PHONE_WIDTH);
  });

  it('the date popover opened near the right edge is clamped inside 375px', async () => {
    const user = userEvent.setup();
    renderProtocolEdit();
    const trigger = screen.getByRole('button', { name: 'Definir Data fim' });
    anchorNearRightEdge(trigger);

    await user.click(trigger);

    const left = popoverLeft(screen.getByRole('dialog', { name: 'Definir Data fim' }));
    expect(left).toBeGreaterThanOrEqual(0);
    expect(left + POPOVER_WIDTH).toBeLessThanOrEqual(PHONE_WIDTH);
  });
});
