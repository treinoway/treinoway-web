import { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '../test/test-utils';
import { AiChatProvider, useAiChat } from './AiChatContext';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import api, { refreshAccessToken } from '../api/axios';

vi.mock('./AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('./ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
  refreshAccessToken: vi.fn(),
}));

const MESSAGE_CODE = 'platformPlan.aiTrialDailyLimit';
const DAILY_LIMIT = 'Você atingiu o limite de 30 mensagens por dia do iArnold no período de teste. Volte amanhã ou assine um plano.';
const GENERIC_FORBIDDEN = 'Você não tem permissão para esta ação.';

const chat = { current: null };

// Renders the error state of the chat as text and exposes the live context value to the tests.
const Probe = () => {
  const ctx = useAiChat();
  useEffect(() => {
    chat.current = ctx;
  });
  return (
    <div>
      <p role="alert">{ctx.errorMessage ?? 'none'}</p>
      <p>{`retry: ${ctx.errorRetry ?? 'none'}`}</p>
      <p>{`code: ${ctx.errorCode ?? 'none'}`}</p>
      <p>{`loading: ${ctx.loading}`}</p>
    </div>
  );
};

// Fetch answer of the service refusing the chat turn with the daily limit of the trial.
const dailyLimitRefusal = () => ({
  ok: false,
  status: 403,
  json: () => Promise.resolve({ error: 'CODE_WITHOUT_OWN_TRANSLATION', messageCode: MESSAGE_CODE, message: 'RAW SERVER MESSAGE' }),
});

// Sends a message through the context inside act().
const send = (text) => act(async () => { chat.current.sendMessage(text); });

describe('AiChatContext: daily limit of iArnold during the trial', () => {
  let showToast;
  const originalFetch = global.fetch;

  beforeEach(() => {
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue({ accessToken: 'test-token', user: { id: 'user-1', email: 'one@test.com' } });
    api.get.mockReset();
    vi.mocked(refreshAccessToken).mockReset();
    global.fetch = vi.fn().mockResolvedValue(dailyLimitRefusal());
    localStorage.clear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('gives the chat error surface the daily-limit message of the 403, not the generic one or the raw server text', async () => {
    render(<AiChatProvider><Probe /></AiChatProvider>);

    await send('Monte um treino');

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(DAILY_LIMIT));
    expect(screen.getByRole('alert')).not.toHaveTextContent(GENERIC_FORBIDDEN);
    expect(screen.queryByText(/RAW SERVER MESSAGE/)).not.toBeInTheDocument();
    expect(screen.getByText(`code: ${MESSAGE_CODE}`)).toBeInTheDocument();
    expect(screen.getByText('retry: Monte um treino')).toBeInTheDocument();
    expect(screen.getByText('loading: false')).toBeInTheDocument();
    expect(showToast).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
