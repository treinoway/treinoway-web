import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from './test/test-utils';
import App from './App';
import { useUiVersion } from './contexts/UiVersionContext';

// Stands where AuthProvider is, so it only sees the version when UiVersionProvider wraps it.
const AuthProbe = () => {
  const { uiVersion, toggleUiVersion } = useUiVersion();
  return <button type="button" onClick={toggleUiVersion}>{`auth sees ${uiVersion}`}</button>;
};

vi.mock('./contexts/AuthContext', () => ({
  AuthProvider: () => <AuthProbe />,
  useAuth: vi.fn(),
}));

describe('App: UiVersionProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/login');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-ui');
  });

  it('wraps AuthProvider, so the choice survives login and logout', async () => {
    const user = userEvent.setup();
    localStorage.setItem('treinoway:uiVersion', 'next');
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'auth sees next' }));

    expect(screen.getByRole('button', { name: 'auth sees classic' })).toBeInTheDocument();
  });
});
