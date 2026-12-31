import PropTypes from 'prop-types';
import { ArrowUp } from 'lucide-react';
import Badge from '../ds/Badge';
import { t, tf } from '../../i18n';
import useChatComposer, { MAX_INPUT_LENGTH } from '../../hooks/useChatComposer';

// Context chip, data-access note and attribution under the composer.
const ComposerMeta = ({ activeStudents }) => (
  <div className="ai-chat__composer-meta type-caption">
    <Badge tone="brand" variant="tag">
      {activeStudents === undefined
        ? t('iArnold.chat.activeContext')
        : tf('iArnold.chat.activeContextStudents', { count: activeStudents })}
    </Badge>
    <span>{t('iArnold.chat.dataAccess')}</span>
    <span className="ai-chat__powered-by">{t('iArnold.chat.poweredBy')}</span>
  </div>
);

ComposerMeta.propTypes = { activeStudents: PropTypes.number };

// Message box with send button; truncates pastes to the limit and ignores Enter during IME composition.
const ChatComposer = ({ value, onValueChange, onSubmit, disabled, textareaRef, activeStudents, children }) => {
  const {
    hintId, hasUnfilled, showCharCount, atLimit, sendDisabled, handleChange, handleKeyDown, handleSubmit,
  } = useChatComposer({ value, onValueChange, onSubmit, disabled, textareaRef });

  return (
    <div className="ai-chat__composer-wrap">
      {children}
      <form className="ai-chat__composer" onSubmit={handleSubmit}>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={t('iArnold.chat.composerPlaceholder')}
          className="input ai-chat__input"
          disabled={disabled}
          rows={1}
          aria-label={t('iArnold.chat.composerLabel')}
          aria-describedby={hasUnfilled ? hintId : undefined}
        />
        <div className="ai-chat__composer-actions type-caption">
          {hasUnfilled && <span id={hintId} className="ai-chat__placeholder-hint">{t('iArnold.chat.placeholderHint')}</span>}
          {showCharCount && (
            <span className={`ai-chat__char-count${atLimit ? ' ai-chat__char-count--limit' : ''}`}>
              {value.length}/{MAX_INPUT_LENGTH}
            </span>
          )}
          <span className="ai-chat__enter-hint">{t('iArnold.chat.enterHint')}</span>
          <button
            type="submit"
            className="btn btn--primary ai-chat__send"
            disabled={sendDisabled}
            aria-label={t('iArnold.chat.send')}
          >
            <ArrowUp size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </form>
      <ComposerMeta activeStudents={activeStudents} />
    </div>
  );
};

ChatComposer.propTypes = {
  value: PropTypes.string.isRequired,
  onValueChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  textareaRef: PropTypes.shape({ current: PropTypes.any }).isRequired,
  activeStudents: PropTypes.number,
  children: PropTypes.node,
};

export default ChatComposer;
