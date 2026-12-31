import { useEffect, useId } from 'react';
import { hasPlaceholders } from '../utils/promptPlaceholders';

export const MAX_INPUT_LENGTH = 1000;
const CHAR_COUNT_THRESHOLD = 900;
const IME_PROCESSING_KEY_CODE = 229;

// True when the key event belongs to an IME composition, where Enter confirms the candidate.
const isImeEvent = (event) => event.nativeEvent.isComposing || event.keyCode === IME_PROCESSING_KEY_CODE;

// Grows the textarea with its content and shrinks it back when emptied.
const useAutoGrow = (textareaRef, value) => {
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    if (value) textarea.style.height = `${textarea.scrollHeight}px`;
  }, [textareaRef, value]);
};

/**
 * Rules of the iArnold message box: truncates to the limit, sends with Enter (not during IME composition) and blocks unfilled gaps.
 * @param {object} options
 * @param {string} options.value - current text
 * @param {(value: string) => void} options.onValueChange - receives the truncated text
 * @param {() => void} options.onSubmit - sends the message
 * @param {boolean} [options.disabled] - true while a reply is on its way
 * @param {{ current: HTMLTextAreaElement|null }} options.textareaRef - the textarea, grown with its content
 * @returns {object} flags for the hint, counter and send button, plus the event handlers
 */
const useChatComposer = ({ value, onValueChange, onSubmit, disabled, textareaRef }) => {
  useAutoGrow(textareaRef, value);
  const hintId = useId();
  const hasUnfilled = hasPlaceholders(value);

  const handleChange = (event) => onValueChange(event.target.value.slice(0, MAX_INPUT_LENGTH));

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey || isImeEvent(event)) return;
    event.preventDefault();
    if (!hasUnfilled) onSubmit();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!hasUnfilled) onSubmit();
  };

  return {
    hintId,
    hasUnfilled,
    showCharCount: value.length > CHAR_COUNT_THRESHOLD,
    atLimit: value.length >= MAX_INPUT_LENGTH,
    sendDisabled: !value.trim() || Boolean(disabled) || hasUnfilled,
    handleChange,
    handleKeyDown,
    handleSubmit,
  };
};

export default useChatComposer;
