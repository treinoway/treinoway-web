import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '../../test/test-utils';
import CheckoutModal from './CheckoutModal';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import {
  makeApiError,
  makeCatalogPlan,
  RAW_SERVER_MESSAGE,
  STRIPE_CHECKOUT_URL,
  stubLocationAssign,
} from '../../test/platformPlanFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const DS = { Modal: 'ds-modal', Banner: 'ds-banner' };

const CHECKOUT_URL = '/trainer/platform-plan/checkout';
const SUBMIT = 'Ir para pagamento';
const PROVIDER_WORDS = /pix|boleto|asaas|qr code|copia e cola/i;

// Checkout response of the Stripe contract: the Checkout session URL, never Pix data.
const makeCheckoutResponse = (overrides = {}) => ({
  subscriptionId: 'sub-1',
  checkoutUrl: STRIPE_CHECKOUT_URL,
  qrCode: null,
  pixCopyPaste: null,
  amount: 47.9,
  dueDate: null,
  billingCycle: 'MONTHLY',
  firstChargeDate: '2026-12-04',
  checkoutPending: true,
  ...overrides,
});

let assign;

// Renders the checkout of the founder-priced PRO plan unless another plan is given.
const renderCheckout = (props = {}) => {
  const onClose = vi.fn();
  render(
    <CheckoutModal
      plan={makeCatalogPlan('PRO', { founder: true })}
      initialCycle="MONTHLY"
      onClose={onClose}
      {...props}
    />,
  );
  return { onClose, dialog: () => screen.getByRole('dialog') };
};

// Presses the primary "Ir para pagamento" button of the dialog.
const submit = async (user, dialog) => {
  await user.click(within(dialog()).getByRole('button', { name: SUBMIT }));
};

describe('CheckoutModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assign = stubLocationAssign();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.post.mockResolvedValue({ data: makeCheckoutResponse() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('first step', () => {
    it('is a DS Modal named after the plan, with the cycle switch and the price', () => {
      const { dialog } = renderCheckout();

      expect(dialog()).toHaveAccessibleName('Assinar Pro');
      expect(dialog()).toHaveClass(DS.Modal);
      expect(dialog()).toHaveAttribute('aria-modal', 'true');
      const cycles = within(dialog()).getByRole('tablist', { name: 'Ciclo de cobrança' });
      expect(within(cycles).getByRole('tab', { name: /^Mensal/ })).toHaveAttribute('aria-selected', 'true');
      expect(dialog()).toHaveTextContent('R$ 47,90');
    });

    it('offers no payment-method choice: the card is the only method', () => {
      const { dialog } = renderCheckout();

      expect(within(dialog()).queryByRole('radiogroup')).not.toBeInTheDocument();
      expect(within(dialog()).queryByRole('radio')).not.toBeInTheDocument();
    });

    it('asks for no CPF or CNPJ and has no text field at all', () => {
      const { dialog } = renderCheckout();

      expect(within(dialog()).queryByLabelText(/CPF|CNPJ/i)).not.toBeInTheDocument();
      expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
      expect(dialog()).not.toHaveTextContent(/CPF|CNPJ/);
    });

    it('has no card form: the card is typed on the Stripe page', () => {
      const { dialog } = renderCheckout();

      expect(within(dialog()).queryByLabelText(/número do cartão/i)).not.toBeInTheDocument();
      expect(within(dialog()).queryByLabelText(/validade/i)).not.toBeInTheDocument();
      expect(within(dialog()).queryByLabelText(/cvv/i)).not.toBeInTheDocument();
    });

    it('never mentions Pix, boleto or Asaas', () => {
      const { dialog } = renderCheckout();

      expect(dialog()).not.toHaveTextContent(PROVIDER_WORDS);
    });

    it('shows the price this trainer pays for the cycle and follows the cycle switch', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await user.click(within(dialog()).getByRole('tab', { name: /^Anual/ }));

      expect(within(dialog()).getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'true');
      expect(dialog()).toHaveTextContent('R$ 479,00');
    });

    it('starts on the yearly cycle when the page was on it', () => {
      const { dialog } = renderCheckout({ initialCycle: 'YEARLY' });

      expect(within(dialog()).getByRole('tab', { name: /^Anual/ })).toHaveAttribute('aria-selected', 'true');
      expect(dialog()).toHaveTextContent('R$ 479,00');
    });

    it('has one primary button, "Ir para pagamento", and a secondary "Agora não" that closes without a request', async () => {
      const user = userEvent.setup();
      const { dialog, onClose } = renderCheckout();

      expect(within(dialog()).getByRole('button', { name: SUBMIT })).toHaveClass('btn', 'btn--primary');
      expect(dialog().querySelectorAll('.btn--primary')).toHaveLength(1);
      const dismiss = within(dialog()).getByRole('button', { name: 'Agora não' });
      expect(dismiss).toHaveClass('btn--secondary');

      await user.click(dismiss);

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(api.post).not.toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
    });

    it('closes from the "Fechar" icon button of the modal', async () => {
      const user = userEvent.setup();
      const { dialog, onClose } = renderCheckout();

      await user.click(within(dialog()).getByRole('button', { name: 'Fechar' }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(assign).not.toHaveBeenCalled();
    });
  });

  describe('charge deferred to the end of the beta', () => {
    it('says the plan starts after the beta and never that the card is charged at once', () => {
      const { dialog } = renderCheckout({ chargeDeferred: true });

      expect(dialog()).toHaveTextContent(/depois do beta/);
      expect(dialog()).not.toHaveTextContent(/na hora/i);
      expect(dialog()).not.toHaveTextContent(PROVIDER_WORDS);
    });

    it.each([
      ['the prop is absent', {}],
      ['the prop is false', { chargeDeferred: false }],
    ])('says nothing about the beta when %s', (_label, props) => {
      const { dialog } = renderCheckout(props);

      expect(dialog()).not.toHaveTextContent(/depois do beta/);
    });
  });

  describe('request and redirect', () => {
    it('posts tier, cycle and the card only, with no tax id', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submit(user, dialog);

      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
      const [url, body] = api.post.mock.calls[0];
      expect(url).toBe(CHECKOUT_URL);
      expect(body).toEqual({ tier: 'PRO', billingCycle: 'MONTHLY', billingType: 'CREDIT_CARD' });
    });

    it('posts the yearly cycle when it is picked', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: makeCheckoutResponse({ billingCycle: 'YEARLY', amount: 479 }) });
      const { dialog } = renderCheckout();

      await user.click(within(dialog()).getByRole('tab', { name: /^Anual/ }));
      await submit(user, dialog);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(CHECKOUT_URL, { tier: 'PRO', billingCycle: 'YEARLY', billingType: 'CREDIT_CARD' });
      });
    });

    it('sends the browser to the Stripe Checkout URL in the same tab', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submit(user, dialog);

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_CHECKOUT_URL));
      expect(assign).toHaveBeenCalledTimes(1);
    });

    it('shows no payment step after the request: no Pix code, no link to open, no second dialog', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submit(user, dialog);

      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Já paguei' })).not.toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(PROVIDER_WORDS);
    });

    it('disables the buttons and shows "Carregando..." while the request is in flight', async () => {
      const user = userEvent.setup();
      api.post.mockReturnValue(new Promise(() => {}));
      const { dialog } = renderCheckout();

      await submit(user, dialog);

      const busy = await within(dialog()).findByRole('button', { name: 'Carregando...' });
      expect(busy).toBeDisabled();
      expect(within(dialog()).getByRole('button', { name: 'Agora não' })).toBeDisabled();
      expect(assign).not.toHaveBeenCalled();
    });

    it('keeps the primary button busy once the redirect starts, so a second click cannot open a second checkout', async () => {
      const user = userEvent.setup();
      const { dialog } = renderCheckout();

      await submit(user, dialog);

      await waitFor(() => expect(assign).toHaveBeenCalled());
      expect(within(dialog()).queryByRole('button', { name: SUBMIT })).not.toBeInTheDocument();
      expect(within(dialog()).getByRole('button', { name: 'Carregando...' })).toBeDisabled();
      expect(api.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('errors', () => {
    it('shows error.userMessage in an error Banner of the dialog and does not redirect', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValue(makeApiError({
        status: 502,
        error: 'PLATFORM_PLAN_CHECKOUT_FAILED',
        messageCode: 'platformPlan.checkoutFailed',
        userMessage: 'Não foi possível iniciar o pagamento. Tente de novo.',
      }));
      const { dialog, onClose } = renderCheckout();

      await submit(user, dialog);

      const alert = await within(dialog()).findByRole('alert');
      expect(alert).toHaveTextContent('Não foi possível iniciar o pagamento. Tente de novo.');
      expect(alert).toHaveClass(DS.Banner);
      expect(dialog()).not.toHaveTextContent(RAW_SERVER_MESSAGE);
      expect(within(dialog()).getByRole('button', { name: SUBMIT })).toBeEnabled();
      expect(assign).not.toHaveBeenCalled();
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

      await submit(user, dialog);

      expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Você já tem uma assinatura ativa.');
      expect(assign).not.toHaveBeenCalled();
    });

    it('lets the trainer try again after an error and then redirects', async () => {
      const user = userEvent.setup();
      api.post.mockRejectedValueOnce(makeApiError({ userMessage: 'Não foi possível iniciar o pagamento.' }));
      const { dialog } = renderCheckout();

      await submit(user, dialog);
      await within(dialog()).findByRole('alert');
      await submit(user, dialog);

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_CHECKOUT_URL));
      expect(api.post).toHaveBeenCalledTimes(2);
    });
  });
});
