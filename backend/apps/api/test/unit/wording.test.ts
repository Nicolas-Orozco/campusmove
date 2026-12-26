import { describe, expect, it } from 'vitest';
import { isRespectful } from '../../src/modules/companion/wording.js';

describe('redacción de las justificaciones', () => {
  it.each([
    'Si decides quedarte en la universidad después de Física I, podrías repasar Cálculo II.',
    'Si te queda un rato, podrías avanzar el informe.',
    'Podrías descansar un poco después de una jornada larga.',
    'Si todavía estás en el campus, podrías revisar los apuntes.',
    'Si tienes un rato libre, es una opción para repasar; no tienes que hacerlo.',
  ])('acepta: %s', (reason) => {
    expect(isRespectful(reason)).toBe(true);
  });

  it.each([
    // No es condicional.
    'La clase acaba de terminar.',
    'Avanza con el informe tras la clase.',
    // Da por hecho el lugar o el desplazamiento.
    'Puedes estudiar sin desplazarte, si quieres.',
    'Ya que estás en la universidad, podrías repasar.',
    'Estás en el campus: podrías repasar.',
    'Podrías repasar sin salir de la universidad.',
    'Como todavía sigues ahí, podrías repasar.',
    // Da por hecha la disponibilidad.
    'Estás libre hasta mañana, podrías repasar.',
    'Tienes un espacio libre; podrías repasar.',
    // Ordena o presiona.
    'Deberías repasar ahora si quieres aprobar.',
    'Podrías repasar, no pierdas el tiempo.',
    // Demasiado larga.
    `Si quieres, podrías repasar ${'un poco más '.repeat(20)}hoy.`,
  ])('rechaza: %s', (reason) => {
    expect(isRespectful(reason)).toBe(false);
  });
});
