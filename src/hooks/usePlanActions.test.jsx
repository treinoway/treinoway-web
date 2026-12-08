import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { render, screen, waitFor, within } from '../test/test-utils';
import usePlanActions from './usePlanActions';
import ConfirmDialog from '../components/ds/ConfirmDialog';
import PaymentInstructions from '../components/billing/PaymentInstructions';
import { useToast } from '../contexts/ToastContext';
import { cancelPlan, changePlan } from '../api/platformPlan';
import { makePlan, makeApiError, RAW_SERVER_MESSAGE } from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/platformPlan', () => ({ cancelPlan: vi.fn(), changePlan: vi.fn() }));

const TIERS = ['STARTER', 'PRO', 'PLATINUM', 'DIAMOND'];
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-mudanca';
const CARD_PAGE = 'https://asaas.example/i/upgrade-1';
// Question of the confirm dialog for an upgrade to the named plan.
const UPGRADE_QUESTION =(plan) => `Mudar para o ${plan}? Você paga agora só a diferença dos dias que faltam neste período.`;
// Question of the confirm dialog for a downgrade to the named plan.
const DOWNGRADE_QUESTION =(plan) => `Mudar para o ${plan}? A mudança vale a partir da próxima renovação; até lá você continua no plano atual.`;

// Answer of `POST …/change` for an upgrade with a prorated charge to pay now.
const makeUpgradeAnswer = (overrides = {}) => ({
  tier: 'PLATINUM',
  pendingTier: 'DIAMOND',
  checkoutUrl: null,
  qrCode: null,
  pixCopyPaste: PIX_CODE,
  amount: 12.34,
  ...overrides,
});

// Page stand-in: one trigger per action, the confirm dialog and the charge of a change, as the subscription page wires them.
const Harness = ({ plan, onDone }) => {
  const actions = usePlanActions({ plan, onDone });
  return (
    <>
      <button type="button" onClick={actions.requestCancel}>Pedir cancelamento</button>
      {TIERS.map((tier) => (
        <button type="button" key={tier} onClick={() => actions.requestChange(tier)}>{`Pedir ${tier}`}</button>
      ))}
      {actions.changePayment && (
        <section aria-label="Cobrança da mudança">
          <PaymentInstructions payment={actions.changePayment} />
          <button type="button" onClick={actions.closeChangePayment}>Fechar cobrança</button>
        </section>
      )}
      {actions.dialogProps && <ConfirmDialog {...actions.dialogProps} />}
    </>
  );
};

Harness.propTypes = { plan: PropTypes.object.isRequired, onDone: PropTypes.func.isRequired };

let showToast;
let onDone;

// Renders the stand-in for a plan (a paying founder on PLATINUM by default).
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
    changePlan.mockResolvedValue(makeUpgradeAnswer());
    cancelPlan.mockResolvedValue({ cancelAtPeriodEnd: true });
  });

  it('shows no dialog and no charge until an action is requested', () => {
    renderActions();

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Cobrança da mudança' })).not.toBeInTheDocument();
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
      ['PRO', 'Pro'],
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
      ['PRO', 'PLATINUM', UPGRADE_QUESTION('Platinum')],
      ['DIAMOND', 'PLATINUM', DOWNGRADE_QUESTION('Platinum')],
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

  describe('upgrade with a charge', () => {
    it('sends the tier once and leaves the Pix charge for the payment modal, with no toast', async () => {
      const user = userEvent.setup();
      renderActions();

      await confirmChange(user, 'DIAMOND');

      const charge = await screen.findByRole('region', { name: 'Cobrança da mudança' });
      expect(changePlan).toHaveBeenCalledTimes(1);
      expect(changePlan).toHaveBeenCalledWith('DIAMOND');
      expect(within(charge).getByRole('textbox', { name: 'Pix copia e cola' })).toHaveValue(PIX_CODE);
      expect(charge).toHaveTextContent(/Valor: R\$\s12,34/);
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(showToast).not.toHaveBeenCalled();
    });

    it('leaves a card charge as the link to the hosted payment page', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue(makeUpgradeAnswer({ pixCopyPaste: null, checkoutUrl: CARD_PAGE }));
      renderActions();

      await confirmChange(user, 'DIAMOND');

      const charge = await screen.findByRole('region', { name: 'Cobrança da mudança' });
      expect(within(charge).getByRole('link', { name: 'Abrir página de pagamento' })).toHaveAttribute('href', CARD_PAGE);
      expect(showToast).not.toHaveBeenCalled();
    });

    it('treats a QR code alone as a charge to pay', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue(makeUpgradeAnswer({ pixCopyPaste: null, qrCode: 'iVBORw0KGgo=' }));
      renderActions();

      await confirmChange(user, 'DIAMOND');

      const charge = await screen.findByRole('region', { name: 'Cobrança da mudança' });
      expect(within(charge).getByRole('img', { name: 'QR Code do Pix' })).toBeInTheDocument();
      expect(showToast).not.toHaveBeenCalled();
    });

    it('refreshes the page data once after the request', async () => {
      const user = userEvent.setup();
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it('drops the charge when the payment modal is closed, without another request', async () => {
      const user = userEvent.setup();
      renderActions();
      await confirmChange(user, 'DIAMOND');
      await screen.findByRole('region', { name: 'Cobrança da mudança' });

      await user.click(screen.getByRole('button', { name: 'Fechar cobrança' }));

      expect(screen.queryByRole('region', { name: 'Cobrança da mudança' })).not.toBeInTheDocument();
      expect(changePlan).toHaveBeenCalledTimes(1);
    });
  });

  describe('change with nothing to pay now', () => {
    it('tells in a success toast the date a scheduled downgrade takes effect', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({ tier: 'PLATINUM', pendingTier: 'PRO', effectiveAt: '2027-01-04T15:00:00.000Z' });
      renderActions();

      await confirmChange(user, 'PRO');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Seu plano muda para Pro em 04/01/2027.', 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(changePlan).toHaveBeenCalledWith('PRO');
      expect(screen.queryByRole('region', { name: 'Cobrança da mudança' })).not.toBeInTheDocument();
      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it('says "na próxima renovação" when the service gives no date', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({ tier: 'PLATINUM', pendingTier: 'STARTER', effectiveAt: null });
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
        qrCode: null,
        pixCopyPaste: null,
        amount: 0,
      });
      renderActions();

      await confirmChange(user, 'DIAMOND');

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Plano alterado para Diamond.', 'success'));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('region', { name: 'Cobrança da mudança' })).not.toBeInTheDocument();
      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    });

    it('closes the dialog once the change is done', async () => {
      const user = userEvent.setup();
      changePlan.mockResolvedValue({ tier: 'PLATINUM', pendingTier: 'PRO', effectiveAt: null });
      renderActions();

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
      expect(screen.queryByRole('region', { name: 'Cobrança da mudança' })).not.toBeInTheDocument();
      expect(onDone).not.toHaveBeenCalled();
    });
  });

  describe('asking to cancel', () => {
    it('asks without a date when the plan has no period end', async () => {
      const user = userEvent.setup();
      renderActions(makePlan({ currentPeriodEnd: null }));

      await user.click(screen.getByRole('button', { name: 'Pedir cancelamento' }));

      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveAccessibleName('Cancelar a assinatura do Platinum? A conta vai para o Grátis e nenhum dado é apagado.');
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
