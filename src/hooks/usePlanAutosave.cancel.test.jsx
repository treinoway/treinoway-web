import { renderHook, act } from '../test/test-utils';
import usePlanAutosave, { AUTOSAVE_DEBOUNCE_MS } from './usePlanAutosave';

// Test helper: advances fake timers and flushes the promises they release.
const advance = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

// Test helper: promise whose settlement the test controls.
const deferred = () => {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
};

// Test helper: renders the hook with a save mock and a change(value) rerender.
const setup = (save = vi.fn().mockResolvedValue({})) => {
  const hook = renderHook((props) => usePlanAutosave(props), { initialProps: { value: { note: 'publicado' }, save } });
  const change = (value) => hook.rerender({ value, save });
  return { ...hook, change, save };
};

describe('usePlanAutosave — cancel() and resume() for discarding the draft', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cancel() drops the debounced save of a pending edit', async () => {
    const { result, change, save } = setup();
    change({ note: 'rascunho' });
    await advance(AUTOSAVE_DEBOUNCE_MS / 2);

    await act(async () => { await result.current.cancel(); });
    await advance(AUTOSAVE_DEBOUNCE_MS * 3);

    expect(save).not.toHaveBeenCalled();
  });

  it('cancel() resolves true right away when no save is in flight', async () => {
    const { result } = setup();
    let outcome;
    await act(async () => { outcome = await result.current.cancel(); });
    expect(outcome).toBe(true);
  });

  it('keeps edits made after cancel() from being sent by the debounce', async () => {
    const { result, change, save } = setup();
    await act(async () => { await result.current.cancel(); });

    change({ note: 'digitado depois' });
    await advance(AUTOSAVE_DEBOUNCE_MS * 2);

    expect(save).not.toHaveBeenCalled();
  });

  it('cancel() stops the flush that normally runs on unmount', async () => {
    const { result, change, save, unmount } = setup();
    change({ note: 'rascunho' });

    await act(async () => { await result.current.cancel(); });
    unmount();
    await act(async () => { await vi.runAllTimersAsync(); });

    expect(save).not.toHaveBeenCalled();
  });

  it('without cancel() the unmount still saves the pending edit', async () => {
    const { change, save, unmount } = setup();
    change({ note: 'rascunho' });

    unmount();
    await act(async () => { await vi.runAllTimersAsync(); });

    expect(save).toHaveBeenCalledWith({ note: 'rascunho' });
  });

  it('cancel() resolves only after the save already in flight finishes', async () => {
    const pending = deferred();
    const save = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue({});
    const { result, change } = setup(save);
    change({ note: 'primeira' });
    await advance(AUTOSAVE_DEBOUNCE_MS);
    expect(save).toHaveBeenCalledTimes(1);

    let settled = false;
    let cancelling;
    act(() => { cancelling = result.current.cancel().then(() => { settled = true; }); });
    await advance(0);
    expect(settled).toBe(false);

    await act(async () => { pending.resolve({}); await cancelling; });
    expect(settled).toBe(true);
  });

  it('cancel() drops a save queued behind the one in flight', async () => {
    const pending = deferred();
    const save = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue({});
    const { result, change } = setup(save);
    change({ note: 'primeira' });
    await advance(AUTOSAVE_DEBOUNCE_MS);
    change({ note: 'segunda' });
    await advance(AUTOSAVE_DEBOUNCE_MS);
    expect(save).toHaveBeenCalledTimes(1);

    let cancelling;
    act(() => { cancelling = result.current.cancel(); });
    await act(async () => { pending.resolve({}); await cancelling; });
    await advance(AUTOSAVE_DEBOUNCE_MS * 2);

    expect(save).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalledWith({ note: 'segunda' });
  });

  it('resume() re-enables the autosave and saves the latest value immediately', async () => {
    const { result, change, save } = setup();
    await act(async () => { await result.current.cancel(); });
    change({ note: 'digitado durante o descarte' });
    await advance(AUTOSAVE_DEBOUNCE_MS * 2);
    expect(save).not.toHaveBeenCalled();

    let outcome;
    await act(async () => { outcome = await result.current.resume(); });

    expect(outcome).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ note: 'digitado durante o descarte' });
    expect(result.current.status).toBe('saved');
  });

  it('after resume() later edits go back to the debounced save', async () => {
    const { result, change, save } = setup();
    await act(async () => { await result.current.cancel(); });
    await act(async () => { await result.current.resume(); });
    expect(save).not.toHaveBeenCalled();

    change({ note: 'nova edição' });
    await advance(AUTOSAVE_DEBOUNCE_MS - 1);
    expect(save).not.toHaveBeenCalled();
    await advance(1);

    expect(save).toHaveBeenCalledWith({ note: 'nova edição' });
  });
});
