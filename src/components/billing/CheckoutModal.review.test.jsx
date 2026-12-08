import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import CheckoutModal from './CheckoutModal';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { makeCatalogPlan } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const DS = { Modal: 'ds-modal' };
const VALID_CPF_TYPED = '529.982.247-25';
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';

// Checkout answer whose first charge does not exist yet: the three link fields are null.
const makeDeferredCheckout = (overrides = {}) => ({
  subscriptionId: 'sub-1',
  checkoutUrl: null,
  qrCode: null,
  pixCopyPaste: null,
  amount: 59.9,
  dueDate: '2027-03-30',
  billingCycle: 'MONTHLY',
  firstChargeDate: '2027-03-30',
  ...overrides,
});

// Renders the checkout of PLATINUM, submits it with a valid tax id and returns the close callback.
const submitCheckout = async (user) => {
  const onClose = vi.fn();
  render(<CheckoutModal plan={makeCatalogPlan('PLATINUM', { founder: true })} initialCycle="MONTHLY" onClose={onClose} />);
  const form = screen.getByRole('dialog');
  await user.type(within(form).getByLabelText('CPF ou CNPJ'), VALID_CPF_TYPED);
  await user.click(within(form).getByRole('button', { name: 'Continuar' }));
  return { onClose };
};

// Buttons of the dialog footer that show a text (the header "Fechar" is an icon button without text).
const textButtonsOf = (dialog) => within(dialog).getAllByRole('button').filter((button) => button.textContent.trim() !== '');

describe('CheckoutModal (review fixes)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  describe('"Assinatura registrada" step: nothing to pay yet', () => {
    beforeEach(() => {
      api.post.mockResolvedValue({ data: makeDeferredCheckout() });
    });

    it('ends with a secondary "Fechar" button and never says "Já paguei"', async () => {
      const user = userEvent.setup();
      await submitCheckout(user);

      const dialog = await screen.findByRole('dialog', { name: 'Assinatura registrada' });
      expect(dialog).toHaveClass(DS.Modal);
      const footerButtons = textButtonsOf(dialog);
      expect(footerButtons).toHaveLength(1);
      expect(footerButtons[0]).toHaveTextContent(/^Fechar$/);
      expect(footerButtons[0]).toHaveClass('btn', 'btn--secondary');
      expect(within(dialog).queryByRole('button', { name: 'Já paguei' })).not.toBeInTheDocument();
      expect(dialog).not.toHaveTextContent('Já paguei');
      expect(dialog.querySelector('.btn--primary')).not.toBeInTheDocument();
    });

    it('closes from the footer "Fechar"', async () => {
      const user = userEvent.setup();
      const { onClose } = await submitCheckout(user);
      const dialog = await screen.findByRole('dialog', { name: 'Assinatura registrada' });

      const close = textButtonsOf(dialog)[0];
      expect(close).toHaveTextContent(/^Fechar$/);
      await user.click(close);

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(api.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('steps with a charge to pay', () => {
    it('keeps "Já paguei" on the Pix step', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makeDeferredCheckout({ pixCopyPaste: PIX_CODE, dueDate: '2026-12-04', firstChargeDate: '2026-12-04' }) });
      await submitCheckout(user);

      const dialog = await screen.findByRole('dialog', { name: 'Pague com Pix' });
      expect(within(dialog).getByRole('button', { name: 'Já paguei' })).toHaveClass('btn', 'btn--secondary');
    });

    it('keeps "Já paguei" on the card step', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makeDeferredCheckout({ checkoutUrl: 'https://asaas.example/i/checkout-1' }) });
      await submitCheckout(user);

      const dialog = await screen.findByRole('dialog', { name: 'Pague com cartão' });
      expect(within(dialog).getByRole('button', { name: 'Já paguei' })).toHaveClass('btn', 'btn--secondary');
    });
  });
});
