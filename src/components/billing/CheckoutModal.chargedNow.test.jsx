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
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';
const QR_CODE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const CARD_PAGE = 'https://asaas.example/i/checkout-1';
const TODAY = '2026-12-05';
const DEFERRED = '2027-03-30';
const CHARGED_NOW = 'No cartão, a cobrança é feita na hora do pagamento. Seu plano começa a valer em 30/03/2027.';
const PAID_EARLY = 'Se pagar antes, o plano começa a valer na mesma data.';
const AFTER_PAY = 'O plano é ativado quando o pagamento for confirmado.';
const FIRST_CHARGE = 'Primeira cobrança em';
const PLAN_STARTS = 'começa a valer';

// Checkout response for a card: the hosted page and no Pix data, first charge deferred unless given.
const makeCardResponse = (overrides = {}) => ({
  subscriptionId: 'sub-1',
  checkoutUrl: CARD_PAGE,
  qrCode: null,
  pixCopyPaste: null,
  amount: 59.9,
  dueDate: DEFERRED,
  billingCycle: 'MONTHLY',
  firstChargeDate: DEFERRED,
  ...overrides,
});

// Checkout response for Pix, first charge deferred unless given.
const makePixResponse = (overrides = {}) => makeCardResponse({ qrCode: QR_CODE, pixCopyPaste: PIX_CODE, ...overrides });

// Renders the checkout of the founder-priced PLATINUM plan.
const renderCheckout = () => {
  const onClose = vi.fn();
  render(<CheckoutModal plan={makeCatalogPlan('PLATINUM', { founder: true })} initialCycle="MONTHLY" onClose={onClose} />);
  return { onClose, dialog: () => screen.getByRole('dialog') };
};

// Types the tax id and presses "Continuar".
const submit = async (user, dialog) => {
  await user.type(within(dialog()).getByLabelText('CPF ou CNPJ'), VALID_CPF_TYPED);
  await user.click(within(dialog()).getByRole('button', { name: 'Continuar' }));
};

// Picks the credit card, then submits the checkout.
const submitWithCard = async (user, dialog) => {
  await user.click(within(dialog()).getByRole('radio', { name: /^Cartão de crédito/ }));
  await submit(user, dialog);
};

describe('CheckoutModal: card charged at once, plan starting later', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    // why: 12:00 of 05/12/2026 in São Paulo, the same instant whatever the zone of the machine.
    vi.setSystemTime(new Date('2026-12-05T15:00:00.000Z'));
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.post.mockResolvedValue({ data: makeCardResponse() });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('card step with a deferred first charge', () => {
    it('says the card is charged on payment and when the plan starts', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submitWithCard(user, dialog);

      const link = await within(dialog()).findByRole('link', { name: 'Abrir página de pagamento' });
      expect(link).toHaveAttribute('href', CARD_PAGE);
      expect(dialog()).toHaveAccessibleName('Pague com cartão');
      expect(dialog()).toHaveTextContent(CHARGED_NOW);
      expect(api.post).toHaveBeenCalledWith(CHECKOUT_URL, expect.objectContaining({ billingType: 'CREDIT_CARD' }));
    });

    it('announces no first charge on the deferred date and no activation on payment', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submitWithCard(user, dialog);

      await within(dialog()).findByRole('link', { name: 'Abrir página de pagamento' });
      await waitFor(() => expect(dialog()).toHaveTextContent(CHARGED_NOW));
      expect(dialog()).not.toHaveTextContent(FIRST_CHARGE);
      expect(dialog()).not.toHaveTextContent(AFTER_PAY);
      expect(dialog()).toHaveTextContent(/Valor: R\$\s59,90/);
    });

    it('closes from "Já paguei" with the sentence on screen', async () => {
      const user = userEvent.setup();
      const { dialog, onClose } = renderCheckout();

      await submitWithCard(user, dialog);
      await within(dialog()).findByRole('link', { name: 'Abrir página de pagamento' });
      expect(dialog()).toHaveTextContent(CHARGED_NOW);
      await user.click(within(dialog()).getByRole('button', { name: 'Já paguei' }));

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('Pix step with a deferred first charge', () => {
    it('keeps the first charge date and adds that paying earlier does not move the start', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makePixResponse() });
      const { dialog } = renderCheckout();

      await submit(user, dialog);

      await within(dialog()).findByRole('textbox', { name: 'Pix copia e cola' });
      expect(dialog()).toHaveTextContent('Primeira cobrança em 30/03/2027');
      expect(dialog()).toHaveTextContent(PAID_EARLY);
      expect(dialog()).not.toHaveTextContent(AFTER_PAY);
    });
  });

  describe('first charge today (regression guards)', () => {
    it('keeps the first charge date and the activation sentence on the card step', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makeCardResponse({ dueDate: TODAY, firstChargeDate: TODAY }) });
      const { dialog } = renderCheckout();

      await submitWithCard(user, dialog);

      await within(dialog()).findByRole('link', { name: 'Abrir página de pagamento' });
      expect(dialog()).toHaveTextContent('Primeira cobrança em 05/12/2026');
      expect(dialog()).toHaveTextContent(AFTER_PAY);
      expect(dialog()).not.toHaveTextContent(PLAN_STARTS);
    });

    it('keeps the first charge date and the activation sentence on the Pix step', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makePixResponse({ dueDate: TODAY, firstChargeDate: TODAY }) });
      const { dialog } = renderCheckout();

      await submit(user, dialog);

      await within(dialog()).findByRole('textbox', { name: 'Pix copia e cola' });
      expect(dialog()).toHaveTextContent('Primeira cobrança em 05/12/2026');
      expect(dialog()).toHaveTextContent(AFTER_PAY);
      expect(dialog()).not.toHaveTextContent(PLAN_STARTS);
    });
  });
});
