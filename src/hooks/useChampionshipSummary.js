import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/axios';
import { translateError } from '../i18n';

const NOT_AVAILABLE_STATUS = 409;

// Every seal line of the summary: the 100% students and the other seals
const linesOf = (summary) => [...summary.full, ...summary.others];

// Students that still hold a seal not congratulated
const pendingCountOf = (summary) => new Set(linesOf(summary).filter((line) => line.congratulatedAt === null).map((line) => line.studentId)).size;

// Summary with the seals of the congratulated students (only the given lines when badgeIds is set) marked at the given instant and the pending count recomputed
const markCongratulated = (summary, studentIds, at, badgeIds = null) => {
  const done = new Set(studentIds);
  const given = badgeIds ? new Set(badgeIds) : null;
  const isTarget = (line) => done.has(line.studentId) && (!given || given.has(line.badgeId));
  const mark = (line) => (isTarget(line) && line.congratulatedAt === null ? { ...line, congratulatedAt: at } : line);
  const next = { ...summary, full: summary.full.map(mark), others: summary.others.map(mark) };
  return { ...next, pendingCount: pendingCountOf(next) };
};

// Error of a write with the message the screen shows, translated from the messageCode when the interceptor set none
const withUserMessage = (error) => {
  if (!error.userMessage) error.userMessage = translateError(error);
  return error;
};

// Summary of a closed weekly championship: loads it, marks it seen and congratulates students, seal lines or every pending one, keeping the marks in sync
const useChampionshipSummary = (challengeId, { enabled = true } = {}) => {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);
  const [congratulating, setCongratulating] = useState(false);
  const requestIdRef = useRef(0);
  const baseUrl = `/trainer/challenges/${challengeId}`;

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const response = await api.get(`${baseUrl}/summary`);
      if (requestId === requestIdRef.current) setSummary(response.data);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setSummary(null);
      if (err.response?.status !== NOT_AVAILABLE_STATUS) setError(err.userMessage || translateError(err));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    if (!enabled || !challengeId) return;
    load();
  }, [enabled, challengeId, load]);

  const markSeen = useCallback(async () => {
    try {
      const response = await api.post(`${baseUrl}/summary/seen`);
      setSummary((current) => (current ? { ...current, seenAt: response.data.seenAt } : current));
    } catch (err) {
      // why: seeing the summary again on the next visit is harmless, so a failed mark never interrupts the trainer
      console.error(err);
    }
  }, [baseUrl]);

  const send = useCallback(async (body) => {
    setCongratulating(true);
    try {
      const response = await api.post(`${baseUrl}/congratulations`, body);
      const at = new Date().toISOString();
      setSummary((current) => (current ? markCongratulated(current, response.data.congratulatedStudentIds, at, body.badgeIds) : current));
      return response.data;
    } catch (err) {
      throw withUserMessage(err);
    } finally {
      setCongratulating(false);
    }
  }, [baseUrl]);

  const congratulate = useCallback((studentIds) => send({ studentIds }), [send]);
  const congratulateBadges = useCallback((badgeIds) => send({ badgeIds }), [send]);
  const congratulateAll = useCallback(() => send({ all: true }), [send]);

  return { summary, loading, error, congratulating, reload: load, markSeen, congratulate, congratulateBadges, congratulateAll };
};

export default useChampionshipSummary;
