import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { renderHook, act } from '../test/test-utils';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import useSectionReorder from './useSectionReorder';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const mockShowToast = vi.fn();
const REORDER_URL = '/trainer/anamneses/anam-1/sections/reorder';

// Three sections stored out of order; `order` defines the outline position.
const SECTIONS = [
  { id: 's-2', title: 'Histórico', order: 1 },
  { id: 's-1', title: 'Objetivos', order: 0 },
  { id: 's-3', title: 'Rotina', order: 2 },
];

// Renders the hook over a stateful anamnesis so optimistic updates are observable.
const renderReorder = () => {
  const refetch = vi.fn();
  const rendered = renderHook(() => {
    const [anamnesis, setAnamnesis] = useState({ id: 'anam-1', sections: SECTIONS });
    const reorder = useSectionReorder({ anamnesisId: 'anam-1', anamnesis, setAnamnesis, refetch });
    return { anamnesis, ...reorder };
  });
  return { ...rendered, refetch };
};

// Section ids by their current `order`.
const orderedIds = (result) =>
  [...result.current.anamnesis.sections].sort((a, b) => a.order - b.order).map((s) => s.id);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
});

describe('useSectionReorder — moveSectionBy', () => {
  it('moves a section one step down and persists the new order', async () => {
    api.patch.mockResolvedValue({ data: {} });
    const { result } = renderReorder();

    await act(async () => { await result.current.moveSectionBy('s-1', 1); });

    expect(orderedIds(result)).toEqual(['s-2', 's-1', 's-3']);
    expect(api.patch).toHaveBeenCalledWith(REORDER_URL, { orderedIds: ['s-2', 's-1', 's-3'] });
  });

  it('moves a section one step up and rewrites every order index', async () => {
    api.patch.mockResolvedValue({ data: {} });
    const { result } = renderReorder();

    await act(async () => { await result.current.moveSectionBy('s-3', -1); });

    expect(api.patch).toHaveBeenCalledWith(REORDER_URL, { orderedIds: ['s-1', 's-3', 's-2'] });
    expect(result.current.anamnesis.sections.map((s) => [s.id, s.order])).toEqual([['s-1', 0], ['s-3', 1], ['s-2', 2]]);
  });

  it('is a no-op moving the first section up', async () => {
    const { result } = renderReorder();

    await act(async () => { await result.current.moveSectionBy('s-1', -1); });

    expect(api.patch).not.toHaveBeenCalled();
    expect(result.current.anamnesis.sections).toBe(SECTIONS);
  });

  it('is a no-op moving the last section down', async () => {
    const { result } = renderReorder();

    await act(async () => { await result.current.moveSectionBy('s-3', 1); });

    expect(api.patch).not.toHaveBeenCalled();
    expect(result.current.anamnesis.sections).toBe(SECTIONS);
  });

  it('is a no-op for an unknown section id', async () => {
    const { result } = renderReorder();

    await act(async () => { await result.current.moveSectionBy('missing', 1); });

    expect(api.patch).not.toHaveBeenCalled();
    expect(result.current.anamnesis.sections).toBe(SECTIONS);
  });

  it('applies the new order before the request settles', async () => {
    let resolvePatch;
    api.patch.mockReturnValue(new Promise((resolve) => { resolvePatch = resolve; }));
    const { result } = renderReorder();

    act(() => { result.current.moveSectionBy('s-1', 1); });

    expect(orderedIds(result)).toEqual(['s-2', 's-1', 's-3']);
    await act(async () => { resolvePatch({ data: {} }); });
  });

  it('shows the API message and reloads the anamnesis when the request fails', async () => {
    api.patch.mockRejectedValue(Object.assign(new Error('fail'), { userMessage: 'Não foi possível reordenar as seções.' }));
    const { result, refetch } = renderReorder();

    await act(async () => { await result.current.moveSectionBy('s-1', 1); });

    expect(mockShowToast).toHaveBeenCalledWith('Não foi possível reordenar as seções.', 'error');
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('does not reload on success', async () => {
    api.patch.mockResolvedValue({ data: {} });
    const { result, refetch } = renderReorder();

    await act(async () => { await result.current.moveSectionBy('s-2', 1); });

    expect(refetch).not.toHaveBeenCalled();
    expect(mockShowToast).not.toHaveBeenCalled();
  });
});
