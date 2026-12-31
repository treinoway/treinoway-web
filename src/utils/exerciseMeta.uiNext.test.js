import { describe, expect, it } from 'vitest';
import { PRESCRIPTION_COLUMNS, getPrescriptionColumns } from './exerciseMeta';

const EXERCISE = { sets: 4, repetitions: { min: 8, max: 12 }, hasLoad: true, suggestedLoad: 22.5, restInterval: 90 };

// Columns of the default exercise with overrides.
const columnsOf = (overrides, options) => getPrescriptionColumns({ ...EXERCISE, ...overrides }, options);

describe('getPrescriptionColumns', () => {
  it('fills the four columns', () => {
    expect(columnsOf()).toEqual({ sets: '4', reps: '8 a 12', load: '22,5 kg', rest: '90 s' });
    expect(Object.keys(columnsOf())).toEqual(PRESCRIPTION_COLUMNS);
  });

  it('is null in every column without a prescription', () => {
    const empty = { sets: null, reps: null, load: null, rest: null };
    expect(getPrescriptionColumns({})).toEqual(empty);
    expect(getPrescriptionColumns({ sets: null, repetitions: null, duration: null, hasLoad: false, suggestedLoad: null, restInterval: null })).toEqual(empty);
  });

  it('shows a single number for equal reps', () => {
    expect(columnsOf({ repetitions: { min: 10, max: 10 } }).reps).toBe('10');
  });

  it('shows the duration of a timed exercise', () => {
    expect(columnsOf({ repetitions: null, duration: 50 }).reps).toBe('50 s');
    expect(columnsOf({ prescriptionMode: 'duration', duration: 50 }).reps).toBe('50 s');
    expect(columnsOf({ prescriptionMode: 'duration', duration: null }).reps).toBeNull();
  });

  it('lets the reps win over a leftover duration', () => {
    expect(columnsOf({ duration: 50 }).reps).toBe('8 a 12');
    expect(columnsOf({ prescriptionMode: 'reps', repetitions: null, duration: 50 }).reps).toBeNull();
  });

  it('shows the load only when the exercise uses one, zero included', () => {
    expect(columnsOf({ suggestedLoad: 0 }).load).toBe('0 kg');
    expect(columnsOf({ suggestedLoad: '20.50' }).load).toBe('20,50 kg');
    expect(columnsOf({ suggestedLoad: null }).load).toBeNull();
    expect(columnsOf({ hasLoad: false }).load).toBeNull();
  });

  it('leaves the rest out when it is zero or shared by the bi-set', () => {
    expect(columnsOf({ restInterval: 0 }).rest).toBeNull();
    expect(columnsOf({}, { hideRest: true })).toEqual({ sets: '4', reps: '8 a 12', load: '22,5 kg', rest: null });
  });
});
