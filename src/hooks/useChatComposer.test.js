import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '../test/test-utils';
import useChatComposer, { MAX_INPUT_LENGTH } from './useChatComposer';

const onValueChange = vi.fn();
const onSubmit = vi.fn();

// Renders the hook with a value and optional overrides.
const setup = (value, overrides = {}) => renderHook(
  (props) => useChatComposer({ onValueChange, onSubmit, textareaRef: { current: null }, ...overrides, ...props }),
  { initialProps: { value } },
);

// Minimal React keyboard event for the Enter key.
const enterEvent = (overrides = {}) => ({
  key: 'Enter', shiftKey: false, keyCode: 13, nativeEvent: { isComposing: false }, preventDefault: vi.fn(), ...overrides,
});

describe('useChatComposer', () => {
  beforeEach(() => vi.clearAllMocks());

  it('truncates the text to the limit', () => {
    const { result } = setup('');
    result.current.handleChange({ target: { value: 'a'.repeat(MAX_INPUT_LENGTH + 5) } });
    expect(onValueChange).toHaveBeenCalledWith('a'.repeat(MAX_INPUT_LENGTH));
  });

  it.each([[900, false, false], [901, true, false], [999, true, false], [1000, true, true]])('%i characters: counter %s, limit %s', (length, showCharCount, atLimit) => {
    expect(setup('a'.repeat(length)).result.current).toMatchObject({ showCharCount, atLimit });
  });

  it.each([
    ['empty', '', false, true],
    ['only spaces', ' \n ', false, true],
    ['text', 'Oi', undefined, false],
    ['text while replying', 'Oi', true, true],
    ['an unfilled gap', 'Treino para {aluno}', false, true],
  ])('send button with %s', (_name, value, disabled, sendDisabled) => {
    expect(setup(value, { disabled }).result.current.sendDisabled).toBe(sendDisabled);
  });

  it('sends with Enter and with the form', () => {
    const { result } = setup('Oi');
    const event = enterEvent();
    result.current.handleKeyDown(event);
    result.current.handleSubmit(event);
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(event.preventDefault).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['Shift+Enter', { shiftKey: true }],
    ['another key', { key: 'a' }],
    ['an IME composition', { nativeEvent: { isComposing: true } }],
    ['an IME key code', { keyCode: 229 }],
  ])('leaves %s to the browser', (_name, overrides) => {
    const event = enterEvent(overrides);
    setup('Oi').result.current.handleKeyDown(event);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('does not send nor break the line while a gap is unfilled', () => {
    const { result } = setup('Treino para {aluno}');
    const event = enterEvent();
    result.current.handleKeyDown(event);
    result.current.handleSubmit(event);
    expect(result.current.hasUnfilled).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalledTimes(2);
  });

  it('grows the textarea with the text and shrinks it when emptied', () => {
    const textarea = document.createElement('textarea');
    Object.defineProperty(textarea, 'scrollHeight', { value: 96 });
    const { rerender } = setup('linha', { textareaRef: { current: textarea } });
    expect(textarea.style.height).toBe('96px');
    rerender({ value: '' });
    expect(textarea.style.height).toBe('auto');
  });
});
