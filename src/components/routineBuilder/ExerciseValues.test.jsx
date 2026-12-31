import { describe, expect, it } from 'vitest';
import { render, screen } from '../../test/test-utils';
import ExerciseValues, { ExerciseColumnsHeader } from './ExerciseValues';

const VALUES = { sets: '4', reps: '8 a 12', load: '0 kg', rest: '90 s' };
const NO_VALUES = { sets: null, reps: null, load: null, rest: null };

describe('ExerciseValues', () => {
  it('names each value by its column', () => {
    render(<ExerciseValues values={VALUES} />);
    expect(screen.getByRole('group', { name: 'Séries' })).toHaveTextContent('4');
    expect(screen.getByRole('group', { name: 'Reps' })).toHaveTextContent('8 a 12');
    expect(screen.getByRole('group', { name: 'Carga' })).toHaveTextContent('0 kg');
    expect(screen.getByRole('group', { name: 'Descanso' })).toHaveTextContent('90 s');
  });

  it('keeps a silent dash for a column that does not apply', () => {
    render(<ExerciseValues values={{ ...VALUES, load: null }} />);
    expect(screen.queryByRole('group', { name: 'Carga' })).not.toBeInTheDocument();
    expect(screen.getByText('–')).toHaveAttribute('aria-hidden', 'true');
  });

  it('describes the row without the missing columns', () => {
    render(<button type="button" aria-describedby="d1"><ExerciseValues values={{ ...VALUES, load: null }} descriptionId="d1" /></button>);
    expect(screen.getByRole('button')).toHaveAccessibleDescription('Séries: 4, Reps: 8 a 12, Descanso: 90 s');
  });

  it('has an empty description without any value', () => {
    render(<button type="button" aria-describedby="d1"><ExerciseValues values={NO_VALUES} descriptionId="d1" /></button>);
    expect(screen.getByRole('button')).toHaveAccessibleDescription('');
    expect(screen.getAllByText('–')).toHaveLength(4);
  });
});

describe('ExerciseColumnsHeader', () => {
  it('names the columns in reading order', () => {
    const { container } = render(<ExerciseColumnsHeader />);
    expect(Array.from(container.firstChild.children, (column) => column.textContent)).toEqual(['Exercício', 'Séries', 'Reps', 'Carga', 'Descanso']);
  });
});
