import { describe, expect, it } from 'vitest';
import { calculateDropTarget, shouldStartDrag } from './dragMath';

const BASE_INPUT = {
  gridLeft: 0,
  gridWidth: 600,
  gridTop: 0,
  rowHeight: 28,
  grabOffsetY: 0,
  durationMinutes: 90,
  visibleDays: ['LU', 'MA', 'MI', 'JU', 'VI', 'SA'] as const,
};

describe('calculateDropTarget', () => {
  it('snaps to the nearest 30-minute row and preserves duration', () => {
    // 2.4 rows ≈ 08:12 -> snaps to row 2 (08:00), duration 90m -> 09:30
    expect(
      calculateDropTarget({
        ...BASE_INPUT,
        pointerX: 150,
        pointerY: 2.4 * 28,
      }),
    ).toEqual({ day: 'MA', start: '08:00', end: '09:30' });

    // 2.6 rows ≈ 08:18 -> snaps to row 3 (08:30), duration 90m -> 10:00
    expect(
      calculateDropTarget({
        ...BASE_INPUT,
        pointerX: 250,
        pointerY: 2.6 * 28,
      }),
    ).toEqual({ day: 'MI', start: '08:30', end: '10:00' });
  });

  it('clamps to 07:00 start and 22:00 end while keeping duration intact', () => {
    expect(
      calculateDropTarget({
        ...BASE_INPUT,
        pointerX: -50,
        pointerY: -120,
      }),
    ).toEqual({ day: 'LU', start: '07:00', end: '08:30' });

    expect(
      calculateDropTarget({
        ...BASE_INPUT,
        pointerX: 999,
        pointerY: 2000,
      }),
    ).toEqual({ day: 'SA', start: '20:30', end: '22:00' });
  });

  it('accounts for grabOffsetY so the block stays anchored under the pointer', () => {
    // Pointer at row 5, grabbed 1 row below top -> block starts at row 4 (09:00)
    expect(
      calculateDropTarget({
        ...BASE_INPUT,
        pointerX: 50,
        pointerY: 5 * 28,
        grabOffsetY: 28,
      }),
    ).toEqual({ day: 'LU', start: '09:00', end: '10:30' });
  });

  it('keeps drag inside the single visible day on mobile', () => {
    expect(
      calculateDropTarget({
        ...BASE_INPUT,
        visibleDays: ['JU'],
        gridWidth: 300,
        pointerX: 280,
        pointerY: 4 * 28,
      }),
    ).toEqual({ day: 'JU', start: '09:00', end: '10:30' });
  });
});

describe('shouldStartDrag', () => {
  it('ignores tiny pointer jitter below threshold and triggers once exceeded', () => {
    expect(shouldStartDrag(10, 10, 12, 11)).toBe(false);
    expect(shouldStartDrag(10, 10, 15, 10)).toBe(true);
  });
});
