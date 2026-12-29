import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import PlanCard from './PlanCard';
import Badge from './Badge';

const FEATURES = ['Até 100 alunos ativos', 'Financeiro e cobrança dos alunos'];
const PRICE = { amount: 59.9, listAmount: 99.9, period: 'por mês', note: 'Cobrado todo mês' };

describe('PlanCard', () => {
  it('is an article named by the plan title, with the block class and an h3 title', () => {
    render(<PlanCard title="Pro" price={PRICE} features={FEATURES} />);

    const card = screen.getByRole('article', { name: 'Pro' });
    expect(card).toHaveClass('plan-card');
    expect(card).not.toHaveClass('plan-card--current');
    expect(within(card).getByRole('heading', { level: 3, name: 'Pro' })).toBeInTheDocument();
  });

  it('shows the price through a PriceTag, with the struck list price and the note', () => {
    render(<PlanCard title="Pro" price={PRICE} features={FEATURES} />);

    const tag = screen.getByRole('article', { name: 'Pro' }).querySelector('.price-tag');
    expect(tag).toBeInTheDocument();
    expect(tag).toHaveTextContent('R$ 59,90');
    expect(tag).toHaveTextContent('por mês');
    expect(tag.querySelector('.price-tag__old')).toHaveTextContent('R$ 99,90');
    expect(tag.querySelector('.price-tag__note')).toHaveTextContent('Cobrado todo mês');
  });

  it('lists the features through a FeatureList', () => {
    render(<PlanCard title="Pro" price={PRICE} features={FEATURES} />);

    const list = within(screen.getByRole('article', { name: 'Pro' })).getByRole('list');
    expect(list).toHaveClass('feature-list');
    expect(within(list).getAllByRole('listitem').map((row) => row.textContent)).toEqual(FEATURES);
  });

  it('renders the badge next to the title and the action it receives', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <PlanCard
        title="Pro"
        price={{ amount: 49.9, period: 'por mês' }}
        features={FEATURES}
        badge={<Badge tone="brand" variant="tag">Recomendado</Badge>}
        action={<button type="button" className="btn btn--primary" onClick={onSelect}>Assinar Pro</button>}
      />,
    );

    const card = screen.getByRole('article', { name: 'Pro' });
    expect(within(card).getByText('Recomendado')).toHaveClass('badge', 'badge--brand');
    await user.click(within(card).getByRole('button', { name: 'Assinar Pro' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('marks the current plan with the modifier', () => {
    render(<PlanCard title="Pro" price={PRICE} features={FEATURES} current />);

    expect(screen.getByRole('article', { name: 'Pro' })).toHaveClass('plan-card', 'plan-card--current');
  });

  it('renders no button and no badge when none is given', () => {
    render(<PlanCard title="Starter" price={{ amount: 19.9, period: 'por mês' }} features={FEATURES} />);

    const card = screen.getByRole('article', { name: 'Starter' });
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(card.querySelector('.badge')).not.toBeInTheDocument();
    expect(card.querySelector('.price-tag__old')).not.toBeInTheDocument();
  });

  it('renders the action note as a caption paragraph right before the action, and nothing without it', () => {
    const action = <button type="button" className="btn btn--secondary">Mudar para Pro</button>;
    const { container, rerender } = render(
      <PlanCard title="Pro" price={PRICE} features={FEATURES} action={action} actionNote="Você não paga nada agora." />,
    );

    const note = screen.getByText('Você não paga nada agora.');
    expect(note.tagName).toBe('P');
    expect(note).toHaveClass('plan-card__action-note', 'type-caption');
    expect(note.nextElementSibling).toBe(screen.getByRole('button', { name: 'Mudar para Pro' }));

    rerender(<PlanCard title="Pro" price={PRICE} features={FEATURES} action={action} />);

    expect(container.querySelector('.plan-card__action-note')).not.toBeInTheDocument();
  });
});
