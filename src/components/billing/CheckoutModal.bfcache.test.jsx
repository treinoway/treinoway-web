import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor, within } from '../../test/test-utils';
import CheckoutModal from './CheckoutModal';
import api from '../../api/axios';
import { useToast } from '../../contexts/ToastContext';
import { makeCatalogPlan, STRIPE_CHECKOUT_URL, stubLocationAssign } from '../../test/platformPlanFixtures';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const DS = { Modal: 'ds-modal' };
const CHECKOUT_URL = '/trainer/platform-plan/checkout';
const SUBMIT = 'Ir para pagamento';
const LOADING = 'Carregando...';
const DISMISS = 'Agora não';
const CLOSE = 'Fechar';

let assign;

// Fires the `pageshow` the browser sends when the page is shown again; `persisted` is true when it comes back from the back/forward cache.
const firePageShow = (persisted) => {
  const event = new Event('pageshow');
  Object.defineProperty(event, 'persisted', { value: persisted });
  act(() => {
    window.dispatchEvent(event);
  });
};

// Renders the checkout of the founder-priced PRO plan and returns a getter for the dialog.
const renderCheckout = () => {
  const onClose = vi.fn();
  render(<CheckoutModal plan={makeCatalogPlan('PRO', { founder: true })} initialCycle="MONTHLY" onClose={onClose} />);
  return { onClose, dialog: () => screen.getByRole('dialog') };
};

// Presses "Ir para pagamento" and waits until the browser was sent to Stripe Checkout.
const submitAndLeave = async (user, dialog) => {
  await user.click(within(dialog()).getByRole('button', { name: SUBMIT }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_CHECKOUT_URL));
};

describe('CheckoutModal back from Stripe through the back/forward cache', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assign = stubLocationAssign();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.post.mockResolvedValue({ data: { subscriptionId: 'sub-1', checkoutUrl: STRIPE_CHECKOUT_URL, checkoutPending: true } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('unlocks the dialog when the page is restored from the cache: "Ir para pagamento", "Agora não" and "Fechar" enabled again', async () => {
    const user = userEvent.setup();
    const { dialog } = renderCheckout();
    await submitAndLeave(user, dialog);
    expect(within(dialog()).getByRole('button', { name: LOADING })).toBeDisabled();

    firePageShow(true);

    expect(dialog()).toHaveClass(DS.Modal);
    expect(within(dialog()).queryByRole('button', { name: LOADING })).not.toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: SUBMIT })).toBeEnabled();
    expect(within(dialog()).getByRole('button', { name: DISMISS })).toBeEnabled();
    expect(within(dialog()).getByRole('button', { name: CLOSE })).toBeEnabled();
  });

  it('lets the trainer close the dialog after coming back from the cache', async () => {
    const user = userEvent.setup();
    const { dialog, onClose } = renderCheckout();
    await submitAndLeave(user, dialog);

    firePageShow(true);
    await user.click(within(dialog()).getByRole('button', { name: DISMISS }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lets the trainer start the checkout again after coming back from the cache', async () => {
    const user = userEvent.setup();
    const { dialog } = renderCheckout();
    await submitAndLeave(user, dialog);

    firePageShow(true);
    await user.click(within(dialog()).getByRole('button', { name: SUBMIT }));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    expect(api.post.mock.calls[1][0]).toBe(CHECKOUT_URL);
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));
  });

  it('stays locked on a pageshow that is not a restore from the cache', async () => {
    const user = userEvent.setup();
    const { dialog } = renderCheckout();
    await submitAndLeave(user, dialog);

    firePageShow(false);

    expect(within(dialog()).getByRole('button', { name: LOADING })).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: DISMISS })).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: CLOSE })).toBeDisabled();
    expect(within(dialog()).queryByRole('button', { name: SUBMIT })).not.toBeInTheDocument();
  });
});
