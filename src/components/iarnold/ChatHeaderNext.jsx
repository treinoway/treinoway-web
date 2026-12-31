import PropTypes from 'prop-types';
import { History, Plus } from 'lucide-react';
import { t } from '../../i18n';

// Support button of the header; on phones only the icon shows, so the label is also the tooltip.
const HeaderAction = ({ label, Icon, onClick }) => (
  <button type="button" className="btn btn--secondary ai-chat__header-action" title={label} onClick={onClick}>
    <Icon size={16} strokeWidth={2} aria-hidden="true" />
    <span className="ai-chat__header-label">{label}</span>
  </button>
);

HeaderAction.propTypes = {
  label: PropTypes.string.isRequired,
  Icon: PropTypes.elementType.isRequired,
  onClick: PropTypes.func.isRequired,
};

// Page header of the chat with two support buttons: the primary of the view is the send button (UI next).
const ChatHeaderNext = ({ onOpenHistory, onNewConversation }) => (
  <header className="ds-page-header">
    <div className="ds-page-header__heading">
      <h1 className="ds-page-header__title type-h1">{t('iArnold.chat.title')}</h1>
    </div>
    <div className="ds-page-header__actions">
      <HeaderAction label={t('iArnold.chat.history')} Icon={History} onClick={onOpenHistory} />
      <HeaderAction label={t('iArnold.chat.newConversation')} Icon={Plus} onClick={onNewConversation} />
    </div>
  </header>
);

ChatHeaderNext.propTypes = {
  onOpenHistory: PropTypes.func.isRequired,
  onNewConversation: PropTypes.func.isRequired,
};

export default ChatHeaderNext;
