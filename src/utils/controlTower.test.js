import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTROL_TOWER_VIEWS, formatAdherenceDeltaPp, formatAdherencePct, formatPrCount,
  getControlTowerView, getRetryMessage, isFinanceStale, overdueSubcue,
} from './controlTower';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const LOADED = { data: {}, loading: false, error: null, rosterEmpty: false };

// ISO timestamp the given number of milliseconds before NOW.
const isoBefore = (ms) => new Date(NOW.getTime() - ms).toISOString();

// Replaces the no-break spaces Intl puts in currency text.
const plain = (text) => text.replace(/\u00a0/g, ' ');

describe('getControlTowerView', () => {
  it.each([
    ['error before any data', { data: null, error: 'x' }, CONTROL_TOWER_VIEWS.RETRY],
    ['error before any data, even with an empty roster', { data: null, error: 'x', rosterEmpty: true }, CONTROL_TOWER_VIEWS.RETRY],
    ['retrying after an error', { data: null, error: 'x', loading: true }, CONTROL_TOWER_VIEWS.SKELETON],
    ['empty roster', { rosterEmpty: true }, CONTROL_TOWER_VIEWS.WELCOME],
    ['data', {}, CONTROL_TOWER_VIEWS.DATA],
    ['failed or running refresh over data', { error: 'x', loading: true }, CONTROL_TOWER_VIEWS.DATA],
    ['first load', { data: null, loading: true }, CONTROL_TOWER_VIEWS.SKELETON],
    ['nothing at all', { data: null }, null],
  ])('%s', (_name, state, expected) => {
    expect(getControlTowerView({ ...LOADED, ...state })).toBe(expected);
  });
});

describe('getRetryMessage', () => {
  it('keeps an error text and replaces anything else by the generic one', () => {
    expect(getRetryMessage('Sem conexão')).toBe('Sem conexão');
    ['', null, true, new Error('raw')].forEach((error) => {
      expect(getRetryMessage(error)).toBe('Não foi possível atualizar.');
    });
  });
});

describe('isFinanceStale', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it('turns stale only after 15 minutes', () => {
    expect(isFinanceStale(isoBefore(0))).toBe(false);
    expect(isFinanceStale(isoBefore(15 * 60 * 1000))).toBe(false);
    expect(isFinanceStale(isoBefore(15 * 60 * 1000 + 1))).toBe(true);
  });

  it('is not stale for a missing, invalid or future time', () => {
    [null, undefined, '', 'nope', isoBefore(-60000)].forEach((time) => expect(isFinanceStale(time)).toBe(false));
  });
});

describe('formatAdherencePct', () => {
  it.each([['78.50', '78,5%'], [78, '78,0%'], [0, '0,0%'], ['0.00', '0,0%'], ['99.96', '100,0%'], [66.67, '66,7%']])('%s → %s', (pct, text) => {
    expect(formatAdherencePct(pct)).toBe(text);
  });
});

describe('formatAdherenceDeltaPp', () => {
  it.each([
    ['3.25', '+3,3 pp', 'up'],
    [12, '+12,0 pp', 'up'],
    ['-4.50', '−4,5 pp', 'down'],
    [0, '0 pp', 'neutral'],
    ['0.00', '0 pp', 'neutral'],
    [0.04, '0 pp', 'neutral'],
    [-0.04, '0 pp', 'neutral'],
  ])('%s → %s', (delta, text, direction) => {
    expect(formatAdherenceDeltaPp(delta)).toEqual({ text, direction });
  });

  it('is null without a usable number', () => {
    [null, undefined, 'abc', NaN, Infinity].forEach((delta) => expect(formatAdherenceDeltaPp(delta)).toBeNull());
  });
});

describe('formatPrCount', () => {
  it('is singular only for one', () => {
    expect([0, 1, 2].map(formatPrCount)).toEqual(['0 PRs', '1 PR', '2 PRs']);
  });
});

describe('overdueSubcue', () => {
  it('shows the amount, zero included', () => {
    expect(plain(overdueSubcue(false, '1250.50'))).toBe('R$ 1.250,50 em atraso');
    expect(plain(overdueSubcue(false, '0.00'))).toBe('R$ 0,00 em atraso');
    expect(overdueSubcue(false, null)).toBe('- em atraso');
  });

  it('hides the amount while stale', () => {
    expect(overdueSubcue(true, '1250.50')).toBe('Toque para atualizar');
  });
});
