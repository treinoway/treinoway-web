import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { initSentry } from './lib/sentry';
import { applyUiVersion, readUiVersion } from './utils/uiVersion';
import App from './App.jsx';

// Errors-only Sentry. No-op when VITE_SENTRY_DSN is unset (local/dev).
initSentry();

// Before the first render, so the page never flashes the other look.
applyUiVersion(readUiVersion());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
