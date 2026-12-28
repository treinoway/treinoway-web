import PropTypes from 'prop-types';
import Toggle from '../ds/Toggle';

const INTRO = 'Tudo sai do mesmo score. Não existe XP, moeda nem rebaixamento.';
const FEATURES = Object.freeze([
  {
    field: 'jokerEnabled',
    title: 'Coringa automático',
    description: '1 a cada 4 semanas válidas, com qualquer personal, guardando no máximo 1. Se a semana fecha abaixo do limite, a sequência do aluno não quebra. Não mexe na média.',
  },
  {
    field: 'badgesEnabled',
    title: 'Selos e card para stories',
    description: 'Campeonato 100%, pódio, sequência de 4, 12 e 24 semanas, marcos acumulados e maior evolução.',
  },
  {
    field: 'remindersEnabled',
    title: 'Lembretes para o aluno',
    description: 'No máximo 2 por semana: 3h antes do fechamento, se ainda dá pra fechar, e segunda 9h com o resultado.',
  },
]);

// One feature: title and description on the left, its switch on the right
const FeatureRow = ({ feature, checked, onChange }) => {
  const descriptionId = `student-feature-${feature.field}`;
  return (
    <li className="student-features__item">
      <div className="student-features__text">
        <span className="type-body-strong">{feature.title}</span>
        <span id={descriptionId} className="student-features__description type-caption">{feature.description}</span>
      </div>
      <Toggle checked={checked} label={feature.title} describedBy={descriptionId} onChange={(next) => onChange(feature.field, next)} />
    </li>
  );
};

FeatureRow.propTypes = {
  feature: PropTypes.shape({ field: PropTypes.string.isRequired, title: PropTypes.string.isRequired, description: PropTypes.string.isRequired }).isRequired,
  checked: PropTypes.bool.isRequired,
  onChange: PropTypes.func.isRequired,
};

// "Recursos para o aluno" of the ranking configuration: automatic joker, seals and stories card, and reminders, each on by default (GAM-27)
const StudentFeaturesSection = ({ config, onChange }) => (
  <div className="student-features">
    <p className="student-features__intro type-caption">{INTRO}</p>
    <ul className="student-features__list">
      {FEATURES.map((feature) => (
        <FeatureRow key={feature.field} feature={feature} checked={config[feature.field] ?? true} onChange={onChange} />
      ))}
    </ul>
  </div>
);

StudentFeaturesSection.propTypes = {
  config: PropTypes.shape({
    jokerEnabled: PropTypes.bool,
    badgesEnabled: PropTypes.bool,
    remindersEnabled: PropTypes.bool,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
};

export default StudentFeaturesSection;
