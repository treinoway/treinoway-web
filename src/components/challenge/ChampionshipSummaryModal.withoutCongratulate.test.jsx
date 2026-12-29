import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import ChampionshipSummaryModal from './ChampionshipSummaryModal';

// Seal line of the summary as the service sends it
const seal = (overrides) => ({
  badgeId: 'b1',
  studentId: 's1',
  displayName: 'Ana Beatriz S.',
  initials: 'AS',
  type: 'championship_100',
  level: null,
  detail: null,
  position: 1,
  tied: false,
  streak: 7,
  congratulatedAt: null,
  ...overrides,
});

// Summary of the closed weekly championship "Verão": Ana at 100% pending, Lucas at 100% congratulated, Camila with Sequência 4
const buildSummary = () => ({
  challengeId: 'c1',
  name: 'Verão',
  startDate: '2026-09-21',
  endDate: '2026-10-18',
  weeks: 4,
  closedAt: '2026-10-19T00:00:00.000Z',
  seenAt: null,
  rankedCount: 17,
  average: 82.3,
  beforeAverage: 79.4,
  fullCount: 2,
  biggestEvolution: null,
  full: [
    seal({ badgeId: 'b1', studentId: 's1', displayName: 'Ana Beatriz S.' }),
    seal({ badgeId: 'b3', studentId: 's3', displayName: 'Lucas P.', position: 2, congratulatedAt: '2026-10-20T10:00:00.000Z' }),
  ],
  others: [
    seal({ badgeId: 'b5', studentId: 's5', displayName: 'Camila R.', type: 'streak', level: 4, position: 8, streak: 5 }),
  ],
  pendingCount: 2,
});

// Renders the modal read-only: no onCongratulate nor onCongratulateAll
const renderReadOnly = () => {
  const handlers = { onViewStandings: vi.fn(), onClose: vi.fn() };
  render(<ChampionshipSummaryModal summary={buildSummary()} timeZone="America/Sao_Paulo" {...handlers} />);
  return handlers;
};

describe('ChampionshipSummaryModal without congratulate handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the seals but no Parabenizar per seal nor for everyone', () => {
    renderReadOnly();

    const dialog = screen.getByRole('dialog', { name: 'Campeonato Verão encerrado' });
    const full = within(dialog).getByRole('list', { name: 'Fecharam todas as semanas a 100%' });
    expect(within(full).getAllByRole('listitem')).toHaveLength(2);
    expect(within(full).getAllByText('Campeonato 100%')[0]).toHaveClass('badge--tag');
    expect(within(dialog).getByRole('list', { name: 'Outros selos' })).toHaveTextContent('Camila R.');
    expect(within(dialog).getByText('Sequência 4')).toHaveClass('badge--tag');

    expect(within(dialog).queryByRole('button', { name: 'Parabenizar Ana Beatriz S. pelo selo Campeonato 100%' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Parabenizar Camila R. pelo selo Sequência 4' })).not.toBeInTheDocument();
    expect(within(dialog).queryAllByRole('button', { name: /^Parabenizar/ })).toHaveLength(0);
    expect(within(dialog).queryByRole('button', { name: 'Parabenizar os 2' })).not.toBeInTheDocument();
  });

  it('keeps Ver classificação completa and Fechar', async () => {
    const user = userEvent.setup();
    const { onViewStandings, onClose } = renderReadOnly();

    await user.click(screen.getByRole('button', { name: 'Ver classificação completa' }));
    expect(onViewStandings).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
