import { render, screen } from '../../test/test-utils';
import PriceTag from './PriceTag';

describe('PriceTag', () => {
  it('shows the amount in BRL with its period inside the block', () => {
    const { container } = render(<PriceTag amount={99.9} period="por mês" />);

    const tag = container.querySelector('.price-tag');
    expect(tag).toBeInTheDocument();
    expect(tag).toHaveTextContent('R$ 99,90');
    expect(tag).toHaveTextContent('por mês');
  });

  it('formats a whole amount with two decimals', () => {
    const { container } = render(<PriceTag amount={599} period="por ano" />);

    expect(container.querySelector('.price-tag')).toHaveTextContent('R$ 599,00');
    expect(container.querySelector('.price-tag')).toHaveTextContent('por ano');
  });

  it('strikes the list price through when it is higher than the amount', () => {
    const { container } = render(<PriceTag amount={59.9} listAmount={99.9} period="por mês" />);

    const old = container.querySelector('.price-tag__old');
    expect(old).toBeInTheDocument();
    expect(old.tagName).toBe('DEL');
    expect(old).toHaveTextContent('R$ 99,90');
    expect(container.querySelector('.price-tag')).toHaveTextContent('R$ 59,90');
  });

  it('shows no struck price without a list price', () => {
    const { container } = render(<PriceTag amount={19.9} period="por mês" />);

    expect(container.querySelector('.price-tag__old')).not.toBeInTheDocument();
    expect(container.querySelector('del')).not.toBeInTheDocument();
  });

  it('shows no struck price when the list price equals the amount', () => {
    const { container } = render(<PriceTag amount={19.9} listAmount={19.9} period="por mês" />);

    expect(container.querySelector('.price-tag__old')).not.toBeInTheDocument();
    expect(screen.getAllByText('R$ 19,90')).toHaveLength(1);
  });

  it('shows the note under the price when given', () => {
    const { container } = render(
      <PriceTag amount={49.92} period="por mês" note="R$ 599,00 por ano, 2 meses grátis" />,
    );

    const note = container.querySelector('.price-tag__note');
    expect(note).toHaveTextContent('R$ 599,00 por ano, 2 meses grátis');
  });

  it('renders no note element without a note', () => {
    const { container } = render(<PriceTag amount={49.9} period="por mês" />);

    expect(container.querySelector('.price-tag__note')).not.toBeInTheDocument();
  });
});
