import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../../test/test-utils';
import AiAssistant from './AiAssistant';
import { UiVersionProvider } from '../../contexts/UiVersionContext';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useAiChat } from '../../contexts/AiChatContext';
import api from '../../api/axios';
import useStickToBottom from '../../hooks/useStickToBottom';
import useTrainerBriefing from '../../hooks/useTrainerBriefing';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../../hooks/useStickToBottom', () => ({ default: vi.fn() }));
vi.mock('../../hooks/useTrainerBriefing', () => ({ default: vi.fn() }));

const STORAGE_KEY = 'treinoway:uiVersion';
const DESKTOP = 1440;
const PHONE = 375;
const BRIEFING = {
  activeStudents: 24, returningThisWeek: 5, stagnantProgress: 3, inactiveStudents: 2,
  overallAdherence: '87.00', adherenceDeltaPp: '4.00', computedAt: '2026-05-15T22:00:00.000Z',
};
const OPTIONS = [
  { title: 'Criar rotina completa', kind: 'Rotina', hint: 'Pede sua confirmação' },
  { title: 'Montar treino', kind: 'Treino avulso', hint: 'Pede sua confirmação' },
  { title: 'Cadastrar exercício', kind: 'Exercício', hint: 'Pede sua confirmação' },
  { title: 'Aplicar rotina a um aluno', kind: 'Rotina do aluno', hint: 'Pede sua confirmação' },
  { title: 'Ajustar treino de um aluno', kind: 'Treino do aluno', hint: 'Pede sua confirmação' },
  { title: 'Analisar desempenho', kind: 'Desempenho', hint: 'Somente leitura' },
];
const EXERCISE_PROMPT = 'Cadastre na biblioteca o exercício {nome do exercício} para {grupo muscular}';
const MESSAGES = [
  { id: 'm-1', role: 'user', content: 'Analise a **Ana**' },
  {
    id: 'm-2', role: 'assistant', content: 'Fez **9 de 13** treinos.',
    actionsExecuted: [{ tool: 'get_student_performance', success: true, data: {} }],
  },
];

// Stubs matchMedia so min-width and max-width queries answer for the given viewport width.
const stubViewport = (width) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = /min-width:\s*([\d.]+)px/.exec(query)?.[1];
    const max = /max-width:\s*([\d.]+)px/.exec(query)?.[1];
    const matches = Boolean(min || max) && (!min || width >= Number(min)) && (!max || width <= Number(max));
    return {
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    };
  }));
};

// Sets the chat context for the test and returns it.
const mockChat = (overrides = {}) => {
  const chat = {
    messages: [],
    conversationId: null,
    loading: false,
    statusMessage: '',
    hasNewResponse: false,
    errorRetry: null,
    errorCode: null,
    errorMessage: null,
    errorNeedsPlan: false,
    sendMessage: vi.fn().mockResolvedValue(undefined),
    startNewConversation: vi.fn(),
    loadConversation: vi.fn().mockResolvedValue(undefined),
    clearNewResponse: vi.fn(),
    retryLastMessage: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  vi.mocked(useAiChat).mockReturnValue(chat);
  return chat;
};

// Two stored conversations: one from now and one from long ago.
const buildConversations = () => {
  const now = new Date().toISOString();
  return [
    { id: 'conv-1', title: 'Conversa de agora', preview: 'Resumo da conversa', createdAt: now, updatedAt: now },
    { id: 'conv-2', title: 'Conversa antiga', createdAt: '2020-03-02T10:00:00.000Z', updatedAt: '2020-03-02T10:05:00.000Z' },
  ];
};

// Renders the page with the stored look.
const renderPage = () => renderWithRouter(<UiVersionProvider><AiAssistant /></UiVersionProvider>);

// Renders the next look and proves it is the one on screen: "Nova conversa" is a support button there.
const renderNext = () => {
  localStorage.setItem(STORAGE_KEY, 'next');
  const view = renderPage();
  const newConversation = screen.getByRole('button', { name: 'Nova conversa' });
  expect(newConversation).toHaveClass('btn--secondary');
  expect(newConversation).not.toHaveClass('btn--primary');
  return view;
};

// Returns the message textbox, which must exist only once.
const composer = () => screen.getByRole('textbox', { name: 'Mensagem para o assistente' });

// Returns the button of a create option by the title it starts with.
const option = (title) => screen.getByRole('button', { name: new RegExp(`^${title}`) });

// Whether `first` comes before `second` in the document.
const isBefore = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

// Opens the history and returns its dialog once the conversations are listed.
const openHistory = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Histórico' }));
  const dialog = await screen.findByRole('dialog', { name: 'Histórico de conversas' });
  await within(dialog).findByRole('button', { name: 'Abrir conversa: Conversa de agora' });
  return dialog;
};

describe('AiAssistant in the next look', () => {
  let showToast;

  beforeEach(() => {
    localStorage.clear();
    stubViewport(DESKTOP);
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
    vi.mocked(useAuth).mockReturnValue({ user: { firstName: 'João', lastName: 'Silva', email: 'joao@test.com' } });
    vi.mocked(useTrainerBriefing).mockReturnValue({ data: BRIEFING, loading: false, error: null });
    vi.mocked(useStickToBottom).mockReturnValue({
      isNearBottom: true, shouldFollow: true, scrollToBottom: vi.fn(), onScroll: vi.fn(), bottomRef: { current: null },
    });
    api.get.mockReset();
    api.delete.mockReset();
    api.get.mockResolvedValue({ data: buildConversations() });
    mockChat();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    delete document.documentElement.dataset.ui;
  });

  it('starts with the four numbers of the students and a meter for the adherence only', () => {
    renderNext();

    expect(screen.getByRole('heading', { level: 1, name: 'iArnold' })).toBeInTheDocument();
    const briefing = screen.getByRole('region', { name: 'Briefing de alunos' });
    expect(within(briefing).getByRole('heading', { name: /seus alunos agora/i })).toBeInTheDocument();
    ['Alunos ativos', 'Progresso estagnado', 'Inativos', 'Adesão geral', '24', '3', '2', '87%'].forEach((text) => {
      expect(within(briefing).getByText(text)).toBeInTheDocument();
    });
    ['+5 esta semana', 'Sem evolução 14+ dias', 'Sem treino há 7+ dias', '+4pp vs mês ant.'].forEach((text) => {
      expect(within(briefing).getByText(text)).toBeInTheDocument();
    });
    expect(within(briefing).getByText(/^Atualizado \d{2}:\d{2}$/)).toBeInTheDocument();

    expect(briefing.querySelectorAll('.stroke-meter')).toHaveLength(1);
    const strokes = briefing.querySelectorAll('.stroke-meter__stroke').length;
    const filled = briefing.querySelectorAll('.stroke-meter__stroke--on').length;
    expect(Math.abs(filled / strokes - 0.87)).toBeLessThan(0.1);
  });

  it('keeps the loading and error states of the numbers, without a meter', () => {
    vi.mocked(useTrainerBriefing).mockReturnValue({ data: null, loading: true, error: null });
    const { container, unmount } = renderNext();
    expect(screen.getByText('Alunos ativos')).toBeInTheDocument();
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    expect(container.querySelector('.stroke-meter')).toBeNull();
    unmount();

    vi.mocked(useTrainerBriefing).mockReturnValue({ data: null, loading: false, error: 'Não foi possível carregar o briefing' });
    const failed = renderNext();
    expect(screen.getByText('Não foi possível carregar o briefing')).toBeInTheDocument();
    expect(failed.container.querySelector('.stroke-meter')).toBeNull();
    expect(composer()).toBeEnabled();
  });

  it('puts the composer between the numbers and the create options on the desktop start', () => {
    renderNext();

    expect(isBefore(screen.getByRole('region', { name: 'Briefing de alunos' }), composer())).toBe(true);
    expect(isBefore(composer(), option('Criar rotina completa'))).toBe(true);
    expect(screen.getByText(/24 alunos/)).toBeInTheDocument();
    expect(screen.getByText(/Powered by Claude/)).toBeInTheDocument();
  });

  it('keeps the composer after the create options on phones', () => {
    stubViewport(PHONE);
    renderNext();

    expect(isBefore(option('Analisar desempenho'), composer())).toBe(true);
  });

  it('lists the six options in two groups, saying the action type and whether it asks for confirmation', () => {
    renderNext();

    const create = screen.getByRole('region', { name: 'Criar' });
    const track = screen.getByRole('region', { name: 'Acompanhar alunos' });
    expect(within(create).getAllByRole('listitem')).toHaveLength(3);
    expect(within(track).getAllByRole('listitem')).toHaveLength(3);
    OPTIONS.forEach(({ title, kind, hint }) => {
      const row = option(title).closest('li');
      expect(row).toHaveTextContent(kind);
      expect(row).toHaveTextContent(hint);
    });
  });

  it('fills the composer with the option prompt, selects the first gap and blocks sending until it is filled', async () => {
    const user = userEvent.setup();
    const { sendMessage } = mockChat();
    renderNext();

    await user.click(option('Cadastrar exercício'));

    expect(composer()).toHaveValue(EXERCISE_PROMPT);
    expect(composer()).toHaveFocus();
    const { selectionStart, selectionEnd } = composer();
    expect(EXERCISE_PROMPT.slice(selectionStart, selectionEnd)).toBe('{nome do exercício}');
    expect(screen.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
    expect(screen.getByText('Preencha os campos entre chaves antes de enviar')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('sends with the button and with Enter, and clears the composer', async () => {
    const user = userEvent.setup();
    const { sendMessage } = mockChat();
    renderNext();

    await user.type(composer(), '  Quem está sem treinar?  ');
    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
    expect(sendMessage).toHaveBeenLastCalledWith('Quem está sem treinar?');
    await waitFor(() => expect(composer()).toHaveValue(''));

    await user.type(composer(), 'E a Ana?{Enter}');
    expect(sendMessage).toHaveBeenLastCalledWith('E a Ana?');
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it('shows the conversation with both names, formatted answer and result badge, and the composer after it', () => {
    mockChat({ messages: MESSAGES, conversationId: 'conv-1' });
    renderNext();

    const list = screen.getByRole('list', { name: 'Conversa com iArnold' });
    const question = within(list).getByText('Analise a **Ana**').closest('li');
    const answer = within(list).getByText('9 de 13').closest('li');
    expect(question).toHaveTextContent('Você');
    expect(answer).toHaveTextContent('iArnold');
    expect(within(answer).getByText('9 de 13').tagName).toBe('STRONG');
    expect(within(answer).getByText('Desempenho analisado')).toHaveClass('badge');
    expect(isBefore(list, composer())).toBe(true);
    expect(screen.queryByRole('region', { name: 'Briefing de alunos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Criar rotina completa/ })).not.toBeInTheDocument();
  });

  it('blocks the composer and announces the progress while the answer streams', () => {
    mockChat({
      messages: [MESSAGES[0], { id: 'm-3', role: 'assistant', content: 'parcial', isStreaming: true }],
      loading: true,
      statusMessage: 'Buscando treinos',
    });
    renderNext();

    expect(composer()).toBeDisabled();
    expect(screen.getAllByRole('status').some((node) => node.textContent === 'Buscando treinos')).toBe(true);
    expect(screen.queryByText('parcial')).not.toBeInTheDocument();
  });

  it('shows the error with a retry that sends the last message again', async () => {
    const user = userEvent.setup();
    const { retryLastMessage } = mockChat({ messages: [MESSAGES[0]], errorRetry: 'Analise a Ana', errorMessage: 'O iArnold está ocupado.' });
    renderNext();

    expect(screen.getByText('O iArnold está ocupado.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(retryLastMessage).toHaveBeenCalledTimes(1);
  });

  it('opens the history as a dialog grouped by date, marks the open conversation and closes', async () => {
    const user = userEvent.setup();
    mockChat({ messages: MESSAGES, conversationId: 'conv-1' });
    renderNext();

    const dialog = await openHistory(user);

    expect(api.get).toHaveBeenCalledWith('/trainer/ai/conversations');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('heading', { name: 'Hoje' })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Anteriores' })).toBeInTheDocument();
    expect(within(dialog).getByText('Resumo da conversa')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Abrir conversa: Conversa de agora' })).toHaveAttribute('aria-current', 'true');
    expect(within(dialog).getByRole('button', { name: 'Abrir conversa: Conversa antiga' })).not.toHaveAttribute('aria-current');
    await user.click(within(dialog).getByRole('button', { name: 'Fechar histórico' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a conversation from the history, and stays open with a toast when that fails', async () => {
    const user = userEvent.setup();
    const loadConversation = vi.fn().mockRejectedValueOnce({ userMessage: 'Erro ao carregar' }).mockResolvedValueOnce(undefined);
    mockChat({ loadConversation });
    renderNext();

    const dialog = await openHistory(user);
    await user.click(within(dialog).getByRole('button', { name: 'Abrir conversa: Conversa antiga' }));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Erro ao carregar', 'error'));
    expect(dialog).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Abrir conversa: Conversa antiga' }));
    expect(loadConversation).toHaveBeenLastCalledWith('conv-2');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('deletes a conversation only after the confirmation', async () => {
    const user = userEvent.setup();
    api.delete.mockResolvedValue({});
    renderNext();

    await user.click(within(await openHistory(user)).getByRole('button', { name: 'Excluir conversa: Conversa antiga' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();

    await user.click(within(await openHistory(user)).getByRole('button', { name: 'Excluir conversa: Conversa antiga' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/trainer/ai/conversations/conv-2'));
  });

  it('starts a new conversation from the header, dropping the draft', async () => {
    const user = userEvent.setup();
    const { startNewConversation } = mockChat({ messages: MESSAGES });
    renderNext();

    await user.type(composer(), 'rascunho');
    await user.click(screen.getByRole('button', { name: 'Nova conversa' }));

    expect(startNewConversation).toHaveBeenCalledTimes(1);
    expect(composer()).toHaveValue('');
    expect(composer()).toHaveFocus();
  });

  it('starts a new conversation from the history and closes it', async () => {
    const user = userEvent.setup();
    const { startNewConversation } = mockChat({ messages: MESSAGES, conversationId: 'conv-1' });
    renderNext();

    await user.click(within(await openHistory(user)).getByRole('button', { name: 'Iniciar nova conversa' }));

    expect(startNewConversation).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays as today without the choice: primary new conversation, no meter and the composer last', () => {
    const { container } = renderPage();

    expect(screen.getByRole('button', { name: 'Nova conversa' })).toHaveClass('btn--primary');
    expect(container.querySelector('.stroke-meter')).toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: 'Criar rotina completa' })).toBeInTheDocument();
    expect(isBefore(option('Analisar desempenho'), composer())).toBe(true);
  });
});
