import { describe, expect, it } from 'vitest';
import { render, screen } from '../../test/test-utils';
import FinanceShareBar from './FinanceShareBar';

// Renders the bar for the three API amounts.
const renderBar = (receivedAmount, pendingAmount, overdueAmount) => render(
  <FinanceShareBar kpis={{ receivedAmount, pendingAmount, overdueAmount }} />,
);

// Weight of each part of the bar, in order.
const partWeights = () => Array.from(screen.getByRole('img').children, (part) => part.style.flexGrow);

// Accessible name of the bar, with the no-break spaces of the currency text made regular.
const barName = () => screen.getByRole('img').getAttribute('aria-label').replace(/\u00a0/g, ' ');

describe('FinanceShareBar', () => {
  it('names the three amounts and weighs each part in cents', () => {
    renderBar('1500.50', '300.00', '99.90');
    expect(barName()).toBe('Recebido R$ 1.500,50, a receber R$ 300,00, em atraso hoje R$ 99,90');
    expect(partWeights()).toEqual(['150050', '30000', '9990']);
  });

  it('draws no part for a zero amount but still names it', () => {
    renderBar('0.00', '0.01', '0.00');
    expect(barName()).toBe('Recebido R$ 0,00, a receber R$ 0,01, em atraso hoje R$ 0,00');
    expect(partWeights()).toEqual(['1']);
  });

  it('renders nothing when every amount is zero', () => {
    const { container } = renderBar('0.00', '0.00', '0');
    expect(container).toBeEmptyDOMElement();
  });
});
