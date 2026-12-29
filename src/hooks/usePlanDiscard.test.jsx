import { useState } from 'react';
import PropTypes from 'prop-types';
import { act, fireEvent, render, screen } from '../test/test-utils';
import ConfirmDialog from '../components/ds/ConfirmDialog';
import useConfirmDialog from './useConfirmDialog';
import usePlanAutosave, { AUTOSAVE_DEBOUNCE_MS } from './usePlanAutosave';
import usePlanDiscard from './usePlanDiscard';
import { discardPlanChanges } from '../api/nutrition';
import { useToast } from '../contexts/ToastContext';
import { PLAN_ID, buildPlan } from '../test/nutritionFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/nutrition', () => ({ discardPlanChanges: vi.fn() }));

// deviation: fireEvent instead of userEvent — user-event waits on a real setTimeout(0) (RTL asyncWrapper) that never fires under Vitest fake timers, and real timers make the 1.5 s debounce race the machine load.

const showToast = vi.fn();
const CONFIRM_MESSAGE = 'Descartar as alterações não publicadas? O plano volta para a versão publicada.';

// Test helper: advances fake timers and flushes the promises they release.
const advance = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

// Test helper: promise whose settlement the test controls.
const deferred = () => {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
};

// Test helper: editor with two autosaved fields, a discard button and the confirm dialog, wired like the prescription steps.
const DiscardHarness = ({ saveNotes, saveWater, onDiscarded }) => {
  const [notes, setNotes] = useState('');
  const [water, setWater] = useState('');
  const { dialogProps, requestConfirm } = useConfirmDialog();
  const notesAutosave = usePlanAutosave({ value: { notes }, save: saveNotes });
  const waterAutosave = usePlanAutosave({ value: { water }, save: saveWater });
  const requestDiscard = usePlanDiscard({ planId: PLAN_ID, autosaves: [notesAutosave, waterAutosave], requestConfirm, onDiscarded });
  return (
    <>
      <label>Observações<input value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      <label>Água<input value={water} onChange={(event) => setWater(event.target.value)} /></label>
      <button type="button" onClick={requestDiscard}>Descartar alterações</button>
      {dialogProps && <ConfirmDialog {...dialogProps} />}
    </>
  );
};

DiscardHarness.propTypes = { saveNotes: PropTypes.func.isRequired, saveWater: PropTypes.func.isRequired, onDiscarded: PropTypes.func.isRequired };

// Test helper: renders the harness with fresh mocks.
const setup = ({ saveNotes = vi.fn().mockResolvedValue({}) } = {}) => {
  const saveWater = vi.fn().mockResolvedValue({});
  const onDiscarded = vi.fn();
  const view = render(<DiscardHarness saveNotes={saveNotes} saveWater={saveWater} onDiscarded={onDiscarded} />);
  return { ...view, saveNotes, saveWater, onDiscarded };
};

// Test helper: sets a field value as one change event.
const typeInto = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

// Test helper: clicks a button by its accessible name and flushes the promises it starts.
const clickButton = async (name) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await advance(0);
};

// Test helper: edits both fields, then opens the confirmation before the debounce fires.
const editAndOpenConfirm = async () => {
  typeInto('Observações', 'rascunho');
  typeInto('Água', '3000');
  await clickButton('Descartar alterações');
};

describe('usePlanDiscard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    showToast.mockReset();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(discardPlanChanges).mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens the danger confirmation with the discard copy', async () => {
    setup();
    await clickButton('Descartar alterações');

    const dialog = screen.getByRole('alertdialog', { name: CONFIRM_MESSAGE });
    expect(dialog).toHaveTextContent(CONFIRM_MESSAGE);
    expect(screen.getByRole('button', { name: 'Descartar' })).toHaveClass('btn--danger');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(discardPlanChanges).not.toHaveBeenCalled();
  });

  it('Cancelar closes the dialog without calling the API and keeps the autosaves running', async () => {
    const { saveNotes, saveWater, onDiscarded } = setup();
    await editAndOpenConfirm();

    await clickButton('Cancelar');
    await advance(AUTOSAVE_DEBOUNCE_MS * 2);

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(discardPlanChanges).not.toHaveBeenCalled();
    expect(onDiscarded).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
    expect(saveNotes).toHaveBeenCalledWith({ notes: 'rascunho' });
    expect(saveWater).toHaveBeenCalledWith({ water: '3000' });
  });

  it('confirming discards the draft, hands the restored plan up and toasts success', async () => {
    const restored = buildPlan({ status: 'published', hasUnpublishedChanges: false });
    vi.mocked(discardPlanChanges).mockResolvedValue(restored);
    const { onDiscarded } = setup();
    await editAndOpenConfirm();

    await clickButton('Descartar');

    expect(discardPlanChanges).toHaveBeenCalledTimes(1);
    expect(discardPlanChanges).toHaveBeenCalledWith(PLAN_ID);
    expect(onDiscarded).toHaveBeenCalledWith(restored);
    expect(showToast).toHaveBeenCalledWith('Alterações descartadas.', 'success');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('confirming cancels every pending autosave, so the typed draft is never sent', async () => {
    vi.mocked(discardPlanChanges).mockResolvedValue(buildPlan());
    const { saveNotes, saveWater, unmount } = setup();
    await editAndOpenConfirm();

    await clickButton('Descartar');
    await advance(AUTOSAVE_DEBOUNCE_MS * 3);
    unmount();
    await act(async () => { await vi.runAllTimersAsync(); });

    expect(saveNotes).not.toHaveBeenCalled();
    expect(saveWater).not.toHaveBeenCalled();
  });

  it('waits for a save already in flight before calling the discard API, showing "Descartando…"', async () => {
    const inFlight = deferred();
    const saveNotes = vi.fn().mockReturnValueOnce(inFlight.promise).mockResolvedValue({});
    vi.mocked(discardPlanChanges).mockResolvedValue(buildPlan());
    const { onDiscarded } = setup({ saveNotes });
    typeInto('Observações', 'rascunho');
    await advance(AUTOSAVE_DEBOUNCE_MS);
    expect(saveNotes).toHaveBeenCalledTimes(1);

    await clickButton('Descartar alterações');
    await clickButton('Descartar');

    expect(screen.getByRole('button', { name: 'Descartando…' })).toBeDisabled();
    expect(discardPlanChanges).not.toHaveBeenCalled();

    await act(async () => { inFlight.resolve({}); });
    await advance(0);

    expect(discardPlanChanges).toHaveBeenCalledWith(PLAN_ID);
    expect(onDiscarded).toHaveBeenCalledTimes(1);
  });

  it('on API error resumes the autosaves, saving the pending draft, and toasts error.userMessage', async () => {
    const error = Object.assign(new Error('x'), { userMessage: 'O plano ainda não foi publicado: não há versão publicada para restaurar.' });
    vi.mocked(discardPlanChanges).mockRejectedValue(error);
    const { saveNotes, saveWater, onDiscarded } = setup();
    await editAndOpenConfirm();

    await clickButton('Descartar');

    expect(discardPlanChanges).toHaveBeenCalledWith(PLAN_ID);
    expect(onDiscarded).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith('O plano ainda não foi publicado: não há versão publicada para restaurar.', 'error');
    expect(showToast).not.toHaveBeenCalledWith('Alterações descartadas.', 'success');
    expect(saveNotes).toHaveBeenCalledWith({ notes: 'rascunho' });
    expect(saveWater).toHaveBeenCalledWith({ water: '3000' });
    expect(screen.getByLabelText('Observações')).toHaveValue('rascunho');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('after a failed discard later edits are autosaved again', async () => {
    vi.mocked(discardPlanChanges).mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'Falhou' }));
    const { saveNotes } = setup();
    await editAndOpenConfirm();
    await clickButton('Descartar');
    saveNotes.mockClear();

    typeInto('Observações', 'rascunho!');
    await advance(AUTOSAVE_DEBOUNCE_MS);

    expect(saveNotes).toHaveBeenCalledWith({ notes: 'rascunho!' });
  });
});
