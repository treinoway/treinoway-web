import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../../test/test-utils';
import AiAssistant from './AiAssistant';
import { AiChatProvider } from '../../contexts/AiChatContext';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../api/axios';
import * as useStickToBottomModule from '../../hooks/useStickToBottom';
import * as useTrainerBriefingModule from '../../hooks/useTrainerBriefing';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
  refreshAccessToken: vi.fn(),
  clearAuthAndRedirect: vi.fn(),
}));
vi.mock('../../hooks/useStickToBottom', () => ({ default: vi.fn() }));
vi.mock('../../hooks/useTrainerBriefing', () => ({ default: vi.fn() }));

const PROMPT = 'Monte uma rotina para a Ana';
const RETRY = 'Tentar novamente';
const PLANS = 'Ver planos';
const BILLING_PATH = '/assinatura';
const DAILY_LIMIT = 'Você atingiu o limite de 30 mensagens por dia do iArnold no período de teste. Volte amanhã ou assine um plano.';
const RAW_SERVER_MESSAGE = 'RAW SERVER MESSAGE';

const PLAN_ERRORS = [
  ['AI_TRIAL_DAILY_LIMIT', { error: 'AI_TRIAL_DAILY_LIMIT', messageCode: 'platformPlan.aiTrialDailyLimit' }],
  ['AI_ACTIONS_EXCEEDED', { error: 'AI_ACTIONS_EXCEEDED', messageCode: 'platformPlan.aiActionsExceeded' }],
  ['AI_NOT_AVAILABLE', { error: 'AI_NOT_AVAILABLE', messageCode: 'platformPlan.aiNotAvailable' }],
  ['AI_NOT_AVAILABLE without a messageCode', { error: 'AI_NOT_AVAILABLE' }],
];

// Rejected answer of the chat stream endpoint with a JSON error body.
const refusal = (status, body) => ({ ok: false, status, json: () => Promise.resolve(body) });

// Runs the app as the Teufit Coach native shell (Capacitor native platform) or as a Capacitor web build.
const setNativeShell = (native) => {
  globalThis.Capacitor = { isNativePlatform: () => native };
};

// Types a message in the composer and sends it.
const sendMessage = async (user) => {
  await user.type(screen.getByRole('textbox', { name: 'Mensagem para o assistente' }), PROMPT);
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
};

// Renders the chat page with the real chat context and sends one message.
const renderAndSend = async () => {
  const user = userEvent.setup();
  renderWithRouter(<AiChatProvider><AiAssistant /></AiChatProvider>, { route: '/ai-assistant' });
  await sendMessage(user);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  return user;
};

describe('AiAssistant: plan errors in the native Coach build (round 6)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({
      accessToken: 'token',
      user: { id: 'user-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com' },
    });
    api.get.mockResolvedValue({ data: [] });
    vi.mocked(useTrainerBriefingModule.default).mockReturnValue({ data: null, loading: false, error: null });
    vi.mocked(useStickToBottomModule.default).mockReturnValue({
      isNearBottom: true, shouldFollow: true, scrollToBottom: vi.fn(), onScroll: vi.fn(), bottomRef: { current: null },
    });
    global.fetch = vi.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete globalThis.Capacitor;
  });

  describe('native shell', () => {
    beforeEach(() => {
      setNativeShell(true);
    });

    it.each(PLAN_ERRORS)('shows the %s error with neither "Ver planos" nor "Tentar novamente"', async (_label, body) => {
      global.fetch.mockResolvedValue(refusal(403, { ...body, message: RAW_SERVER_MESSAGE }));
      await renderAndSend();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveClass('ds-banner');
      expect(alert).not.toHaveTextContent(RAW_SERVER_MESSAGE);
      expect(within(alert).queryByRole('link', { name: PLANS })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: PLANS })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
    });

    it('keeps the daily-limit message itself, only without the plans link', async () => {
      global.fetch.mockResolvedValue(refusal(403, { error: 'AI_TRIAL_DAILY_LIMIT', messageCode: 'platformPlan.aiTrialDailyLimit' }));
      await renderAndSend();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(DAILY_LIMIT);
      expect(screen.queryByRole('link', { name: PLANS })).not.toBeInTheDocument();
    });

    it('keeps "Tentar novamente" on a network failure and resends from it (regression guard)', async () => {
      global.fetch.mockRejectedValue(new TypeError('Failed to fetch'));
      const user = await renderAndSend();

      const retry = await screen.findByRole('button', { name: RETRY });
      expect(screen.queryByRole('link', { name: PLANS })).not.toBeInTheDocument();
      await user.click(retry);

      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
    });
  });

  describe('web build', () => {
    it.each(PLAN_ERRORS)('keeps "Ver planos" to /assinatura, with no retry, for %s when Capacitor runs on the web (regression guard)', async (_label, body) => {
      setNativeShell(false);
      global.fetch.mockResolvedValue(refusal(403, body));
      await renderAndSend();

      const alert = await screen.findByRole('alert');
      expect(await within(alert).findByRole('link', { name: PLANS })).toHaveAttribute('href', BILLING_PATH);
      expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
    });
  });
});
