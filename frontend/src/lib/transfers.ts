import type { CalendarBlock, TravelMatrix } from '../types/calendar';
import { toMinutes } from './time';

export type TransferReason =
  | 'ok'
  | 'different-day'
  | 'same-campus'
  | 'remote'
  | 'missing-campus'
  | 'insufficient-time';

export interface TransferCheck {
  feasible: boolean;
  availableMinutes: number;
  requiredMinutes: number;
  deficitMinutes: number;
  reason: TransferReason;
}

/**
 * Checks whether moving from `prev` to `next` is feasible given a campus travel matrix.
 */
export function checkTransfer(
  prev: CalendarBlock,
  next: CalendarBlock,
  matrix: TravelMatrix,
): TransferCheck {
  if (prev.day !== next.day) {
    return {
      feasible: true,
      availableMinutes: 0,
      requiredMinutes: 0,
      deficitMinutes: 0,
      reason: 'different-day',
    };
  }

  const availableMinutes = toMinutes(next.start) - toMinutes(prev.end);

  if (!prev.campus || !next.campus) {
    return {
      feasible: true,
      availableMinutes,
      requiredMinutes: 0,
      deficitMinutes: 0,
      reason: 'missing-campus',
    };
  }

  if (prev.campus === 'virtual' || next.campus === 'virtual') {
    return {
      feasible: true,
      availableMinutes,
      requiredMinutes: 0,
      deficitMinutes: 0,
      reason: 'remote',
    };
  }

  if (prev.campus === next.campus) {
    return {
      feasible: true,
      availableMinutes,
      requiredMinutes: 0,
      deficitMinutes: 0,
      reason: 'same-campus',
    };
  }

  const requiredMinutes = matrix[prev.campus]?.[next.campus] ?? 0;
  const deficitMinutes = Math.max(0, requiredMinutes - availableMinutes);

  return {
    feasible: deficitMinutes === 0,
    availableMinutes,
    requiredMinutes,
    deficitMinutes,
    reason: deficitMinutes > 0 ? 'insufficient-time' : 'ok',
  };
}
