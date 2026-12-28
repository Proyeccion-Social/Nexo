import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { expired } from '../../state/expired.ts';
import { session } from '../../state/session.ts';
import { useStore } from '../../state/store.ts';
import type { ReportTarget } from '../reports/ReportDialog.tsx';
import { dialogPiece } from '../../ui/piece.tsx';

const LoginDialog = dialogPiece(() => import('./LoginDialog.tsx').then((module) => module.LoginDialog));
const RegisterDialog = dialogPiece(() => import('./RegisterDialog.tsx').then((module) => module.RegisterDialog));
const ReportDialog = dialogPiece(() => import('../reports/ReportDialog.tsx').then((module) => module.default));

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
  const [asked, setOpen] = useState<'login' | 'register' | null>(null);
  // Una sesión vencida pide ingresar aunque nadie lo haya pedido.
  const { reason } = useStore(expired);
  const open = asked ?? (reason ? 'login' : null);
  // Se conserva mientras la persona ingresa, para volver al formulario con lo que iba a reportar.
  const [report, setReport] = useState<{ target?: ReportTarget } | null>(null);
  const [sent, setSent] = useState(0);
  const actions = useMemo(() => ({
    login: () => setOpen('login'), register: () => setOpen('register'), report: (target?: ReportTarget) => setReport({ target }), sent,
  }), [sent]);
  function close(): void {
    setOpen(null);
    expired.set({ reason: null });
    if (!session.get().user) setReport(null);
  }
  return (
    <Account value={actions}>
      {children}
      {open === 'login' && <LoginDialog reason={reason} onClose={close} onRegister={actions.register} />}
      {open === 'register' && <RegisterDialog onClose={close} onLogin={actions.login} />}
      {report && open === null && (
        <ReportDialog target={report.target} onClose={() => setReport(null)} onSent={() => setSent((count) => count + 1)} />
      )}
    </Account>
  );
}
