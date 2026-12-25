import {
  CAMPUS_LABELS,
  type CalendarBlock,
  DAYS,
  DAY_LABELS,
  type TravelMatrix,
} from '../types/calendar';
import { findOverlaps } from './overlaps';
import { toMinutes } from './time';
import { checkTransfer } from './transfers';

export interface ScheduleAlert {
  id: string;
  kind: 'overlap' | 'transfer';
  message: string;
  blockIds: ReadonlyArray<string>;
}

/**
 * Computes actionable overlap and impossible-transfer alerts for a schedule.
 */
export function getScheduleAlerts(
  blocks: ReadonlyArray<CalendarBlock>,
  matrix: TravelMatrix,
): ScheduleAlert[] {
  const alerts: ScheduleAlert[] = [];

  for (const overlap of findOverlaps(blocks)) {
    alerts.push({
      id: `overlap-${overlap.a.id}-${overlap.b.id}`,
      kind: 'overlap',
      message: `Se cruzan ${overlap.a.title} y ${overlap.b.title} el ${DAY_LABELS[overlap.day]} (${overlap.start}–${overlap.end}). Mueve o edita uno de los bloques.`,
      blockIds: [overlap.a.id, overlap.b.id],
    });
  }

  for (const day of DAYS) {
    const dayBlocks = blocks
      .filter((block) => block.day === day)
      .sort(
        (a, b) =>
          toMinutes(a.start) - toMinutes(b.start) ||
          toMinutes(a.end) - toMinutes(b.end),
      );

    for (let i = 0; i < dayBlocks.length - 1; i++) {
      const prev = dayBlocks[i];
      const next = dayBlocks[i + 1];
      if (toMinutes(next.start) < toMinutes(prev.end)) continue;

      const check = checkTransfer(prev, next, matrix);
      if (!check.feasible && prev.campus && next.campus) {
        const fromLabel = CAMPUS_LABELS[prev.campus];
        const toLabel = CAMPUS_LABELS[next.campus];
        alerts.push({
          id: `transfer-${prev.id}-${next.id}`,
          kind: 'transfer',
          message: `No llegas de ${fromLabel} a ${toLabel} entre ${prev.title} y ${next.title}: ${check.availableMinutes} min libres, ${check.requiredMinutes} de traslado. Separa los bloques o cambia el campus.`,
          blockIds: [prev.id, next.id],
        });
      }
    }
  }

  return alerts;
}

export function getAlertBlockIds(
  alerts: ReadonlyArray<ScheduleAlert>,
): Set<string> {
  const ids = new Set<string>();
  for (const alert of alerts) {
    for (const id of alert.blockIds) {
      ids.add(id);
    }
  }
  return ids;
}
