import { screen, renderWithRouter } from '../test/test-utils';
import Terms from './Terms';

const SECTION_HEADING = /assinatura, cancelamento e reembolso/i;

// Renders the terms and returns the text of the section about subscription, cancellation and refund.
const renderRefundSection = () => {
  renderWithRouter(<Terms />);
  const heading = screen.getByRole('heading', { name: SECTION_HEADING });
  return heading.closest('section').textContent.replace(/\s+/g, ' ');
};

describe('Terms: subscription, cancellation and refund', () => {
  it('has one section titled "Assinatura, cancelamento e reembolso"', () => {
    renderWithRouter(<Terms />);

    expect(screen.getAllByRole('heading', { name: SECTION_HEADING })).toHaveLength(1);
  });

  it('limits the 7-day guarantee to the first payment', () => {
    const text = renderRefundSection();

    expect(text).toMatch(/7\s*(\(sete\)\s*)?dias/i);
    expect(text).toMatch(/primeiro pagamento/i);
  });

  it('requires at most 20 iArnold actions since the payment', () => {
    const text = renderRefundSection();

    expect(text).toMatch(/20\s*(\(vinte\)\s*)?ações/i);
    expect(text).toMatch(/iArnold/);
  });

  it('requires at most 50 iArnold messages since the payment', () => {
    const text = renderRefundSection();

    expect(text).toMatch(/50 \(cinquenta\) mensagens/);
    expect(text).toMatch(/iArnold/);
  });

  it('says the refund happens when the trainer cancels on the Assinatura screen and returns through the same payment method', () => {
    const text = renderRefundSection();

    expect(text).toMatch(/(tela|página)[^.]{0,40}Assinatura/);
    expect(text).toMatch(/mesmo meio de pagamento/i);
  });

  it('says that outside the guarantee cancelling stops the renewal and the paid period is kept', () => {
    const text = renderRefundSection();

    expect(text).toMatch(/renova/i);
    expect(text).toMatch(/período (já )?pago/i);
  });

  it('keeps the terms free of beta and invite wording (regression guard)', () => {
    const { container } = renderWithRouter(<Terms />);

    expect(container.textContent).not.toMatch(/beta/i);
    expect(container.textContent).not.toMatch(/convite/i);
  });
});
