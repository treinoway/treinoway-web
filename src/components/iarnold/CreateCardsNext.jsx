import PropTypes from 'prop-types';
import { ChevronRight } from 'lucide-react';
import { STARTER_GROUPS } from '../../constants/iarnoldStarters';
import { t } from '../../i18n';

// One starter row: the title is the button (stretched over the row) that fills the composer with its prompt.
const StarterRow = ({ groupKey, cardKey, Icon, onSelect }) => {
  const copy = t(`iArnold.create.${groupKey}.${cardKey}`);
  return (
    <li className="ai-starter">
      <Icon className="ai-starter__icon" size={20} strokeWidth={2} aria-hidden="true" />
      <div className="ai-starter__text">
        <h3 className="type-body-strong ai-starter__title">
          <button type="button" className="ai-starter__action" onClick={() => onSelect(copy.prompt)}>{copy.title}</button>
        </h3>
        <p className="type-caption ai-starter__description">{copy.summary}</p>
      </div>
      <p className="type-caption ai-starter__meta">
        <span>{copy.eyebrow}</span>
        <span>{copy.hint}</span>
      </p>
      <ChevronRight className="ai-starter__chevron" size={16} strokeWidth={2} aria-hidden="true" />
    </li>
  );
};

StarterRow.propTypes = {
  groupKey: PropTypes.string.isRequired,
  cardKey: PropTypes.string.isRequired,
  Icon: PropTypes.elementType.isRequired,
  onSelect: PropTypes.func.isRequired,
};

// Starter rows of the empty chat in two columns; selecting one hands its prompt to onSelect (UI next).
const CreateCardsNext = ({ onSelect }) => (
  <div className="ai-starters">
    {STARTER_GROUPS.map((group) => (
      <section key={group.key} className="ai-starters__group" aria-labelledby={`ai-create-${group.key}`}>
        <h2 id={`ai-create-${group.key}`} className="ai-starters__title">{t(`iArnold.chat.groups.${group.key}.title`)}</h2>
        <p className="type-caption ai-starters__subtitle">{t(`iArnold.chat.groups.${group.key}.subtitle`)}</p>
        <ul className="ai-starters__list">
          {group.cards.map(({ key, Icon }) => (
            <StarterRow key={key} groupKey={group.key} cardKey={key} Icon={Icon} onSelect={onSelect} />
          ))}
        </ul>
      </section>
    ))}
  </div>
);

CreateCardsNext.propTypes = {
  onSelect: PropTypes.func.isRequired,
};

export default CreateCardsNext;
