import PropTypes from 'prop-types';
import { Copy, Eye, Send } from 'lucide-react';
import Badge from '../ds/Badge';
import RowMenu from '../RowMenu';

const HeaderBadges = ({ anamnesis }) => (
  <div className="anamnesis-editor__badges">
    <Badge tone="neutral" variant="tag">v{anamnesis.version}</Badge>
    {anamnesis.isGeneral && <Badge tone="warning" variant="tag">Geral</Badge>}
    {anamnesis.parentId && !anamnesis.isGeneral && <Badge tone="neutral" variant="tag">Derivada</Badge>}
  </div>
);

HeaderBadges.propTypes = { anamnesis: PropTypes.object.isRequired };

// Row-menu items: send for a general anamnesis (only when onAssign is given), new version otherwise.
const buildMenuItems = ({ isGeneral, forking, onAssign, onFork }) => {
  if (!isGeneral) return [{ label: forking ? 'Criando...' : 'Nova versão', onClick: onFork, disabled: forking }];
  return onAssign ? [{ label: 'Enviar para alunos', onClick: onAssign }] : [];
};

// Primary action: copy for a general anamnesis, send to students otherwise (nothing when sending is not allowed).
const PrimaryAction = ({ isGeneral, copying, onAssign, onCopy }) => {
  if (isGeneral) {
    return (
      <button type="button" className="btn btn--primary" onClick={onCopy} disabled={copying}>
        <Copy size={16} strokeWidth={2} aria-hidden="true" />
        {copying ? 'Copiando...' : 'Copiar para minha coleção'}
      </button>
    );
  }
  if (!onAssign) return null;
  return (
    <button type="button" className="btn btn--primary" onClick={onAssign}>
      <Send size={16} strokeWidth={2} aria-hidden="true" />
      Enviar para alunos
    </button>
  );
};

PrimaryAction.propTypes = {
  isGeneral: PropTypes.bool,
  copying: PropTypes.bool,
  onAssign: PropTypes.func,
  onCopy: PropTypes.func.isRequired,
};

/**
 * Editor header: title + badges and the actions. One primary (copy for general anamneses,
 * send to students otherwise), "Pré-visualizar" as secondary and the rest in the row menu.
 * Without `onAssign` (sending not allowed) no send action is offered; an empty menu is not rendered.
 */
const AnamnesisEditorHeader = ({
  anamnesis,
  hasSections,
  forking = false,
  copying = false,
  onPreview,
  onAssign,
  onFork,
  onCopy,
}) => {
  const isGeneral = Boolean(anamnesis.isGeneral);
  const menuItems = buildMenuItems({ isGeneral, forking, onAssign, onFork });
  return (
    <header className="anamnesis-editor__header">
      <div className="anamnesis-editor__heading">
        <h1 className="editor-page__title type-h1">{anamnesis.title}</h1>
        <HeaderBadges anamnesis={anamnesis} />
        {isGeneral && (
          <p className="anamnesis-editor__note type-body">
            Esta é uma anamnese geral da plataforma e não pode ser editada.
          </p>
        )}
      </div>
      <div className="ds-page-header__actions">
        <button type="button" className="btn btn--secondary" onClick={onPreview} disabled={!hasSections}>
          <Eye size={16} strokeWidth={2} aria-hidden="true" />
          Pré-visualizar
        </button>
        <PrimaryAction isGeneral={isGeneral} copying={copying} onAssign={onAssign} onCopy={onCopy} />
        {menuItems.length > 0 && <RowMenu ariaLabel="Mais ações da anamnese" extraItems={menuItems} />}
      </div>
    </header>
  );
};

AnamnesisEditorHeader.propTypes = {
  anamnesis: PropTypes.shape({
    title: PropTypes.string,
    version: PropTypes.number,
    isGeneral: PropTypes.bool,
    parentId: PropTypes.string,
  }).isRequired,
  hasSections: PropTypes.bool,
  forking: PropTypes.bool,
  copying: PropTypes.bool,
  onPreview: PropTypes.func.isRequired,
  onAssign: PropTypes.func,
  onFork: PropTypes.func.isRequired,
  onCopy: PropTypes.func.isRequired,
};

export default AnamnesisEditorHeader;
