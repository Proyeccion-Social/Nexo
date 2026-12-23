import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { LoginDialog } from './LoginDialog.tsx';
import { RegisterDialog } from './RegisterDialog.tsx';

const Account = createContext({ login: () => {}, register: () => {} });

/** Acciones que abren el ingreso o el registro desde cualquier vista. */
export const useAccount = () => useContext(Account);

/** Muestra los diálogos de la cuenta sobre la vista actual. Solo hay uno abierto a la vez. */
export function AccountDialogs({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<'login' | 'register' | null>(null);
  const actions = useMemo(() => ({ login: () => setOpen('login'), register: () => setOpen('register') }), []);
  const close = () => setOpen(null);
  return (
    <Account value={actions}>
      {children}
      {open === 'login' && <LoginDialog onClose={close} onRegister={actions.register} />}
      {open === 'register' && <RegisterDialog onClose={close} onLogin={actions.login} />}
    </Account>
  );
}
