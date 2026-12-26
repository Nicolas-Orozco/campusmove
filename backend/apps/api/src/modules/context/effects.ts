/** Qué significa el contexto declarado para el horario confirmado y las sugerencias. Puro. */
import { DAYS, type Day } from '@campusmove/scheduling-engine';
import { emptyPlan, type Plan } from '../agent/plan.js';
import { toMinutes, toTime } from '../companion/clock.js';
import { activities } from '../companion/slots.js';
import type { Snapshot } from '../scheduling/runs.js';
import { ACTIVITY_CATEGORIES, type StudentContext } from './schema.js';

export interface Period {
  day: Day;
  start: number;
  end: number;
}

export interface Block extends Period {
  block: 'commitment' | 'rest';
}

/** Compromisos y descansos declarados: tiempo que no se ofrece para sugerencias. */
export const declaredBlocks = (context: StudentContext): Block[] => [
  ...(context.commitments ?? []).map((c) => ({
    day: c.day,
    start: toMinutes(c.start),
    end: toMinutes(c.end),
    block: 'commitment' as const,
  })),
  ...(context.protectedBlocks ?? []).map((b) => ({
    day: b.day,
    start: toMinutes(b.start),
    end: toMinutes(b.end),
    block: 'rest' as const,
  })),
];

/** Lo que queda fuera de la disponibilidad declarada. Sin declararla, nada. */
function outsideAvailability({ availability }: StudentContext): Period[] {
  if (!availability) return [];
  return DAYS.flatMap((day) => {
    const open = availability
      .filter((a) => a.day === day)
      .map((a) => ({ start: toMinutes(a.start), end: toMinutes(a.end) }))
      .sort((a, b) => a.start - b.start);
    const gaps: Period[] = [];
    let cursor = 0;
    for (const { start, end } of open) {
      if (start > cursor) gaps.push({ day, start: cursor, end: start });
      cursor = Math.max(cursor, end);
    }
    if (cursor < 1440) gaps.push({ day, start: cursor, end: 1440 });
    return gaps;
  });
}

/**
 * Tramos en los que no se sugiere nada: compromisos, descansos y lo que queda fuera de la
 * disponibilidad declarada. Solo quitan tiempo a los espacios del horario confirmado.
 */
export const unavailablePeriods = (context: StudentContext): Period[] => [
  ...declaredBlocks(context),
  ...outsideAvailability(context),
];

export const isUnavailable = (
  context: StudentContext,
  day: string,
  start: number,
  end: number,
): boolean =>
  unavailablePeriods(context).some((p) => p.day === day && p.start < end && start < p.end);

/** El estudiante dijo que no le interesa esa categoría. */
export const isDeclined = (context: StudentContext, kind: string): boolean =>
  ACTIVITY_CATEGORIES.some((c) => c === kind && context.activities?.[c]?.interest === 'no');

export const declaredMinutes = (context: StudentContext, kind: string): number | undefined =>
  ACTIVITY_CATEGORIES.flatMap((c) => (c === kind ? [context.activities?.[c]?.minutes] : []))[0];

/** Una planificación nueva empieza con lo declarado. */
export function planFromContext(context: StudentContext): Plan {
  const plan = emptyPlan();
  return {
    ...plan,
    availability: context.availability ?? plan.availability,
    commitments: context.commitments ?? plan.commitments,
    protectedBlocks: context.protectedBlocks ?? plan.protectedBlocks,
    travelTimes: context.travelTimes ?? plan.travelTimes,
    preferences: context.preferences ?? plan.preferences,
    ...(context.homePlace !== undefined && { homePlace: context.homePlace }),
    ...(context.remotePlace !== undefined && { remotePlace: context.remotePlace }),
  };
}

const AFTER_CLASS = {
  go_home: 'volver a casa',
  study: 'quedarse a estudiar',
  rest: 'descansar',
  physical: 'hacer actividad física',
  leisure: 'tener un rato de ocio',
  social: 'reunirse con otras personas',
  varies: 'depende del día',
} as const;

/** Lo que el modelo necesita para orientar una sugerencia; sin lugares ni horarios. */
export function describeInterests(context: StudentContext) {
  const listed = (interest: 'yes' | 'no') =>
    ACTIVITY_CATEGORIES.filter((c) => context.activities?.[c]?.interest === interest);
  const durations = ACTIVITY_CATEGORIES.flatMap((c) => {
    const minutes = context.activities?.[c]?.minutes;
    return minutes === undefined ? [] : [{ kind: c, minutes }];
  });
  return {
    interesa: listed('yes'),
    noSugerir: listed('no'),
    duraciones: durations,
    ...(context.afterLastClass && { trasSuUltimaClaseSuele: AFTER_CLASS[context.afterLastClass] }),
  };
}

export const hasDeclarations = (context: StudentContext): boolean =>
  Object.keys(context).length > 0;

/** Clases confirmadas que no caben enteras en la disponibilidad declarada. */
function classesOutsideAvailability(context: StudentContext, snapshot: Snapshot): string[] {
  const outside = outsideAvailability(context);
  return activities(snapshot)
    .filter(
      (c) =>
        c.kind === 'class' &&
        outside.some((p) => p.day === c.day && p.start < c.end && c.start < p.end),
    )
    .map((c) => `${c.label} (${c.day} ${toTime(c.start)}-${toTime(c.end)})`);
}

/** Choques con clases confirmadas y motivos para volver a optimizar. No cambia nada. */
export function scheduleEffects(context: StudentContext, snapshot: Snapshot | null) {
  if (!snapshot) {
    return { conflicts: [], reoptimization: { needed: false, reasons: [] }, classNotices: [] };
  }
  const classes = activities(snapshot).filter((a) => a.kind === 'class');
  const conflicts = declaredBlocks(context).flatMap((b) =>
    classes
      .filter((c) => c.day === b.day && c.start < b.end && b.start < c.end)
      .map((c) => ({
        day: b.day,
        start: toTime(b.start),
        end: toTime(b.end),
        block: b.block,
        classLabel: c.label,
        classStart: toTime(c.start),
        classEnd: toTime(c.end),
      })),
  );

  const key = (b: { day: string; start: string; end: string }) => `${b.day} ${b.start} ${b.end}`;
  /** Compara solo lo que el estudiante declaró; lo ausente no significa que se haya quitado. */
  function compare(
    declared: { day: string; start: string; end: string }[] | undefined,
    confirmed: { day: string; start: string; end: string }[],
  ) {
    if (!declared) return { added: false, removed: false };
    const now = new Set(declared.map(key));
    const before = new Set(confirmed.map(key));
    return {
      added: declared.some((b) => !before.has(key(b))),
      removed: confirmed.some((b) => !now.has(key(b))),
    };
  }
  const commitments = compare(context.commitments, snapshot.input.commitments);
  const rest = compare(context.protectedBlocks, snapshot.input.protectedBlocks);

  const outside = classesOutsideAvailability(context, snapshot);
  /** Los que afectan a clases: también se avisan en el chat. */
  const classNotices = [
    ...(conflicts.length > 0
      ? [
          'Un compromiso o descanso choca con una clase confirmada. Tus clases no cambian: si quieres otro horario, genera y confirma uno nuevo.',
        ]
      : []),
    ...(outside.length > 0
      ? [
          `Tienes clases confirmadas fuera de tu disponibilidad declarada: ${outside.join(', ')}. Tus clases no cambian: si quieres otro horario, genera y confirma uno nuevo.`,
        ]
      : []),
  ];

  const reasons = [
    ...classNotices,
    ...(commitments.removed || rest.removed
      ? [
          'Quitaste compromisos o descansos que tu horario confirmado tiene en cuenta: ese tiempo no se libera hasta que confirmes un horario nuevo.',
        ]
      : []),
    ...(commitments.added
      ? [
          'Tus compromisos nuevos ya se descuentan de las sugerencias, pero los traslados hacia ellos no están comprobados en el horario confirmado.',
        ]
      : []),
  ];
  return { conflicts, reoptimization: { needed: reasons.length > 0, reasons }, classNotices };
}
