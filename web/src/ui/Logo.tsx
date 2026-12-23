/** Símbolo propio de nodos unidos que forman una N. El nombre va siempre al lado, como texto. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <path d="M6 22V6l16 16V6" fill="none" stroke="var(--primary)" strokeWidth={3} strokeLinejoin="round" />
      <circle cx={6} cy={22} r={4} fill="var(--text)" />
      <circle cx={6} cy={6} r={4} fill="var(--primary)" />
      <circle cx={22} cy={22} r={4} fill="var(--primary)" />
      <circle cx={22} cy={6} r={4} fill="#9acc5b" />
    </svg>
  );
}
