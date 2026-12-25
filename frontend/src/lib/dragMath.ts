import type { Day } from '../types/calendar';
import { fromMinutes, toMinutes } from './time';

export const DEFAULT_DAY_START_MIN = toMinutes('07:00');
export const DEFAULT_DAY_END_MIN = toMinutes('22:00');
export const DEFAULT_SNAP_MINUTES = 30;
export const DRAG_THRESHOLD_PX = 4;

export interface DropCalculationInput {
  pointerX: number;
  pointerY: number;
  grabOffsetY: number;
  gridLeft: number;
  gridWidth: number;
  gridTop: number;
  rowHeight: number;
  durationMinutes: number;
  visibleDays: ReadonlyArray<Day>;
  dayStartMin?: number;
  dayEndMin?: number;
  snapMinutes?: number;
}

export interface DropTarget {
  day: Day;
  start: string;
  end: string;
}

/**
 * Maps a pointer position on the calendar grid to a snapped day and time slot,
 * preserving duration and clamping inside [dayStartMin, dayEndMin].
 */
export function calculateDropTarget(input: DropCalculationInput): DropTarget {
  const {
    pointerX,
    pointerY,
    grabOffsetY,
    gridLeft,
    gridWidth,
    gridTop,
    rowHeight,
    durationMinutes,
    visibleDays,
    dayStartMin = DEFAULT_DAY_START_MIN,
    dayEndMin = DEFAULT_DAY_END_MIN,
    snapMinutes = DEFAULT_SNAP_MINUTES,
  } = input;

  if (visibleDays.length === 0) {
    throw new Error('visibleDays no puede estar vacío.');
  }

  const columnWidth = gridWidth / visibleDays.length;
  const rawDayIndex =
    columnWidth > 0 ? Math.floor((pointerX - gridLeft) / columnWidth) : 0;
  const dayIndex = Math.max(0, Math.min(visibleDays.length - 1, rawDayIndex));

  const safeRowHeight = rowHeight > 0 ? rowHeight : 1;
  const relativeY = pointerY - grabOffsetY - gridTop;
  const rawOffsetMinutes = (relativeY / safeRowHeight) * snapMinutes;
  const snappedOffset =
    Math.round(rawOffsetMinutes / snapMinutes) * snapMinutes;

  const maxStartMin = Math.max(dayStartMin, dayEndMin - durationMinutes);
  const startMin = Math.max(
    dayStartMin,
    Math.min(maxStartMin, dayStartMin + snappedOffset),
  );
  const endMin = Math.min(dayEndMin, startMin + durationMinutes);

  return {
    day: visibleDays[dayIndex],
    start: fromMinutes(startMin),
    end: fromMinutes(endMin),
  };
}

export function shouldStartDrag(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  thresholdPx = DRAG_THRESHOLD_PX,
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) >= thresholdPx;
}
