export interface HistoryState<T> {
  past: ReadonlyArray<T>;
  present: T;
  future: ReadonlyArray<T>;
}

export type HistoryAction<T> =
  | { type: 'push'; next: T }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; present: T };

export function createHistory<T>(present: T): HistoryState<T> {
  return {
    past: [],
    present,
    future: [],
  };
}

export function canUndo<T>(state: HistoryState<T>): boolean {
  return state.past.length > 0;
}

export function canRedo<T>(state: HistoryState<T>): boolean {
  return state.future.length > 0;
}

/**
 * Pure undo/redo reducer managing `past`, `present`, and `future`.
 */
export function historyReducer<T>(
  state: HistoryState<T>,
  action: HistoryAction<T>,
): HistoryState<T> {
  switch (action.type) {
    case 'push':
      return {
        past: [...state.past, state.present],
        present: action.next,
        future: [],
      };
    case 'undo': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
      };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      const [next, ...restFuture] = state.future;
      return {
        past: [...state.past, state.present],
        present: next,
        future: restFuture,
      };
    }
    case 'reset':
      return createHistory(action.present);
  }
}
