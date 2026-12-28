/** Palabras que no cuentan en una sigla. */
const SMALL = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'con', 'para', 'por', 'a']);
/** Números, también los romanos que usan los nombres de las materias. */
const NUMBER = /^(\d+|X{0,2}(IX|IV|V?I{1,3}|V|X))$/i;
/** Iniciales que caben en una columna de 45 px, sin contar el número. */
const MOST = 4;
/** Letras que se le suman a la primera palabra antes de pasar a un número: más no caben. */
const MORE = 3;

/** Sigla de un nombre: sus iniciales y sus números. `extra` son las letras que se suman de la primera palabra. */
function sigla(name: string, extra: number): string {
  const all = name.normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const important = all.filter((word) => !SMALL.has(word.toLowerCase()));
  const words = important.length ? important : all;
  // Al comienzo, una «I» suelta es una palabra.
  const numbers = words.slice(1).filter((word) => NUMBER.test(word)).map((word) => word.toUpperCase());
  const [first = '?', ...rest] = words.filter((word, index) => index === 0 || !NUMBER.test(word));
  const start = first[0].toUpperCase() + first.slice(1, 1 + extra).toLowerCase();
  return start + rest.slice(0, MOST - 1).map((word) => word[0].toUpperCase()).join('') + numbers.join('');
}

/**
 * Una sigla distinta para cada nombre, en el mismo orden: «Bases de Datos II» es «BDII». Las que coinciden suman letras de su
 * primera palabra, y si ni así se distinguen, un número (D242).
 */
export function initials(names: string[]): string[] {
  const base = names.map((name) => sigla(name, 0));
  let found = base;
  const repeated = (index: number): boolean => found.some((other, at) => at !== index && other === found[index]);
  for (let extra = 1; extra <= MORE; extra++) {
    found = found.map((one, index) => (repeated(index) ? sigla(names[index], extra) : one));
  }
  // Las que siguen iguales vuelven a la corta: las letras de más no las distinguieron.
  const pending = found.map((_, index) => repeated(index));
  const used = new Set(found.filter((_, index) => !pending[index]));
  return found.map((one, index) => {
    if (!pending[index]) return one;
    let own = base[index];
    for (let number = 2; used.has(own); number++) own = `${base[index]}-${number}`;
    used.add(own);
    return own;
  });
}
