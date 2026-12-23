import { useState, type FormEvent } from 'react';

/** Envío de un formulario: evita el doble envío y guarda el mensaje si falla, para mostrarlo dentro. */
export function useSubmit(action: () => Promise<void>) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      await action();
    } catch (problem) {
      setError((problem as Error).message);
    }
    setSending(false);
  }
  return { submit, sending, error };
}
