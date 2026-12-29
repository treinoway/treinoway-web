import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { render, screen, waitFor, within } from '../test/test-utils';
import usePlanActions from './usePlanActions';
import ConfirmDialog from '../components/ds/ConfirmDialog';
import { useToast } from '../contexts/ToastContext';
import { cancelPlan, changePlan } from '../api/platformPlan';
import { makePlan, makeApiError, RAW_SERVER_MESSAGE, STRIPE_INVOICE_URL, stubLocationAssign } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/platformPlan', () => ({ cancelPlan: vi.fn(), changePlan: vi.fn() }));

const NOT_ALLOWED_TEXT = 'Não foi possível mudar de plano agora. Atualizamos a página com a situação da sua assinatura.';
const TIERS = ['STARTER', 'PRO', 'DIAMOND'];
// Question of the confirm dialog for an upgrade to the named plan.
const UPGRADE_QUESTION =(plan) => `Mudar para o ${plan}? Você paga agora só a diferença dos dias que faltam neste período.`;
// Question of the confirm dialog for a downgrade to the named plan.
const DOWNGRADE_QUESTION =(plan) => `Mudar para o ${plan}? A mudança vale a partir da próxima renovação; até lá você continua no plano atual.`;

// Answer of `POST …/change` for an upgrade whose prorated invoice needs the trainer on the Stripe hosted page.
const makeUpgradeAnswer = (overrides = {}) => ({
  tier: 'PRO',
  pendingTier: 'DIAMOND',
  checkoutUrl: STRIPE_INVOICE_URL,
  qrCode: null,
  pixCopyPaste: null,
  amount: 12.34,
  ...overrides,
});

// Error of a change refused because another one is pending or the subscription was cancelled.
const makeNotAllowed = () => makeApiError({
  status: 409,
  error: 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED',
  messageCode: 'platformPlan.changeNotAllowed',
  userMessage: 'Não é possível mudar de plano agora. Há uma mudança pendente ou a assinatura foi cancelada.',
});

// Page stand-in: one trigger per action and the confirm dialog, as the subscription page wires them.
const Harness = ({ plan, onDone }) => {
  const actions = usePlanActions({ plan, onDone });
  return (
    <>
      <button type="button" onClick={actions.requestCancel}>Pedir cancelamento</button>
      {TIERS.map((tier) => (
        <button type="button" key={tier} onClick={() => actions.requestChange(tier)}>{`Pedir ${tier}`}</button>
      ))}
      {actions.dialogProps && <ConfirmDialog {...actions.dialogProps} />}
    </>
  );
};

Harness.propTypes = { plan: PropTypes.object.isRequired, onDone: PropTypes.func.isRequired };

let showToast;
let onDone;
let assign;

// Renders the stand-in for a plan (a paying founder on PRO by default).
const renderActions = (plan = makePlan()) => render(<Harness plan={plan} onDone={onDone} />);

// Asks to change to a tier and returns the confirm dialog.
const askChange = async (user, tier) => {
  await user.click(screen.getByRole('button', { name: `Pedir ${tier}` }));
  return screen.getByRole('alertdialog');
};

// Asks to change to a tier and confirms it.
const confirmChange = async (user, tier) => {
  const dialog = await askChange(user, tier);
  await user.click(within(dialog).getByRole('button', { name: 'Mudar de plano' }));
};

describe('usePlanActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    onDone = vi.fn().mockResolvedValue(undefined);
    vi.mocked(useToast).mockReturnValue({ showToast });
    assign = stubLocationAssign();
    changePlan.mockResolvedValue(makeUpgradeAnswer());
    cancelPlan.mockResolvedValue({ cancelAtPeriodEnd: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows no dialog and sends the browser nowhere until an action is requested', () => {
    renderActions();

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });

  describe('asking to change plan', () => {
    it('asks about an upgrade in a ConfirmDialog that says the difference is paid now, before any request', async () => {
      const user = userEvent.setup();
      renderActions();

      const dialog = await askChange(user, 'DIAMOND');

      expect(dialog).toHaveClass('ds-dialog');
      expect(dialog).toHaveAccessibleName(UPGRADE_QUESTION('Diamond'));
      expect(changePlan).not.toHaveBeenCalled();
    });

    it.each([
      ['STARTER', 'Starter'],
    ])('asks about a downgrade to %s saying it applies at the next renewal', async (tier, name) => {
      const user = userEvent.setup();
      renderActions();

      const dialog = await askChange(user, tier);

      expect(dialog).toHaveAccessibleName(DOWNGRADE_QUESTION(name));
      expect(changePlan).not.toHaveBeenCalled();
    });

    it.each([
      ['STARTER', 'PRO', UPGRADE_QUESTION('Pro')],
      ['STARTER', 'DIAMOND', UPGRADE_QUESTION('Diamond')],
      ['PRO', 'STARTER', DOWNGRADE_QUESTION('Starter')],
      ['PRO', 'DIAMOND', UPGRADE_QUESTION('Diamond')],
      ['DIAMOND', 'PRO', DOWNGRADE_QUESTION('Pro')],
      ['DIAMOND', 'STARTER', DOWNGRADE_QUESTION('Starter')],
    ])('follows the tier order from %s to %s', async (from, to, question) => {
      const user = userEvent.setup();
      renderActions(makePlan({ tier: from }));

      expect(await askChange(user, to)).toHaveAccessibleName(question);
    });

    it('confirms with a primary "Mudar de plano" button, not a destructive one, next to "Cancelar"', async () => {
      const user = userEvent.setup();
      renderActions();

      const dialog = await askChange(user, 'DIAMOND');

      const confirm = within(dialog).getByRole('button', { name: 'Mudar de plano' });
      expect(confirm).toHaveClass('btn', 'btn--primary');
      expect(confirm).not.toHaveClass('btn--danger');
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveClass('btn', 'btn--secondary');
    });

    it('gives up from "Cancelar" without a request, a toast or a refresh', async () => {
      const user = userEvent.setup();
      renderActions();

      const dialog = await askChange(user, 'DIAMOND');
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(changePlan).not.toHaveBeenCalled();
      expect(showToast).not.toHaveBeenCalled();
      expect(onDone).not.toHaveBeenCalled();
    });

    it('locks the dialog and shows "Carregando..." while the change is in flight', async () => {
      const user = userEvent.setup();
      changePlan.mockReturnValue(new Promise(() => {}));
      renderActions();

      await confirmChange(user, 'DIAMOND');

      const dialog = screen.getByRole('alertdialog');
      expect(within(dialog).getByRole('button', { name: 'Carregando...' })).toBeDisabled();
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    });
  });

  describe('upgrade that needs the Stripe page', () => {
    it('sends the tier once and the browser to the returned checkoutUrl in the same tab, with no toast', async () => {
      const user = userEvent.setup();
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_INVOICE_URL));
      expect(assign).toHaveBeenCalledTimes(1);
      expect(changePlan).toHaveBeenCalledTimes(1);
      expect(changePlan).toHaveBeenCalledWith('DIAMOND');
      expect(showToast).not.toHaveBeenCalled();
    });

    it('opens no payment modal of its own: no Pix code, no link, no second dialog', async () => {
      const user = userEvent.setup();
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(/pix|asaas/i);
    });
  });

  describe('answer without a checkoutUrl', () => {
    it('ends without a toast or a redirect when the upgrade was charged, even if the answer still carries Pix fields', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({
        tier: 'DIAMOND',
        pendingTier: null,
        checkoutUrl: null,
        qrCode: 'iVBORw0KGgo=',
        pixCopyPaste: '00020126580014br.gov.bcb.pix',
        amount: 12.34,
      });
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(showToast).not.toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });

  describe('change with nothing to pay now', () => {
    it('tells in a success toast the date a scheduled downgrade takes effect', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({ tier: 'DIAMOND', pendingTier: 'PRO', effectiveAt: '2027-01-04T15:00:00.000Z' });
      renderActions(makePlan({ tier: 'DIAMOND' }));

      await confirmChange(user, 'PRO');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Seu plano muda para Pro em 04/01/2027.', 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(changePlan).toHaveBeenCalledWith('PRO');
      expect(assign).not.toHaveBeenCalled();
      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it('says "na próxima renovação" when the service gives no date', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({ tier: 'PRO', pendingTier: 'STARTER', effectiveAt: null });
      renderActions();

      await confirmChange(user, 'STARTER');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Seu plano muda para Starter na próxima renovação.', 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it('says the plan was changed when a small upgrade is applied at once (amount 0)', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({
        tier: 'DIAMOND',
        pendingTier: null,
        checkoutUrl: null,
        amount: 0,
      });
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Plano alterado para Diamond.', 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(assign).not.toHaveBeenCalled();
      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it('closes the dialog once the change is done', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({ tier: 'DIAMOND', pendingTier: 'PRO', effectiveAt: null });
      renderActions(makePlan({ tier: 'DIAMOND' }));

      await confirmChange(user, 'PRO');

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    });
  });

  describe('refused change', () => {
    it('shows error.userMessage in an error toast, closes the dialog and refreshes nothing', async () => {
      const user = userEvent.setup();
      changePlan.mockRejectedValue(makeApiError({
        status: 409,
        error: 'CONFLICT',
        messageCode: 'resource.conflict',
        userMessage: 'Já existe uma mudança de plano pendente.',
      }));
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Já existe uma mudança de plano pendente.', 'error'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast.mock.calls[0][0]).not.toContain(RAW_SERVER_MESSAGE);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(assign).not.toHaveBeenCalled();
      expect(onDone).not.toHaveBeenCalled();
    });
  });

  describe('change the service no longer allows', () => {
    it('says once that the page was updated, refreshes once and closes the dialog', async () => {
      const user = userEvent.setup();
      changePlan.mockRejectedValue(makeNotAllowed());
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(showToast.mock.calls).toEqual([[NOT_ALLOWED_TEXT, 'error']]);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(changePlan).toHaveBeenCalledTimes(1);
      expect(assign).not.toHaveBeenCalled();
    });

    it('keeps the dialog busy until the refresh ends', async () => {
      const user = userEvent.setup();
      let finishRefresh;
      onDone.mockReturnValue(new Promise((resolve) => { finishRefresh = resolve; }));
      changePlan.mockRejectedValue(makeNotAllowed());
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
      expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Carregando...' })).toBeDisabled();

      finishRefresh();

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(showToast).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['another 409', { status: 409, error: 'PLATFORM_PLAN_CHECKOUT_CONFLICT' }],
      ['the same code with another status', { status: 400, error: 'PLATFORM_PLAN_CHANGE_NOT_ALLOWED' }],
      ['a server error', { status: 500, error: 'INTERNAL_ERROR' }],
    ])('keeps the message of the error, with no refresh, for %s', async (_label, answer) => {
      const user = userEvent.setup();
      changePlan.mockRejectedValue(makeApiError({ ...answer, userMessage: 'Mensagem do erro.' }));
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(showToast.mock.calls).toEqual([['Mensagem do erro.', 'error']]);
      expect(onDone).not.toHaveBeenCalled();
    });
  });

  describe('asking to cancel', () => {
    it('asks without a date when the plan has no period end', async () => {
      const user = userEvent.setup();
      renderActions(makePlan({ currentPeriodEnd: null }));

      await user.click(screen.getByRole('button', { name: 'Pedir cancelamento' }));

      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveAccessibleName('Cancelar a assinatura do Pro? A conta vai para o Grátis e nenhum dado é apagado.');
      expect(dialog).not.toHaveTextContent('Invalid Date');
      expect(dialog).not.toHaveTextContent(/até\s*-/);
      expect(cancelPlan).not.toHaveBeenCalled();
    });

    it('names the plan being cancelled, whichever the tier', async () => {
      const user = userEvent.setup();
      renderActions(makePlan({ tier: 'STARTER', currentPeriodEnd: null, founder: { eligible: false, active: false, discountPercent: 40, expiresAt: null } }));

      await user.click(screen.getByRole('button', { name: 'Pedir cancelamento' }));

      expect(screen.getByRole('alertdialog')).toHaveAccessibleName(/^Cancelar a assinatura do Starter\?/);
    });

    it('warns in a warning Banner that cancelling loses the founder price for good', async () => {
      const user = userEvent.setup();
      renderActions();

      await user.click(screen.getByRole('button', { name: 'Pedir cancelamento' }));

      const warning = within(screen.getByRole('alertdialog')).getByRole('note');
      expect(warning).toHaveClass('ds-banner', 'ds-banner--warning');
      expect(warning).toHaveTextContent('Ao cancelar, você perde o preço de Fundador. Se assinar de novo, paga o preço cheio.');
    });

    it('confirms with a destructive "Cancelar assinatura" and keeps with "Manter assinatura"', async () => {
      const user = userEvent.setup();
      renderActions();

      await user.click(screen.getByRole('button', { name: 'Pedir cancelamento' }));

      const dialog = screen.getByRole('alertdialog');
      expect(within(dialog).getByRole('button', { name: 'Cancelar assinatura' })).toHaveClass('btn--danger');
      expect(within(dialog).getByRole('button', { name: 'Manter assinatura' })).toHaveClass('btn--secondary');
      expect(within(dialog).queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
    });

    it('cancels through the API once and never calls the change endpoint', async () => {
      const user = userEvent.setup();
      renderActions();

      await user.click(screen.getByRole('button', { name: 'Pedir cancelamento' }));
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar assinatura' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Assinatura cancelada.', 'success'));
      expect(cancelPlan).toHaveBeenCalledTimes(1);
      expect(changePlan).not.toHaveBeenCalled();
      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });
  });
});
