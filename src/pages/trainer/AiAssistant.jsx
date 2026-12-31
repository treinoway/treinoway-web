import { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAiChat } from '../../contexts/AiChatContext';
import { useUiVersion } from '../../contexts/UiVersionContext';
import { t } from '../../i18n';
import { EMAIL_VERIFICATION_REQUIRED_CODE } from '../../constants/emailVerification';
import { BILLING_PATH } from '../../constants/platformPlan';
import { isNative } from '../../platform';
import { findPlaceholders, hasPlaceholders } from '../../utils/promptPlaceholders';
import useTrainerBriefing from '../../hooks/useTrainerBriefing';
import useStickToBottom from '../../hooks/useStickToBottom';
import useConversationHistory from '../../hooks/useConversationHistory';
import useMediaQuery from '../../hooks/useMediaQuery';
import Banner from '../../components/ds/Banner';
import ConfirmDialog from '../../components/ds/ConfirmDialog';
import ScrollToLatestPill from '../../components/ScrollToLatestPill';
import ChatHeader from '../../components/iarnold/ChatHeader';
import ChatHeaderNext from '../../components/iarnold/ChatHeaderNext';
import BriefingStrip from '../../components/iarnold/BriefingStrip';
import BriefingStripNext from '../../components/iarnold/BriefingStripNext';
import CreateCards from '../../components/iarnold/CreateCards';
import CreateCardsNext from '../../components/iarnold/CreateCardsNext';
import ChatMessageList from '../../components/iarnold/ChatMessageList';
import ChatComposer from '../../components/iarnold/ChatComposer';
import ChatComposerNext from '../../components/iarnold/ChatComposerNext';
import ConversationHistoryModal from '../../components/iarnold/ConversationHistoryModal';

const CLASSIC_PARTS = { Header: ChatHeader, Briefing: BriefingStrip, Starters: CreateCards, Composer: ChatComposer };
const NEXT_PARTS = { Header: ChatHeaderNext, Briefing: BriefingStripNext, Starters: CreateCardsNext, Composer: ChatComposerNext };

// Parts and arrangement of the page for the chosen look; in next the start puts the composer above the starters from 768px.
const useChatLook = ({ hasMessages }) => {
  const { isNext } = useUiVersion();
  const isWide = useMediaQuery('(min-width: 768px)');
  if (!isNext) return { ...CLASSIC_PARTS, className: 'ai-chat', startersLast: false };
  return {
    ...NEXT_PARTS,
    className: `ai-chat ai-chat--${hasMessages ? 'talk' : 'start'}`,
    startersLast: isWide,
  };
};

// Builds the one or two letters shown in the trainer's avatar.
const getUserInitials = (user) => {
  if (!user) return 'V';
  if (user.firstName) {
    return `${user.firstName[0]}${user.lastName?.[0] || ''}`.toUpperCase();
  }
  return (user.email?.[0] || 'V').toUpperCase();
};

// Text read out by the page's single live region: progress while streaming, then a short confirmation.
const useLiveAnnouncement = ({ isStreaming, statusMessage, hasError }) => {
  const [wasStreaming, setWasStreaming] = useState(false);
  const [replied, setReplied] = useState(false);

  if (isStreaming !== wasStreaming) {
    setWasStreaming(isStreaming);
    setReplied(wasStreaming && !hasError);
  }

  if (isStreaming) return statusMessage || t('iArnold.skeleton.aria');
  return replied ? t('iArnold.chat.replied') : '';
};

// Follows the stream to the bottom, or flags a pill when a reply lands while the trainer scrolled up.
const useReplyScroll = ({ loading }) => {
  const { isNearBottom, shouldFollow, scrollToBottom, bottomRef } = useStickToBottom({ threshold: 80 });
  const [hasUnseenReply, setHasUnseenReply] = useState(false);
  const [wasLoading, setWasLoading] = useState(false);

  if (loading !== wasLoading) {
    setWasLoading(loading);
    if (wasLoading) setHasUnseenReply(!shouldFollow);
  }
  if (isNearBottom && hasUnseenReply) setHasUnseenReply(false);

  const previousLoadingRef = useRef(false);
  useEffect(() => {
    const finishedLoading = previousLoadingRef.current && !loading;
    previousLoadingRef.current = loading;
    if (finishedLoading && shouldFollow) scrollToBottom({ behavior: 'smooth' });
  }, [loading, shouldFollow, scrollToBottom]);

  const jumpToLatest = useCallback(() => {
    scrollToBottom({ behavior: 'smooth' });
    setHasUnseenReply(false);
  }, [scrollToBottom]);

  return { scrollToBottom, bottomRef, jumpToLatest, setHasUnseenReply, pillVisible: !isNearBottom && hasUnseenReply };
};

const AiAssistant = () => {
  const { user } = useAuth();
  const {
    messages,
    conversationId,
    loading,
    statusMessage,
    hasNewResponse,
    errorRetry,
    errorCode,
    errorMessage,
    errorNeedsPlan,
    sendMessage,
    startNewConversation,
    loadConversation,
    clearNewResponse,
    retryLastMessage,
  } = useAiChat();

  const [input, setInput] = useState('');
  const inputRef = useRef(null);
  const pendingSelectionRef = useRef(null);
  const { data: briefing, loading: briefingLoading, error: briefingError } = useTrainerBriefing();
  const { scrollToBottom, bottomRef, jumpToLatest, setHasUnseenReply, pillVisible } = useReplyScroll({ loading });
  const isStreaming = messages.some((message) => message.isStreaming);
  const announcement = useLiveAnnouncement({ isStreaming, statusMessage, hasError: Boolean(errorMessage || errorRetry) });

  useEffect(() => {
    if (hasNewResponse) clearNewResponse();
  }, [hasNewResponse, clearNewResponse]);

  const focusInput = () => inputRef.current?.focus();

  const history = useConversationHistory({
    conversationId,
    loadConversation,
    startNewConversation,
    onConversationOpened: focusInput,
  });

  const handleSend = async () => {
    const trimmedInput = input.trim();
    if (!trimmedInput || loading || hasPlaceholders(trimmedInput)) return;
    setInput('');
    setHasUnseenReply(false);
    scrollToBottom({ behavior: 'smooth' });
    await sendMessage(trimmedInput);
    focusInput();
  };

  const handleNewConversation = () => {
    startNewConversation();
    setInput('');
    focusInput();
  };

  const handleNewFromHistory = () => {
    history.close();
    handleNewConversation();
  };

  const handleRetry = async () => {
    await retryLastMessage();
    focusInput();
  };

  const handlePromptSelect = (prompt) => {
    const [firstPlaceholder] = findPlaceholders(prompt);
    pendingSelectionRef.current = firstPlaceholder ?? null;
    setInput(prompt);
    focusInput();
  };

  useEffect(() => {
    const selection = pendingSelectionRef.current;
    const textarea = inputRef.current;
    if (!selection || !textarea || textarea.value !== input) return;
    pendingSelectionRef.current = null;
    textarea.focus();
    textarea.setSelectionRange(selection.start, selection.end);
  }, [input]);

  const hasMessages = messages.length > 0;
  const { Header, Briefing, Starters, Composer, className, startersLast } = useChatLook({ hasMessages });
  const starters = hasMessages ? null : <Starters onSelect={handlePromptSelect} />;
  // why: this refusal is explained by the e-mail confirmation modal, so only the retry stays here, with no error text
  const isSilentRetry = errorCode === EMAIL_VERIFICATION_REQUIRED_CODE && !errorMessage;
  const showError = !loading && !isSilentRetry && Boolean(errorMessage || errorRetry);
  const showSilentRetry = !loading && isSilentRetry && Boolean(errorRetry);
  const retryButton = errorRetry ? (
    <button type="button" className="btn btn--secondary" onClick={handleRetry}>
      {t('iArnold.chat.retry')}
    </button>
  ) : null;
  // why: store rules forbid purchase controls in the native Coach build, so a plan refusal there shows only its message
  const plansLink = errorNeedsPlan && !isNative() ? (
    <Link to={BILLING_PATH} className="btn btn--secondary">{t('iArnold.chat.seePlans')}</Link>
  ) : null;

  return (
    <div className={className}>
      <p className="visually-hidden" role="status">{announcement}</p>

      <Header onOpenHistory={history.open} onNewConversation={handleNewConversation} />

      {hasMessages ? (
        <>
          <ChatMessageList messages={messages} userInitials={getUserInitials(user)} statusMessage={statusMessage} />
          <div ref={bottomRef} />
        </>
      ) : (
        <Briefing briefing={briefing} loading={briefingLoading} error={briefingError} />
      )}
      {!startersLast && starters}

      {showSilentRetry && <div className="ai-chat__error">{retryButton}</div>}

      {showError && (
        <div className="ai-chat__error">
          <Banner tone="error" action={plansLink ?? retryButton}>{errorMessage || t('iArnold.chat.genericError')}</Banner>
        </div>
      )}

      <Composer
        value={input}
        onValueChange={setInput}
        onSubmit={handleSend}
        disabled={loading}
        textareaRef={inputRef}
        activeStudents={briefing?.activeStudents}
      >
        <ScrollToLatestPill visible={pillVisible} onClick={jumpToLatest} />
      </Composer>
      {startersLast && starters}

      {history.isOpen && (
        <ConversationHistoryModal
          groups={history.groups}
          loading={history.loading}
          activeId={conversationId}
          loadingId={history.loadingId}
          onClose={history.close}
          onNew={handleNewFromHistory}
          onSelect={history.select}
          onDelete={history.remove}
        />
      )}

      {history.confirmDialogProps && <ConfirmDialog {...history.confirmDialogProps} />}
    </div>
  );
};

export default AiAssistant;
