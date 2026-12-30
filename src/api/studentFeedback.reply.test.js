import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import api from './axios';
import { saveStudentFeedbackReply } from './studentFeedback';

const REPLY_URL = '/trainer/student-feedbacks/fb-1/reply';

describe('saveStudentFeedbackReply', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('puts the text on the reply of the feedback and returns what the service answered', async () => {
    const saved = {
      id: 'fb-1',
      readAt: '2026-12-24T15:00:00.000Z',
      trainerReply: { text: 'Boa semana!', createdAt: '2026-12-24T15:00:00.000Z', updatedAt: null, seenAt: null },
    };
    api.put.mockResolvedValue({ data: saved });

    const result = await saveStudentFeedbackReply('fb-1', 'Boa semana!');

    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.put).toHaveBeenCalledWith(REPLY_URL, { text: 'Boa semana!' });
    expect(result).toEqual(saved);
  });

  it('lets the request error reach the caller untouched', async () => {
    const error = { userMessage: 'Feedback não encontrado.' };
    api.put.mockRejectedValue(error);

    await expect(saveStudentFeedbackReply('fb-1', 'Boa semana!')).rejects.toBe(error);
  });
});
