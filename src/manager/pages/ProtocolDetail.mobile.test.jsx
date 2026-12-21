import { screen, within, render } from '../../test/test-utils';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtocolDetail from './ProtocolDetail';
import api from '../../api/axios';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// deviation: AC16 pins the RULE 7 responsive markup (table-col-mobile-only / table-col-desktop-only), so these tests query those classes.

const protocol = {
  id: 'p1',
  name: 'Hipertrofia A',
  trainerName: 'Ana Silva',
  assigneeName: 'Maria Aluna',
  startDate: '2026-10-01',
  endDate: '2026-11-01',
  trainings: [
    {
      id: 'tr1',
      name: 'Treino A - Peito',
      exercises: [
        {
          id: 'e1',
          name: 'Supino reto',
          order: 1,
          sets: 4,
          repetitions: [10, 10, 8, 8],
          hasLoad: true,
          suggestedLoad: 40,
          restInterval: 90,
          notes: 'Controle a descida',
        },
        {
          id: 'e2',
          name: 'Crucifixo',
          order: 2,
          sets: 3,
          repetitions: [12, 12, 12],
          hasLoad: true,
          suggestedLoad: 12,
          restInterval: 60,
          notes: null,
        },
      ],
    },
  ],
};

// Renders the protocol page at its route.
const renderProtocol = () =>
  render(
    <MemoryRouter initialEntries={['/manager/protocols/p1']}>
      <Routes>
        <Route path="/manager/protocols/:protocolId" element={<ProtocolDetail />} />
      </Routes>
    </MemoryRouter>
  );

// Main (first) cell of the exercise row whose name is `name`.
const mainCellOf = (name) => within(screen.getByText(name).closest('tr')).getAllByRole('cell')[0];

// Text of the mobile-only elements inside `cell`, joined with spaces.
const mobileOnlyText = (cell) =>
  Array.from(cell.querySelectorAll('.table-col-mobile-only'))
    .map((element) => element.textContent)
    .join(' ');

describe('Manager ProtocolDetail on mobile', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.get.mockResolvedValue({ data: protocol });
  });

  it('repeats the rest interval and notes under the exercise name', async () => {
    renderProtocol();
    await screen.findByText('Supino reto');

    const text = mobileOnlyText(mainCellOf('Supino reto'));
    expect(text).toContain('90s');
    expect(text).toContain('Controle a descida');
  });

  it('repeats the rest interval of an exercise without notes', async () => {
    renderProtocol();
    await screen.findByText('Crucifixo');

    expect(mobileOnlyText(mainCellOf('Crucifixo'))).toContain('60s');
  });

  it('keeps the mobile line out of the desktop-only columns', async () => {
    renderProtocol();
    await screen.findByText('Supino reto');

    const mobileLine = mainCellOf('Supino reto').querySelector('.table-col-mobile-only');
    expect(mobileLine).not.toBeNull();
    expect(mobileLine.closest('.table-col-desktop-only')).toBeNull();
  });
});
