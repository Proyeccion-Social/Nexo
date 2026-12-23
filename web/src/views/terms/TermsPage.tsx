import { TermsList } from '../account/TermsList.tsx';
import { Heading } from '../frame/Heading.tsx';
import frame from '../frame/frame.module.css';

/** Los mismos términos del registro, para leerlos en cualquier momento. */
export default function TermsPage() {
  return (
    <div className={`${frame.page} ${frame.text}`}>
      <Heading title="Términos y condiciones" />
      <TermsList />
    </div>
  );
}
