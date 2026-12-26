/**
 * Perfil adaptativo: reglas deterministas sobre las decisiones explícitas. Puro y sin estado: se
 * calcula al leer, así que nada se cuenta dos veces. Orienta las sugerencias; no restringe nada.
 */
import type { Signal } from './slots.js';
import type { Kind } from './tools.js';

export const PROFILE_RULES = {
  minSamples: 3,
  minWeight: 1,
  threshold: 0.5,
  halfLifeDays: 30,
  maxAgeDays: 180,
  acceptWeight: 1,
  dismissWeight: 0.5,
  explicitWeight: 2,
} as const;

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';
export const timeOfDay = (minute: number): TimeOfDay =>
  minute < 13 * 60 ? 'morning' : minute < 18 * 60 ? 'afternoon' : 'evening';

interface State {
  start: number;
  minutes: number;
}

/** Una decisión, con lo que hace falta de su recomendación. */
export interface DecisionEvent {
  recommendationId: string;
  kind: Kind;
  signals: Signal[];
  action: 'accept' | 'modify' | 'dismiss';
  before: State;
  after: State;
  at: Date;
}

export interface Preference {
  dimension: 'category' | 'category_time' | 'category_context' | 'time';
  kind: Kind | null;
  timeOfDay: TimeOfDay | null;
  context: Signal | null;
  value: 'preferred' | 'less_preferred';
  /** Recomendaciones distintas que la sostienen. */
  samples: number;
  /** Afinidad de −1 a 1. */
  score: number;
  description: string;
}

export interface Duration {
  kind: Kind;
  minutes: number;
  samples: number;
  description: string;
}

export interface Profile {
  decisions: { accept: number; modify: number; dismiss: number };
  preferences: Preference[];
  durations: Duration[];
}

export const emptyProfile = (): Profile => ({
  decisions: { accept: 0, modify: 0, dismiss: 0 },
  preferences: [],
  durations: [],
});

const KIND_NAMES: Record<Kind, string> = {
  study: 'estudio o repaso',
  physical: 'actividad física',
  food: 'alimentación',
  social: 'actividades sociales',
  personal: 'actividades personales',
  task: 'avanzar pendientes',
  rest: 'descanso',
  leisure: 'ocio',
  other: 'otras actividades',
};
const TIME_NAMES: Record<TimeOfDay, string> = {
  morning: 'por la mañana',
  afternoon: 'por la tarde',
  evening: 'por la noche',
};
const CONTEXT_NAMES: Record<Signal, string> = {
  after_class: 'justo después de clase',
  long_day: 'tras un día largo',
  pending_task: 'cuando hay pendientes',
};

interface Evidence {
  kind: Kind;
  signals: Signal[];
  time: TimeOfDay;
  /** A favor o en contra; 0 si no hay un resultado. */
  vote: 1 | -1 | 0;
  weight: number;
  duration: { minutes: number; weight: number } | null;
  chosenTime: { weight: number } | null;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** El resultado final de cada recomendación. */
function evidence(events: readonly DecisionEvent[], now: Date): Evidence[] {
  const byRecommendation = new Map<string, DecisionEvent[]>();
  for (const event of [...events].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const group = byRecommendation.get(event.recommendationId) ?? [];
    byRecommendation.set(event.recommendationId, [...group, event]);
  }
  return [...byRecommendation.values()].flatMap((history): Evidence[] => {
    const last = history.at(-1) as DecisionEvent;
    const age = Math.max(0, now.getTime() - last.at.getTime()) / 86_400_000;
    if (age > PROFILE_RULES.maxAgeDays) return [];
    const decay = 0.5 ** (age / PROFILE_RULES.halfLifeDays);
    const outcome = history.findLast((event) => event.action !== 'modify')?.action;
    const changes = history.filter((event) => event.action === 'modify');
    const resized = changes.some((e) => e.after.minutes !== e.before.minutes);
    const dismissed = outcome === 'dismiss';
    const accepted = outcome === 'accept';
    // Mover la hora es una elección explícita de ese momento, aunque no llegara a aceptarse.
    const moved = !dismissed && changes.some((e) => e.after.start !== e.before.start);
    return [
      {
        kind: last.kind,
        signals: last.signals,
        time: timeOfDay(last.after.start),
        vote: dismissed ? -1 : accepted ? 1 : 0,
        weight: (dismissed ? PROFILE_RULES.dismissWeight : PROFILE_RULES.acceptWeight) * decay,
        duration:
          !dismissed && (resized || accepted)
            ? {
                minutes: last.after.minutes,
                weight:
                  (resized ? PROFILE_RULES.explicitWeight : PROFILE_RULES.acceptWeight) * decay,
              }
            : null,
        chosenTime: moved ? { weight: PROFILE_RULES.explicitWeight * decay } : null,
      },
    ];
  });
}

function affinity(items: readonly Evidence[]): Pick<Preference, 'value' | 'score' | 'samples'>[] {
  const voting = items.filter((item) => item.vote !== 0);
  if (voting.length < PROFILE_RULES.minSamples) return [];
  const total = voting.reduce((sum, item) => sum + item.weight, 0);
  if (total < PROFILE_RULES.minWeight) return [];
  const score = voting.reduce((sum, item) => sum + item.vote * item.weight, 0) / total;
  if (Math.abs(score) < PROFILE_RULES.threshold) return [];
  return [
    {
      value: score > 0 ? 'preferred' : 'less_preferred',
      score: round(score),
      samples: voting.length,
    },
  ];
}

function groups<K extends string>(
  items: readonly Evidence[],
  keys: (item: Evidence) => K[],
): [K, Evidence[]][] {
  const result = new Map<K, Evidence[]>();
  for (const item of items) {
    for (const key of keys(item)) result.set(key, [...(result.get(key) ?? []), item]);
  }
  return [...result].sort(([a], [b]) => a.localeCompare(b));
}

const distinct = (items: readonly Evidence[], pick: (item: Evidence) => string) =>
  new Set(items.filter((item) => item.vote !== 0).map(pick)).size;

const verb = (value: Preference['value']) =>
  value === 'preferred' ? 'Suele aceptar' : 'Suele descartar';

function weightedMedian(values: { minutes: number; weight: number }[]): number {
  const sorted = [...values].sort((a, b) => a.minutes - b.minutes);
  const half = sorted.reduce((sum, v) => sum + v.weight, 0) / 2;
  let reached = 0;
  for (const value of sorted) {
    reached += value.weight;
    if (reached >= half) return value.minutes;
  }
  return 0;
}

export function buildProfile(events: readonly DecisionEvent[], now: Date): Profile {
  const items = evidence(events, now);
  const preference = (
    dimension: Preference['dimension'],
    key: { kind?: Kind; timeOfDay?: TimeOfDay; context?: Signal },
    group: Evidence[],
  ): Preference[] =>
    affinity(group).map((result) => ({
      dimension,
      kind: key.kind ?? null,
      timeOfDay: key.timeOfDay ?? null,
      context: key.context ?? null,
      ...result,
      description: [
        verb(result.value),
        key.kind ? KIND_NAMES[key.kind] : 'actividades',
        key.timeOfDay && TIME_NAMES[key.timeOfDay],
        key.context && CONTEXT_NAMES[key.context],
      ]
        .filter(Boolean)
        .join(' '),
    }));

  const preferences = [
    ...groups(items, (i) => [`${i.kind}|${i.time}`]).flatMap(([, group]) => {
      const [first] = group as [Evidence];
      return preference('category_time', { kind: first.kind, timeOfDay: first.time }, group);
    }),
    ...groups(items, (i) => i.signals.map((s) => `${i.kind}|${s}`)).flatMap(([key, group]) => {
      const [kind, context] = key.split('|') as [Kind, Signal];
      return preference('category_context', { kind, context }, group);
    }),
    ...groups(items, (i) => [i.kind]).flatMap(([kind, group]) =>
      // Con un solo momento no se puede generalizar a toda la categoría.
      distinct(group, (i) => i.time) >= 2 ? preference('category', { kind }, group) : [],
    ),
    ...groups(items, (i) => [i.time]).flatMap(([time, group]) => {
      // Para el momento, mover una actividad hasta él cuenta como voto a favor.
      const votes = group.map((i) =>
        i.chosenTime ? { ...i, vote: 1 as const, weight: i.chosenTime.weight } : i,
      );
      return distinct(votes, (i) => i.kind) >= 2
        ? preference('time', { timeOfDay: time }, votes)
        : [];
    }),
  ];

  const durations = groups(items, (i) => [i.kind]).flatMap(([kind, group]): Duration[] => {
    const chosen = group.flatMap((i) => i.duration ?? []);
    if (chosen.length < PROFILE_RULES.minSamples) return [];
    const minutes = Math.round(weightedMedian(chosen) / 5) * 5;
    return [
      {
        kind,
        minutes,
        samples: chosen.length,
        description: `Para ${KIND_NAMES[kind]} prefiere unos ${String(minutes)} min`,
      },
    ];
  });

  return {
    decisions: {
      accept: events.filter((e) => e.action === 'accept').length,
      modify: events.filter((e) => e.action === 'modify').length,
      dismiss: events.filter((e) => e.action === 'dismiss').length,
    },
    preferences,
    durations,
  };
}

/** Lo que recibe el agente: frases cortas, sin historial ni fechas. */
export const hints = ({ preferences, durations }: Profile): string[] =>
  [...durations, ...preferences].map((item) => item.description).slice(0, 10);

/** Momentos que el estudiante suele descartar: se consideran los últimos. */
export const avoidedTimes = ({ preferences }: Profile): Set<TimeOfDay> =>
  new Set(
    preferences.flatMap((p) =>
      p.dimension === 'time' && p.value === 'less_preferred' && p.timeOfDay ? [p.timeOfDay] : [],
    ),
  );
