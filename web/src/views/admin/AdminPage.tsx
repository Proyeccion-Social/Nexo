import { useSession } from '../../state/context.ts';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';
import MissingPage from '../missing/MissingPage.tsx';
import { AdminNav } from './AdminNav.tsx';
import { Credits } from './Credits.tsx';
import { Semesters } from './Semesters.tsx';
import { UploadForm } from './UploadForm.tsx';

/** Solo la ven los administradores. La API comprueba el rol en cada solicitud. */
export default function AdminPage() {
  const { ready, user } = useSession();
  if (!ready) return null;
  if (user?.role !== 'ADMINISTRADOR') return <MissingPage />;
  return (
    <div className={frame.page}>
      <Heading title="Administrar" />
      <AdminNav />
      <UploadForm />
      <Semesters />
      <Credits />
    </div>
  );
}
