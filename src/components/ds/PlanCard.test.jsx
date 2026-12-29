import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import PlanCard from './PlanCard';
import Badge from './Badge';

const FEATURES = ['Até 100 alunos ativos', 'Financeiro e cobrança dos alunos'];
const PRICE = { amount: 59.9, listAmount: 99.9, period: 'por mês', note: 'Sem desconto de Fundador' };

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
    expect(tag.querySelector('.price-tag__note')).toHaveTextContent('Sem desconto de Fundador');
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

  it('renders the action note right before the action, its title as an h4 style and its detail as a caption', () => {
    const { container } = render(
      <PlanCard
        title="Pro"
        price={PRICE}
        features={FEATURES}
        action={<button type="button" className="btn btn--secondary">Mudar para Pro</button>}
        actionNote={{ title: 'Hoje você paga R$ 10,00', detail: 'Diferença dos dias.' }}
      />,
    );

    const note = container.querySelector('div.plan-card__action-note');
    expect(note).toBeInTheDocument();
    expect(note.nextElementSibling).toBe(screen.getByRole('button', { name: 'Mudar para Pro' }));
    const title = within(note).getByText('Hoje você paga R$ 10,00');
    const detail = within(note).getByText('Diferença dos dias.');
    expect([...note.children]).toEqual([title, detail]);
    expect(title.tagName).toBe('P');
    expect(title).toHaveClass('plan-card__action-note-title', 'type-h4');
    expect(detail.tagName).toBe('P');
    expect(detail).toHaveClass('plan-card__action-note-detail', 'type-caption');
  });

  it.each([
    ['title', { title: 'Hoje você não paga nada' }, 'Hoje você não paga nada'],
    ['detail', { detail: 'Calculando...' }, 'Calculando...'],
  ])('renders only the %s of the action note when it is the only text given', (part, actionNote, text) => {
    const { container } = render(<PlanCard title="Pro" price={PRICE} features={FEATURES} actionNote={actionNote} />);

    const note = container.querySelector('div.plan-card__action-note');
    expect(note).toBeInTheDocument();
    expect(note.children).toHaveLength(1);
    expect(note.firstElementChild).toHaveClass(`plan-card__action-note-${part}`);
    expect(note.firstElementChild).toHaveTextContent(text);
  });

  it('renders no action note when none is given (regression guard)', () => {
    const { container } = render(<PlanCard title="Pro" price={PRICE} features={FEATURES} />);

    expect(container.querySelector('.plan-card__action-note')).not.toBeInTheDocument();
  });
});
