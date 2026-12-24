/** Correo que, si no cabe en una línea, se parte después de la arroba y no a mitad de una palabra. */
export function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf('@') + 1;
  return <>{email.slice(0, at)}<wbr />{email.slice(at)}</>;
}
