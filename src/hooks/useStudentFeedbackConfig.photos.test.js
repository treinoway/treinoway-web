import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '../test/test-utils';
import useStudentFeedbackConfig from './useStudentFeedbackConfig';
import api from '../api/axios';

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const CONFIG_URL = '/trainer/student-feedbacks/config';
const SAVED_BEFORE_PHOTOS = { autoSendEnabled: false, d7: true, d15: true, d21: true, d30: true, recurring: true };

let stored = SAVED_BEFORE_PHOTOS;

// Routes the configuration requests over the saved configuration given; a save merges the sent fields into it
const mockApi = (saved = SAVED_BEFORE_PHOTOS) => {
  stored = { ...saved };
  api.get.mockImplementation((url) => {
    if (url === CONFIG_URL) return Promise.resolve({ data: { ...stored } });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  api.put.mockImplementation((url, changes) => {
    stored = { ...stored, ...changes };
    return Promise.resolve({ data: { ...stored } });
  });
};

// Renders the hook and waits for the saved configuration
const renderConfig = async () => {
  const view = renderHook(() => useStudentFeedbackConfig());
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
};

// Sets the photos switch of the draft
const setPhotos = (result, value) => act(() => result.current.setField('photosEnabled', value));

beforeEach(() => {
  vi.clearAllMocks();
  mockApi();
});

describe('useStudentFeedbackConfig: photos on a configuration saved before the field existed', () => {
  it('has nothing to save when the photos are left off', async () => {
    const { result } = await renderConfig();

    setPhotos(result, false);

    expect(result.current.config.photosEnabled).toBe(false);
    expect(result.current.isDirty).toBe(false);
    expect(result.current.canSave).toBe(false);
  });

  it('has a change to save once the photos are turned on', async () => {
    const { result } = await renderConfig();

    setPhotos(result, true);

    expect(result.current.config.photosEnabled).toBe(true);
    expect(result.current.isDirty).toBe(true);
    expect(result.current.canSave).toBe(true);
  });

  it('has nothing to save after turning the photos on and off again', async () => {
    const { result } = await renderConfig();

    setPhotos(result, true);
    setPhotos(result, false);

    expect(result.current.isDirty).toBe(false);
    expect(result.current.canSave).toBe(false);
  });

  it('sends { photosEnabled: true } as the only changed field and ends clean with the photos on', async () => {
    const { result } = await renderConfig();
    setPhotos(result, true);

    await act(() => result.current.save());

    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { photosEnabled: true });
    expect(result.current.config.photosEnabled).toBe(true);
    expect(result.current.isDirty).toBe(false);
  });

  it('sends the photos along with another changed field, and nothing else', async () => {
    const { result } = await renderConfig();
    setPhotos(result, true);
    act(() => result.current.setField('d15', false));

    await act(() => result.current.save());

    expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { photosEnabled: true, d15: false });
  });

  it('leaves the photos out of the save when they went on and off while another field changed', async () => {
    const { result } = await renderConfig();
    setPhotos(result, true);
    setPhotos(result, false);
    act(() => result.current.setField('d15', false));

    await act(() => result.current.save());

    expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { d15: false });
  });
});

describe('useStudentFeedbackConfig: photos on a configuration saved with them on', () => {
  beforeEach(() => {
    mockApi({ ...SAVED_BEFORE_PHOTOS, photosEnabled: true });
  });

  it('loads clean with the photos on', async () => {
    const { result } = await renderConfig();

    expect(result.current.config.photosEnabled).toBe(true);
    expect(result.current.isDirty).toBe(false);
  });

  it('sends { photosEnabled: false } as the only changed field when they are turned off', async () => {
    const { result } = await renderConfig();
    setPhotos(result, false);
    expect(result.current.isDirty).toBe(true);

    await act(() => result.current.save());

    expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { photosEnabled: false });
    expect(result.current.isDirty).toBe(false);
  });

  it('has nothing to save after turning the photos off and on again', async () => {
    const { result } = await renderConfig();

    setPhotos(result, false);
    setPhotos(result, true);

    expect(result.current.isDirty).toBe(false);
  });
});
