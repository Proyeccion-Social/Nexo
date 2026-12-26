/** Clase que ocupa varias horas seguidas. Todas las medidas de este archivo están en píxeles. */
export interface Span {
  /** Fila de su primera hora, desde 0. */
  from: number;
  /** Fila donde termina, que no ocupa. */
  to: number;
  /** Alto sin el que no se lee completa. */
  need: number;
  /** Alto que le conviene si sobra. Sin él, le basta con `need`. */
  wish?: number;
}

export interface Rows {
  /** Alto de cada hora. */
  heights: number[];
  /** Si todas caben en el alto disponible. Si no, `heights` es lo mínimo que necesitan. */
  fits: boolean;
}

/** Vueltas para afinar cuánto se acercan las clases a su `wish`: con 10 queda a una milésima. */
const TRIES = 10;

/**
 * Reparte un alto entre las horas de la semana sin que ninguna clase quede con menos de lo que necesita (D196). Lo que sobra va
 * primero a acercar cada clase a su `wish`, y después a que las horas queden parejas.
 *
 * @param least alto mínimo de cada hora, aunque no tenga clases.
 * @param room alto disponible para todas.
 */
export function shareHeight(least: number[], spans: Span[], room: number): Rows {
  const count = least.length;
  const starting = byRow(spans, count, ({ from }) => from);
  const ending = byRow(spans, count, ({ to }) => to);
  const height = ({ need, wish = need }: Span, share: number): number => need + Math.max(0, wish - need) * share;
  /** Lo más arriba que puede ir cada línea. La última dice cuánto mide la semana como mínimo. */
  const packed = (share: number): number[] => {
    const lines = [0];
    for (let row = 1; row <= count; row++) {
      lines[row] = Math.max(lines[row - 1] + least[row - 1], ...ending[row].map((span) => lines[span.from] + height(span, share)));
    }
    return lines;
  };

  const tight = packed(0);
  if (tight[count] > room) return { heights: heightsOf(tight), fits: false };
  let share = 1;
  if (packed(1)[count] > room) {
    let [low, high] = [0, 1];
    for (let index = 0; index < TRIES; index++) {
      const middle = (low + high) / 2;
      if (packed(middle)[count] > room) high = middle;
      else low = middle;
    }
    share = low;
  }

  // Entre lo más arriba y lo más abajo que puede ir cada línea hay lugar de sobra: se deja en la mitad, y lo que sobra al
  // final se reparte por igual.
  const top = packed(share);
  const bottom: number[] = [];
  bottom[count] = room;
  for (let row = count - 1; row >= 0; row--) {
    bottom[row] = Math.min(bottom[row + 1] - least[row], ...starting[row].map((span) => bottom[span.to] - height(span, share)));
  }
  const spare = room - top[count];
  const lines = top.map((line, row) => (line + bottom[row] + (spare * (2 * row - count)) / count) / 2);

  // De ahí se acerca a las horas iguales hasta que la primera clase se quede sin aire.
  const even = room / count;
  let closer = 1;
  const limit = (from: number, to: number, need: number): void => {
    const [now, target] = [lines[to] - lines[from], even * (to - from)];
    if (target < need) closer = Math.min(closer, Math.max(0, (now - need) / (now - target)));
  };
  for (const span of spans) limit(span.from, span.to, height(span, share));
  least.forEach((need, row) => limit(row, row + 1, need));
  return { heights: heightsOf(lines.map((line, row) => line + (even * row - line) * closer)), fits: true };
}

const heightsOf = (lines: number[]): number[] => lines.slice(1).map((line, row) => line - lines[row]);

/** Las clases que empiezan o terminan en cada línea. */
function byRow(spans: Span[], count: number, line: (span: Span) => number): Span[][] {
  const rows: Span[][] = Array.from({ length: count + 1 }, () => []);
  for (const span of spans) rows[line(span)].push(span);
  return rows;
}
