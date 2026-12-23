/** Une nombres de clase y descarta los que no aplican. */
export function classes(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
