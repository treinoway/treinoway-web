import PropTypes from 'prop-types';
import { History, Plus, Sparkles } from 'lucide-react';
import { t } from '../../i18n';

// Page header of the chat: title, history and new conversation.
const ChatHeader = ({ onOpenHistory, onNewConversation }) => (
  <header className="ds-page-header">
    <div className="ds-page-header__heading">
      <Sparkles size={24} strokeWidth={2} aria-hidden="true" />
      <h1 className="ds-page-header__title type-h1">{t('iArnold.chat.title')}</h1>
    </div>
    <div className="ds-page-header__actions">
      <button type="button" className="btn btn--secondary" onClick={onOpenHistory}>
        <History size={16} strokeWidth={2} aria-hidden="true" />
        {t('iArnold.chat.history')}
      </button>
      <button type="button" className="btn btn--primary" onClick={onNewConversation}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        {t('iArnold.chat.newConversation')}
      </button>
    </div>
  </header>
);

ChatHeader.propTypes = {
  onOpenHistory: PropTypes.func.isRequired,
  onNewConversation: PropTypes.func.isRequired,
};

export default ChatHeader;
