import { render, screen, within } from '../../test/test-utils';
import ColumnChart from './ColumnChart';

const series = [
  { id: 'trainers', label: 'Treinadores' },
  { id: 'students', label: 'Alunos' },
];

// Builds `count` weekly columns labelled "Sem 01", "Sem 02", … with distinct values.
const buildColumns = (count) =>
  Array.from({ length: count }, (_, index) => ({
    label: `Sem ${String(index + 1).padStart(2, '0')}`,
    values: [index + 1, index + 2],
  }));

// Indexes of the columns whose x label text is rendered inside the chart image.
const visibleLabelIndexes = (chart, columns) =>
  columns.map((column, index) => (within(chart).queryByText(column.label) ? index : -1)).filter((index) => index >= 0);

describe('ColumnChart x-label thinning', () => {
  it('shows every label when the chart has 7 columns', () => {
    const columns = buildColumns(7);
    render(<ColumnChart ariaLabel="Cadastros por semana" series={series} columns={columns} />);

    const chart = screen.getByRole('img', { name: 'Cadastros por semana' });
    expect(visibleLabelIndexes(chart, columns)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('shows every label when the chart has 8 columns (30-day overview)', () => {
    const columns = buildColumns(8);
    render(<ColumnChart ariaLabel="Cadastros por semana" series={series} columns={columns} />);

    const chart = screen.getByRole('img', { name: 'Cadastros por semana' });
    expect(visibleLabelIndexes(chart, columns)).toHaveLength(8);
  });

  it('thins the labels of a 13-column (90-day) chart so at most 7 render and no two neighbours both render', () => {
    const columns = buildColumns(13);
    render(<ColumnChart ariaLabel="Cadastros por semana" series={series} columns={columns} />);

    const chart = screen.getByRole('img', { name: 'Cadastros por semana' });
    const visible = visibleLabelIndexes(chart, columns);
    expect(visible.length).toBeLessThanOrEqual(7);
    expect(visible.length).toBeGreaterThanOrEqual(4);
    expect(visible[0]).toBe(0);
    visible.slice(1).forEach((index, position) => expect(index - visible[position]).toBeGreaterThan(1));
  });

  it('keeps one bar group per column and every column in the screen-reader list when labels are thinned', () => {
    const columns = buildColumns(13);
    const { container } = render(<ColumnChart ariaLabel="Cadastros por semana" series={series} columns={columns} />);

    expect(container.querySelectorAll('.column-chart__group')).toHaveLength(13);
    columns.forEach((column) => expect(screen.getByText(new RegExp(`^${column.label}: Treinadores`))).toBeInTheDocument());
  });
});
