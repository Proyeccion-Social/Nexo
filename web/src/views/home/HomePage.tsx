import { useSky } from '../../ui/useSky.ts';
import { AccountSection } from './sections/AccountSection.tsx';
import { HowItWorks } from './sections/HowItWorks.tsx';
import { Presentation } from './sections/Presentation.tsx';

/** Entrada de Nexo (INI-01). Cada sección es independiente de las demás. */
export function HomePage() {
  useSky();
  return <><Presentation /><AccountSection /><HowItWorks /></>;
}
