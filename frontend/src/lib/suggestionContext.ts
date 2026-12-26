import {
  CAMPUS_LABELS,
  type CalendarBlock,
  type Day,
  type Suggestion,
} from '../types/calendar';
import { toMinutes } from './time';

const MAX_PLACE_GAP_MINUTES = 90;

const FULL_DAY_LABELS: Record<Day, string> = {
  LU: 'Lunes',
  MA: 'Martes',
  MI: 'Miércoles',
  JU: 'Jueves',
  VI: 'Viernes',
  SA: 'Sábado',
};

export interface SuggestionContext {
  contextLine: string;
  place?: string;
  title: string;
}

function getPhysicalCampusLabel(block?: CalendarBlock): string | undefined {
  if (!block?.campus || block.campus === 'virtual') return undefined;
  return CAMPUS_LABELS[block.campus];
}

/**
 * Derives moment and location context for a suggestion from same-day blocks.
 * Backend-provided `contextLine` and `place` always take precedence when present.
 */
export function getSuggestionContext(
  suggestion: Suggestion,
  dayBlocks: ReadonlyArray<CalendarBlock>,
): SuggestionContext {
  const { block } = suggestion;
  const startMin = toMinutes(block.start);
  const endMin = toMinutes(block.end);
  const sameDay = dayBlocks.filter(
    (item) => item.day === block.day && item.id !== block.id,
  );

  let prev: CalendarBlock | undefined;
  let next: CalendarBlock | undefined;

  for (const item of sameDay) {
    const itemStart = toMinutes(item.start);
    const itemEnd = toMinutes(item.end);

    if (itemEnd <= startMin) {
      if (!prev || itemEnd > toMinutes(prev.end)) {
        prev = item;
      }
    }
    if (itemStart >= endMin) {
      if (!next || itemStart < toMinutes(next.start)) {
        next = item;
      }
    }
  }

  let computedPlace: string | undefined;
  if (prev && startMin - toMinutes(prev.end) <= MAX_PLACE_GAP_MINUTES) {
    computedPlace = getPhysicalCampusLabel(prev);
  }
  if (
    !computedPlace &&
    next &&
    toMinutes(next.start) - endMin <= MAX_PLACE_GAP_MINUTES
  ) {
    computedPlace = getPhysicalCampusLabel(next);
  }

  const place = suggestion.place ?? computedPlace;
  const fullDay = FULL_DAY_LABELS[block.day];

  let computedContextLine: string;
  if (prev) {
    computedContextLine = `${fullDay} · ${prev.title} termina a las ${prev.end}`;
  } else if (next) {
    computedContextLine = `${fullDay} · antes de ${next.title} (${next.start})`;
  } else {
    computedContextLine = `${fullDay} · día sin clases`;
  }

  const nextCampusLabel = getPhysicalCampusLabel(next);
  if (place && nextCampusLabel && nextCampusLabel !== place) {
    computedContextLine = `${computedContextLine} · luego vas a ${nextCampusLabel}`;
  }

  const contextLine = suggestion.contextLine ?? computedContextLine;
  const suffix = place ? ` en ${place}` : '';
  const title =
    place && !block.title.endsWith(suffix)
      ? `${block.title}${suffix}`
      : block.title;

  return {
    contextLine,
    place,
    title,
  };
}
