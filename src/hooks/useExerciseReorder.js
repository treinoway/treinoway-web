import { useState, useEffect, useCallback, useMemo } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { useToast } from '../contexts/ToastContext';
import buildExerciseRenderEntries from '../utils/exerciseRenderEntries';

/**
 * Manages optimistic reordering of exercise render-entries within a training.
 *
 * Drag unit = a render entry (a single exercise OR an entire bi-set block).
 * The hook:
 *   1. Derives render entries from `exercises` via buildExerciseRenderEntries.
 *   2. On dragEnd: reorders entries optimistically, flattens back to exercises
 *      (keeping bi-set members contiguous), and delegates persistence to the
 *      injected `onReorder` callback. The callback owns the API call (or the
 *      local-only update for draft/template builders) — this hook never calls
 *      the API directly.
 *   3. Rolls back local state and shows an error toast on failure.
 *   4. Resets local state whenever the canonical `exercises` prop changes
 *      (e.g. after a refetch from the parent).
 *
 * @param {object}   params
 * @param {string}   params.trainingId        - Training id (UUID or temp draft id).
 * @param {object[]} params.exercises         - Canonical flat exercise array.
 * @param {boolean}  params.readOnly          - When true, all drag handlers are no-ops.
 * @param {Function} [params.onReorder]       - async (orderedExerciseIds, reorderedExercises) => void.
 *                                              Persists the new order. Omit/null to disable persistence.
 * @param {Function} [params.onRefetchTraining] - Called after a successful onReorder.
 *
 * @returns {{
 *   localExercises: object[],
 *   localEntries:   Array,
 *   entryIds:       string[],
 *   activeEntry:    object|null,
 *   handleDragStart: Function,
 *   handleDragEnd:   Function,
 *   handleDragCancel:Function,
 *   moveEntry:       Function,  - (entryId, -1 | 1) moves one entry a step up/down (row-menu fallback to drag).
 * }}
 */
const useExerciseReorder = ({ exercises, readOnly, onReorder, onRefetchTraining }) => {
  const { showToast } = useToast();

  // localExercises shadows training.exercises during a drag.
  // Resets whenever the canonical prop changes (e.g. after server refetch).
  const [localExercises, setLocalExercises] = useState(exercises);
  const [activeEntry, setActiveEntry] = useState(null);

  useEffect(() => {
    setLocalExercises(exercises);
  }, [exercises]);

  const localEntries = useMemo(
    () => buildExerciseRenderEntries(localExercises),
    [localExercises]
  );

  // One stable id per drag unit.
  // Single exercise → ex.id ; Bi-set group → first member's id.
  const entryIds = useMemo(
    () => localEntries.map((e) => (e.kind === 'single' ? e.ex.id : e.members[0].id)),
    [localEntries]
  );

  const handleDragStart = useCallback(
    ({ active }) => {
      if (readOnly) return;
      const entry = localEntries.find(
        (e) => (e.kind === 'single' ? e.ex.id : e.members[0].id) === active.id
      );
      setActiveEntry(entry ?? null);
    },
    [localEntries, readOnly]
  );

  const commitMove = useCallback(
    async (fromIdx, toIdx) => {
      const reorderedEntries = arrayMove(localEntries, fromIdx, toIdx);
      const reorderedExercises = reorderedEntries.flatMap((entry) =>
        entry.kind === 'single' ? [entry.ex] : entry.members
      );
      const previousExercises = localExercises;
      setLocalExercises(reorderedExercises);
      // why: substitutes are children of a principal; the order endpoint rejects them.
      const exerciseIds = reorderedExercises.filter((ex) => !ex.isSubstitute).map((ex) => ex.id);
      try {
        if (onReorder) await onReorder(exerciseIds, reorderedExercises);
        if (onRefetchTraining) await onRefetchTraining();
      } catch (err) {
        setLocalExercises(previousExercises);
        showToast(err.userMessage || 'Não foi possível reordenar os exercícios.', 'error');
      }
    },
    [localEntries, localExercises, onReorder, onRefetchTraining, showToast]
  );

  const handleDragEnd = useCallback(
    async ({ active, over }) => {
      setActiveEntry(null);
      if (readOnly || !over || active.id === over.id) return;
      const fromIdx = entryIds.indexOf(active.id);
      const toIdx = entryIds.indexOf(over.id);
      if (fromIdx === -1 || toIdx === -1) return;
      await commitMove(fromIdx, toIdx);
    },
    [readOnly, entryIds, commitMove]
  );

  const moveEntry = useCallback(
    async (entryId, offset) => {
      const fromIdx = entryIds.indexOf(entryId);
      const toIdx = fromIdx + offset;
      if (readOnly || fromIdx === -1 || toIdx < 0 || toIdx >= entryIds.length) return;
      await commitMove(fromIdx, toIdx);
    },
    [readOnly, entryIds, commitMove]
  );

  const handleDragCancel = useCallback(() => {
    setActiveEntry(null);
  }, []);

  return {
    localExercises,
    localEntries,
    entryIds,
    activeEntry,
    handleDragStart,
    handleDragEnd,
    handleDragCancel,
    moveEntry,
  };
};

export default useExerciseReorder;
