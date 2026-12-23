import { InvalidValue } from './errors.js';

/**
 * Día (1 = lunes … 7 = domingo) y horas en punto, de 0 a 24. La hora de fin no se incluye: de 7 a 9 son dos
 * horas.
 */
export interface SlotTime {
  day: number;
  startHour: number;
  endHour: number;
}

const DAY_NAMES = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/**
 * Franja de un solo día. Lanza InvalidValue si no termina después de empezar. Que el día y las horas existan ya
 * lo revisaron los DTO y la base.
 */
export class TimeSlot implements SlotTime {
  readonly day: number;
  readonly startHour: number;
  readonly endHour: number;

  constructor({ day, startHour, endHour }: SlotTime) {
    if (startHour >= endHour) throw new InvalidValue('La hora de inicio debe ser menor que la de fin');
    this.day = day;
    this.startHour = startHour;
    this.endHour = endHour;
  }

  get dayName(): string {
    return DAY_NAMES[this.day] ?? `día ${this.day}`;
  }

  /** Intervalos semiabiertos [inicio, fin): 7-9 y 9-11 no se cruzan. */
  overlaps(other: TimeSlot): boolean {
    return this.day === other.day && this.startHour < other.endHour && other.startHour < this.endHour;
  }
}
