import type { Campus, CourseTag, Day } from '../types/calendar';

/**
 * Pure schema-to-view-model mapping helpers (D-008).
 *
 * TODO: Añadir los mappers tipados con `components['schemas'][...]` cuando
 * `pnpm gen:api` genere `src/api/schema.d.ts` desde `http://localhost:5173/openapi.json`.
 * (No se inventan nombres de endpoints ni campos del backend.)
 */

const LIMA_TIMEZONE = 'America/Lima';

const WEEKDAY_TO_DAY: Record<string, Day | undefined> = {
  Mon: 'LU',
  Tue: 'MA',
  Wed: 'MI',
  Thu: 'JU',
  Fri: 'VI',
  Sat: 'SA',
};

const dayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: LIMA_TIMEZONE,
  weekday: 'short',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: LIMA_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function toIdString(id: string | number): string {
  return String(id);
}

/**
 * Converts an ISO timestamp into a Day (LU–SA) in America/Lima, or null if Sunday/invalid.
 */
export function isoToLimaDay(iso: string): Day | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const weekday = dayFormatter.format(date);
  return WEEKDAY_TO_DAY[weekday] ?? null;
}

/**
 * Converts an ISO timestamp into "HH:MM" in America/Lima.
 */
export function isoToLimaTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Fecha ISO inválida: "${iso}".`);
  }
  const formatted = timeFormatter.format(date);
  return formatted === '24:00' ? '00:00' : formatted;
}

/**
 * Normalizes campus + modality strings into the view model Campus union.
 */
export function mapCampusAndModality(
  campus?: string | null,
  modality?: string | null,
): Campus | undefined {
  const mod = modality?.trim().toLowerCase() ?? '';
  if (
    mod.includes('virtual') ||
    mod.includes('online') ||
    mod.includes('remoto')
  ) {
    return 'virtual';
  }

  const normalized = campus?.trim().toLowerCase() ?? '';
  if (!normalized) return undefined;
  if (normalized.includes('monterrico')) return 'monterrico';
  if (normalized.includes('san isidro') || normalized.includes('san-isidro')) {
    return 'san-isidro';
  }
  if (normalized.includes('san miguel') || normalized.includes('san-miguel')) {
    return 'san-miguel';
  }
  if (normalized.includes('villa')) return 'villa';
  if (normalized.includes('virtual') || normalized.includes('remoto')) {
    return 'virtual';
  }
  return undefined;
}

/**
 * Computes a deterministic CourseTag (1–6) from a course code string.
 */
export function hashCourseTag(courseCode?: string | null): CourseTag {
  const value = courseCode?.trim().toUpperCase() ?? '';
  if (!value) return 6;
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return ((hash % 6) + 1) as CourseTag;
}
