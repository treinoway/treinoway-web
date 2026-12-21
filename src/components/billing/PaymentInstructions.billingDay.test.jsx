import { render } from '../../test/test-utils';
import PaymentInstructions from './PaymentInstructions';
import { useToast } from '../../contexts/ToastContext';

vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));

const MACHINE_ZONES = ['UTC', 'America/Sao_Paulo', 'America/Manaus', 'Asia/Tokyo'];
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';
const QR_CODE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const CARD_PAGE = 'https://asaas.example/i/checkout-1';
const DEC_5_2330_IN_SAO_PAULO = new Date('2026-12-06T02:30:00.000Z');
const DEC_6_0030_IN_SAO_PAULO = new Date('2026-12-06T03:30:00.000Z');
const DEC_31_2330_IN_SAO_PAULO = new Date('2027-01-01T02:30:00.000Z');
const JAN_1_0030_IN_SAO_PAULO = new Date('2027-01-01T03:30:00.000Z');
const AFTER_PAY = 'O plano é ativado quando o pagamento for confirmado.';
const PAID_EARLY = 'Se pagar antes, o plano começa a valer na mesma data.';
const CHARGED_NOW_LEAD = 'No cartão, a cobrança é feita na hora do pagamento.';
const PLAN_STARTS = 'começa a valer';
const PENDING_TEXT = 'A cobrança ainda não foi gerada. Ela aparece nesta página quando estiver disponível.';

// Sentence a card payer reads when the paid period starts on a later day (dd/mm/aaaa).
const chargedNow = (date) => `No cartão, a cobrança é feita na hora do pagamento. Seu plano começa a valer em ${date}.`;

// Sentence that announces the day of the first charge (dd/mm/aaaa).
const firstCharge = (date) => `Primeira cobrança em ${date}.`;

// Charge data as a checkout returns it; no way to pay unless given.
const makePayment = (overrides = {}) => ({
  checkoutUrl: null,
  qrCode: null,
  pixCopyPaste: null,
  amount: 59.9,
  firstChargeDate: '2026-12-06',
  ...overrides,
});

// Charge paid on the hosted card page.
const makeCardPayment = (overrides = {}) => makePayment({ checkoutUrl: CARD_PAGE, ...overrides });

// Charge paid with Pix.
const makePixPayment = (overrides = {}) => makePayment({ qrCode: QR_CODE, pixCopyPaste: PIX_CODE, ...overrides });

// Renders the instructions of a charge at the given instant and returns the container to read its text.
const renderPaymentAt = (now, payment) => {
  vi.setSystemTime(now);
  return render(<PaymentInstructions payment={payment} />).container;
};

// Asserts the copy of a charge made on its first charge date: the date and the activation on payment.
const expectNormalCopy = (container, date) => {
  expect(container).toHaveTextContent(`${firstCharge(date)} ${AFTER_PAY}`);
  expect(container).not.toHaveTextContent(PLAN_STARTS);
  expect(container).not.toHaveTextContent(CHARGED_NOW_LEAD);
};

// Asserts the copy of a card paying now for a plan that starts on a later day.
const expectDeferredCardCopy = (container, date) => {
  expect(container).toHaveTextContent(chargedNow(date));
  expect(container).not.toHaveTextContent('Primeira cobrança em');
  expect(container).not.toHaveTextContent(AFTER_PAY);
};

// Asserts the copy of a Pix charge whose first charge date is a later day.
const expectDeferredPixCopy = (container, date) => {
  expect(container).toHaveTextContent(`${firstCharge(date)} ${PAID_EARLY}`);
  expect(container).not.toHaveTextContent(AFTER_PAY);
  expect(container).not.toHaveTextContent(CHARGED_NOW_LEAD);
};

describe.each(MACHINE_ZONES)('PaymentInstructions: first charge compared with today in São Paulo (machine on %s)', (zone) => {
  beforeEach(() => {
    vi.clearAllMocks();
    // why: the service dates the first charge by the day in São Paulo, so the machine zone must not change the copy; the pool applies TZ to Date at once.
    vi.stubEnv('TZ', zone);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  describe('00:30 of 06/12 in São Paulo (23:30 of 05/12 in Manaus), first charge on 06/12', () => {
    it('shows the card the first charge date and the activation on payment', () => {
      const container = renderPaymentAt(DEC_6_0030_IN_SAO_PAULO, makeCardPayment());

      expectNormalCopy(container, '06/12/2026');
    });

    it('shows Pix the first charge date and the activation on payment', () => {
      const container = renderPaymentAt(DEC_6_0030_IN_SAO_PAULO, makePixPayment());

      expectNormalCopy(container, '06/12/2026');
      expect(container).not.toHaveTextContent(PAID_EARLY);
    });

    it('still defers a first charge on 07/12', () => {
      const card = renderPaymentAt(DEC_6_0030_IN_SAO_PAULO, makeCardPayment({ firstChargeDate: '2026-12-07' }));
      const pix = renderPaymentAt(DEC_6_0030_IN_SAO_PAULO, makePixPayment({ firstChargeDate: '2026-12-07' }));

      expectDeferredCardCopy(card, '07/12/2026');
      expectDeferredPixCopy(pix, '07/12/2026');
    });
  });

  describe('23:30 of 05/12 in São Paulo (already 06/12 in UTC and Tokyo)', () => {
    it('tells the card it is charged now for a plan that starts on 06/12', () => {
      const container = renderPaymentAt(DEC_5_2330_IN_SAO_PAULO, makeCardPayment());

      expectDeferredCardCopy(container, '06/12/2026');
    });

    it('tells Pix that paying before 06/12 does not move the start', () => {
      const container = renderPaymentAt(DEC_5_2330_IN_SAO_PAULO, makePixPayment());

      expectDeferredPixCopy(container, '06/12/2026');
    });

    it('shows the card the normal copy for a first charge on 05/12', () => {
      const container = renderPaymentAt(DEC_5_2330_IN_SAO_PAULO, makeCardPayment({ firstChargeDate: '2026-12-05' }));

      expectNormalCopy(container, '05/12/2026');
    });

    it('shows Pix the normal copy for a first charge on 05/12', () => {
      const container = renderPaymentAt(DEC_5_2330_IN_SAO_PAULO, makePixPayment({ firstChargeDate: '2026-12-05' }));

      expectNormalCopy(container, '05/12/2026');
      expect(container).not.toHaveTextContent(PAID_EARLY);
    });

    it('keeps only the first charge date while the charge is not created yet', () => {
      const container = renderPaymentAt(DEC_5_2330_IN_SAO_PAULO, makePayment());

      expect(container).toHaveTextContent(PENDING_TEXT);
      expect(container).toHaveTextContent(firstCharge('06/12/2026'));
      expect(container).not.toHaveTextContent(PLAN_STARTS);
      expect(container).not.toHaveTextContent(AFTER_PAY);
    });
  });

  describe('turn of the year in São Paulo', () => {
    it('defers a first charge on 01/01 at 23:30 of 31/12 in São Paulo (already 01/01 in UTC)', () => {
      const card = renderPaymentAt(DEC_31_2330_IN_SAO_PAULO, makeCardPayment({ firstChargeDate: '2027-01-01' }));
      const pix = renderPaymentAt(DEC_31_2330_IN_SAO_PAULO, makePixPayment({ firstChargeDate: '2027-01-01' }));

      expectDeferredCardCopy(card, '01/01/2027');
      expectDeferredPixCopy(pix, '01/01/2027');
    });

    it('shows the normal copy for a first charge on 01/01 at 00:30 of 01/01 in São Paulo (still 31/12 in Manaus)', () => {
      const card = renderPaymentAt(JAN_1_0030_IN_SAO_PAULO, makeCardPayment({ firstChargeDate: '2027-01-01' }));
      const pix = renderPaymentAt(JAN_1_0030_IN_SAO_PAULO, makePixPayment({ firstChargeDate: '2027-01-01' }));

      expectNormalCopy(card, '01/01/2027');
      expectNormalCopy(pix, '01/01/2027');
    });
  });
});
