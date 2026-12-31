import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { handleUnauthorized } from './api/client.ts';
import { expireSession, followSessions } from './state/expired.ts';
import { startGuestImport } from './state/guest-import.ts';
import { loadOffer } from './state/offer.ts';
import { loadUser } from './state/session.ts';
import { catchUp } from './state/visit.ts';
import { startTheme } from './state/theme.ts';
import { startScrollbars } from './ui/scrollbars.ts';
import './ui/tokens.css';
import './ui/base.css';
import { App } from './views/App.tsx';

// Lo que todas las vistas necesitan, antes de la primera pintura. La oferta y la sesión se piden a la vez.
startTheme();
startScrollbars();
handleUnauthorized(expireSession, catchUp);
followSessions();
startGuestImport();
void loadOffer();
void loadUser();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* App decide cómo se pasa de una vista a otra: ver `shown`. */}
    <BrowserRouter useTransitions={false}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
