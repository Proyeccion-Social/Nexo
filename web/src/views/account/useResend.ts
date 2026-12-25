import { useState } from 'react';
import { api } from '../../api/client.ts';
import { toast } from '../../ui/Toast.tsx';

/** Pide otro enlace de verificación y dice el resultado en un aviso. */
export function useResend() {
  const [sending, setSending] = useState(false);
  async function resend(email: string): Promise<void> {
    if (sending) return;
    setSending(true);
    try {
      await api.resendVerification(email);
      toast(`Te enviamos un enlace a ${email}.`);
    } catch (problem) {
      toast((problem as Error).message, { problem: true });
    }
    setSending(false);
  }
  return { resend, sending };
}
