import { useState } from 'react';
import PropTypes from 'prop-types';
import userEvent from '@testing-library/user-event';
import { act, render, renderHook, screen } from '../test/test-utils';
import useRestorablePlan from './useRestorablePlan';
import { buildGuidance, buildPlan } from '../test/nutritionFixtures';

const DRAFT_PLAN = buildPlan({ hasUnpublishedChanges: true, guidance: buildGuidance({ observations: 'Rascunho' }) });
const PUBLISHED_PLAN = buildPlan({ hasUnpublishedChanges: false, guidance: buildGuidance({ observations: 'Publicado' }) });

// Test helper: editor that seeds local form state from the plan once, like the prescription steps.
const NotesEditor = ({ plan, onRestore }) => {
  const [notes, setNotes] = useState(plan.guidance.observations);
  return (
    <>
      <label>Observações<input value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      <button type="button" onClick={() => onRestore(PUBLISHED_PLAN)}>Restaurar</button>
    </>
  );
};

NotesEditor.propTypes = { plan: PropTypes.object.isRequired, onRestore: PropTypes.func.isRequired };

// Test helper: step that keys the editor by the restorable plan.
const RestorableStep = () => {
  const restorable = useRestorablePlan(DRAFT_PLAN);
  return <NotesEditor key={restorable.key} plan={restorable.plan} onRestore={restorable.restore} />;
};

describe('useRestorablePlan', () => {
  it('holds the initial plan', () => {
    const { result } = renderHook(() => useRestorablePlan(DRAFT_PLAN));
    expect(result.current.plan).toBe(DRAFT_PLAN);
  });

  it('restore(plan) replaces the plan and changes the key', () => {
    const { result } = renderHook(() => useRestorablePlan(DRAFT_PLAN));
    const firstKey = result.current.key;

    act(() => result.current.restore(PUBLISHED_PLAN));

    expect(result.current.plan).toBe(PUBLISHED_PLAN);
    expect(result.current.key).not.toBe(firstKey);
  });

  it('every restore yields a new key, even with the same plan', () => {
    const { result } = renderHook(() => useRestorablePlan(DRAFT_PLAN));
    act(() => result.current.restore(PUBLISHED_PLAN));
    const secondKey = result.current.key;

    act(() => result.current.restore(PUBLISHED_PLAN));

    expect(result.current.key).not.toBe(secondKey);
  });

  it('re-renders and a new initial plan do not change the key nor the held plan', () => {
    const { result, rerender } = renderHook(({ plan }) => useRestorablePlan(plan), { initialProps: { plan: DRAFT_PLAN } });
    const firstKey = result.current.key;

    rerender({ plan: PUBLISHED_PLAN });

    expect(result.current.key).toBe(firstKey);
    expect(result.current.plan).toBe(DRAFT_PLAN);
  });

  it('keeps restore stable across renders', () => {
    const { result, rerender } = renderHook(() => useRestorablePlan(DRAFT_PLAN));
    const firstRestore = result.current.restore;
    rerender();
    expect(result.current.restore).toBe(firstRestore);
  });

  it('editing keeps the editor mounted; restoring remounts it with the restored values', async () => {
    const user = userEvent.setup();
    render(<RestorableStep />);
    const input = screen.getByLabelText('Observações');
    expect(input).toHaveValue('Rascunho');

    await user.type(input, ' editado');
    expect(screen.getByLabelText('Observações')).toHaveValue('Rascunho editado');

    await user.click(screen.getByRole('button', { name: 'Restaurar' }));

    expect(screen.getByLabelText('Observações')).toHaveValue('Publicado');
  });
});
