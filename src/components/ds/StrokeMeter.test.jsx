import { render, screen } from '../../test/test-utils';
import StrokeMeter from './StrokeMeter';

// Counts the strokes drawn and the filled ones inside the rendered container.
const strokesOf = (container) => ({
  total: container.querySelectorAll('.stroke-meter__stroke').length,
  on: container.querySelectorAll('.stroke-meter__stroke--on').length,
});

describe('StrokeMeter', () => {
  it('is an image named by its label', () => {
    render(<StrokeMeter value={9} total={13} label="9 de 13 treinos" />);

    const meter = screen.getByRole('img', { name: '9 de 13 treinos' });
    expect(meter).toHaveClass('stroke-meter');
    expect(meter).not.toHaveAttribute('aria-hidden');
  });

  it('is hidden from assistive technology without a label', () => {
    const { container } = render(<StrokeMeter value={9} total={13} />);

    expect(container.querySelector('.stroke-meter')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it.each([
    ['one stroke per planned item', { value: 9, total: 13 }, { total: 13, on: 9 }],
    ['no filled stroke at zero', { value: 0, total: 4 }, { total: 4, on: 0 }],
    ['every stroke when complete', { value: 4, total: 4 }, { total: 4, on: 4 }],
    ['no more than the planned strokes above the total', { value: 9, total: 4 }, { total: 4, on: 4 }],
    ['no filled stroke for a negative value', { value: -3, total: 4 }, { total: 4, on: 0 }],
    ['a total equal to the default max unscaled', { value: 7, total: 20 }, { total: 20, on: 7 }],
    ['a percentage scaled to the default 20 strokes', { value: 50, total: 100 }, { total: 20, on: 10 }],
    ['a total above a custom max scaled to it', { value: 20, total: 40, max: 10 }, { total: 10, on: 5 }],
    ['at least one stroke for a tiny value', { value: 0.5, total: 100 }, { total: 20, on: 1 }],
    ['all but one stroke for an almost complete value', { value: 99.9, total: 100 }, { total: 20, on: 19 }],
    ['every stroke at 100 percent', { value: 100, total: 100 }, { total: 20, on: 20 }],
  ])('draws %s', (_, props, expected) => {
    const { container } = render(<StrokeMeter {...props} />);

    expect(strokesOf(container)).toEqual(expected);
  });

  it.each([
    ['value is missing', { total: 10 }],
    ['value is null', { value: null, total: 10 }],
    ['value is NaN', { value: NaN, total: 10 }],
    ['total is missing', { value: 3 }],
    ['total is NaN', { value: 3, total: NaN }],
    ['total is zero', { value: 0, total: 0 }],
    ['total is negative', { value: 3, total: -2 }],
  ])('renders nothing when %s', (_, props) => {
    const { container } = render(<StrokeMeter {...props} label="Adesão" />);

    expect(container).toBeEmptyDOMElement();
  });
});
