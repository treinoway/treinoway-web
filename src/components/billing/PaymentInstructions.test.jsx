import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '../../test/test-utils';
import PaymentInstructions from './PaymentInstructions';
import { useToast } from '../../contexts/ToastContext';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';
const QR_CODE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const CARD_PAGE = 'https://asaas.example/i/checkout-1';
const AFTER_PAY = 'O plano é ativado quando o pagamento for confirmado.';
const PENDING_TEXT = 'A cobrança ainda não foi gerada. Ela aparece nesta página quando estiver disponível.';

// Charge data as a checkout or a plan change returns it; no way to pay unless given.
const makePayment = (overrides = {}) => ({
  checkoutUrl: null,
  qrCode: null,
  pixCopyPaste: null,
  amount: 59.9,
  firstChargeDate: '2026-12-04',
  ...overrides,
});

let showToast;

describe('PaymentInstructions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    showToast = vi.fn();
    vi.mocked(useToast).mockReturnValue({ showToast });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Pix', () => {
    it('shows the QR code as a base64 PNG and the read-only copy-and-paste code', () => {
      render(<PaymentInstructions payment={makePayment({ qrCode: QR_CODE, pixCopyPaste: PIX_CODE })} />);

      expect(screen.getByRole('img', { name: 'QR Code do Pix' })).toHaveAttribute('src', `data:image/png;base64,${QR_CODE}`);
      const code = screen.getByRole('textbox', { name: 'Pix copia e cola' });
      expect(code).toHaveValue(PIX_CODE);
      expect(code).toHaveAttribute('readonly');
      expect(screen.getByText('Abra o app do seu banco e escaneie o código, ou use o Pix copia e cola.')).toBeInTheDocument();
    });

    it('shows only the code, with its copy button, when there is no QR code', () => {
      render(<PaymentInstructions payment={makePayment({ pixCopyPaste: PIX_CODE })} />);

      expect(screen.queryByRole('img', { name: 'QR Code do Pix' })).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Pix copia e cola' })).toHaveValue(PIX_CODE);
      expect(screen.getByRole('button', { name: 'Copiar' })).toHaveClass('btn', 'btn--secondary');
    });

    it('shows only the QR code, with no copy button, when there is no code', () => {
      render(<PaymentInstructions payment={makePayment({ qrCode: QR_CODE })} />);

      expect(screen.getByRole('img', { name: 'QR Code do Pix' })).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Copiar' })).not.toBeInTheDocument();
    });

    it('prefers Pix over the hosted page when the charge has both', () => {
      render(<PaymentInstructions payment={makePayment({ pixCopyPaste: PIX_CODE, checkoutUrl: CARD_PAGE })} />);

      expect(screen.getByRole('textbox', { name: 'Pix copia e cola' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Abrir página de pagamento' })).not.toBeInTheDocument();
    });

    it('copies the code and confirms with a success toast', async () => {
      const user = userEvent.setup();
      render(<PaymentInstructions payment={makePayment({ pixCopyPaste: PIX_CODE })} />);

      await user.click(screen.getByRole('button', { name: 'Copiar' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith('Código copiado.', 'success'));
      expect(await navigator.clipboard.readText()).toBe(PIX_CODE);
      expect(showToast).toHaveBeenCalledTimes(1);
    });

    it('tells the trainer to copy by hand, in an error toast, when the clipboard refuses', async () => {
      const user = userEvent.setup();
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
      render(<PaymentInstructions payment={makePayment({ pixCopyPaste: PIX_CODE })} />);

      await user.click(screen.getByRole('button', { name: 'Copiar' }));

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(
        'Não foi possível copiar. Selecione o código e copie manualmente.',
        'error',
      ));
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('textbox', { name: 'Pix copia e cola' })).toHaveValue(PIX_CODE);
    });
  });

  describe('card', () => {
    it('links to the hosted payment page in a new tab, as the only primary action', () => {
      const { container } = render(<PaymentInstructions payment={makePayment({ checkoutUrl: CARD_PAGE })} />);

      const link = screen.getByRole('link', { name: 'Abrir página de pagamento' });
      expect(link).toHaveAttribute('href', CARD_PAGE);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
      expect(link).toHaveClass('btn', 'btn--primary');
      expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
      expect(screen.getByText('O pagamento com cartão é feito na página segura do Asaas.')).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });
  });

  describe('charge not created yet', () => {
    it('says the charge was not generated when the three link fields are null', () => {
      render(<PaymentInstructions payment={makePayment()} />);

      expect(screen.getByText(PENDING_TEXT)).toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('does not promise activation on payment while there is nothing to pay', () => {
      render(<PaymentInstructions payment={makePayment()} />);

      expect(screen.queryByText(AFTER_PAY)).not.toBeInTheDocument();
    });

    it('still states the amount and the date of the first charge', () => {
      const { container } = render(<PaymentInstructions payment={makePayment({ amount: 599, firstChargeDate: '2027-03-30' })} />);

      expect(container).toHaveTextContent(/Valor: R\$\s599,00/);
      expect(container).toHaveTextContent('Primeira cobrança em 30/03/2027');
    });
  });

  describe('amount and dates', () => {
    it('states the amount, the first charge date and what happens after paying', () => {
      const { container } = render(<PaymentInstructions payment={makePayment({ pixCopyPaste: PIX_CODE })} />);

      expect(container).toHaveTextContent(/Valor: R\$\s59,90/);
      expect(container).toHaveTextContent('Primeira cobrança em 04/12/2026');
      expect(screen.getByText(AFTER_PAY)).toBeInTheDocument();
    });

    it('leaves the first charge line out of a plan change, which has no such date', () => {
      const payment = { checkoutUrl: null, qrCode: null, pixCopyPaste: PIX_CODE, amount: 12.34, tier: 'PLATINUM', pendingTier: 'DIAMOND' };
      const { container } = render(<PaymentInstructions payment={payment} />);

      expect(container).toHaveTextContent(/Valor: R\$\s12,34/);
      expect(container).not.toHaveTextContent('Primeira cobrança');
      expect(container).not.toHaveTextContent('Invalid Date');
    });

    it('shows no amount line for a zero or missing amount', () => {
      const { container, rerender } = render(<PaymentInstructions payment={makePayment({ checkoutUrl: CARD_PAGE, amount: 0 })} />);
      expect(container).not.toHaveTextContent('Valor:');

      rerender(<PaymentInstructions payment={makePayment({ checkoutUrl: CARD_PAGE, amount: undefined })} />);
      expect(container).not.toHaveTextContent('Valor:');
    });
  });
});
