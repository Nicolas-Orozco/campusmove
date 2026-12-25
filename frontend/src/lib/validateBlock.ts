import type {
  CalendarBlock,
  Campus,
  Day,
  TravelMatrix,
} from '../types/calendar';
import { type ScheduleAlert, getScheduleAlerts } from './alerts';
import { toMinutes } from './time';

export const CALENDAR_DAY_START = '07:00';
export const CALENDAR_DAY_END = '22:00';
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

export interface BlockFormValues {
  title: string;
  day: Day;
  start: string;
  end: string;
  campus?: Campus;
}

export interface BlockValidationErrors {
  title?: string;
  start?: string;
  end?: string;
}

export interface BlockValidationResult {
  valid: boolean;
  errors: BlockValidationErrors;
  warnings: ScheduleAlert[];
}

const CANDIDATE_ID = '__candidate__';

/**
 * Validates block form values.
 * Time range errors block submission; overlaps and impossible transfers are warnings.
 */
export function validateBlock(
  values: BlockFormValues,
  existingBlocks: ReadonlyArray<CalendarBlock>,
  matrix: TravelMatrix,
  editingBlockId?: string,
): BlockValidationResult {
  const errors: BlockValidationErrors = {};
  const trimmedTitle = values.title.trim();

  if (!trimmedTitle) {
    errors.title = 'Escribe un título para la actividad.';
  }

  const startValidFormat = TIME_PATTERN.test(values.start);
  const endValidFormat = TIME_PATTERN.test(values.end);

  if (!startValidFormat) {
    errors.start = 'Usa formato HH:MM.';
  }
  if (!endValidFormat) {
    errors.end = 'Usa formato HH:MM.';
  }

  let timesValid = startValidFormat && endValidFormat;

  if (timesValid) {
    const minMin = toMinutes(CALENDAR_DAY_START);
    const maxMin = toMinutes(CALENDAR_DAY_END);
    const startMin = toMinutes(values.start);
    const endMin = toMinutes(values.end);

    if (startMin < minMin || startMin >= maxMin) {
      errors.start = 'El inicio debe estar entre 07:00 y 21:59.';
      timesValid = false;
    }

    if (endMin <= minMin || endMin > maxMin) {
      errors.end = 'El fin debe estar entre 07:01 y 22:00.';
      timesValid = false;
    }

    if (timesValid && endMin <= startMin) {
      errors.end = 'La hora de fin debe ser posterior a la de inicio.';
      timesValid = false;
    }
  }

  const warnings: ScheduleAlert[] = [];
  if (timesValid) {
    const others = editingBlockId
      ? existingBlocks.filter((block) => block.id !== editingBlockId)
      : existingBlocks;
    const candidate: CalendarBlock = {
      id: editingBlockId ?? CANDIDATE_ID,
      kind: 'flexible',
      title: trimmedTitle || 'Nueva actividad',
      tag: 6,
      day: values.day,
      start: values.start,
      end: values.end,
      campus: values.campus,
      origin: 'manual',
    };

    const allAlerts = getScheduleAlerts([...others, candidate], matrix);
    for (const alert of allAlerts) {
      if (alert.blockIds.includes(candidate.id)) {
        warnings.push(alert);
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    warnings,
  };
}
