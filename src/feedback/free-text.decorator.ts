import { ValidateBy } from 'class-validator';

/**
 * Texto que cabe en la base. Cuenta puntos de código, como PostgreSQL: `Length` cuenta menos en algunos
 * emojis y dejaría pasar textos que la columna rechaza. PostgreSQL tampoco admite el carácter nulo.
 */
export function FreeText(min: number, max: number): PropertyDecorator {
  return ValidateBy({
    name: 'freeText',
    validator: {
      validate(value: unknown): boolean {
        if (typeof value !== 'string' || value.length > max * 2 || value.includes('\0')) return false;
        const length = [...value].length;
        return length >= min && length <= max;
      },
      defaultMessage: () => `$property debe tener entre ${min} y ${max} caracteres`,
    },
  });
}
