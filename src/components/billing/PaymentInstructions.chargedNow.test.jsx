import { render, screen } from '../../test/test-utils';
import PaymentInstructions from './PaymentInstructions';
import { useToast } from '../../contexts/ToastContext';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';
const QR_CODE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const CARD_PAGE = 'https://asaas.example/i/checkout-1';
const TODAY = '2026-12-05';
const TOMORROW = '2026-12-06';
const YESTERDAY = '2026-12-04';
const DEFERRED = '2027-03-30';
const AFTER_PAY = 'O plano é ativado quando o pagamento for confirmado.';
const PAID_EARLY = 'Se pagar antes, o plano começa a valer na mesma data.';
const FIRST_CHARGE = 'Primeira cobrança em';
const CHARGED_NOW_LEAD = 'No cartão, a cobrança é feita na hora do pagamento.';
const PLAN_STARTS = 'começa a valer';
const PENDING_TEXT = 'A cobrança ainda não foi gerada. Ela aparece nesta página quando estiver disponível.';
const NOON_IN_SAO_PAULO = new Date('2026-12-05T15:00:00.000Z');
const LATE_EVENING_IN_SAO_PAULO = new Date('2026-12-06T02:30:00.000Z');
const AFTER_MIDNIGHT_IN_SAO_PAULO = new Date('2026-12-05T03:30:00.000Z');

// Sentence a card payer reads when the paid period starts on a later day (dd/mm/aaaa).
const chargedNow = (date) => `No cartão, a cobrança é feita na hora do pagamento. Seu plano começa a valer em ${date}.`;

// Charge data as a checkout returns it; no way to pay unless given.
const makePayment = (overrides = {}) => ({
  checkoutUrl: null,
  qrCode: null,
  pixCopyPaste: null,
  amount: 59.9,
  firstChargeDate: DEFERRED,
  ...overrides,
});

// Charge paid on the hosted card page.
const makeCardPayment = (overrides = {}) => makePayment({ checkoutUrl: CARD_PAGE, ...overrides });

// Charge paid with Pix.
const makePixPayment = (overrides = {}) => makePayment({ qrCode: QR_CODE, pixCopyPaste: PIX_CODE, ...overrides });

// Renders the instructions of a charge and returns the container to read its text.
const renderPayment = (payment) => render(<PaymentInstructions payment={payment} />).container;

describe('PaymentInstructions: card charged at once, plan starting later', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOON_IN_SAO_PAULO);
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('card with the first charge date after today', () => {
    it('says the card is charged on payment and when the plan starts', () => {
      const container = renderPayment(makeCardPayment());

      expect(container).toHaveTextContent(chargedNow('30/03/2027'));
    });

    it('does not announce a first charge on the deferred date', () => {
      const container = renderPayment(makeCardPayment());

      expect(container).toHaveTextContent(CHARGED_NOW_LEAD);
      expect(container).not.toHaveTextContent(FIRST_CHARGE);
    });

    it('does not say the plan is activated on payment, which would contradict the start date', () => {
      const container = renderPayment(makeCardPayment());

      expect(container).toHaveTextContent(CHARGED_NOW_LEAD);
      expect(container).not.toHaveTextContent(AFTER_PAY);
    });

    it('does not show the Pix sentence about paying earlier', () => {
      const container = renderPayment(makeCardPayment());

      expect(container).toHaveTextContent(CHARGED_NOW_LEAD);
      expect(container).not.toHaveTextContent(PAID_EARLY);
    });

    it('still shows the amount and the link to the hosted payment page', () => {
      const container = renderPayment(makeCardPayment({ amount: 599 }));

      expect(container).toHaveTextContent(chargedNow('30/03/2027'));
      expect(container).toHaveTextContent(/Valor: R\$\s599,00/);
      const link = screen.getByRole('link', { name: 'Abrir página de pagamento' });
      expect(link).toHaveAttribute('href', CARD_PAGE);
      expect(link).toHaveAttribute('target', '_blank');
      expect(screen.getByText('O pagamento com cartão é feito na página segura do Asaas.')).toBeInTheDocument();
    });

    it('shows the sentence even when the charge has no amount', () => {
      const container = renderPayment(makeCardPayment({ amount: 0 }));

      expect(container).toHaveTextContent(chargedNow('30/03/2027'));
      expect(container).not.toHaveTextContent('Valor:');
    });

    it('uses the new sentence from tomorrow on', () => {
      const container = renderPayment(makeCardPayment({ firstChargeDate: TOMORROW }));

      expect(container).toHaveTextContent(chargedNow('06/12/2026'));
      expect(container).not.toHaveTextContent(FIRST_CHARGE);
      expect(container).not.toHaveTextContent(AFTER_PAY);
    });

    it('compares against the calendar day in São Paulo, also late in its evening (23:30, already the next day in UTC)', () => {
      vi.setSystemTime(LATE_EVENING_IN_SAO_PAULO);
      const container = renderPayment(makeCardPayment({ firstChargeDate: TOMORROW }));

      expect(container).toHaveTextContent(chargedNow('06/12/2026'));
      expect(container).not.toHaveTextContent(FIRST_CHARGE);
    });

    it('compares against the calendar day in São Paulo, also right after its midnight (00:30, still the day before in Manaus)', () => {
      vi.setSystemTime(AFTER_MIDNIGHT_IN_SAO_PAULO);
      const container = renderPayment(makeCardPayment({ firstChargeDate: TOMORROW }));

      expect(container).toHaveTextContent(chargedNow('06/12/2026'));
      expect(container).not.toHaveTextContent(FIRST_CHARGE);
    });
  });

  describe('Pix with the first charge date after today', () => {
    it('keeps the first charge date and adds that paying earlier does not move the start', () => {
      const container = renderPayment(makePixPayment());

      expect(container).toHaveTextContent('Primeira cobrança em 30/03/2027');
      expect(container).toHaveTextContent(PAID_EARLY);
    });

    it('does not say the plan is activated on payment', () => {
      const container = renderPayment(makePixPayment());

      expect(container).toHaveTextContent(PAID_EARLY);
      expect(container).not.toHaveTextContent(AFTER_PAY);
    });

    it('does not show the card sentence', () => {
      const container = renderPayment(makePixPayment());

      expect(container).toHaveTextContent(PAID_EARLY);
      expect(container).not.toHaveTextContent(CHARGED_NOW_LEAD);
    });

    it('still shows the amount, the QR code and the copy-and-paste code', () => {
      const container = renderPayment(makePixPayment());

      expect(container).toHaveTextContent(PAID_EARLY);
      expect(container).toHaveTextContent(/Valor: R\$\s59,90/);
      expect(screen.getByRole('img', { name: 'QR Code do Pix' })).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Pix copia e cola' })).toHaveValue(PIX_CODE);
    });

    it('treats a charge with Pix data and a hosted page as Pix', () => {
      const container = renderPayment(makePixPayment({ checkoutUrl: CARD_PAGE }));

      expect(container).toHaveTextContent('Primeira cobrança em 30/03/2027');
      expect(container).toHaveTextContent(PAID_EARLY);
      expect(container).not.toHaveTextContent(CHARGED_NOW_LEAD);
    });

    it('adds the sentence from tomorrow on', () => {
      const container = renderPayment(makePixPayment({ firstChargeDate: TOMORROW }));

      expect(container).toHaveTextContent('Primeira cobrança em 06/12/2026');
      expect(container).toHaveTextContent(PAID_EARLY);
      expect(container).not.toHaveTextContent(AFTER_PAY);
    });
  });

  describe('first charge date today or in the past (regression guards)', () => {
    it.each([
      ['card, today', makeCardPayment({ firstChargeDate: TODAY }), '05/12/2026'],
      ['card, yesterday', makeCardPayment({ firstChargeDate: YESTERDAY }), '04/12/2026'],
      ['Pix, today', makePixPayment({ firstChargeDate: TODAY }), '05/12/2026'],
      ['Pix, yesterday', makePixPayment({ firstChargeDate: YESTERDAY }), '04/12/2026'],
    ])('keeps the first charge date and the activation sentence (%s)', (_label, payment, date) => {
      const container = renderPayment(payment);

      expect(container).toHaveTextContent(`${FIRST_CHARGE} ${date}`);
      expect(container).toHaveTextContent(AFTER_PAY);
      expect(container).not.toHaveTextContent(PLAN_STARTS);
    });

    it('keeps the old text for a charge due today in São Paulo late in its evening (23:30)', () => {
      vi.setSystemTime(LATE_EVENING_IN_SAO_PAULO);
      const container = renderPayment(makeCardPayment({ firstChargeDate: TODAY }));

      expect(container).toHaveTextContent(`${FIRST_CHARGE} 05/12/2026`);
      expect(container).toHaveTextContent(AFTER_PAY);
      expect(container).not.toHaveTextContent(PLAN_STARTS);
    });

    it('keeps the old text for a charge due today in São Paulo right after its midnight (00:30, still the day before in Manaus)', () => {
      vi.setSystemTime(AFTER_MIDNIGHT_IN_SAO_PAULO);
      const container = renderPayment(makePixPayment({ firstChargeDate: TODAY }));

      expect(container).toHaveTextContent(`${FIRST_CHARGE} 05/12/2026`);
      expect(container).toHaveTextContent(AFTER_PAY);
      expect(container).not.toHaveTextContent(PLAN_STARTS);
    });
  });

  describe('no first charge date (regression guards)', () => {
    it.each([
      ['card', makeCardPayment({ firstChargeDate: undefined })],
      ['card, null date', makeCardPayment({ firstChargeDate: null })],
      ['Pix', makePixPayment({ firstChargeDate: undefined })],
    ])('shows the amount and the activation sentence, and no date sentence (%s)', (_label, payment) => {
      const container = renderPayment(payment);

      expect(container).toHaveTextContent(/Valor: R\$\s59,90/);
      expect(container).toHaveTextContent(AFTER_PAY);
      expect(container).not.toHaveTextContent(FIRST_CHARGE);
      expect(container).not.toHaveTextContent(PLAN_STARTS);
      expect(container).not.toHaveTextContent('Invalid Date');
    });
  });

  describe('charge not created yet, with a future date (regression guards)', () => {
    it('keeps the first charge date and shows neither new sentence', () => {
      const container = renderPayment(makePayment());

      expect(screen.getByText(PENDING_TEXT)).toBeInTheDocument();
      expect(container).toHaveTextContent('Primeira cobrança em 30/03/2027');
      expect(container).not.toHaveTextContent(PLAN_STARTS);
      expect(container).not.toHaveTextContent(AFTER_PAY);
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });
  });
});
