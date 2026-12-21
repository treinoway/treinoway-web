import { screen, within, render } from '../../test/test-utils';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import SessionDetail from './SessionDetail';
import api from '../../api/axios';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// deviation: RULE 7 pins the responsive markup (table-col-mobile-only / table-col-desktop-only), so these tests query those classes.

// Builds a set log with defaults (no RPE, rest or notes).
const setLog = (overrides) => ({
  id: 'sl',
  setNumber: 1,
  repetitions: 10,
  load: null,
  duration: null,
  rpe: null,
  restSeconds: null,
  completed: true,
  notes: null,
  ...overrides,
});

// Session with one exercise whose logged sets are `setLogs`.
const sessionWith = (setLogs) => ({
  id: 's1',
  status: 'completed',
  startedAt: '2026-10-06T12:00:00.000Z',
  finishedAt: '2026-10-06T13:00:00.000Z',
  durationSec: 3600,
  notes: null,
  deletedAt: null,
  training: { id: 'tr1', name: 'Treino A - Peito' },
  student: { id: 'u2', firstName: 'Maria', lastName: 'Aluna', email: 'maria@example.com' },
  exerciseLogs: [
    {
      id: 'el1',
      order: 1,
      status: 'completed',
      notes: null,
      exercise: { id: 'e1', name: 'Supino reto', sets: 4, repetitions: 10, suggestedLoad: 80, restInterval: 90, prescriptionMode: 'repetitions' },
      substitutedByExerciseId: null,
      substitutedByExerciseName: null,
      setLogs,
      previousLog: null,
    },
  ],
});

// Renders the session page at its route.
const renderSession = () =>
  render(
    <MemoryRouter initialEntries={['/manager/sessions/s1']}>
      <Routes>
        <Route path="/manager/sessions/:sessionId" element={<SessionDetail />} />
      </Routes>
    </MemoryRouter>
  );

// Body rows of the logged-sets table of the first exercise.
const setRows = async () => {
  await screen.findByRole('heading', { level: 1, name: 'Treino A - Peito' });
  const [, ...rows] = within(screen.getByRole('table')).getAllByRole('row');
  return rows;
};

// Texts of the mobile-only elements of `row` that are not inside a desktop-only cell.
const mobileTexts = (row) =>
  Array.from(row.querySelectorAll('.table-col-mobile-only'))
    .filter((element) => !element.closest('.table-col-desktop-only'))
    .map((element) => element.textContent);

describe('Manager SessionDetail mobile details of a set', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.get.mockResolvedValue({
      data: sessionWith([
        setLog({ id: 'sl1', setNumber: 1 }),
        setLog({ id: 'sl2', setNumber: 2, rpe: 8 }),
        setLog({ id: 'sl3', setNumber: 3, restSeconds: 60 }),
        setLog({ id: 'sl4', setNumber: 4, notes: 'Pegada aberta' }),
      ]),
    });
  });

  it('renders no mobile details line when the set has no RPE, rest or notes', async () => {
    renderSession();
    const [bareSet] = await setRows();

    expect(mobileTexts(bareSet)).toEqual([]);
  });

  it('renders only the RPE when the set has RPE but no rest or notes', async () => {
    renderSession();
    const [, rpeOnlySet] = await setRows();

    expect(mobileTexts(rpeOnlySet)).toEqual(['RPE 8']);
    expect(mobileTexts(rpeOnlySet).join(' ')).not.toContain('Descanso');
  });

  it('renders only the rest when the set has rest but no RPE or notes', async () => {
    renderSession();
    const [, , restOnlySet] = await setRows();

    expect(mobileTexts(restOnlySet)).toEqual(['Descanso 60s']);
  });

  it('renders only the notes line when the set has notes but no RPE or rest', async () => {
    renderSession();
    const [, , , notesOnlySet] = await setRows();

    expect(mobileTexts(notesOnlySet)).toEqual(['Pegada aberta']);
  });
});
