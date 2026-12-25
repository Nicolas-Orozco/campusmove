/** Tiempos en minutos enteros desde la medianoche (hora de pared, semana recurrente). */
export const DAYS = [
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
  'domingo',
] as const;

export type Day = (typeof DAYS)[number];
export type Modality = 'presencial' | 'virtual' | 'hibrida';
export type Shift = 'morning' | 'afternoon' | 'evening';

export interface Interval {
  day: Day;
  start: number;
  end: number;
}

export interface Session {
  id: string;
  /** `null` solo en sesiones asíncronas; en otro caso la sección no se puede programar. */
  day: Day | null;
  start: number | null;
  end: number | null;
  asynchronous: boolean;
  frequency: string | null;
  /** Modalidad propia de la sesión; si falta, se deduce de la sección. */
  modality?: 'presencial' | 'virtual' | null;
}

export interface Section {
  id: string;
  code: string;
  modality: Modality | null;
  campus: string | null;
  vacancies: number | null;
  sessions: Session[];
}

export interface Course {
  id: string;
  sections: Section[];
  /** Modalidades admitidas; si se omite, cualquiera. */
  modalities?: Modality[];
}

export interface Commitment extends Interval {
  place?: string;
}

export interface TravelTime {
  from: string;
  to: string;
  minutes: number;
}

type Strength = { required: true } | { required: false; weight: number };

export type Preference = Strength &
  (
    | { type: 'shift'; shift: Shift }
    | { type: 'modality'; modality: Modality }
    /** `maxCampusDays` es obligatorio cuando `required`. */
    | { type: 'travel'; maxCampusDays?: number }
    /** `maxDays` (concentrate) o `minDays` (spread) cuando `required`. */
    | { type: 'distribution'; mode: 'concentrate' | 'spread'; maxDays?: number; minDays?: number }
    /** `minWeeklyMinutes` es obligatorio cuando `required`. */
    | { type: 'freeTime'; minMinutes: number; minWeeklyMinutes?: number }
    /** `maxDailyMinutes` es obligatorio cuando `required`. */
    | { type: 'balance'; maxDailyMinutes?: number }
  );

export interface ScheduleRequest {
  courses: Course[];
  availability: Interval[];
  commitments?: Commitment[];
  protectedBlocks?: Interval[];
  travelTimes?: TravelTime[];
  homePlace?: string;
  remotePlace?: string;
  preferences?: Preference[];
  maxResults?: number;
  /** Presupuesto de búsqueda, en nodos. */
  maxNodes?: number;
  /** Poda por puntuación (activada por defecto). No cambia las alternativas, solo el trabajo. */
  boundByScore?: boolean;
}

export type ExclusionReason =
  | 'missing_schedule'
  | 'no_vacancies'
  | 'modality'
  | 'shift'
  | 'outside_availability'
  | 'internal_overlap'
  | 'commitment_overlap'
  | 'protected_block'
  | 'travel'
  | 'limit';

export interface Warning {
  code: 'unknown_travel' | 'unknown_place' | 'special_frequency' | 'hybrid_assumed_onsite';
  /** Lugares de un traslado desconocido. */
  places?: [string, string];
  sectionId?: string;
}

export interface Selection {
  courseId: string;
  sectionId: string;
  /** Otras secciones del curso con idéntico horario, lugar y modalidad. */
  equivalentSectionIds: string[];
}

export interface ScoreItem {
  type: Preference['type'];
  weight: number;
  /** Cumplimiento entre 0 y 1. */
  satisfaction: number;
  /** Puntos que aporta a la puntuación total. */
  points: number;
}

export interface Alternative {
  score: number;
  breakdown: ScoreItem[];
  selections: Selection[];
  freeSlots: Interval[];
  /** `false` si algún cambio de actividad tiene un lugar o un tiempo de traslado desconocido. */
  travelVerified: boolean;
  warnings: Warning[];
}

export interface SearchStats {
  nodesExplored: number;
  branchesPruned: number;
  /** Nodos descartados porque su cota no alcanza a las mejores ya halladas. */
  boundPruned: number;
  combinationsEvaluated: number;
  feasibleCombinations: number;
  maxNodes: number;
}

export interface ScheduleResult {
  outcome: 'found' | 'infeasible' | 'none_in_budget';
  /** `false` si se agotó el presupuesto: no hay garantía de optimalidad ni de inexistencia. */
  exhaustive: boolean;
  stats: SearchStats;
  alternatives: Alternative[];
  excludedSections: { courseId: string; sectionId: string; reasons: ExclusionReason[] }[];
  diagnosis: {
    coursesWithoutOptions: string[];
    incompatibleCoursePairs: [string, string][];
  };
}
