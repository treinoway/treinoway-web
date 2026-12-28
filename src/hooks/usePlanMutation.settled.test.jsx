import { renderHook } from '../test/test-utils';
import usePlanMutation from './usePlanMutation';
import { useToast } from '../contexts/ToastContext';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));

const showToast = vi.fn();

// Test helper: a promise settled from outside.
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

// Test helper: lets every queued microtask run (one macrotask turn).
const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });

// Test helper: calls settled() and exposes whether it already resolved or rejected.
const watchSettled = (runMutation) => {
  const state = { done: false, failed: false };
  state.promise = runMutation.settled().then(
    () => { state.done = true; },
    () => { state.failed = true; },
  );
  return state;
};

// Test helper: renders the hook with a spy setPlan and returns both.
const setup = () => {
  const setPlan = vi.fn();
  const { result } = renderHook(() => usePlanMutation(setPlan));
  return { setPlan, runMutation: result.current };
};

describe('usePlanMutation: runMutation.settled()', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast });
  });

  it('exposes settled and applyLatest on the returned runner', () => {
    const { runMutation } = setup();

    expect(typeof runMutation).toBe('function');
    expect(typeof runMutation.settled).toBe('function');
    expect(typeof runMutation.applyLatest).toBe('function');
  });

  it('resolves right away when no request was ever issued', async () => {
    const { runMutation } = setup();

    const watch = watchSettled(runMutation);
    await flush();

    expect(watch.done).toBe(true);
    expect(watch.failed).toBe(false);
  });

  it('resolves right away once every earlier request already finished', async () => {
    const { runMutation, setPlan } = setup();
    await runMutation(() => Promise.resolve({ version: 'a' }));
    await runMutation(() => Promise.reject(Object.assign(new Error('x'), { userMessage: 'Falhou' })));

    const watch = watchSettled(runMutation);
    await flush();

    expect(watch.done).toBe(true);
    expect(setPlan).toHaveBeenCalledWith({ version: 'a' });
  });

  it('waits for a pending request that succeeds, and the response is applied by then', async () => {
    const { runMutation, setPlan } = setup();
    const request = deferred();
    const run = runMutation(() => request.promise);

    const watch = watchSettled(runMutation);
    await flush();
    expect(watch.done).toBe(false);
    expect(setPlan).not.toHaveBeenCalled();

    request.resolve({ version: 'saved' });
    await watch.promise;

    expect(watch.done).toBe(true);
    expect(setPlan).toHaveBeenCalledWith({ version: 'saved' });
    await expect(run).resolves.toEqual({ version: 'saved' });
  });

  it('waits for a pending request that fails and still resolves (never rejects)', async () => {
    const { runMutation, setPlan } = setup();
    const request = deferred();
    const run = runMutation(() => request.promise);

    const watch = watchSettled(runMutation);
    await flush();
    expect(watch.done).toBe(false);

    request.reject(Object.assign(new Error('x'), { userMessage: 'Item não encontrado.' }));
    await watch.promise;

    expect(watch.done).toBe(true);
    expect(watch.failed).toBe(false);
    expect(setPlan).not.toHaveBeenCalled();
    await expect(run).resolves.toBeNull();
    expect(showToast).toHaveBeenCalledWith('Item não encontrado.', 'error');
  });

  it('keeps waiting for a request started while it was already waiting', async () => {
    const { runMutation, setPlan } = setup();
    const first = deferred();
    const second = deferred();
    runMutation(() => first.promise);

    const watch = watchSettled(runMutation);
    runMutation(() => second.promise);
    first.resolve({ version: 'first' });
    await flush();

    expect(watch.done).toBe(false);

    second.resolve({ version: 'second' });
    await watch.promise;

    expect(watch.done).toBe(true);
    expect(setPlan).toHaveBeenLastCalledWith({ version: 'second' });
  });

  it('waits for a pending applyLatest request (success) and applies its response', async () => {
    const { runMutation, setPlan } = setup();
    const request = deferred();
    const run = runMutation.applyLatest(() => request.promise);

    const watch = watchSettled(runMutation);
    await flush();
    expect(watch.done).toBe(false);

    request.resolve({ version: 'autosaved' });
    await watch.promise;

    expect(setPlan).toHaveBeenCalledWith({ version: 'autosaved' });
    await expect(run).resolves.toEqual({ version: 'autosaved' });
  });

  it('waits for a pending applyLatest request that fails: settled resolves while applyLatest rejects without a toast', async () => {
    const { runMutation, setPlan } = setup();
    const request = deferred();
    const failure = Object.assign(new Error('x'), { userMessage: 'Falhou' });
    const run = runMutation.applyLatest(() => request.promise);
    const outcome = run.catch((error) => error);

    const watch = watchSettled(runMutation);
    await flush();
    expect(watch.done).toBe(false);

    request.reject(failure);
    await watch.promise;

    expect(watch.done).toBe(true);
    expect(watch.failed).toBe(false);
    expect(await outcome).toBe(failure);
    expect(setPlan).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });

  it('waits for runMutation and applyLatest requests in flight together', async () => {
    const { runMutation } = setup();
    const mutation = deferred();
    const autosave = deferred();
    runMutation(() => mutation.promise);
    runMutation.applyLatest(() => autosave.promise).catch(() => {});

    const watch = watchSettled(runMutation);
    mutation.resolve({ version: 'mutation' });
    await flush();
    expect(watch.done).toBe(false);

    autosave.resolve({ version: 'autosave' });
    await watch.promise;

    expect(watch.done).toBe(true);
  });

  it('is not held up by a request that throws before returning a promise', async () => {
    const { runMutation } = setup();
    const run = runMutation(() => { throw Object.assign(new Error('x'), { userMessage: 'Falhou já' }); });

    await expect(run).resolves.toBeNull();
    const watch = watchSettled(runMutation);
    await flush();

    expect(watch.done).toBe(true);
    expect(showToast).toHaveBeenCalledWith('Falhou já', 'error');
  });

  it('still applies only the latest issued response when an older one resolves last', async () => {
    const { runMutation, setPlan } = setup();
    const older = deferred();
    const newer = deferred();
    runMutation(() => older.promise);
    runMutation(() => newer.promise);

    const watch = watchSettled(runMutation);
    newer.resolve({ version: 'new' });
    await flush();
    expect(watch.done).toBe(false);

    older.resolve({ version: 'old' });
    await watch.promise;

    expect(setPlan).toHaveBeenCalledTimes(1);
    expect(setPlan).toHaveBeenCalledWith({ version: 'new' });
    expect(setPlan).not.toHaveBeenCalledWith({ version: 'old' });
  });

  it('drops an older applyLatest response when a newer runMutation was issued after it', async () => {
    const { runMutation, setPlan } = setup();
    const older = deferred();
    const newer = deferred();
    runMutation.applyLatest(() => older.promise);
    runMutation(() => newer.promise);

    const watch = watchSettled(runMutation);
    newer.resolve({ version: 'new' });
    older.resolve({ version: 'old' });
    await watch.promise;

    expect(setPlan).toHaveBeenCalledTimes(1);
    expect(setPlan).toHaveBeenCalledWith({ version: 'new' });
  });
});
