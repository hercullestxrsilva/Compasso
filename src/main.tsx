import React from 'react';
import ReactDOM from 'react-dom/client';
// Global styles first, so the per-screen stylesheets imported by components can override them.
import './styles.css';
import App from './App';
import { applyTheme } from './theme';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/dm-sans/latin-700.css';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
// index.html already applied the saved theme before the first paint; this keeps both in agreement.
applyTheme();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.error);
  });

// Keep only the Windows launcher's local server alive while its window is open.
if (
  import.meta.env.PROD &&
  location.origin === 'http://127.0.0.1:4188' &&
  new URLSearchParams(location.search).has('desktop')
) {
  const ping = () => void fetch('/api/status', { cache: 'no-store' }).catch(() => {});
  ping();
  window.setInterval(ping, 30000);
}
