import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/app.css';
import '@/lib/i18n';
import { App } from '@/app/App';

document.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
