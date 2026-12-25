/** Backtracking determinista con comprobación hacia adelante y top K. */
import { upperBound } from './bound.js';
import { exceedsLimits, meetsCompleteRules, score, SHIFTS } from './preferences.js';
import { overlaps } from './time.js';
import {
  buildWorld,
  freeSlots,
  sectionEvents,
  effectiveModality,
  travelCheck,
  travelViolation,
  type Event,
  type World,
} from './timetable.js';
import type {
  Course,
  ExclusionReason,
  Preference,
  ScheduleRequest,
  ScheduleResult,
  ScoreItem,
  SearchStats,
  Section,
} from './types.js';
import { validateRequest } from './validate.js';

export const DEFAULT_MAX_NODES = 50_000;
export const MAX_RESULTS = 5;

/** Una o varias secciones equivalentes de un curso. */
interface Option {
  index: number;
  course: number;
  section: Section;
  equivalentSectionIds: string[];
  events: Event[];
}

interface Candidate {
  score: number;
  breakdown: ScoreItem[];
  /** Una opción por curso, en orden de identificador de curso. */
  options: Option[];
}

/** Comparación por unidades de código: no depende del idioma del sistema. */
const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const sectionOrder = (a: Section, b: Section) => compare(a.code, b.code) || compare(a.id, b.id);

function rank(a: Candidate, b: Candidate): number {
  if (a.score !== b.score) return b.score - a.score;
  for (const [i, option] of a.options.entries()) {
    const other = b.options[i];
    const difference = other ? sectionOrder(option.section, other.section) : 0;
    if (difference !== 0) return difference;
  }
  return 0;
}

/** Todo lo que distingue un horario; las secciones que coinciden son intercambiables. */
function signature(section: Section, events: readonly Event[]): string {
  const sessions = section.sessions
    .map((s) => JSON.stringify([s.day, s.start, s.end, s.asynchronous, s.frequency, s.modality]))
    .sort();
  const places = events.map((e) => JSON.stringify([e.day, e.start, e.place, e.onsite])).sort();
  return JSON.stringify([section.modality, section.campus, sessions, places]);
}

function breaks(events: readonly Event[], preferences: readonly Preference[], world: World) {
  return (
    travelViolation([...events, ...world.commitments], world) || exceedsLimits(events, preferences)
  );
}

function exclusionReasons(
  course: Course,
  section: Section,
  preferences: readonly Preference[],
  world: World,
): ExclusionReason[] {
  const events = sectionEvents(section, world);
  const reasons: ExclusionReason[] = [];
  const add = (condition: boolean, reason: ExclusionReason) => {
    if (condition) reasons.push(reason);
  };
  const allows = (modality: string) => effectiveModality(section) === modality;

  add(
    section.sessions.length === 0 ||
      section.sessions.some(
        (s) => !s.asynchronous && (s.day === null || s.start === null || s.end === null),
      ),
    'missing_schedule',
  );
  add(section.vacancies === 0, 'no_vacancies');
  add(
    (course.modalities !== undefined && !course.modalities.some(allows)) ||
      preferences.some((p) => p.required && p.type === 'modality' && !allows(p.modality)),
    'modality',
  );
  add(
    preferences.some(
      (p) =>
        p.required &&
        p.type === 'shift' &&
        events.some((e) => e.start < SHIFTS[p.shift].start || e.end > SHIFTS[p.shift].end),
    ),
    'shift',
  );
  add(
    events.some(
      (e) =>
        !world.availability.some((w) => w.day === e.day && w.start <= e.start && e.end <= w.end),
    ),
    'outside_availability',
  );
  add(
    events.some((e, i) => events.slice(i + 1).some((other) => overlaps(e, other))),
    'internal_overlap',
  );
  add(
    events.some((e) => world.commitments.some((c) => overlaps(e, c))),
    'commitment_overlap',
  );
  add(
    events.some((e) => world.protectedBlocks.some((b) => overlaps(e, b))),
    'protected_block',
  );
  add(travelViolation([...events, ...world.commitments], world), 'travel');
  add(exceedsLimits(events, preferences), 'limit');
  return reasons;
}

export function generateSchedules(request: ScheduleRequest): ScheduleResult {
  validateRequest(request);
  const world = buildWorld(request);
  const preferences = request.preferences ?? [];
  const maxResults = request.maxResults ?? MAX_RESULTS;
  const stats: SearchStats = {
    nodesExplored: 0,
    branchesPruned: 0,
    boundPruned: 0,
    combinationsEvaluated: 0,
    feasibleCombinations: 0,
    maxNodes: request.maxNodes ?? DEFAULT_MAX_NODES,
  };
  const excludedSections: ScheduleResult['excludedSections'] = [];
  const courses = [...request.courses].sort((a, b) => compare(a.id, b.id));

  let optionCount = 0;
  const domains = courses.map((course, courseIndex) => {
    const options = new Map<string, Option>();
    for (const section of [...course.sections].sort(sectionOrder)) {
      const reasons = exclusionReasons(course, section, preferences, world);
      if (reasons.length > 0) {
        excludedSections.push({ courseId: course.id, sectionId: section.id, reasons });
        continue;
      }
      const events = sectionEvents(section, world);
      const key = signature(section, events);
      const existing = options.get(key);
      if (existing) existing.equivalentSectionIds.push(section.id);
      else {
        options.set(key, {
          index: optionCount++,
          course: courseIndex,
          section,
          equivalentSectionIds: [],
          events,
        });
      }
    }
    return [...options.values()];
  });

  const all = domains.flat();
  const compatible = all.map(() => new Uint8Array(all.length));
  const incompatibleCoursePairs: [string, string][] = [];
  domains.forEach((left, i) => {
    domains.slice(i + 1).forEach((right, offset) => {
      let any = false;
      for (const a of left) {
        for (const b of right) {
          const events = [...a.events, ...b.events];
          const clash = a.events.some((e) => b.events.some((other) => overlaps(e, other)));
          if (clash || breaks(events, preferences, world)) continue;
          any = true;
          (compatible[a.index] as Uint8Array)[b.index] = 1;
          (compatible[b.index] as Uint8Array)[a.index] = 1;
        }
      }
      const first = courses[i];
      const second = courses[i + 1 + offset];
      if (!any && left.length > 0 && right.length > 0 && first && second) {
        incompatibleCoursePairs.push([first.id, second.id]);
      }
    });
  });

  const best: Candidate[] = [];
  const chosen: Option[] = [];
  const budget = { exhausted: false };

  const evaluate = (events: Event[]) => {
    stats.combinationsEvaluated++;
    if (!meetsCompleteRules(events, preferences, world)) return;
    stats.feasibleCombinations++;
    const options = [...chosen].sort((a, b) => a.course - b.course);
    const sections = options.map((option) => option.section);
    const candidate = { ...score(events, sections, preferences, world), options };
    const position = best.findIndex((other) => rank(candidate, other) < 0);
    best.splice(position === -1 ? best.length : position, 0, candidate);
    if (best.length > maxResults) best.pop();
  };

  const flexible = preferences.some((preference) => !preference.required);
  const boundByScore = flexible && (request.boundByScore ?? true);

  /** Explora antes lo que mejor puntúa hasta ahora; a igualdad, se conserva el orden por código. */
  const promising = (domain: Option[], events: Event[]): Option[] => {
    if (!flexible) return domain;
    const sections = chosen.map((option) => option.section);
    return domain
      .map((option) => ({
        option,
        key: score([...events, ...option.events], [...sections, option.section], preferences, world)
          .score,
      }))
      .sort((a, b) => b.key - a.key)
      .map(({ option }) => option);
  };

  /** ¿Puede alguna extensión entrar entre las mejores? Ante un empate, sí: decide el desempate. */
  const hopeless = (events: Event[], pending: Option[][]) => {
    const worst = best[maxResults - 1];
    if (!boundByScore || !worst) return false;
    const sections = chosen.map((option) => option.section);
    return upperBound(events, sections, pending, preferences, world) < worst.score;
  };

  const search = (pending: Option[][], events: Event[]) => {
    // Primero el curso con menos opciones; a igualdad, el de menor identificador.
    let pick = 0;
    pending.forEach((domain, i) => {
      if (domain.length < (pending[pick] as Option[]).length) pick = i;
    });
    const rest = pending.filter((_, i) => i !== pick);
    for (const option of promising(pending[pick] as Option[], events)) {
      if (stats.nodesExplored >= stats.maxNodes) {
        budget.exhausted = true;
        return;
      }
      stats.nodesExplored++;
      const next = [...events, ...option.events];
      // Los cruces ya están descartados por la compatibilidad; faltan las reglas de conjunto.
      if (breaks(next, preferences, world)) {
        stats.branchesPruned++;
        continue;
      }
      const row = compatible[option.index] as Uint8Array;
      const filtered = rest.map((domain) => domain.filter((other) => row[other.index] === 1));
      if (filtered.some((domain) => domain.length === 0)) {
        stats.branchesPruned++;
        continue;
      }
      chosen.push(option);
      if (filtered.length === 0) evaluate(next);
      else if (hopeless(next, filtered)) stats.boundPruned++;
      else search(filtered, next);
      chosen.pop();
      if (budget.exhausted) return;
    }
  };

  if (domains.every((domain) => domain.length > 0)) search(domains, []);

  const alternatives = best.map((candidate) => {
    const events = candidate.options.flatMap((option) => option.events);
    const sections = candidate.options.map((option) => option.section);
    return {
      score: candidate.score,
      breakdown: candidate.breakdown,
      selections: candidate.options.map((option) => ({
        courseId: (courses[option.course] as Course).id,
        sectionId: option.section.id,
        equivalentSectionIds: option.equivalentSectionIds,
      })),
      freeSlots: freeSlots(events, world),
      ...travelCheck(sections, events, world),
    };
  });

  return {
    outcome: alternatives.length > 0 ? 'found' : budget.exhausted ? 'none_in_budget' : 'infeasible',
    exhaustive: !budget.exhausted,
    stats,
    alternatives,
    excludedSections,
    diagnosis: {
      coursesWithoutOptions: courses.flatMap((course, i) =>
        domains[i]?.length === 0 ? [course.id] : [],
      ),
      incompatibleCoursePairs,
    },
  };
}
