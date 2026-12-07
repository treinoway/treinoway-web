import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '../../test/test-utils';
import CheckoutModal from './CheckoutModal';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { makeCatalogPlan } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const CHECKOUT_URL = '/trainer/platform-plan/checkout';
const VALID_CPF_TYPED = '529.982.247-25';
const CARD_PAGE = 'https://asaas.example/i/checkout-1';
const CARD_HINT = 'Pagamento na página segura do Asaas.';
const CARD_HINT_DEFERRED = 'Cobrado na hora do pagamento, na página segura do Asaas. O plano começa a valer depois do beta.';
const PIX_HINT = 'Pague com QR Code ou Pix copia e cola.';

// Renders the checkout of the founder-priced PLATINUM plan with the given extra props.
const renderCheckout = (props = {}) => {
  const onClose = vi.fn();
  render(<CheckoutModal plan={makeCatalogPlan('PLATINUM', { founder: true })} initialCycle="MONTHLY" onClose={onClose} {...props} />);
  return { onClose, dialog: screen.getByRole('dialog') };
};

// The label that wraps the radio of one payment method, found by the name of the method.
const optionOf = (dialog, name) => within(dialog).getByRole('radio', { name }).closest('label');

describe('CheckoutModal: card hint before "Continuar"', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.post.mockResolvedValue({
      data: { subscriptionId: 'sub-1', checkoutUrl: CARD_PAGE, qrCode: null, pixCopyPaste: null, amount: 59.9, dueDate: '2027-03-30', billingCycle: 'MONTHLY', firstChargeDate: '2027-03-30' },
    });
  });

  describe('chargeDeferred', () => {
    it('warns under the card option that the card is charged at once and the plan starts after the beta', () => {
      const { dialog } = renderCheckout({ chargeDeferred: true });

      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();
      expect(optionOf(dialog, /^Cartão de crédito/)).toHaveTextContent(CARD_HINT_DEFERRED);
      expect(within(dialog).queryByText(CARD_HINT)).not.toBeInTheDocument();
    });

    it('shows the warning before any method is picked and before "Continuar" is pressed', () => {
      const { dialog } = renderCheckout({ chargeDeferred: true });

      expect(within(dialog).getByRole('radio', { name: /^Pix/ })).toBeChecked();
      expect(within(dialog).getByRole('button', { name: 'Continuar' })).toBeEnabled();
      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();
      expect(api.post).not.toHaveBeenCalled();
    });

    it('never changes the Pix hint', () => {
      const { dialog } = renderCheckout({ chargeDeferred: true });

      expect(optionOf(dialog, /^Pix/)).toHaveTextContent(PIX_HINT);
      expect(optionOf(dialog, /^Pix/)).not.toHaveTextContent('depois do beta');
      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();
    });

    it('keeps the warning on screen with the yearly cycle and the card picked', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout({ chargeDeferred: true });

      await user.click(within(dialog).getByRole('tab', { name: 'Anual' }));
      await user.click(within(dialog).getByRole('radio', { name: /^Cartão de crédito/ }));

      expect(within(dialog).getByRole('radio', { name: /^Cartão de crédito/ })).toBeChecked();
      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();
    });

    it('posts the same checkout with the card and then shows the hosted page', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout({ chargeDeferred: true });
      expect(within(dialog).getByText(CARD_HINT_DEFERRED)).toBeInTheDocument();

      await user.click(within(dialog).getByRole('radio', { name: /^Cartão de crédito/ }));
      await user.type(within(dialog).getByLabelText('CPF ou CNPJ'), VALID_CPF_TYPED);
      await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));

      await waitFor(() => expect(api.post).toHaveBeenCalledWith(CHECKOUT_URL, {
        tier: 'PLATINUM',
        billingCycle: 'MONTHLY',
        billingType: 'CREDIT_CARD',
        cpfCnpj: '52998224725',
      }));
      expect(await screen.findByRole('link', { name: 'Abrir página de pagamento' })).toHaveAttribute('href', CARD_PAGE);
    });
  });

  describe('charge not deferred (regression guards)', () => {
    it.each([
      ['the prop is absent', {}],
      ['the prop is false', { chargeDeferred: false }],
    ])('keeps the current card hint when %s', (_label, props) => {
      const { dialog } = renderCheckout(props);

      expect(optionOf(dialog, /^Cartão de crédito/)).toHaveTextContent(CARD_HINT);
      expect(optionOf(dialog, /^Pix/)).toHaveTextContent(PIX_HINT);
      expect(dialog).not.toHaveTextContent('depois do beta');
      expect(dialog).not.toHaveTextContent('Cobrado na hora do pagamento');
    });
  });
});
