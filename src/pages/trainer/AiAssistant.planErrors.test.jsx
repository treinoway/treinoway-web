import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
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

// Rejected answer of the chat stream endpoint with a JSON error body.
const refusal = (status, body) => ({ ok: false, status, json: () => Promise.resolve(body) });

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// Types a message in the composer and sends it.
const sendMessage = async (user) => {
  await user.type(screen.getByRole('textbox', { name: 'Mensagem para o assistente' }), PROMPT);
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
};

// Renders the chat page with the real chat context and sends one message.
const renderAndSend = async () => {
  const user = userEvent.setup();
  renderWithRouter(<AiChatProvider><AiAssistant /><LocationProbe /></AiChatProvider>, { route: '/ai-assistant' });
  await sendMessage(user);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  return user;
};

describe('AiAssistant: errors of the plan in the chat', () => {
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
  });

  it.each([
    ['AI_TRIAL_DAILY_LIMIT', { error: 'AI_TRIAL_DAILY_LIMIT', messageCode: 'platformPlan.aiTrialDailyLimit' }],
    ['AI_ACTIONS_EXCEEDED', { error: 'AI_ACTIONS_EXCEEDED', messageCode: 'platformPlan.aiActionsExceeded' }],
    ['AI_NOT_AVAILABLE', { error: 'AI_NOT_AVAILABLE', messageCode: 'platformPlan.aiNotAvailable' }],
    ['AI_NOT_AVAILABLE without a messageCode', { error: 'AI_NOT_AVAILABLE' }],
  ])('offers "Ver planos" to /assinatura and no retry for %s', async (_label, body) => {
    global.fetch.mockResolvedValue(refusal(403, { ...body, message: 'RAW SERVER MESSAGE' }));
    await renderAndSend();

    const alert = await screen.findByRole('alert');
    const plansLink = await within(alert).findByRole('link', { name: PLANS });
    expect(plansLink).toHaveAttribute('href', BILLING_PATH);
    expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
    expect(alert).not.toHaveTextContent('RAW SERVER MESSAGE');
  });

  it('keeps the daily-limit message next to the plans link', async () => {
    global.fetch.mockResolvedValue(refusal(403, { error: 'AI_TRIAL_DAILY_LIMIT', messageCode: 'platformPlan.aiTrialDailyLimit' }));
    await renderAndSend();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(DAILY_LIMIT);
    expect(await within(alert).findByRole('link', { name: PLANS })).toBeInTheDocument();
  });

  it('opens the subscription page from "Ver planos"', async () => {
    global.fetch.mockResolvedValue(refusal(403, { error: 'AI_ACTIONS_EXCEEDED', messageCode: 'platformPlan.aiActionsExceeded' }));
    const user = await renderAndSend();

    await user.click(await screen.findByRole('link', { name: PLANS }));

    expect(screen.getByLabelText('location')).toHaveTextContent(BILLING_PATH);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps "Tentar novamente", with no plans link, when the e-mail must be confirmed (regression guard)', async () => {
    global.fetch.mockResolvedValue(refusal(403, { error: 'EMAIL_VERIFICATION_REQUIRED', messageCode: 'emailVerification.required' }));
    const user = await renderAndSend();

    const retry = await screen.findByRole('button', { name: RETRY });
    expect(screen.queryByRole('link', { name: PLANS })).not.toBeInTheDocument();
    await user.click(retry);

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  });

  it('keeps "Tentar novamente", with no plans link, on a network failure (regression guard)', async () => {
    global.fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    await renderAndSend();

    expect(await screen.findByRole('button', { name: RETRY })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: PLANS })).not.toBeInTheDocument();
  });

  it('keeps "Tentar novamente", with no plans link, on a 5xx answer, and resends from it (regression guard)', async () => {
    global.fetch.mockResolvedValue(refusal(503, { error: 'AI_PROVIDER_UNAVAILABLE', messageCode: 'ai.unavailable' }));
    const user = await renderAndSend();

    const retry = await screen.findByRole('button', { name: RETRY });
    expect(screen.queryByRole('link', { name: PLANS })).not.toBeInTheDocument();
    await user.click(retry);

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  });
});
