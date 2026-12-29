import { useAuth } from '../contexts/AuthContext';
import { useCollaboration } from '../contexts/CollaborationContext';
import { FINANCE_AUDIENCE, ftCount, ftf, resolveFinanceAudience } from '../i18n/financeCopy';

/** Finance copy for the signed-in professional (aluno, paciente or noun-free for both roles); while acting, the owner's trainer finance. */
const useFinanceCopy = () => {
  const { hasRole } = useAuth();
  const { isActing } = useCollaboration();
  const audience = isActing ? FINANCE_AUDIENCE.TRAINER : resolveFinanceAudience(hasRole);
  return {
    audience,
    isDualRole: audience === FINANCE_AUDIENCE.DUAL,
    ft: (path, params) => ftf(audience, path, params),
    ftCount: (path, count, params) => ftCount(audience, path, count, params),
  };
};

export default useFinanceCopy;
