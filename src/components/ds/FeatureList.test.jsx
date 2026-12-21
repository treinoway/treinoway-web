import { render, screen, within } from '../../test/test-utils';
import FeatureList from './FeatureList';

const ITEMS = ['Até 30 alunos ativos', 'iArnold: 3 ações por aluno', 'Financeiro e cobrança dos alunos'];

describe('FeatureList', () => {
  it('renders a list with the block class and one row per item, in order', () => {
    render(<FeatureList items={ITEMS} />);

    const list = screen.getByRole('list');
    expect(list).toHaveClass('feature-list');
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(ITEMS);
  });

  it('puts a decorative check icon in every row', () => {
    render(<FeatureList items={ITEMS} />);

    screen.getAllByRole('listitem').forEach((row) => {
      const icon = row.querySelector('svg');
      expect(icon).toBeInTheDocument();
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('renders nothing without items', () => {
    render(<FeatureList items={[]} />);

    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });
});
