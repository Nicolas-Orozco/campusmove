import { describe, expect, it } from 'vitest';
import { canRedo, canUndo, createHistory, historyReducer } from './history';

describe('historyReducer', () => {
  it('returns the same state when undoing without history', () => {
    const initial = createHistory(1);
    const next = historyReducer(initial, { type: 'undo' });
    expect(next).toBe(initial);
    expect(canUndo(next)).toBe(false);
  });

  it('returns the same state when redoing without future', () => {
    const initial = createHistory(1);
    const next = historyReducer(initial, { type: 'redo' });
    expect(next).toBe(initial);
    expect(canRedo(next)).toBe(false);
  });

  it('pushes, undoes, and redoes states cleanly', () => {
    const s0 = createHistory('a');
    const s1 = historyReducer(s0, { type: 'push', next: 'b' });
    const s2 = historyReducer(s1, { type: 'push', next: 'c' });

    expect(s2).toEqual({ past: ['a', 'b'], present: 'c', future: [] });
    expect(canUndo(s2)).toBe(true);

    const undone = historyReducer(s2, { type: 'undo' });
    expect(undone).toEqual({ past: ['a'], present: 'b', future: ['c'] });
    expect(canRedo(undone)).toBe(true);

    const redone = historyReducer(undone, { type: 'redo' });
    expect(redone).toEqual({ past: ['a', 'b'], present: 'c', future: [] });
  });

  it('clears future when a new state is pushed after undo', () => {
    const s0 = createHistory(1);
    const s1 = historyReducer(s0, { type: 'push', next: 2 });
    const undone = historyReducer(s1, { type: 'undo' });
    const branched = historyReducer(undone, { type: 'push', next: 3 });

    expect(branched).toEqual({ past: [1], present: 3, future: [] });
    expect(canRedo(branched)).toBe(false);
  });

  it('resets past and future with reset action', () => {
    const s0 = createHistory(1);
    const s1 = historyReducer(s0, { type: 'push', next: 2 });
    expect(historyReducer(s1, { type: 'reset', present: 99 })).toEqual({
      past: [],
      present: 99,
      future: [],
    });
  });
});
