import { useLayoutEffect, useState, type ComponentType } from 'react';
import { matchPath, Route, Routes, useLocation, useNavigationType, type Location } from 'react-router';
import { piece } from '../ui/piece.tsx';
import { ToastRegion } from '../ui/Toast.tsx';
import { useLate } from '../ui/useLate.ts';
import { AccountDialogs } from './account/AccountDialogs.tsx';
import { Footer } from './frame/Footer.tsx';
import { GuestNotice } from './frame/GuestNotice.tsx';
import { Header } from './frame/Header.tsx';
import { Notice } from './frame/Notice.tsx';
import { SkipLink } from './frame/SkipLink.tsx';
import { VerifyNotice } from './frame/VerifyNotice.tsx';
import { ViewBoundary } from './frame/ViewBoundary.tsx';
import styles from './frame/frame.module.css';
import { PlannerPage } from './planner/PlannerPage.tsx';

/** Mientras se descarga una vista. En una conexión normal no alcanza a verse. */
function Loading() {
  const waited = useLate(true);
  return <div className={styles.page}><p className={styles.muted} role="status">{waited && 'Cargando…'}</p></div>;
}

const view = (download: () => Promise<{ default: ComponentType }>) => piece(() => download().then((module) => module.default), { waiting: <Loading /> });
/** El planificador va en la carga principal; lo demás se descarga al abrirlo (D041, D245). La primera dirección que coincide manda. */
const VIEWS = [
  ['/', view(() => import('./home/HomePage.tsx').then(({ HomePage }) => ({ default: HomePage })))],
  ['/planificador/:id?', PlannerPage],
  ['/planificador/comparar/:a/:b', view(() => import('./planner/ComparePage.tsx'))],
  ['/horarios', view(() => import('./schedules/SchedulesPage.tsx'))],
  ['/horarios/:id', view(() => import('./schedules/SchedulePage.tsx'))],
  ['/guia', view(() => import('./guide/GuidePage.tsx'))],
  ['/terminos', view(() => import('./terms/TermsPage.tsx'))],
  ['/admin', view(() => import('./admin/AdminPage.tsx'))],
  ['/admin/reportes', view(() => import('./admin/InboxPage.tsx'))],
  ['/admin/planes', view(() => import('./admin/PlansPage.tsx'))],
  ['/cuenta', view(() => import('./account/AccountPage.tsx'))],
  ['/mis-reportes', view(() => import('./reports/MyReportsPage.tsx'))],
  ['/verificar', view(() => import('./account/VerifyPage.tsx'))],
  ['/recuperar', view(() => import('./account/RecoverPage.tsx'))],
  ['/restablecer', view(() => import('./account/ResetPage.tsx'))],
  ...(import.meta.env.DEV ? [['/_componentes', view(() => import('./samples/SamplesPage.tsx'))] as const] : []),
  ['*', view(() => import('./missing/MissingPage.tsx'))],
] as const;

const viewOf = ({ pathname }: Location) => VIEWS.find(([path]) => matchPath(path, pathname))![1];

/**
 * Dirección de la vista que se muestra. Al pasar a otra, la anterior se queda mientras la nueva se descarga, y se cambia de una vez
 * cuando ya está lista. Si tarda, se quita y se dice que está cargando (R161).
 */
function useShownLocation(): Location {
  const location = useLocation();
  const [shown, setShown] = useState(location);
  useLayoutEffect(() => {
    if (location === shown) return;
    const next = viewOf(location);
    if (next === viewOf(shown)) {
      setShown(location);
      return;
    }
    let current = true;
    // Sin fundido: entre dos vistas distintas, los textos se ven montados. Solo se funde al cambiar de horario.
    const show = (): void => { if (current) setShown(location); };
    // Si no se pudo descargar, quien lo dice es la vista.
    if (!('load' in next) || next.ready()) show();
    else next.load().then(show, () => { if (current) setShown(location); });
    return () => { current = false; };
  }, [location, shown]);
  const late = useLate(location !== shown);
  return late ? location : shown;
}

/** Direcciones de la aplicación y lo que rodea a todas las vistas. */
export function App() {
  const shown = useShownLocation();
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    // Con Atrás y Adelante, el navegador recupera la posición por su cuenta.
    if (navigation !== 'POP') window.scrollTo(0, 0);
    // Solo cuando cambia lo que se ve: antes, la vista anterior saltaba arriba.
  }, [shown.pathname]);

  return (
    <AccountDialogs>
      <SkipLink />
      <Notice />
      <VerifyNotice />
      <GuestNotice />
      <Header />
      <main id="contenido" className={styles.main} tabIndex={-1}>
        <ViewBoundary path={shown.pathname}>
          <Routes location={shown}>
            {VIEWS.map(([path, View]) => <Route key={path} path={path} element={<View />} />)}
          </Routes>
        </ViewBoundary>
      </main>
      <Footer />
      <ToastRegion />
    </AccountDialogs>
  );
}
