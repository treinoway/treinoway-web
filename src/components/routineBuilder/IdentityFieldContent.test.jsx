import { describe, expect, it } from 'vitest';
import { render, screen } from '../../test/test-utils';
import IdentityFieldContent from './IdentityFieldContent';

const EMPTY_CLASS = 'identity-field__value--empty';

describe('IdentityFieldContent', () => {
  it('shows the value and no required mark once filled', () => {
    render(<IdentityFieldContent label="Objetivo" value="Força" emptyText="Adicionar" required />);
    expect(screen.getByText('Objetivo')).toBeInTheDocument();
    expect(screen.getByText('Força')).not.toHaveClass(EMPTY_CLASS);
    expect(screen.queryByText('Adicionar')).not.toBeInTheDocument();
  });

  it.each([[null], ['']])('invites to fill a required field with value %j', (value) => {
    render(<IdentityFieldContent label="Objetivo" value={value} emptyText="Adicionar" required />);
    expect(screen.getByText('Objetivo *')).toBeInTheDocument();
    expect(screen.getByText('Adicionar')).toHaveClass(EMPTY_CLASS);
  });

  it('has no required mark on an optional empty field', () => {
    render(<IdentityFieldContent label="Objetivo" emptyText="Adicionar" />);
    expect(screen.getByText('Objetivo')).toBeInTheDocument();
  });

  it('draws a chevron and the regular style for a field with options', () => {
    const { container } = render(<IdentityFieldContent label="Nível" emptyText="Escolher" hasOptions />);
    expect(screen.getByText('Escolher')).not.toHaveClass(EMPTY_CLASS);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
