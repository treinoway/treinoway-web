import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import ActingBanner from './ActingBanner';

describe('ActingBanner', () => {
  it('tells whose account the user is in, inside a DS Banner', () => {
    render(<ActingBanner ownerName="Ana Costa" onExit={vi.fn()} />);

    const banner = screen.getByText('Você está na conta de Ana Costa').closest('.ds-banner');
    expect(banner).not.toBeNull();
    expect(banner).toHaveAttribute('role', 'note');
  });

  it('exits with "Voltar ao meu perfil"', async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();
    render(<ActingBanner ownerName="Ana Costa" onExit={onExit} />);

    await user.click(screen.getByRole('button', { name: 'Voltar ao meu perfil' }));

    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
