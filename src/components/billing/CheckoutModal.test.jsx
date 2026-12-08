import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '../../test/test-utils';
import CheckoutModal from './CheckoutModal';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { makeApiError, makeCatalogPlan, RAW_SERVER_MESSAGE } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const DS = { Modal: 'ds-modal' };

const CHECKOUT_URL = '/trainer/platform-plan/checkout';
const VALID_CPF_TYPED = '529.982.247-25';
const VALID_CPF_DIGITS = '52998224725';
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';
const CARD_PAGE = 'https://asaas.example/i/checkout-1';

// Checkout response of the planned contract, Pix by default.
const makeCheckoutResponse = (overrides = {}) => ({
  subscriptionId: 'sub-1',
  checkoutUrl: CARD_PAGE,
  qrCode: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  pixCopyPaste: PIX_CODE,
  amount: 59.9,
  dueDate: '2026-12-04',
  billingCycle: 'MONTHLY',
  firstChargeDate: '2026-12-04',
  ...overrides,
});

// Renders the checkout of the founder-priced PLATINUM plan unless another plan is given.
const renderCheckout = (props = {}) => {
  const onClose = vi.fn();
  render(
    <CheckoutModal
      plan={makeCatalogPlan('PLATINUM', { founder: true })}
      initialCycle="MONTHLY"
      onClose={onClose}
      {...props}
    />,
  );
  return { onClose, dialog: () => screen.getByRole('dialog') };
};

// Types the tax id and presses "Continuar".
const submitWith = async (user, dialog, taxId = VALID_CPF_TYPED) => {
  if (taxId) await user.type(within(dialog()).getByLabelText('CPF ou CNPJ'), taxId);
  await user.click(within(dialog()).getByRole('button', { name: 'Continuar' }));
};

describe('CheckoutModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.post.mockResolvedValue({ data: makeCheckoutResponse() });
  });

  describe('first step', () => {
    it('is a dialog named after the plan, with cycle, payment method and tax id', () => {
      const { dialog } = renderCheckout();

      expect(dialog()).toHaveAccessibleName('Assinar Platinum');
      expect(dialog()).toHaveClass(DS.Modal);
      expect(dialog()).toHaveAttribute('aria-modal', 'true');
      const cycles = within(dialog()).getByRole('tablist', { name: 'Ciclo de cobrança' });
      expect(cycles).toHaveClass('segmented');
      expect(within(cycles).getByRole('tab', { name: /^Mensal/ })).toHaveAttribute('aria-selected', 'true');
      expect(within(cycles).getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'false');
      const methods = within(dialog()).getByRole('radiogroup', { name: 'Forma de pagamento' });
      expect(within(methods).getByRole('radio', { name: /^Pix/ })).toBeChecked();
      expect(within(methods).getByRole('radio', { name: /^Cartão de crédito/ })).not.toBeChecked();
      expect(within(dialog()).getByLabelText('CPF ou CNPJ')).toHaveValue('');
    });

    it('puts the tax id input inside a DS field', () => {
      const { dialog } = renderCheckout();

      const input = within(dialog()).getByLabelText('CPF ou CNPJ');
      expect(input).toHaveClass('input');
      expect(input.closest('.field')).toBeInTheDocument();
    });

    it('has no card form: the card is paid on the hosted page', () => {
      const { dialog } = renderCheckout();

      expect(within(dialog()).queryByLabelText(/número do cartão/i)).not.toBeInTheDocument();
      expect(within(dialog()).queryByLabelText(/validade/i)).not.toBeInTheDocument();
      expect(within(dialog()).queryByLabelText(/cvv/i)).not.toBeInTheDocument();
    });

    it('shows the price this trainer pays for the cycle and follows the cycle switch', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      expect(dialog()).toHaveTextContent('R$ 59,90');
      expect(dialog()).not.toHaveTextContent('R$ 599,00');

      await user.click(within(dialog()).getByRole('tab', { name: /^Anual/ }));

      expect(within(dialog()).getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'true');
      expect(dialog()).toHaveTextContent('R$ 599,00');
    });

    it('starts on the yearly cycle when the page was on it', () => {
      const { dialog } = renderCheckout({ initialCycle: 'YEARLY' });

      expect(within(dialog()).getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'true');
      expect(dialog()).toHaveTextContent('R$ 599,00');
    });

    it('has one primary button, "Continuar", and a secondary "Agora não" that closes without a request', async () => {
      const user = userEvent.setup();
      const { dialog, onClose } = renderCheckout();

      expect(within(dialog()).getByRole('button', { name: 'Continuar' })).toHaveClass('btn', 'btn--primary');
      expect(dialog().querySelectorAll('.btn--primary')).toHaveLength(1);
      const dismiss = within(dialog()).getByRole('button', { name: 'Agora não' });
      expect(dismiss).toHaveClass('btn--secondary');

      await user.click(dismiss);

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(api.post).not.toHaveBeenCalled();
    });

    it('closes from the "Fechar" icon button of the modal', async () => {
      const user = userEvent.setup();
      const { dialog, onClose } = renderCheckout();

      await user.click(within(dialog()).getByRole('button', { name: 'Fechar' }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('validation', () => {
    it('refuses a tax id that is neither 11 nor 14 digits, inline and without a request', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submitWith(user, dialog, '123.456');

      expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Informe um CPF ou CNPJ válido.');
      expect(api.post).not.toHaveBeenCalled();
      expect(dialog()).toHaveAccessibleName('Assinar Platinum');
    });

    it('sends no cpfCnpj when the field is left empty (the service may have one stored)', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submitWith(user, dialog, '');

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      const [url, body] = api.post.mock.calls[0];
      expect(url).toBe(CHECKOUT_URL);
      expect(body).toEqual({ tier: 'PLATINUM', billingCycle: 'MONTHLY', billingType: 'PIX' });
    });
  });

  describe('request', () => {
    it('posts tier, monthly cycle, Pix and the tax id as digits only', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submitWith(user, dialog);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(CHECKOUT_URL, {
          tier: 'PLATINUM',
          billingCycle: 'MONTHLY',
          billingType: 'PIX',
          cpfCnpj: VALID_CPF_DIGITS,
        });
      });
      expect(api.post).toHaveBeenCalledTimes(1);
    });

    it('posts the yearly cycle and the credit card when those are picked', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makeCheckoutResponse({ qrCode: null, pixCopyPaste: null, billingCycle: 'YEARLY', amount: 599 }) });
      const { dialog } = renderCheckout();

      await user.click(within(dialog()).getByRole('tab', { name: /^Anual/ }));
      await user.click(within(dialog()).getByRole('radio', { name: /^Cartão de crédito/ }));
      await submitWith(user, dialog, '11.222.333/0001-81');

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(CHECKOUT_URL, {
          tier: 'PLATINUM',
          billingCycle: 'YEARLY',
          billingType: 'CREDIT_CARD',
          cpfCnpj: '11222333000181',
        });
      });
    });

    it('disables the buttons and shows "Carregando..." while the request is in flight', async () => {
      const user = userEvent.setup();
      api.post.mockReturnValue(new Promise(() => {}));
      const { dialog } = renderCheckout();

      await submitWith(user, dialog);

      const busy = await within(dialog()).findByRole('button', { name: 'Carregando...' });
      expect(busy).toBeDisabled();
      expect(within(dialog()).getByRole('button', { name: 'Agora não' })).toBeDisabled();
      expect(within(dialog()).getByLabelText('CPF ou CNPJ')).toBeDisabled();
    });
  });

  describe('Pix step', () => {
    it('shows the QR code and the copy-and-paste code of the first payment', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submitWith(user, dialog);

      expect(await within(dialog()).findByRole('img', { name: 'QR Code do Pix' })).toBeInTheDocument();
      expect(dialog()).toHaveAccessibleName('Pague com Pix');
      const code = within(dialog()).getByRole('textbox', { name: 'Pix copia e cola' });
      expect(code).toHaveValue(PIX_CODE);
      expect(code).toHaveAttribute('readonly');
      expect(within(dialog()).queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
      expect(within(dialog()).queryByRole('link', { name: 'Abrir página de pagamento' })).not.toBeInTheDocument();
    });

    it('copies the code to the clipboard from "Copiar"', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submitWith(user, dialog);
      await user.click(await within(dialog()).findByRole('button', { name: 'Copiar' }));

      await waitFor(async () => {
        expect(await navigator.clipboard.readText()).toBe(PIX_CODE);
      });
    });

    it('states the date of the first charge when it is deferred', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makeCheckoutResponse({ dueDate: '2027-03-30', firstChargeDate: '2027-03-30' }) });
      const { dialog } = renderCheckout();

      await submitWith(user, dialog);

      await within(dialog()).findByRole('textbox', { name: 'Pix copia e cola' });
      expect(dialog()).toHaveTextContent('Primeira cobrança em 30/03/2027');
    });

    it('closes from "Fechar" once the code is on screen', async () => {
      const user = userEvent.setup();
      const { dialog, onClose } = renderCheckout();

      await submitWith(user, dialog);
      await within(dialog()).findByRole('textbox', { name: 'Pix copia e cola' });
      await user.click(within(dialog()).getByRole('button', { name: 'Fechar' }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('card step', () => {
    it('links to the hosted payment page in a new tab and shows no Pix code', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makeCheckoutResponse({ qrCode: null, pixCopyPaste: null }) });
      const { dialog } = renderCheckout();

      await user.click(within(dialog()).getByRole('radio', { name: /^Cartão de crédito/ }));
      await submitWith(user, dialog);

      const link = await within(dialog()).findByRole('link', { name: 'Abrir página de pagamento' });
      expect(link).toHaveAttribute('href', CARD_PAGE);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(within(dialog()).queryByRole('img', { name: 'QR Code do Pix' })).not.toBeInTheDocument();
      expect(within(dialog()).queryByRole('textbox', { name: 'Pix copia e cola' })).not.toBeInTheDocument();
      expect(within(dialog()).queryByLabelText(/número do cartão/i)).not.toBeInTheDocument();
    });
  });

  describe('errors', () => {
    it('shows error.userMessage in the dialog for an invalid tax id (400) and stays on the first step', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({
        status: 400,
        error: 'INVALID_TAX_ID',
        messageCode: 'platformPlan.invalidTaxId',
        userMessage: 'CPF ou CNPJ inválido. Confira os números e tente de novo.',
      }));
      const { dialog, onClose } = renderCheckout();

      await submitWith(user, dialog);

      expect(await within(dialog()).findByRole('alert')).toHaveTextContent('CPF ou CNPJ inválido. Confira os números e tente de novo.');
      expect(dialog()).not.toHaveTextContent(RAW_SERVER_MESSAGE);
      expect(within(dialog()).getByRole('button', { name: 'Continuar' })).toBeEnabled();
      expect(within(dialog()).getByLabelText('CPF ou CNPJ')).toHaveValue(VALID_CPF_TYPED);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('shows error.userMessage when a paid subscription already exists (409)', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({
        status: 409,
        error: 'CHECKOUT_ALREADY_ACTIVE',
        messageCode: 'platformPlan.checkoutAlreadyActive',
        userMessage: 'Você já tem uma assinatura ativa.',
      }));
      const { dialog } = renderCheckout();

      await submitWith(user, dialog);

      expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Você já tem uma assinatura ativa.');
      expect(dialog()).not.toHaveTextContent(RAW_SERVER_MESSAGE);
      expect(within(dialog()).queryByRole('textbox', { name: 'Pix copia e cola' })).not.toBeInTheDocument();
    });

    it('lets the trainer try again after an error', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValueOnce(makeApiError({ userMessage: 'Não foi possível iniciar o pagamento.' }));
      const { dialog } = renderCheckout();

      await submitWith(user, dialog);
      await within(dialog()).findByRole('alert');
      await user.click(within(dialog()).getByRole('button', { name: 'Continuar' }));

      expect(await within(dialog()).findByRole('textbox', { name: 'Pix copia e cola' })).toHaveValue(PIX_CODE);
      expect(api.post).toHaveBeenCalledTimes(2);
    });
  });
});
