import PropTypes from 'prop-types';
import { ArrowUp } from 'lucide-react';
import { t, tCount } from '../../i18n';
import useChatComposer, { MAX_INPUT_LENGTH } from '../../hooks/useChatComposer';

// Sentence under the composer: students in context, data access and attribution.
const buildContextLine = (activeStudents) => [
  activeStudents === undefined ? null : tCount('iArnold.chat.contextStudents', activeStudents),
  t('iArnold.chat.dataAccessSentence'),
  t('iArnold.chat.poweredBy'),
].filter(Boolean).join(' ');

// Message box with the send button inside and the context line below (UI next).
const ChatComposerNext = ({ value, onValueChange, onSubmit, disabled, textareaRef, activeStudents, children }) => {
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
        <button type="submit" className="btn btn--primary ai-chat__send" disabled={sendDisabled} aria-label={t('iArnold.chat.send')}>
          <ArrowUp size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </form>
      <div className="type-caption ai-chat__composer-meta">
        {hasUnfilled
          ? <span id={hintId} className="ai-chat__placeholder-hint">{t('iArnold.chat.placeholderHint')}</span>
          : <span className="ai-chat__context-line">{buildContextLine(activeStudents)}</span>}
        {showCharCount && (
          <span className={`ai-chat__char-count${atLimit ? ' ai-chat__char-count--limit' : ''}`}>
            {value.length}/{MAX_INPUT_LENGTH}
          </span>
        )}
        <span className="ai-chat__enter-hint">{t('iArnold.chat.enterHint')}</span>
      </div>
    </div>
  );
};

ChatComposerNext.propTypes = {
  value: PropTypes.string.isRequired,
  onValueChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  textareaRef: PropTypes.shape({ current: PropTypes.any }).isRequired,
  activeStudents: PropTypes.number,
  children: PropTypes.node,
};

export default ChatComposerNext;
