import { ChevronDown, LogOut, Menu as MenuIcon, Moon, Sun } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router';
import { useSession, useTheme } from '../../state/context.ts';
import { logout } from '../../state/session.ts';
import { toggleTheme } from '../../state/theme.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { Logo } from '../../ui/Logo.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { toast } from '../../ui/Toast.tsx';
import { useAccount } from '../account/AccountDialogs.tsx';
import styles from './frame.module.css';

const LINKS = [['/planificador', 'Planificador'], ['/horarios', 'Mis horarios'], ['/guia', 'Guía SGA']];

/**
 * Cabecera de todas las vistas. En pantallas angostas, los enlaces y la cuenta pasan a un menú: están los dos
 * en el documento y frame.module.css decide cuál se ve.
 */
export function Header() {
  const { ready, user } = useSession();
  const { theme } = useTheme();
  const account = useAccount();
  const navigate = useNavigate();
  const links = user?.role === 'ADMINISTRADOR' ? [...LINKS, ['/admin', 'Administrar']] : LINKS;

  function leave(): void {
    logout();
    toast('Sesión cerrada. Sigues en modo invitado.');
  }
  const signOut = { label: 'Cerrar sesión', note: user?.email, icon: <LogOut size={18} />, onSelect: leave };
  const guest = [{ label: 'Ingresar', onSelect: account.login }, { label: 'Crear cuenta', onSelect: account.register }];

  return (
    <header className={styles.header}>
      <Link className={styles.brand} to="/" aria-label="Nexo, ir al inicio"><Logo />Nexo</Link>
      <nav className={styles.nav} aria-label="Principal">
        {links.map(([to, text]) => <NavLink key={to} to={to}>{text}</NavLink>)}
      </nav>
      <div className={styles.actions}>
        <IconButton label={theme === 'dark' ? 'Usar modo claro' : 'Usar modo oscuro'} onClick={toggleTheme}>
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </IconButton>
        {ready && (
          <div className={`${styles.actions} ${styles.account}`}>
            {user
              ? <Menu options={[signOut]} trigger={<Button>{user.nickname}<ChevronDown size={16} /></Button>} />
              : <><Button variant="quiet" onClick={account.login}>Ingresar</Button><Button onClick={account.register}>Crear cuenta</Button></>}
          </div>
        )}
        <div className={styles.menu}>
          <Menu trigger={<IconButton label="Abrir menú"><MenuIcon size={20} /></IconButton>}
            options={[...links.map(([to, label]) => ({ label, onSelect: () => { void navigate(to); } })), ...(user ? [signOut] : guest)]} />
        </div>
      </div>
    </header>
  );
}
