/**
 * Comprobación determinista de la respuesta del modelo. Es parcial: cubre horas, puntuaciones,
 * afirmaciones de haber confirmado y de traslados sin verificar. Los datos estructurados de la API no dependen de esto.
 */
const TIME = /\b([01]?\d|2[0-4])[:h]([0-5]\d)\b/g;
const SCORE =
  /(\d{1,3}(?:[.,]\d+)?)\s*(?:puntos\b|\/\s*100\b)|puntuaci[oó]n(?:\s+de)?\s*:?\s*\**(\d{1,3}(?:[.,]\d+)?)/gi;
const CONFIRMED =
  /(?<!\bno\s)(?<!\bno\sse\s)\b(?:(?:he|hemos|ya)\s+(?:confirmado|matriculado|inscrito|registrado)|(?:qued[oó]|est[aá]|ha sido|fue)\s+(?:confirmad[oa]|matriculad[oa]|inscrit[oa]))(?![a-záéíóú])/i;

const UNVERIFIED_TRAVEL =
  /traslados?[^.\n]{0,60}(?:sin verificar|no (?:est[aá]n?|han sido|fueron) verificad)|(?:sin verificar|no verificad[oa]s?)[^.\n]{0,40}traslados?/i;

const times = (text: string) =>
  [...text.matchAll(TIME)].map(
    ([, hour, minute]) => `${(hour ?? '').padStart(2, '0')}:${minute ?? ''}`,
  );

export interface Facts {
  /** Texto del que pueden salir horas: datos de herramientas, borrador y mensajes. */
  text: string;
  /** Puntuaciones que devolvió el motor. */
  scores: number[];
  /** `false` solo si la búsqueda vigente tiene todos sus traslados verificados. */
  unverifiedTravel: boolean;
}

export function groundingProblems(reply: string, facts: Facts): string[] {
  const problems: string[] = [];
  const known = new Set(times(facts.text));
  if (times(reply).some((time) => !known.has(time))) problems.push('hora sin respaldo');

  const invented = [...reply.matchAll(SCORE)].some((match) => {
    const value = Number((match[1] ?? match[2] ?? '').replace(',', '.'));
    // Se admite el redondeo con el que se escribió.
    return !facts.scores.some((score) => Math.abs(score - value) < 0.5);
  });
  if (invented) problems.push('puntuación sin respaldo');
  if (CONFIRMED.test(reply)) problems.push('afirma haber confirmado');
  if (!facts.unverifiedTravel && UNVERIFIED_TRAVEL.test(reply)) {
    problems.push('aviso de traslados que ya no aplica');
  }
  return problems;
}
