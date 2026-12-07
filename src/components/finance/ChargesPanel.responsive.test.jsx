import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import ChargesPanel from './ChargesPanel';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, makePayment, overduePayment, paidPayment, pinFinanceClock } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

// Renders the panel with one charge per status and returns the filter callback.
const renderPanel = () => {
  const onFilterChange = vi.fn();
  renderWithRouter(
    <ChargesPanel
      payments={[overduePayment(), makePayment({ id: 'pay-pending', dueDate: '2026-10-10' }), paidPayment()]}
      filter="all"
      onFilterChange={onFilterChange}
      searchValue=""
      onSearchChange={vi.fn()}
      searchQuery=""
      rowHandlers={{ onMarkPaid: vi.fn(), onMarkPaidOnDate: vi.fn(), onEdit: vi.fn(), onRevert: vi.fn(), onVoid: vi.fn() }}
    />
  );
  return { onFilterChange };
};

describe('ChargesPanel filter at 375px', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });
  afterEach(() => vi.useRealTimers());

  it('renders the Cobranças Segmented with wrap so "Pagas" is never clipped', () => {
    renderPanel();

    const segmented = screen.getByRole('tablist', { name: 'Filtrar cobranças' });
    expect(segmented).toHaveClass('segmented');
    expect(segmented).toHaveClass('segmented--wrap');
    expect(within(segmented).getByRole('tab', { name: /Pagas/ })).toBeInTheDocument();
  });

  it('reports the wrapped "Pagas" option when it is chosen', async () => {
    const user = userEvent.setup();
    const { onFilterChange } = renderPanel();

    await user.click(within(screen.getByRole('tablist', { name: 'Filtrar cobranças' })).getByRole('tab', { name: /Pagas/ }));

    expect(onFilterChange).toHaveBeenCalledWith('paid');
  });
});
