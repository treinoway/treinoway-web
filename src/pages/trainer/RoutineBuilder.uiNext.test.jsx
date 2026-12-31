import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '../../test/test-utils';
import api from '../../api/axios';
import useRoutineBuilder from '../../hooks/useRoutineBuilder';
import useProtocolBuilder from '../../hooks/useProtocolBuilder';
import useRoutineDraft from '../../hooks/useRoutineDraft';
import useProtocolDraft from '../../hooks/useProtocolDraft';
import useBisetCreate from '../../hooks/useBisetCreate';
import { useToast } from '../../contexts/ToastContext';
import { UiVersionProvider } from '../../contexts/UiVersionContext';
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

const UI_VERSION_KEY = 'treinoway:uiVersion';
const DESKTOP_WIDTH = 1440;
const COLUMN_LABELS = ['Séries', 'Reps', 'Carga', 'Descanso'];

const SUPINO = {
  id: 'ex-1', name: 'Supino reto', type: 'strength', sets: 4,
  repetitions: { min: 8, max: 12 }, restInterval: 45, hasLoad: true, suggestedLoad: 36,
};
const ROSCA = {
  id: 'ex-2', name: 'Rosca direta', type: 'strength', sets: 3,
  repetitions: { min: 10, max: 10 }, restInterval: 30, hasLoad: true, suggestedLoad: 14,
};
const PRANCHA = {
  id: 'ex-3', name: 'Prancha', type: 'strength', prescriptionMode: 'duration', sets: 2,
  duration: 50, repetitions: null, restInterval: 20, hasLoad: false,
};
const BISET = { supersetGroupId: 'group-1', supersetRestInterval: 90 };

const PEITO = { id: 'training-1', name: 'Peito', category: 'strength', weekDay: 'monday', exercises: [SUPINO, ROSCA, PRANCHA] };
const COSTAS = { id: 'training-2', name: 'Costas', category: 'strength', weekDay: 'wednesday', exercises: [{ ...ROSCA, id: 'ex-9', name: 'Remada' }] };

const ROUTES = {
  studentEdit: ['/trainer/protocols/proto-1/edit', '/trainer/protocols/:id/edit'],
  studentView: ['/trainer/protocols/proto-1', '/trainer/protocols/:id'],
  libraryNew: ['/trainer/routines/new', '/trainer/routines/new'],
};

let showToast;
let routine;
let bisetApi;

// Builds a fresh hook result, shared by the student and library modes.
const makeRoutine = (trainings = [PEITO, COSTAS]) => ({
  loading: false,
  saving: false,
  error: null,
  data: {
    id: 'proto-1', name: 'Hipertrofia', type: '', trainingLevel: '', defaultDurationWeeks: '',
    genderOrdination: '', description: '', startDate: '2026-05-01', expirationDate: '',
    assigneeId: 'student-1', trainings,
  },
  student: { id: 'student-1', firstName: 'Ana', lastName: 'Lima', email: 'ana@example.com' },
  trainingTemplates: [],
  exerciseTemplates: [],
  protocolTemplates: [],
  createdTrainingIds: [],
  junctionsAddedToImported: [],
  updateMeta: vi.fn(),
  saveRoutine: vi.fn().mockResolvedValue({ id: 'proto-1' }),
  createTraining: vi.fn().mockResolvedValue({ id: 'training-new' }),
  importTrainingsFromLibrary: vi.fn(),
  updateTraining: vi.fn(),
  updateTrainingWeekDay: vi.fn(),
  deleteTraining: vi.fn(),
  addExercise: vi.fn().mockResolvedValue({ id: 'ex-new' }),
  addExerciseFromTemplate: vi.fn(),
  updateExercise: vi.fn().mockResolvedValue({}),
  deleteExercise: vi.fn().mockResolvedValue(undefined),
  restoreSessionTracking: vi.fn(),
  hydrateFromDraft: vi.fn(),
  loadFromTemplate: vi.fn(),
  refetchTrainingExercises: vi.fn().mockResolvedValue(undefined),
});

// Makes both builder hooks return a routine with the given trainings.
const useTrainings = (trainings) => {
  routine = makeRoutine(trainings);
  useRoutineBuilder.mockReturnValue(routine);
  useProtocolBuilder.mockReturnValue(routine);
};

// Shows the current path once the builder navigates away.
const LocationProbe = () => <p>{`Rota: ${useLocation().pathname}`}</p>;

// Renders the builder in one of the ROUTES modes, with the stored UI version.
const renderBuilder = (mode, uiVersion = 'next') => {
  if (uiVersion) localStorage.setItem(UI_VERSION_KEY, uiVersion);
  const [route, path] = ROUTES[mode];
  return render(
    <UiVersionProvider>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={<RoutineBuilder />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </UiVersionProvider>
  );
};

// The accordion header of a training, by training name.
const trainingHeader = (name) =>
  screen.getAllByRole('button', { name: new RegExp(name) }).find((el) => el.hasAttribute('aria-controls'));

// Opens a training and returns its exercise list.
const openTraining = async (user, name = 'Peito') => {
  await user.click(trainingHeader(name));
  return screen.findByRole('list', { name: 'Exercícios' });
};

// The labelled value (group named by its column) of an exercise row.
const valueOf = (row, label) => within(row).getByRole('group', { name: label });

// Names of the buttons on screen that belong to `names`, in document order.
const orderOf = (names) =>
  screen.getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent.trim())
    .filter((name) => names.includes(name));

// Stubs matchMedia for a desktop viewport.
const stubDesktop = () => {
  vi.stubGlobal('innerWidth', DESKTOP_WIDTH);
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    return {
      matches: Number.isFinite(min) && DESKTOP_WIDTH >= min,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
  }));
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  stubDesktop();
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  showToast = vi.fn();
  bisetApi = {
    createBiset: vi.fn().mockResolvedValue({ supersetGroupId: 'group-new', members: [] }),
    dissolveBiset: vi.fn().mockResolvedValue(undefined),
    updateRest: vi.fn().mockResolvedValue(undefined),
    saving: false,
    error: null,
  };
  useToast.mockReturnValue({ showToast });
  useRoutineDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useProtocolDraft.mockReturnValue({ lastSaved: null, clearDraft: vi.fn() });
  useBisetCreate.mockReturnValue(bisetApi);
  api.get.mockResolvedValue({ data: { data: [], total: 0 } });
  useTrainings();
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.ui;
});

describe('RoutineBuilder next — exercise values in columns', () => {
  it('shows the four column headers once, only while a training is open', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');
    COLUMN_LABELS.forEach((label) => expect(screen.queryByText(label)).not.toBeInTheDocument());

    await openTraining(user);
    COLUMN_LABELS.forEach((label) => expect(screen.getAllByText(label)).toHaveLength(1));

    await user.click(trainingHeader('Peito'));
    COLUMN_LABELS.forEach((label) => expect(screen.queryByText(label)).not.toBeInTheDocument());
  });

  it.each(['studentEdit', 'libraryNew'])('gives each row its own labelled values (%s)', async (mode) => {
    const user = userEvent.setup();
    renderBuilder(mode);
    await openTraining(user);

    const supino = screen.getByRole('button', { name: 'Editar Supino reto' });
    expect(valueOf(supino, 'Séries')).toHaveTextContent(/^4$/);
    expect(valueOf(supino, 'Reps')).toHaveTextContent(/^8\s?(–|a)\s?12$/);
    expect(valueOf(supino, 'Carga')).toHaveTextContent(/^36 kg$/);
    expect(valueOf(supino, 'Descanso')).toHaveTextContent(/^45\s?s$/);

    const rosca = screen.getByRole('button', { name: 'Editar Rosca direta' });
    expect(valueOf(rosca, 'Séries')).toHaveTextContent(/^3$/);
    expect(valueOf(rosca, 'Reps')).toHaveTextContent(/^10$/);
    expect(valueOf(rosca, 'Carga')).toHaveTextContent(/^14 kg$/);
    expect(valueOf(rosca, 'Descanso')).toHaveTextContent(/^30\s?s$/);
  });

  it('shows the same labelled values in the read-only view', async () => {
    const user = userEvent.setup();
    renderBuilder('studentView');
    const list = await openTraining(user);

    const [supino] = within(list).getAllByRole('listitem');
    expect(supino).toHaveTextContent('Supino reto');
    expect(valueOf(supino, 'Séries')).toHaveTextContent(/^4$/);
    expect(valueOf(supino, 'Carga')).toHaveTextContent(/^36 kg$/);
  });

  it('keeps the duration of a timed exercise under Reps and invents no load', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');
    await openTraining(user);

    const prancha = screen.getByRole('button', { name: 'Editar Prancha' });
    expect(valueOf(prancha, 'Séries')).toHaveTextContent(/^2$/);
    expect(valueOf(prancha, 'Reps')).toHaveTextContent(/^50\s?s(eg)?$/);
    expect(valueOf(prancha, 'Descanso')).toHaveTextContent(/^20\s?s$/);
    expect(prancha).not.toHaveTextContent(/kg|null|undefined|NaN/);
  });

  it('gives bi-set members labelled values without their own rest, which belongs to the round', async () => {
    useTrainings([{ ...PEITO, exercises: [{ ...SUPINO, ...BISET, supersetOrder: 0 }, { ...ROSCA, ...BISET, supersetOrder: 1 }] }]);
    const user = userEvent.setup();
    renderBuilder('studentEdit');
    await openTraining(user);

    const block = screen.getByRole('group', { name: 'Bi-set' });
    expect(within(block).getByLabelText('Descanso da rodada')).toHaveValue(90);
    const supino = within(block).getByRole('button', { name: 'Editar Supino reto' });
    expect(valueOf(supino, 'Séries')).toHaveTextContent(/^4$/);
    expect(valueOf(supino, 'Carga')).toHaveTextContent(/^36 kg$/);
    expect(supino).not.toHaveTextContent(/45\s?s/);
  });
});

describe('RoutineBuilder next — same arrangement and flows as today', () => {
  it('student mode keeps the topbar order with Concluir last, the identity fields and the weekday strip', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');

    expect(screen.getByRole('radiogroup', { name: 'Formulários' })).toBeInTheDocument();
    const actions = ['Resumo', 'Importar de template', 'Cancelar', 'Concluir'];
    expect(orderOf(actions)).toEqual(actions);
    ['Tipo', 'Nível', 'Data início', 'Data fim', 'Gênero'].forEach((field) =>
      expect(screen.getByRole('button', { name: `Definir ${field}` })).toBeInTheDocument());

    const summary = screen.getByRole('region', { name: 'Resumo da rotina' });
    expect(within(summary).getAllByRole('button').map((day) => day.textContent)).toEqual(['Seg', 'Qua']);
    await user.click(within(summary).getByRole('button', { name: 'Qua' }));
    expect(trainingHeader('Costas')).toHaveAttribute('aria-expanded', 'true');
  });

  it('library mode keeps its own topbar and fields, and choosing a level updates the routine', async () => {
    const user = userEvent.setup();
    renderBuilder('libraryNew');

    const saveNames = orderOf(['Resumo', 'Importar de template', 'Cancelar', 'Salvar rotina']);
    expect(saveNames.slice(0, 3)).toEqual(['Resumo', 'Cancelar', 'Salvar rotina']);
    expect(screen.getByRole('button', { name: 'Definir Duração' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Definir Data início' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Definir Nível' }));
    await user.click(await screen.findByRole('option', { name: 'Intermediário' }));
    expect(routine.updateMeta).toHaveBeenCalledWith({ trainingLevel: 'intermediate' });
  });

  it('opens one training at a time and closes it again', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');

    await openTraining(user, 'Peito');
    await user.click(trainingHeader('Costas'));
    expect(trainingHeader('Peito')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Editar Remada' })).toBeInTheDocument();

    await user.click(trainingHeader('Costas'));
    expect(screen.queryByRole('list', { name: 'Exercícios' })).not.toBeInTheDocument();
  });

  it('adds a training and an exercise through the same dialogs', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');

    await user.click(screen.getByRole('button', { name: 'Adicionar treino' }));
    const trainingDialog = await screen.findByRole('dialog', { name: 'Novo treino' });
    await user.type(within(trainingDialog).getByLabelText(/Nome do treino/), 'Pernas');
    await user.selectOptions(within(trainingDialog).getByLabelText(/Categoria/), 'strength');
    await user.click(within(trainingDialog).getByRole('button', { name: /Adicionar e abrir/ }));
    await waitFor(() => expect(routine.createTraining).toHaveBeenCalledWith(expect.objectContaining({ name: 'Pernas', category: 'strength' })));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await openTraining(user);
    await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }));
    const exerciseDialog = await screen.findByRole('dialog', { name: 'Novo exercício' });
    await user.click(within(exerciseDialog).getByRole('tab', { name: /Criar novo/ }));
    await user.type(within(exerciseDialog).getByLabelText(/Nome/), 'Leg press');
    await user.type(within(exerciseDialog).getByLabelText(/Repetições mínimas/), '10');
    await user.type(within(exerciseDialog).getByLabelText(/Repetições máximas/), '15');
    await user.click(within(exerciseDialog).getByRole('button', { name: /Salvar exercício/ }));
    await waitFor(() => expect(routine.addExercise).toHaveBeenCalledWith('training-1', expect.objectContaining({ name: 'Leg press' })));
  });

  it('edits an exercise from its row, by click', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');
    await openTraining(user);

    await user.click(screen.getByRole('button', { name: 'Editar Supino reto' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar exercício' });
    const name = within(dialog).getByLabelText(/Nome/);
    expect(name).toHaveValue('Supino reto');
    await user.clear(name);
    await user.type(name, 'Supino inclinado');
    await user.click(within(dialog).getByRole('button', { name: /Salvar alterações/ }));
    await waitFor(() => expect(routine.updateExercise).toHaveBeenCalledWith('training-1', 'ex-1', expect.objectContaining({ name: 'Supino inclinado' })));
  });

  it('keeps the row menu, and Remover deletes only after confirmation', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');
    await openTraining(user);

    await user.click(screen.getByRole('button', { name: 'Ações de Supino reto' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent))
      .toEqual(['Adicionar substituto', 'Mover para cima', 'Mover para baixo', 'Remover']);
    await user.click(screen.getByRole('menuitem', { name: 'Remover' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    expect(routine.deleteExercise).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Ações de Supino reto' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remover' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(routine.deleteExercise).toHaveBeenCalledWith('training-1', 'ex-1'));
  });

  it('creates a bi-set from two selected rows', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit');
    await openTraining(user);

    await user.click(screen.getByRole('button', { name: 'Criar bi-set' }));
    const bar = await screen.findByRole('toolbar', { name: /Seleção de exercícios/ });
    await user.click(screen.getAllByRole('button', { name: 'Selecionar Supino reto' })[0]);
    await user.click(screen.getAllByRole('button', { name: 'Selecionar Rosca direta' })[0]);
    await user.click(within(bar).getByRole('button', { name: 'Criar bi-set' }));

    await waitFor(() => expect(bisetApi.createBiset).toHaveBeenCalledWith(['ex-1', 'ex-2'], { trainingId: 'training-1' }));
  });

  it('Cancelar leaves without saving; Concluir saves and opens the student routine', async () => {
    const user = userEvent.setup();
    const { unmount } = renderBuilder('libraryNew');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('Rota: /trainer/routines')).toBeInTheDocument();
    expect(routine.saveRoutine).not.toHaveBeenCalled();
    unmount();

    renderBuilder('studentEdit');
    await user.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(await screen.findByText('Rota: /trainer/protocols/proto-1')).toBeInTheDocument();
    expect(routine.saveRoutine).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith('Rotina atualizada.', 'success');
  });

  it('a failed library save shows the error and stays on the builder', async () => {
    routine.saveRoutine.mockRejectedValue({ userMessage: 'Não foi possível salvar.' });
    const user = userEvent.setup();
    renderBuilder('libraryNew');

    await user.click(screen.getAllByRole('button', { name: 'Salvar rotina' })[0]);
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível salvar.', 'error'));
    expect(routine.saveRoutine).toHaveBeenCalledWith(expect.objectContaining({ name: 'Hipertrofia' }), [PEITO, COSTAS]);
    expect(screen.getByRole('region', { name: 'Resumo da rotina' })).toBeInTheDocument();
  });
});

describe('RoutineBuilder classic — unchanged', () => {
  it('without the choice keeps the single prescription line and adds no columns', async () => {
    const user = userEvent.setup();
    renderBuilder('studentEdit', null);
    await openTraining(user);

    const supino = screen.getByRole('button', { name: 'Editar Supino reto' });
    expect(supino).toHaveTextContent('Força · 4x8–12 · 36 kg · Descanso: 45s');
    expect(within(supino).queryByRole('group')).not.toBeInTheDocument();
    COLUMN_LABELS.forEach((label) => expect(screen.queryByText(label)).not.toBeInTheDocument());
  });
});
