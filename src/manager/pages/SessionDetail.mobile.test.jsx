import { screen, within, render } from '../../test/test-utils';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import SessionDetail from './SessionDetail';
import api from '../../api/axios';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// deviation: AC16 pins the RULE 7 responsive markup (table-col-mobile-only / table-col-desktop-only), so these tests query those classes.

// Builds a set log with defaults.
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

const session = {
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
      exercise: { id: 'e1', name: 'Supino reto', sets: 2, repetitions: 10, suggestedLoad: 80, restInterval: 90, prescriptionMode: 'repetitions' },
      substitutedByExerciseId: null,
      substitutedByExerciseName: null,
      setLogs: [
        setLog({ id: 'sl1', setNumber: 1, repetitions: 8, load: 80, rpe: 9, restSeconds: 75, completed: true, notes: 'Forte no fim' }),
        setLog({ id: 'sl2', setNumber: 2, repetitions: 6, load: 82 }),
      ],
      previousLog: null,
    },
  ],
};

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

// Mobile-only elements of `row` that are not inside a desktop-only cell.
const mobileLines = (row) =>
  Array.from(row.querySelectorAll('.table-col-mobile-only')).filter((element) => !element.closest('.table-col-desktop-only'));

describe('Manager SessionDetail sets on mobile', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.get.mockResolvedValue({ data: session });
  });

  it('repeats RPE, rest and notes of a set in a mobile-only line of the row', async () => {
    renderSession();
    const [firstSet] = await setRows();

    const text = mobileLines(firstSet).map((element) => element.textContent).join(' ');
    expect(text).toMatch(/RPE\s*9/);
    expect(text).toContain('75s');
    expect(text).toContain('Forte no fim');
  });

  it('keeps the desktop-only RPE, rest and notes cells for wide screens', async () => {
    renderSession();
    const [firstSet] = await setRows();

    const desktopTexts = Array.from(firstSet.querySelectorAll('td.table-col-desktop-only')).map((cell) => cell.textContent);
    expect(desktopTexts).toEqual(['9', '75s', 'Forte no fim']);
  });
});
