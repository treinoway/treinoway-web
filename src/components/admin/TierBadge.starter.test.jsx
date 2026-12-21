import { render, screen } from '../../test/test-utils';
import TierBadge from './TierBadge';

describe('TierBadge with STARTER', () => {
  it('renders STARTER as "Starter" with the brand tone of the paid tiers', () => {
    render(<TierBadge tier="STARTER" />);

    const badge = screen.getByText('Starter');
    expect(badge).toHaveClass('badge', 'badge--tag', 'badge--brand');
    expect(screen.queryByText('STARTER')).not.toBeInTheDocument();
  });
});
