import { screen, renderWithRouter } from '../test/test-utils';
import Terms from './Terms';

const SECTION_9 = /^9\. planos, pagamento e cobrança$/i;
const SECTION_10 = /^10\. cancelamento e reembolso$/i;
const SECTION_19 = /assinatura, cancelamento e reembolso/i;

const OTHER_PAYMENT = '(outro pagamento|outros pagamentos)';
const PLAN_CHANGE = '(upgrade|mudança de plano|troca de plano)';
const OTHER_PAYMENT_NEAR_PLAN_CHANGE = new RegExp(
  `${OTHER_PAYMENT}[\\s\\S]{0,250}${PLAN_CHANGE}|${PLAN_CHANGE}[\\s\\S]{0,250}${OTHER_PAYMENT}`,
  'i',
);

// Renders the terms and returns the whitespace-normalised text of the section under the heading.
const renderSection = (headingName) => {
  renderWithRouter(<Terms />);
  const heading = screen.getByRole('heading', { name: headingName });
  return heading.closest('section').textContent.replace(/\s+/g, ' ');
};

describe('Terms: cancellation rules live in Section 19', () => {
  describe('10. Cancelamento e reembolso', () => {
    it('keeps its heading (regression guard)', () => {
      renderWithRouter(<Terms />);

      expect(screen.getByRole('heading', { name: SECTION_10 })).toBeInTheDocument();
    });

    it('no longer promises the art. 49 withdrawal right with a full refund', () => {
      const text = renderSection(SECTION_10);

      expect(text).not.toMatch(/art\.\s*49/i);
      expect(text).not.toMatch(/arrependimento/i);
      expect(text).not.toMatch(/sem necessidade de justificativa/i);
      expect(text).not.toMatch(/reembolso integral/i);
    });

    it('points to Section 19 for the cancellation, guarantee and refund rules', () => {
      const text = renderSection(SECTION_10);

      expect(text).toMatch(/Seção 19/);
    });

    it('keeps saying the student payments to the trainer are not governed by these Terms (regression guard)', () => {
      const text = renderSection(SECTION_10);

      expect(text).toMatch(/aluno/);
      expect(text).toMatch(/Seção 4/);
    });
  });

  describe('9. Planos, pagamento e cobrança', () => {
    it('no longer offers boleto', () => {
      const text = renderSection(SECTION_9);

      expect(text).not.toMatch(/boleto/i);
    });

    it('names Stripe as the payment processor and the credit card as the only method', () => {
      const text = renderSection(SECTION_9);

      expect(text).toMatch(/Stripe/);
      expect(text).toMatch(/cartão de crédito/i);
      expect(text).not.toMatch(/\bPIX\b/i);
      expect(text).not.toMatch(/Asaas/i);
    });

    it('sends the cancellation cross-reference to Section 19, not Section 10', () => {
      const text = renderSection(SECTION_9);

      expect(text).toMatch(/Seção 19/);
      expect(text).not.toMatch(/Seção 10\b/);
    });
  });

  describe('19. Assinatura, cancelamento e reembolso', () => {
    it('says the guarantee does not apply when the account already has another payment, such as a plan change', () => {
      const text = renderSection(SECTION_19);

      expect(text).toMatch(OTHER_PAYMENT_NEAR_PLAN_CHANGE);
    });

    it('says the cancellation that triggers the refund is done on the Assinatura screen of the web version, at app.teufit.com.br', () => {
      const text = renderSection(SECTION_19);

      expect(text).toMatch(/app\.teufit\.com\.br/);
      expect(text).toMatch(/web/i);
      expect(text).toMatch(/(tela|página)[^.]{0,40}Assinatura/);
    });
  });

  describe('whole page (regression guards)', () => {
    it('has exactly one heading "Assinatura, cancelamento e reembolso"', () => {
      renderWithRouter(<Terms />);

      expect(screen.getAllByRole('heading', { name: SECTION_19 })).toHaveLength(1);
    });

    it('never names Asaas or PIX anywhere, and names Stripe', () => {
      const { container } = renderWithRouter(<Terms />);

      expect(container.textContent).not.toMatch(/Asaas/i);
      expect(container.textContent).not.toMatch(/\bPIX\b/i);
      expect(container.textContent).toMatch(/Stripe/);
    });

    it('has no beta or invite wording', () => {
      const { container } = renderWithRouter(<Terms />);

      expect(container.textContent).not.toMatch(/beta/i);
      expect(container.textContent).not.toMatch(/convite/i);
    });
  });
});
