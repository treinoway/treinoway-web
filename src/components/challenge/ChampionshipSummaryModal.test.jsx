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

// Summary of the closed weekly championship "Verão": 3 at 100%, Eduarda with Maior evolução, Camila with Sequência 4
const buildSummary = (overrides = {}) => ({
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
  fullCount: 3,
  biggestEvolution: { rise: 17, students: [{ studentId: 's4', displayName: 'Eduarda P.', initials: 'EP', before: 71, after: 88 }] },
  full: [
    seal({ badgeId: 'b1', studentId: 's1', displayName: 'Ana Beatriz S.', position: 1, streak: 7 }),
    seal({ badgeId: 'b2', studentId: 's2', displayName: 'Bruno M.', position: 2, tied: true, streak: 3 }),
    seal({ badgeId: 'b3', studentId: 's3', displayName: 'Lucas P.', position: 2, tied: true, streak: 3, congratulatedAt: '2026-10-20T10:00:00.000Z' }),
  ],
  others: [
    seal({ badgeId: 'b4', studentId: 's4', displayName: 'Eduarda P.', type: 'biggest_evolution', detail: { before: 71, after: 88, rise: 17 }, position: 9, streak: 0 }),
    seal({ badgeId: 'b5', studentId: 's5', displayName: 'Camila R.', type: 'streak', level: 4, position: 8, streak: 5 }),
    seal({ badgeId: 'b6', studentId: 's6', displayName: 'Paula G.', type: 'podium', detail: { position: 3 }, position: 3, streak: 1 }),
    seal({ badgeId: 'b7', studentId: 's7', displayName: 'Thiago B.', type: 'milestone', level: 10, position: 10, streak: 0 }),
  ],
  pendingCount: 6,
  ...overrides,
});

// Renders the modal with spies for every action
const renderModal = (props = {}) => {
  const handlers = { onCongratulate: vi.fn(), onCongratulateAll: vi.fn(), onViewStandings: vi.fn(), onClose: vi.fn() };
  const view = render(<ChampionshipSummaryModal summary={buildSummary()} timeZone="America/Sao_Paulo" {...handlers} {...props} />);
  return { ...handlers, ...view };
};

// The list item of a seal line, by the student name
const lineOf = (list, name) => within(list).getByText(name).closest('li');

describe('ChampionshipSummaryModal', () => {
  it('GAM-29 shows the participants average, the N weeks before, the 100% count and the biggest evolution', () => {
    const { container } = renderModal();

    const dialog = screen.getByRole('dialog', { name: 'Campeonato Verão encerrado' });
    expect(dialog).toHaveClass('ds-modal');
    expect(within(dialog).getByText('Domingo, 18/10, 21h')).toBeInTheDocument();
    expect(within(dialog).getByText('21/09 a 18/10 · 17 alunos classificados')).toBeInTheDocument();

    const cards = container.querySelectorAll('.metric-card');
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveTextContent('Média dos participantes');
    expect(cards[0]).toHaveTextContent('82%');
    expect(cards[0]).toHaveTextContent('4 semanas antes: 79%');
    expect(cards[1]).toHaveTextContent('Campeonato 100%');
    expect(cards[1]).toHaveTextContent('3');
    expect(cards[1]).toHaveTextContent('todas as semanas fechadas');
    expect(cards[2]).toHaveTextContent('Maior evolução');
    expect(cards[2]).toHaveTextContent('+17');
    expect(cards[2]).toHaveTextContent('Eduarda P.: 71% → 88%');
  });

  it('GAM-29 shows a dash when nobody had weeks before or rose 10 points', () => {
    const { container } = renderModal({ summary: buildSummary({ beforeAverage: null, biggestEvolution: null }) });

    const cards = container.querySelectorAll('.metric-card');
    expect(cards[0]).toHaveTextContent('4 semanas antes: —');
    expect(cards[2]).toHaveTextContent('—');
    expect(cards[2]).toHaveTextContent('ninguém subiu 10 pontos');
  });

  it('GAM-30 lists the 100% students and the other seals with Parabenizar', async () => {
    const user = userEvent.setup();
    const { onCongratulate, container } = renderModal();

    const full = screen.getByRole('list', { name: 'Fecharam todas as semanas a 100%' });
    expect(within(full).getAllByRole('listitem')).toHaveLength(3);
    const ana = lineOf(full, 'Ana Beatriz S.');
    expect(within(ana).getByText('1º lugar · sequência de 7 semanas')).toBeInTheDocument();
    expect(within(ana).getByText('Campeonato 100%')).toHaveClass('badge', 'badge--tag');
    expect(ana.querySelector('.avatar')).toHaveTextContent('AS');
    expect(within(lineOf(full, 'Bruno M.')).getByText('2º lugar dividido · sequência de 3 semanas')).toBeInTheDocument();

    const others = screen.getByRole('list', { name: 'Outros selos' });
    expect(within(others).getAllByRole('listitem')).toHaveLength(4);
    const eduarda = lineOf(others, 'Eduarda P.');
    expect(within(eduarda).getByText('Maior evolução')).toHaveClass('badge--tag');
    expect(within(eduarda).getByText('Subiu 17 pontos sobre as 4 semanas antes')).toBeInTheDocument();
    const camila = lineOf(others, 'Camila R.');
    expect(within(camila).getByText('Sequência 4')).toHaveClass('badge--tag');
    expect(within(camila).getByText('4 semanas seguidas na sequência')).toBeInTheDocument();
    const paula = lineOf(others, 'Paula G.');
    expect(within(paula).getByText('Pódio')).toHaveClass('badge--tag');
    expect(within(paula).getByText('3º lugar no campeonato')).toBeInTheDocument();
    const thiago = lineOf(others, 'Thiago B.');
    expect(within(thiago).getByText('Marco 10')).toHaveClass('badge--tag');
    expect(within(thiago).getByText('10 semanas a 100% no total')).toBeInTheDocument();
    expect(container.querySelectorAll('.badge--tag')).toHaveLength(7);

    await user.click(within(lineOf(full, 'Bruno M.')).getByRole('button', { name: 'Parabenizar Bruno M. pelo selo Campeonato 100%' }));
    expect(onCongratulate).toHaveBeenCalledWith('b2');
    await user.click(within(camila).getByRole('button', { name: 'Parabenizar Camila R. pelo selo Sequência 4' }));
    expect(onCongratulate).toHaveBeenLastCalledWith('b5');

    const lucas = within(lineOf(full, 'Lucas P.')).getByRole('button', { name: 'Lucas P. já parabenizado pelo selo Campeonato 100%' });
    expect(lucas).toBeDisabled();
    expect(lucas).toHaveTextContent('Parabenizado');
  });

  it('GAM-32 congratulates every pending student from Parabenizar os N', async () => {
    const user = userEvent.setup();
    const { onCongratulateAll } = renderModal();

    const all = screen.getByRole('button', { name: 'Parabenizar os 6' });
    expect(all).toHaveClass('btn--primary');
    await user.click(all);

    expect(onCongratulateAll).toHaveBeenCalledTimes(1);
  });

  it('GAM-32 disables Parabenizar os N once everybody was congratulated and while sending', () => {
    const { rerender } = renderModal({ summary: buildSummary({ pendingCount: 0 }) });
    expect(screen.getByRole('button', { name: 'Todos parabenizados' })).toBeDisabled();

    rerender(<ChampionshipSummaryModal summary={buildSummary()} timeZone="America/Sao_Paulo" congratulating onCongratulate={vi.fn()} onCongratulateAll={vi.fn()} onViewStandings={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Carregando...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Parabenizar Ana Beatriz S. pelo selo Campeonato 100%' })).toBeDisabled();
  });

  it('GAM-33 asks to close on Ver classificação completa', async () => {
    const user = userEvent.setup();
    const { onViewStandings, onClose } = renderModal();

    await user.click(screen.getByRole('button', { name: 'Ver classificação completa' }));
    expect(onViewStandings).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('GAM-30 says so when the championship gave no seal', () => {
    renderModal({ summary: buildSummary({ full: [], others: [], fullCount: 0, biggestEvolution: null, pendingCount: 0 }) });

    expect(screen.queryByRole('list', { name: 'Fecharam todas as semanas a 100%' })).not.toBeInTheDocument();
    expect(screen.getByText('Nenhum selo neste campeonato.')).toBeInTheDocument();
  });
});
