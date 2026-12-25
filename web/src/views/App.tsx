import { lazy, Suspense, useLayoutEffect } from 'react';
import { Route, Routes, useLocation, useNavigationType } from 'react-router';
import { ToastRegion } from '../ui/Toast.tsx';
import { AccountDialogs } from './account/AccountDialogs.tsx';
import { Footer } from './frame/Footer.tsx';
import { Header } from './frame/Header.tsx';
import { Notice } from './frame/Notice.tsx';
import { SkipLink } from './frame/SkipLink.tsx';
import { VerifyNotice } from './frame/VerifyNotice.tsx';
import styles from './frame/frame.module.css';
import { HomePage } from './home/HomePage.tsx';
import { PlannerPage } from './planner/PlannerPage.tsx';

// Inicio y planificador van en la carga principal; lo demás se descarga al abrirlo (D041).
const SchedulesPage = lazy(() => import('./schedules/SchedulesPage.tsx'));
const SchedulePage = lazy(() => import('./schedules/SchedulePage.tsx'));
const GuidePage = lazy(() => import('./guide/GuidePage.tsx'));
const TermsPage = lazy(() => import('./terms/TermsPage.tsx'));
const AdminPage = lazy(() => import('./admin/AdminPage.tsx'));
const InboxPage = lazy(() => import('./admin/InboxPage.tsx'));
const PlansPage = lazy(() => import('./admin/PlansPage.tsx'));
const AccountPage = lazy(() => import('./account/AccountPage.tsx'));
const MyReportsPage = lazy(() => import('./reports/MyReportsPage.tsx'));
const MissingPage = lazy(() => import('./missing/MissingPage.tsx'));
const VerifyPage = lazy(() => import('./account/VerifyPage.tsx'));
const RecoverPage = lazy(() => import('./account/RecoverPage.tsx'));
const ResetPage = lazy(() => import('./account/ResetPage.tsx'));
const SamplesPage = import.meta.env.DEV ? lazy(() => import('./samples/SamplesPage.tsx')) : null;

/** Direcciones de la aplicación y lo que rodea a todas las vistas. */
export function App() {
  const { pathname } = useLocation();
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    // Con Atrás y Adelante, el navegador recupera la posición por su cuenta.
    if (navigation !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigation]);

  return (
    <AccountDialogs>
      <SkipLink />
      <Notice />
      <VerifyNotice />
      <Header />
      <main id="contenido" className={styles.main} tabIndex={-1}>
        <Suspense>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/planificador" element={<PlannerPage />} />
            <Route path="/horarios" element={<SchedulesPage />} />
            <Route path="/horarios/:id" element={<SchedulePage />} />
            <Route path="/guia" element={<GuidePage />} />
            <Route path="/terminos" element={<TermsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/reportes" element={<InboxPage />} />
            <Route path="/admin/planes" element={<PlansPage />} />
            <Route path="/cuenta" element={<AccountPage />} />
            <Route path="/mis-reportes" element={<MyReportsPage />} />
            <Route path="/verificar" element={<VerifyPage />} />
            <Route path="/recuperar" element={<RecoverPage />} />
            <Route path="/restablecer" element={<ResetPage />} />
            {SamplesPage && <Route path="/_componentes" element={<SamplesPage />} />}
            <Route path="*" element={<MissingPage />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <ToastRegion />
    </AccountDialogs>
  );
}
