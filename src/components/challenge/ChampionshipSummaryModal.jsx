import PropTypes from 'prop-types';
import { Check, MessageCircle, Send } from 'lucide-react';
import Avatar from '../ds/Avatar';
import Badge from '../ds/Badge';
import MetricCard from '../ds/MetricCard';
import Modal from '../ds/Modal';
import { dayMonthOf, formatClosedAtLabel, formatScore } from '../../utils/consistencyFormat';

const NO_VALUE = '—';
const SEAL_TYPE = Object.freeze({
  FULL: 'championship_100',
  PODIUM: 'podium',
  EVOLUTION: 'biggest_evolution',
  STREAK: 'streak',
  MILESTONE: 'milestone',
});

// "1 semana" / "N semanas"
const weeksOf = (count) => `${count} ${count === 1 ? 'semana' : 'semanas'}`;

// "2º lugar" or "2º lugar dividido" of a tied final position
const placeOf = (line) => `${line.position}º lugar${line.tied ? ' dividido' : ''}`;

// Seal name as the student sees it: Campeonato 100%, Pódio, Maior evolução, Sequência N or Marco N
const sealLabelOf = (line) => {
  if (line.type === SEAL_TYPE.FULL) return 'Campeonato 100%';
  if (line.type === SEAL_TYPE.PODIUM) return 'Pódio';
  if (line.type === SEAL_TYPE.EVOLUTION) return 'Maior evolução';
  if (line.type === SEAL_TYPE.STREAK) return `Sequência ${line.level}`;
  return `Marco ${line.level}`;
};

// Support line of a seal: place and streak for 100%, the place for Pódio, the rise for Maior evolução, what the level counts for Sequência and Marco
const sealSupportOf = (line, weeks) => {
  if (line.type === SEAL_TYPE.FULL) return line.position == null ? `sequência de ${weeksOf(line.streak ?? 0)}` : `${placeOf(line)} · sequência de ${weeksOf(line.streak ?? 0)}`;
  if (line.type === SEAL_TYPE.PODIUM) return `${line.detail?.position ?? line.position}º lugar no campeonato`;
  if (line.type === SEAL_TYPE.EVOLUTION) return `Subiu ${Math.round(line.detail?.rise ?? 0)} pontos sobre as ${weeksOf(weeks)} antes`;
  if (line.type === SEAL_TYPE.STREAK) return `${weeksOf(line.level)} seguidas na sequência`;
  return `${weeksOf(line.level)} a 100% no total`;
};

// Badge tone of a seal: green for Maior evolução, brand for the rest
const sealToneOf = (line) => (line.type === SEAL_TYPE.EVOLUTION ? 'success' : 'brand');

// "Eduarda P.: 71% → 88%" of the biggest evolution, naming how many more tied with the first
const evolutionSupportOf = (evolution) => {
  if (!evolution) return 'ninguém subiu 10 pontos';
  const [first, ...rest] = evolution.students;
  const more = rest.length > 0 ? ` e mais ${rest.length}` : '';
  return `${first.displayName}${more}: ${formatScore(first.before)} → ${formatScore(first.after)}`;
};

// Label of the footer action: sending, nobody pending, or "Parabenizar os N"
const congratulateAllLabelOf = (pendingCount, congratulating) => {
  if (congratulating) return 'Carregando...';
  if (pendingCount === 0) return 'Todos parabenizados';
  return pendingCount === 1 ? 'Parabenizar 1 aluno' : `Parabenizar os ${pendingCount}`;
};

// Parabenizar of one line, or the disabled mark once the student was congratulated
const CongratulateButton = ({ line, disabled, onCongratulate }) => {
  if (line.congratulatedAt) {
    return (
      <button type="button" className="btn btn--neutral" disabled aria-label={`${line.displayName} já parabenizado pelo selo ${sealLabelOf(line)}`}>
        <Check size={16} strokeWidth={2} aria-hidden="true" />
        Parabenizado
      </button>
    );
  }
  return (
    <button type="button" className="btn btn--neutral" disabled={disabled} aria-label={`Parabenizar ${line.displayName} pelo selo ${sealLabelOf(line)}`} onClick={() => onCongratulate(line.badgeId)}>
      <MessageCircle size={16} strokeWidth={2} aria-hidden="true" />
      Parabenizar
    </button>
  );
};

CongratulateButton.propTypes = {
  line: PropTypes.object.isRequired,
  disabled: PropTypes.bool.isRequired,
  onCongratulate: PropTypes.func.isRequired,
};

// One seal line: avatar, name and support, the seal badge and Parabenizar (only with onCongratulate)
const SealLine = ({ line, weeks, disabled, onCongratulate }) => (
  <li className="championship-summary__line">
    <Avatar name={line.displayName} />
    <div className="championship-summary__identity">
      <span className="type-body-strong">{line.displayName}</span>
      <span className="championship-summary__support type-caption">{sealSupportOf(line, weeks)}</span>
    </div>
    <Badge variant="tag" tone={sealToneOf(line)}>{sealLabelOf(line)}</Badge>
    {onCongratulate && <CongratulateButton line={line} disabled={disabled} onCongratulate={onCongratulate} />}
  </li>
);

SealLine.propTypes = {
  line: PropTypes.object.isRequired,
  weeks: PropTypes.number.isRequired,
  disabled: PropTypes.bool.isRequired,
  onCongratulate: PropTypes.func,
};

// Titled list of seal lines, hidden without lines
const SealList = ({ title, lines, weeks, disabled, onCongratulate }) => {
  if (lines.length === 0) return null;
  return (
    <section className="championship-summary__group">
      <h3 className="championship-summary__heading type-caption-strong">{title}</h3>
      <ul className="championship-summary__list" aria-label={title}>
        {lines.map((line) => <SealLine key={line.badgeId} line={line} weeks={weeks} disabled={disabled} onCongratulate={onCongratulate} />)}
      </ul>
    </section>
  );
};

SealList.propTypes = {
  title: PropTypes.string.isRequired,
  lines: PropTypes.array.isRequired,
  weeks: PropTypes.number.isRequired,
  disabled: PropTypes.bool.isRequired,
  onCongratulate: PropTypes.func,
};

// Cards of the summary: participants average with the N weeks before, Campeonato 100% count and the biggest evolution
const SummaryCards = ({ summary }) => {
  const evolution = summary.biggestEvolution;
  return (
    <div className="metric-grid championship-summary__cards">
      <MetricCard label="Média dos participantes" value={formatScore(summary.average)} support={`${weeksOf(summary.weeks)} antes: ${formatScore(summary.beforeAverage)}`} />
      <MetricCard label="Campeonato 100%" value={summary.fullCount} support="todas as semanas fechadas" />
      <MetricCard label="Maior evolução" value={evolution ? `+${Math.round(evolution.rise)}` : NO_VALUE} support={evolutionSupportOf(evolution)} />
    </div>
  );
};

SummaryCards.propTypes = {
  summary: PropTypes.object.isRequired,
};

// Footer: Ver classificação completa and Parabenizar os N; read-only (no onCongratulateAll) Ver classificação completa alone becomes the primary
const SummaryFooter = ({ pendingCount, congratulating, onViewStandings, onCongratulateAll }) => {
  if (!onCongratulateAll) return <button type="button" className="btn btn--primary" onClick={onViewStandings}>Ver classificação completa</button>;
  return (
    <>
      <button type="button" className="btn btn--neutral" onClick={onViewStandings}>Ver classificação completa</button>
      <button type="button" className="btn btn--primary" disabled={congratulating || pendingCount === 0} onClick={onCongratulateAll}>
        <Send size={16} strokeWidth={2} aria-hidden="true" />
        {congratulateAllLabelOf(pendingCount, congratulating)}
      </button>
    </>
  );
};

SummaryFooter.propTypes = {
  pendingCount: PropTypes.number.isRequired,
  congratulating: PropTypes.bool.isRequired,
  onViewStandings: PropTypes.func.isRequired,
  onCongratulateAll: PropTypes.func,
};

// Trainer summary of a closed weekly championship (web-fim-temporada.png on ds/Modal): close date, averages, 100% students, other seals and Parabenizar (read-only without the congratulate handlers)
const ChampionshipSummaryModal = ({ summary, timeZone, congratulating = false, onCongratulate, onCongratulateAll, onViewStandings, onClose }) => {
  const period = `${dayMonthOf(summary.startDate)} a ${dayMonthOf(summary.endDate)} · ${summary.rankedCount} ${summary.rankedCount === 1 ? 'aluno classificado' : 'alunos classificados'}`;
  const noSeals = summary.full.length + summary.others.length === 0;
  const footer = <SummaryFooter pendingCount={summary.pendingCount} congratulating={congratulating} onViewStandings={onViewStandings} onCongratulateAll={onCongratulateAll} />;
  return (
    <Modal
      title={`Campeonato ${summary.name} encerrado`}
      eyebrow={formatClosedAtLabel(summary.closedAt, timeZone)}
      subtitle={<span className="championship-summary__period type-caption">{period}</span>}
      onClose={onClose}
      footer={footer}
    >
      <div className="championship-summary">
        <SummaryCards summary={summary} />
        <SealList title="Fecharam todas as semanas a 100%" lines={summary.full} weeks={summary.weeks} disabled={congratulating} onCongratulate={onCongratulate} />
        <SealList title="Outros selos" lines={summary.others} weeks={summary.weeks} disabled={congratulating} onCongratulate={onCongratulate} />
        {noSeals && <p className="championship-summary__empty type-body">Nenhum selo neste campeonato.</p>}
      </div>
    </Modal>
  );
};

ChampionshipSummaryModal.propTypes = {
  summary: PropTypes.shape({
    name: PropTypes.string.isRequired,
    startDate: PropTypes.string.isRequired,
    endDate: PropTypes.string.isRequired,
    weeks: PropTypes.number.isRequired,
    closedAt: PropTypes.string.isRequired,
    rankedCount: PropTypes.number.isRequired,
    average: PropTypes.number,
    beforeAverage: PropTypes.number,
    fullCount: PropTypes.number.isRequired,
    biggestEvolution: PropTypes.object,
    full: PropTypes.array.isRequired,
    others: PropTypes.array.isRequired,
    pendingCount: PropTypes.number.isRequired,
  }).isRequired,
  timeZone: PropTypes.string,
  congratulating: PropTypes.bool,
  onCongratulate: PropTypes.func,
  onCongratulateAll: PropTypes.func,
  onViewStandings: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default ChampionshipSummaryModal;
