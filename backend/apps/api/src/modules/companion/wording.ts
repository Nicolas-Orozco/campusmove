/**
 * Una justificación propone: no ordena ni da por hecho dónde está el estudiante, si está disponible
 * o qué quiere hacer. Comprobación parcial y conservadora: ante la duda se usa un texto de respaldo.
 */
const CONDITIONAL = /\bsi\b|\bpodr[ií]as?\b|\bopcional/i;

/** Lo que sigue a «si» es una hipótesis, no una afirmación. */
const NOT_AFTER_IF = String.raw`(?<!\bsi\s(?:(?:ya|a[uú]n|todav[ií]a|no)\s)?)`;

const PRESUMES = [
  // Sobre desplazamientos.
  /\bsin\s+(?:tener\s+que\s+)?(?:desplazarte|moverte|trasladarte|salir\s+de)/i,
  // Sobre dónde está o si está disponible.
  new RegExp(
    String.raw`${NOT_AFTER_IF}\b(?:est[aá]s|sigues|te encuentras)\s+(?:en|libre|disponible|cerca|aqu[ií]|all[ií])`,
    'i',
  ),
  /\b(?:ya que|como|aprovechando que|ahora que)\s+(?:(?:ya|a[uú]n|todav[ií]a)\s+)?(?:est[aá]s|sigues)\b/i,
  new RegExp(String.raw`${NOT_AFTER_IF}\btienes\s+(?:\S+\s+){0,2}(?:libres?|disponibles?)\b`, 'i'),
  // Órdenes y culpa.
  /(?<!\bno\s)\b(?:debes|deber[ií]as|tienes que)\b|\bno\s+(?:olvides|pierdas|desaproveches)\b/i,
];

/** Una frase: lo que no cabe se sustituye entero, nunca se corta. */
export const MAX_REASON = 240;

export function isRespectful(reason: string): boolean {
  return (
    reason.length <= MAX_REASON &&
    CONDITIONAL.test(reason) &&
    !PRESUMES.some((pattern) => pattern.test(reason))
  );
}
