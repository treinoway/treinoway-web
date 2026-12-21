import { useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronUp, GripVertical, Pencil, Trash2 } from 'lucide-react';
import OutlineQuestionRow from './OutlineQuestionRow';
import OutlineSectionEditForm from './OutlineSectionEditForm';

// Up/down buttons that move a section one position (touch and keyboard fallback to drag); the ends are disabled.
const SectionMoveButtons = ({ title, canMoveUp, canMoveDown, onMove }) => (
  <>
    <button
      type="button"
      className="icon-button"
      aria-label={`Mover seção ${title} para cima`}
      title="Mover para cima"
      disabled={!canMoveUp}
      onClick={() => onMove(-1)}
    >
      <ChevronUp size={16} strokeWidth={2} aria-hidden="true" />
    </button>
    <button
      type="button"
      className="icon-button"
      aria-label={`Mover seção ${title} para baixo`}
      title="Mover para baixo"
      disabled={!canMoveDown}
      onClick={() => onMove(1)}
    >
      <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  </>
);

SectionMoveButtons.propTypes = {
  title: PropTypes.string.isRequired,
  canMoveUp: PropTypes.bool.isRequired,
  canMoveDown: PropTypes.bool.isRequired,
  onMove: PropTypes.func.isRequired,
};

// Move, edit and delete actions of an editable section; clicks never select the section.
const SectionActions = ({ section, position, onMove, onEdit, onDelete }) => (
  <span className="outline-inline-actions" onClick={(e) => e.stopPropagation()}>
    <SectionMoveButtons title={section.title} canMoveUp={!position.isFirst} canMoveDown={!position.isLast} onMove={onMove} />
    <button
      type="button"
      className="outline-inline-action"
      aria-label={`Editar seção ${section.title}`}
      onClick={onEdit}
    >
      <Pencil size={16} strokeWidth={2} aria-hidden="true" />
    </button>
    <button
      type="button"
      className="outline-inline-action outline-inline-action--danger"
      aria-label={`Excluir seção ${section.title}`}
      onClick={() => onDelete(section)}
    >
      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  </span>
);

SectionActions.propTypes = {
  section: PropTypes.object.isRequired,
  position: PropTypes.shape({ isFirst: PropTypes.bool, isLast: PropTypes.bool }).isRequired,
  onMove: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};

// One outline section: select button with grip, title, question count and actions, then its questions when active.
const OutlineSectionItem = ({
  section,
  position,
  isActive,
  isGeneral,
  isDragOver,
  selectedQuestionId,
  dragHandlers,
  onMoveSection,
  onSelectSection,
  onSelectQuestion,
  onDeleteSection,
  onEditSection,
  onDeleteQuestion,
}) => {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <OutlineSectionEditForm
        section={section}
        onSubmit={onEditSection}
        onCancel={() => setEditing(false)}
      />
    );
  }

  const handleKeyDown = (event) => {
    // why: keys pressed on an inner action button bubble here; let that button activate itself.
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onSelectSection(section.id);
  };
  const buttonClasses = [
    'outline-section-btn',
    isActive && 'outline-section-btn--active',
    isDragOver && 'outline-section-btn--drag-over',
  ].filter(Boolean).join(' ');

  return (
    <div className="outline-section-row">
      <div
        role="button"
        tabIndex={0}
        className={buttonClasses}
        onClick={() => onSelectSection(section.id)}
        onKeyDown={handleKeyDown}
        aria-expanded={isActive}
        {...(isGeneral ? {} : dragHandlers)}
      >
        <span className={isGeneral ? 'outline-grip--inert' : 'outline-grip'} aria-hidden="true">
          <GripVertical size={16} strokeWidth={2} />
        </span>
        <span className="outline-label type-body-strong">{section.title}</span>
        <span className="outline-count type-caption-strong">{section.questions?.length ?? 0}</span>
        {!isGeneral && (
          <SectionActions
            section={section}
            position={position}
            onMove={(offset) => onMoveSection(section.id, offset)}
            onEdit={() => setEditing(true)}
            onDelete={onDeleteSection}
          />
        )}
      </div>
      {isActive && (
        <div className="outline-questions">
          {(section.questions ?? []).map((question) => (
            <OutlineQuestionRow
              key={question.id}
              question={question}
              active={selectedQuestionId === question.id}
              readOnly={isGeneral}
              onSelect={() => onSelectQuestion(question.id, section.id)}
              onDelete={() => onDeleteQuestion(section, question)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

OutlineSectionItem.propTypes = {
  section: PropTypes.shape({
    id: PropTypes.string,
    title: PropTypes.string,
    description: PropTypes.string,
    questions: PropTypes.array,
  }).isRequired,
  position: PropTypes.shape({ isFirst: PropTypes.bool, isLast: PropTypes.bool }).isRequired,
  isActive: PropTypes.bool,
  isGeneral: PropTypes.bool,
  isDragOver: PropTypes.bool,
  selectedQuestionId: PropTypes.string,
  dragHandlers: PropTypes.object,
  onMoveSection: PropTypes.func.isRequired,
  onSelectSection: PropTypes.func.isRequired,
  onSelectQuestion: PropTypes.func.isRequired,
  onDeleteSection: PropTypes.func.isRequired,
  onEditSection: PropTypes.func.isRequired,
  onDeleteQuestion: PropTypes.func.isRequired,
};

export default OutlineSectionItem;
