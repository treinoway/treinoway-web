import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

import api from '../api/axios';
import useChampionshipSummary from './useChampionshipSummary';

const SUMMARY_URL = '/trainer/challenges/c1/summary';
const CONGRATS_URL = '/trainer/challenges/c1/congratulations';

// Seal line of the summary as the service sends it
const seal = (overrides) => ({
  badgeId: 'b1',
  studentId: 's1',
  displayName: 'Ana B.',
  initials: 'AB',
  type: 'championship_100',
  level: null,
  detail: null,
  position: 1,
  tied: false,
  streak: 7,
  congratulatedAt: null,
  ...overrides,
});

// Summary of a closed weekly championship: Ana and Bruno at 100%, Bruno also with Sequência 4, Eduarda with Maior evolução
const summaryData = () => ({
  challengeId: 'c1',
  name: 'Verão',
  startDate: '2026-09-21',
  endDate: '2026-10-18',
  weeks: 4,
  closedAt: '2026-10-19T00:00:00.000Z',
  seenAt: null,
  rankedCount: 17,
  average: 82,
  beforeAverage: 79,
  fullCount: 2,
  biggestEvolution: { rise: 17, students: [{ studentId: 's3', displayName: 'Eduarda P.', initials: 'EP', before: 71, after: 88 }] },
  full: [
    seal({ badgeId: 'b1', studentId: 's1', displayName: 'Ana B.' }),
    seal({ badgeId: 'b2', studentId: 's2', displayName: 'Bruno M.', position: 2 }),
  ],
  others: [
    seal({ badgeId: 'b3', studentId: 's3', displayName: 'Eduarda P.', type: 'biggest_evolution', detail: { before: 71, after: 88, rise: 17 }, position: 5 }),
    seal({ badgeId: 'b4', studentId: 's2', displayName: 'Bruno M.', type: 'streak', level: 4, position: 2 }),
  ],
  pendingCount: 3,
});

// Lines of the summary that belong to a student
const linesOf = (summary, studentId) => [...summary.full, ...summary.others].filter((line) => line.studentId === studentId);

describe('useChampionshipSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: summaryData() });
  });

  it('GAM-28 loads the summary of the championship and marks it seen', async () => {
    api.post.mockResolvedValue({ data: { seenAt: '2026-10-20T12:00:00.000Z' } });
    const { result } = renderHook(() => useChampionshipSummary('c1'));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api.get).toHaveBeenCalledWith(SUMMARY_URL);
    expect(result.current.summary.name).toBe('Verão');
    expect(result.current.summary.seenAt).toBeNull();

    await act(async () => {
      await result.current.markSeen();
    });

    expect(api.post).toHaveBeenCalledWith(`${SUMMARY_URL}/seen`);
    expect(result.current.summary.seenAt).toBe('2026-10-20T12:00:00.000Z');
  });

  it('GAM-28 has no summary and no error for a championship without one (409)', async () => {
    api.get.mockRejectedValue({ response: { status: 409, data: { messageCode: 'consistencyRanking.summary.notAvailable' } }, userMessage: 'O resumo só existe para campeonato em semanas encerrado.' });
    const { result } = renderHook(() => useChampionshipSummary('c1'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.summary).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('does not ask for the summary while disabled', async () => {
    const { result } = renderHook(() => useChampionshipSummary('c1', { enabled: false }));

    await act(async () => {});

    expect(api.get).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
    expect(result.current.summary).toBeNull();
  });

  it('GAM-31 congratulates one student and marks them', async () => {
    api.post.mockResolvedValue({ data: { congratulatedStudentIds: ['s2'], failedStudentIds: [] } });
    const { result } = renderHook(() => useChampionshipSummary('c1'));
    await waitFor(() => expect(result.current.summary).not.toBeNull());

    let outcome;
    await act(async () => {
      outcome = await result.current.congratulate(['s2']);
    });

    expect(api.post).toHaveBeenCalledWith(CONGRATS_URL, { studentIds: ['s2'] });
    expect(outcome).toEqual({ congratulatedStudentIds: ['s2'], failedStudentIds: [] });
    const bruno = linesOf(result.current.summary, 's2');
    expect(bruno).toHaveLength(2);
    bruno.forEach((line) => expect(line.congratulatedAt).toEqual(expect.any(String)));
    linesOf(result.current.summary, 's1').forEach((line) => expect(line.congratulatedAt).toBeNull());
    linesOf(result.current.summary, 's3').forEach((line) => expect(line.congratulatedAt).toBeNull());
    expect(result.current.summary.pendingCount).toBe(2);
  });

  it('GAM-31 congratulates one seal line and marks only that line', async () => {
    api.post.mockResolvedValue({ data: { congratulatedStudentIds: ['s2'], failedStudentIds: [] } });
    const { result } = renderHook(() => useChampionshipSummary('c1'));
    await waitFor(() => expect(result.current.summary).not.toBeNull());

    let outcome;
    await act(async () => {
      outcome = await result.current.congratulateBadges(['b4']);
    });

    expect(api.post).toHaveBeenCalledWith(CONGRATS_URL, { badgeIds: ['b4'] });
    expect(outcome).toEqual({ congratulatedStudentIds: ['s2'], failedStudentIds: [] });
    const marks = Object.fromEntries([...result.current.summary.full, ...result.current.summary.others].map((line) => [line.badgeId, line.congratulatedAt]));
    expect(marks).toEqual({ b1: null, b2: null, b3: null, b4: expect.any(String) });
    expect(result.current.summary.pendingCount).toBe(3);
  });

  it('GAM-31 leaves a student whose push failed unmarked', async () => {
    api.post.mockResolvedValue({ data: { congratulatedStudentIds: [], failedStudentIds: ['s1'] } });
    const { result } = renderHook(() => useChampionshipSummary('c1'));
    await waitFor(() => expect(result.current.summary).not.toBeNull());

    let outcome;
    await act(async () => {
      outcome = await result.current.congratulate(['s1']);
    });

    expect(outcome.failedStudentIds).toEqual(['s1']);
    linesOf(result.current.summary, 's1').forEach((line) => expect(line.congratulatedAt).toBeNull());
    expect(result.current.summary.pendingCount).toBe(3);
  });

  it('GAM-31 rejects with the translated message when push is unavailable (503) and marks nobody', async () => {
    api.post.mockRejectedValue({ response: { status: 503, data: { messageCode: 'consistencyRanking.push.unavailable' } } });
    const { result } = renderHook(() => useChampionshipSummary('c1'));
    await waitFor(() => expect(result.current.summary).not.toBeNull());

    let caught;
    await act(async () => {
      await result.current.congratulate(['s1']).catch((error) => { caught = error; });
    });

    expect(caught.userMessage).toBe('O envio de notificações está indisponível no momento. Tente de novo mais tarde.');
    expect(result.current.congratulating).toBe(false);
    linesOf(result.current.summary, 's1').forEach((line) => expect(line.congratulatedAt).toBeNull());
  });

  it('GAM-32 congratulates every pending student', async () => {
    api.post.mockResolvedValue({ data: { congratulatedStudentIds: ['s1', 's2', 's3'], failedStudentIds: [] } });
    const { result } = renderHook(() => useChampionshipSummary('c1'));
    await waitFor(() => expect(result.current.summary).not.toBeNull());

    await act(async () => {
      await result.current.congratulateAll();
    });

    expect(api.post).toHaveBeenCalledWith(CONGRATS_URL, { all: true });
    const lines = [...result.current.summary.full, ...result.current.summary.others];
    expect(lines).toHaveLength(4);
    lines.forEach((line) => expect(line.congratulatedAt).toEqual(expect.any(String)));
    expect(result.current.summary.pendingCount).toBe(0);
  });
});
