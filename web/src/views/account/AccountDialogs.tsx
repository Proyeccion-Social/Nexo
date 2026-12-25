import { createContext, lazy, Suspense, useContext, useMemo, useState, type ReactNode } from 'react';
import { session } from '../../state/session.ts';
import type { ReportTarget } from '../reports/ReportDialog.tsx';
import { LoginDialog } from './LoginDialog.tsx';
import { RegisterDialog } from './RegisterDialog.tsx';

const ReportDialog = lazy(() => import('../reports/ReportDialog.tsx'));

const Account = createContext({
  login: () => {},
  register: () => {},
  /** Abre el formulario de reporte; con `target`, ya lleno. */
  report: (_target?: ReportTarget) => {},
  /** Reportes enviados desde que se abrió Nexo, para volver a pedir la lista. */
  sent: 0,
});

/** Acciones que abren el ingreso, el registro o un reporte desde cualquier vista. */
export const useAccount = () => useContext(Account);

/** Muestra los diálogos de la cuenta sobre la vista actual. Solo hay uno abierto a la vez. */
export function AccountDialogs({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<'login' | 'register' | null>(null);
  // Se conserva mientras la persona ingresa, para volver al formulario con lo que iba a reportar.
  const [report, setReport] = useState<{ target?: ReportTarget } | null>(null);
  const [sent, setSent] = useState(0);
  const actions = useMemo(() => ({
    login: () => setOpen('login'), register: () => setOpen('register'), report: (target?: ReportTarget) => setReport({ target }), sent,
  }), [sent]);
  function close(): void {
    setOpen(null);
    if (!session.get().user) setReport(null);
  }
  return (
    <Account value={actions}>
      {children}
      {open === 'login' && <LoginDialog onClose={close} onRegister={actions.register} />}
      {open === 'register' && <RegisterDialog onClose={close} onLogin={actions.login} />}
      {report && open === null && (
        <Suspense>
          <ReportDialog target={report.target} onClose={() => setReport(null)} onSent={() => setSent((count) => count + 1)} />
        </Suspense>
      )}
    </Account>
  );
}
