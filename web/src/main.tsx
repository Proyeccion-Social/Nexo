import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { handleUnauthorized } from './api/client.ts';
import { loadOffer } from './state/offer.ts';
import { endSession, loadUser } from './state/session.ts';
import { startTheme } from './state/theme.ts';
import './ui/tokens.css';
import './ui/base.css';
import { toast } from './ui/Toast.tsx';
import { App } from './views/App.tsx';

// Lo que todas las vistas necesitan, antes de la primera pintura. La oferta y la sesión se piden a la vez.
startTheme();
handleUnauthorized(() => {
  endSession();
  toast('Tu sesión venció. Ingresa de nuevo.', { problem: true });
});
void loadOffer();
void loadUser();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
