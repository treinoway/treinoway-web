import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import StudentsStatusFilter from './StudentsStatusFilter';

const ITEMS = [
  { id: 'all', label: 'Todos', count: 0, support: 'na carteira' },
  { id: 'expired', label: 'Vencidos', count: 3, support: 'pedem renovação', alert: true },
];

describe('StudentsStatusFilter', () => {
  it('shows each number, zero included, and presses only the current one', () => {
    render(<StudentsStatusFilter items={ITEMS} value="expired" onChange={vi.fn()} />);
    const group = screen.getByRole('group', { name: 'Filtrar alunos' });
    const [all, expired] = within(group).getAllByRole('button');
    expect(within(all).getByText('0')).not.toHaveClass('students-filter-next__count--alert');
    expect(within(expired).getByText('3')).toHaveClass('students-filter-next__count--alert');
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(expired).toHaveAttribute('aria-pressed', 'true');
  });

  it('reports the chosen status', async () => {
    const onChange = vi.fn();
    render(<StudentsStatusFilter items={ITEMS} value="all" onChange={onChange} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Vencidos/ }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('expired');
  });
});
