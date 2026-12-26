/**
 * Provisional UI view model for the calendar and agent suggestions.
 * This is NOT the backend API contract (`src/api/schema.d.ts`).
 * Free time is intentionally not a block type: it is computed by `getFreeSlots`.
 */

export type Day = 'LU' | 'MA' | 'MI' | 'JU' | 'VI' | 'SA';

export const DAYS: ReadonlyArray<Day> = ['LU', 'MA', 'MI', 'JU', 'VI', 'SA'];

export const DAY_LABELS: Record<Day, string> = {
  LU: 'Lun',
  MA: 'Mar',
  MI: 'Mié',
  JU: 'Jue',
  VI: 'Vie',
  SA: 'Sáb',
};

export type Campus =
  | 'monterrico'
  | 'san-isidro'
  | 'san-miguel'
  | 'villa'
  | 'virtual';

export const CAMPUSES: ReadonlyArray<Campus> = [
  'monterrico',
  'san-isidro',
  'san-miguel',
  'villa',
  'virtual',
];

export const CAMPUS_LABELS: Record<Campus, string> = {
  monterrico: 'Monterrico',
  'san-isidro': 'San Isidro',
  'san-miguel': 'San Miguel',
  villa: 'Villa',
  virtual: 'Virtual',
};

export type CourseTag = 1 | 2 | 3 | 4 | 5 | 6;

export type BlockKind = 'fixed' | 'flexible';

export type BlockOrigin = 'import' | 'manual' | 'agent';

export interface CalendarBlock {
  id: string;
  kind: BlockKind;
  title: string;
  courseCode?: string;
  tag: CourseTag;
  day: Day;
  /** Start time in 24h "HH:MM" format. */
  start: string;
  /** End time in 24h "HH:MM" format. */
  end: string;
  campus?: Campus;
  origin: BlockOrigin;
}

export type SuggestionStatus =
  | 'pending'
  | 'accepted'
  | 'dismissed'
  | 'modificada';

export interface Suggestion {
  id: string;
  block: CalendarBlock;
  reason: string;
  status: SuggestionStatus;
  /** Optional backend-provided context line; takes precedence over computed fallback. */
  contextLine?: string;
  /** Optional backend-provided place label; takes precedence over computed fallback. */
  place?: string;
}

export type TravelMatrix = Record<Campus, Record<Campus, number>>;
