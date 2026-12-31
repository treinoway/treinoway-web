import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen } from '../test/test-utils';
import { UiVersionProvider } from '../contexts/UiVersionContext';
import { t } from '../i18n';
import UiVersionButton from './UiVersionButton';

const USE_NEXT = 'Testar nova interface';
const USE_CLASSIC = 'Voltar à interface antiga';

// Renders the button inside its provider, next to optional content.
const renderButton = (content = null) => render(<UiVersionProvider>{content}<UiVersionButton /></UiVersionProvider>);

describe('UiVersionButton', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-ui');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-ui');
  });

  it('takes both labels from the i18n file', () => {
    expect(t('uiVersion.useNext')).toBe(USE_NEXT);
    expect(t('uiVersion.useClassic')).toBe(USE_CLASSIC);
  });

  it('is a native button with a decorative icon, offering the new look by default', () => {
    renderButton();

    const button = screen.getByRole('button', { name: USE_NEXT });
    expect(button).toHaveAttribute('type', 'button');
    expect(button.querySelector('svg')?.closest('[aria-hidden="true"]')).toBeInTheDocument();
  });

  it('switches to next on click and back on the second click', async () => {
    const user = userEvent.setup();
    renderButton();

    await user.click(screen.getByRole('button', { name: USE_NEXT }));
    expect(document.documentElement).toHaveAttribute('data-ui', 'next');
    expect(localStorage.getItem('treinoway:uiVersion')).toBe('next');
    expect(screen.queryByRole('button', { name: USE_NEXT })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: USE_CLASSIC }));
    expect(document.documentElement).not.toHaveAttribute('data-ui');
    expect(screen.getByRole('button', { name: USE_NEXT })).toBeInTheDocument();
  });

  it('offers the way back when next is stored', () => {
    localStorage.setItem('treinoway:uiVersion', 'next');
    renderButton();

    expect(screen.getByRole('button', { name: USE_CLASSIC })).toBeInTheDocument();
  });

  it('does not submit the form around it', () => {
    const handleSubmit = vi.fn((event) => event.preventDefault());
    render(<UiVersionProvider><form onSubmit={handleSubmit}><UiVersionButton /></form></UiVersionProvider>);

    fireEvent.click(screen.getByRole('button', { name: USE_NEXT }));

    expect(screen.getByRole('button', { name: USE_CLASSIC })).toBeInTheDocument();
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it('keeps what the user typed on the page', async () => {
    const user = userEvent.setup();
    renderButton(<input aria-label="Nome" />);
    await user.type(screen.getByLabelText('Nome'), 'Treino A');

    await user.click(screen.getByRole('button', { name: USE_NEXT }));

    expect(screen.getByRole('button', { name: USE_CLASSIC })).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Treino A');
  });
});
