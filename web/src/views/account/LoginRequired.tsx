import type { ReactNode } from 'react';
import { useSession } from '../../state/context.ts';
import { Button } from '../../ui/Button.tsx';
import { useLate } from '../../ui/useLate.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import { useAccount } from './AccountDialogs.tsx';

/** Lo que ve una persona sin sesión en una vista de su cuenta. */
export function LoginRequired({ title, message, children }: { title: string; message: string; children?: ReactNode }) {
  const { ready } = useSession();
  const account = useAccount();
  const late = useLate(!ready);
  return (
    <div className={frame.page}>
      <Heading title={title} />
      {ready
        ? (
          <div className={frame.empty}>
            <p>{message}</p>
            <div className={frame.row}>
              <Button variant="primary" onClick={account.login}>Ingresar</Button>
              <Button onClick={account.register}>Crear cuenta</Button>
            </div>
            {children}
          </div>
        )
        : <p className={frame.muted} role="status">{late && 'Cargando…'}</p>}
    </div>
  );
}
