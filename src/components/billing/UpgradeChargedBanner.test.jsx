import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import UpgradeChargedBanner from './UpgradeChargedBanner';

const scrollIntoViewBefore = Element.prototype.scrollIntoView;

let onDismiss;

describe('UpgradeChargedBanner', () => {
  beforeEach(() => {
    onDismiss = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    Element.prototype.scrollIntoView = scrollIntoViewBefore;
  });

  it('says in a success Banner which plan is on and how much was charged', () => {
    render(<UpgradeChargedBanner tier="PRO" amount={59.82} onDismiss={onDismiss} />);

    const banner = screen.getByRole('status');
    expect(banner).toHaveClass('ds-banner', 'ds-banner--success', 'ds-banner--dismissible');
    expect(within(banner).getByText('Plano alterado para Pro.', { selector: 'strong' })).toBeInTheDocument();
    expect(banner).toHaveTextContent(
      'Plano alterado para Pro. Cobramos R$ 59,82 no seu cartão, a diferença dos dias que faltam neste período.',
    );
  });

  it('names the plan and formats the amount it receives', () => {
    render(<UpgradeChargedBanner tier="DIAMOND" amount={1129.5} onDismiss={onDismiss} />);

    expect(screen.getByRole('status')).toHaveTextContent('Plano alterado para Diamond. Cobramos R$ 1.129,50 no seu cartão');
  });

  it('takes the focus and scrolls itself into view on mount, once, even when the parent renders again', () => {
    const { rerender } = render(<UpgradeChargedBanner tier="PRO" amount={59.82} onDismiss={onDismiss} />);

    const focused = document.activeElement;
    expect(focused).toHaveAttribute('tabindex', '-1');
    expect(focused).toContainElement(screen.getByRole('status'));
    const { scrollIntoView } = Element.prototype;
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.instances[0]).toBe(focused);

    const dismiss = screen.getByRole('button', { name: 'Fechar aviso' });
    dismiss.focus();
    rerender(<UpgradeChargedBanner tier="PRO" amount={59.82} onDismiss={() => {}} />);

    expect(dismiss).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('calls onDismiss from "Fechar aviso"', async () => {
    const user = userEvent.setup();
    render(<UpgradeChargedBanner tier="PRO" amount={59.82} onDismiss={onDismiss} />);

    await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('never dismisses itself with time', () => {
    vi.useFakeTimers();
    render(<UpgradeChargedBanner tier="PRO" amount={59.82} onDismiss={onDismiss} />);

    vi.advanceTimersByTime(10 * 60 * 1000);

    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});
