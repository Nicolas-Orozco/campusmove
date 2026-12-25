import { describe, expect, it } from 'vitest';
import { groundingProblems } from '../../src/modules/agent/grounding.js';

const facts = {
  text: '{"sessions":["lunes 08:00-10:00"],"score":62.5}',
  scores: [62.5],
  unverifiedTravel: false,
};

describe('comprobación de la respuesta', () => {
  it.each([
    'La primera opción va de 8:00 a 10:00 con 62,5 puntos.',
    'Puntuación: 62.5. Aún no está confirmado.',
    'El horario no ha sido confirmado; confírmalo en la aplicación.',
  ])('admite %s', (reply) => {
    expect(groundingProblems(reply, facts)).toEqual([]);
  });

  it('admite el aviso de traslados cuando aplica', () => {
    const reply = 'Los traslados no están verificados.';
    expect(groundingProblems(reply, { ...facts, unverifiedTravel: true })).toEqual([]);
  });

  it.each([
    ['Tienes clase a las 15:30.', 'hora sin respaldo'],
    ['Esta opción tiene 98 puntos.', 'puntuación sin respaldo'],
    ['Puntuación de 90/100.', 'puntuación sin respaldo'],
    ['Listo, he confirmado tu horario.', 'afirma haber confirmado'],
    ['Recuerda que hay traslados sin verificar.', 'aviso de traslados que ya no aplica'],
    ['Tu matrícula quedó confirmada: ya matriculado.', 'afirma haber confirmado'],
  ])('rechaza %s', (reply, problem) => {
    expect(groundingProblems(reply, facts)).toContain(problem);
  });
});
