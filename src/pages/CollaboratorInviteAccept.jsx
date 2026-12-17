import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useCollaboration } from '../contexts/CollaborationContext';
import {
  acceptCollaborationByToken,
  declineCollaborationByToken,
  previewCollaboratorInvite,
} from '../api/collaborators';
import Banner from '../components/ds/Banner';
import { COLLABORATION_TOKEN_PARAM, CollaborationStatus } from '../constants/collaboration';
import { getTranslations, t, tf, translateError } from '../i18n';

const LOADING_PREVIEW = { status: 'loading', preview: null, error: null };

// Loads the public preview of the invite token; an absent token reads as an unknown invite.
const useInvitePreview = (token) => {
  const [result, setResult] = useState({ token: null, ...LOADING_PREVIEW });

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    previewCollaboratorInvite(token)
      .then((preview) => {
        if (!cancelled) setResult({ token, status: 'ready', preview, error: null });
      })
      .catch((error) => {
        if (!cancelled) setResult({ token, status: 'error', preview: null, error: error.userMessage || translateError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!token) return { status: 'error', preview: null, error: getTranslations().messageCodes['collaborator.invite.notFound'] };
  if (result.token !== token) return LOADING_PREVIEW;
  return result;
};

// Accept / decline of a signed-in user; accepting switches into the new collaboration.
const useInviteAnswer = (token) => {
  const { switchTo, refresh } = useCollaboration();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const answer = async (kind) => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'accept') {
        const collaboration = await acceptCollaborationByToken(token);
        await switchTo(collaboration.id);
        return;
      }
      await declineCollaborationByToken(token);
      refresh();
      showToast(t('collaboration.accept.declined'), 'success');
      navigate('/', { replace: true });
    } catch (failure) {
      setError(failure.userMessage || translateError(failure));
      setBusy(null);
    }
  };

  return { busy, error, accept: () => answer('accept'), decline: () => answer('decline') };
};

// Actions of a signed-out visitor: log in or create the account, keeping the token.
const VisitorActions = ({ token, accountExists }) => {
  const query = `?${COLLABORATION_TOKEN_PARAM}=${encodeURIComponent(token)}`;
  return accountExists ? (
    <Link to={`/login${query}`} className="btn btn--primary btn--lg btn--block">{t('collaboration.accept.login')}</Link>
  ) : (
    <Link to={`/signup${query}`} className="btn btn--primary btn--lg btn--block">{t('collaboration.accept.signup')}</Link>
  );
};

VisitorActions.propTypes = {
  token: PropTypes.string.isRequired,
  accountExists: PropTypes.bool.isRequired,
};

// Actions of a signed-in user: Aceitar (primary) and Recusar (secondary).
const MemberActions = ({ answer }) => (
  <div className="collaborator-invite__actions">
    <button type="button" className="btn btn--secondary btn--lg" onClick={answer.decline} disabled={Boolean(answer.busy)}>
      {answer.busy === 'decline' ? t('collaboration.accept.declining') : t('collaboration.accept.decline')}
    </button>
    <button type="button" className="btn btn--primary btn--lg" onClick={answer.accept} disabled={Boolean(answer.busy)}>
      {answer.busy === 'accept' ? t('collaboration.accept.accepting') : t('collaboration.accept.accept')}
    </button>
  </div>
);

MemberActions.propTypes = {
  answer: PropTypes.shape({
    busy: PropTypes.string,
    accept: PropTypes.func.isRequired,
    decline: PropTypes.func.isRequired,
  }).isRequired,
};

// Who invited and to which e-mail, as the card shows it.
const InviteSummary = ({ preview }) => (
  <div className="collaborator-invite__summary">
    <h1 className="type-h3">{t('collaboration.accept.title')}</h1>
    <p className="type-body">
      {preview.ownerName ? tf('collaboration.accept.fromOwner', { owner: preview.ownerName }) : t('collaboration.accept.fromUnknown')}
    </p>
    {preview.emailMasked && (
      <p className="collaborator-invite__email type-caption">{tf('collaboration.accept.sentTo', { email: preview.emailMasked })}</p>
    )}
  </div>
);

InviteSummary.propTypes = {
  preview: PropTypes.shape({
    ownerName: PropTypes.string,
    emailMasked: PropTypes.string,
  }).isRequired,
};

// Card of an invite that cannot be answered: the reason and, for a signed-in user, the way home.
const InviteUnavailable = ({ message, isAuthenticated }) => (
  <>
    <Banner tone="error">{message}</Banner>
    {isAuthenticated && <Link to="/" className="btn btn--secondary btn--block">{t('collaboration.accept.goToDashboard')}</Link>}
  </>
);

InviteUnavailable.propTypes = {
  message: PropTypes.string.isRequired,
  isAuthenticated: PropTypes.bool,
};

// Content of the card for the current state of the preview and of the user.
const InviteCardBody = ({ token, previewState, isAuthenticated, answer }) => {
  if (previewState.status === 'loading') {
    return <p className="loading-text type-body" role="status">{t('collaboration.accept.loading')}</p>;
  }
  if (previewState.status === 'error') return <InviteUnavailable message={previewState.error} isAuthenticated={isAuthenticated} />;
  const { preview } = previewState;
  if (preview.status && preview.status !== CollaborationStatus.PENDING) {
    return <InviteUnavailable message={t('collaboration.accept.notPendingTitle')} isAuthenticated={isAuthenticated} />;
  }
  return (
    <>
      <InviteSummary preview={preview} />
      {answer.error && <Banner tone="error">{answer.error}</Banner>}
      {isAuthenticated ? <MemberActions answer={answer} /> : <VisitorActions token={token} accountExists={preview.accountExists === true} />}
    </>
  );
};

InviteCardBody.propTypes = {
  token: PropTypes.string.isRequired,
  previewState: PropTypes.shape({
    status: PropTypes.oneOf(['loading', 'ready', 'error']).isRequired,
    preview: PropTypes.object,
    error: PropTypes.string,
  }).isRequired,
  isAuthenticated: PropTypes.bool,
  answer: PropTypes.object.isRequired,
};

/** /colaborar?token=: preview of a collaborator invite; visitors log in or sign up keeping the token, members accept or decline. */
const CollaboratorInviteAccept = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const { isAuthenticated } = useAuth();
  const previewState = useInvitePreview(token);
  const answer = useInviteAnswer(token);

  return (
    <div className="auth-page">
      <section className="card collaborator-invite">
        <img src="/img/teufit-lockup.png" alt="TeuFit" className="auth-logo" />
        <InviteCardBody token={token} previewState={previewState} isAuthenticated={isAuthenticated} answer={answer} />
      </section>
    </div>
  );
};

export default CollaboratorInviteAccept;
