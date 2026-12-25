import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ScheduleDialogState } from '../components/ScheduleDialog';
import { useToast } from '../components/Toast';
import { getAlertBlockIds, getScheduleAlerts } from '../lib/alerts';
import { createHistory, historyReducer } from '../lib/history';
import type { BlockFormValues } from '../lib/validateBlock';
import { MOCK_BLOCKS, MOCK_SUGGESTIONS, MOCK_TRAVEL_MINUTES } from '../mocks';
import type { CalendarBlock, Day, Suggestion } from '../types/calendar';

export interface ScheduleState {
  blocks: ReadonlyArray<CalendarBlock>;
  suggestions: ReadonlyArray<Suggestion>;
}

const INITIAL_SCHEDULE: ScheduleState = {
  blocks: MOCK_BLOCKS,
  suggestions: MOCK_SUGGESTIONS,
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

export function useSchedule() {
  const [history, dispatch] = useReducer(
    historyReducer<ScheduleState>,
    INITIAL_SCHEDULE,
    createHistory,
  );
  const [dialogState, setDialogState] = useState<ScheduleDialogState>(null);
  const nextBlockIdRef = useRef(1);
  const { showToast } = useToast();
  const { present } = history;

  const alerts = useMemo(
    () => getScheduleAlerts(present.blocks, MOCK_TRAVEL_MINUTES),
    [present.blocks],
  );
  const alertBlockIds = useMemo(() => getAlertBlockIds(alerts), [alerts]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() !== 'z') return;
      if (isEditableElement(event.target)) return;
      event.preventDefault();
      dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function commit(next: ScheduleState, message: string) {
    dispatch({ type: 'push', next });
    showToast({
      message,
      action: { label: 'Deshacer', onAction: () => dispatch({ type: 'undo' }) },
    });
  }

  return {
    blocks: present.blocks,
    suggestions: present.suggestions,
    alerts,
    alertBlockIds,
    dialogState,
    openCreate: () => setDialogState({ mode: 'create' }),
    closeDialog: () => setDialogState(null),
    selectBlock: (block: CalendarBlock) =>
      setDialogState({
        mode: block.kind === 'fixed' ? 'view-fixed' : 'edit',
        block,
      }),
    acceptSuggestion: (id: string) => {
      const sug = present.suggestions.find(
        (s) => s.id === id && s.status === 'pending',
      );
      if (!sug) return;
      commit(
        {
          blocks: [...present.blocks, sug.block],
          suggestions: present.suggestions.map((s) =>
            s.id === id ? { ...s, status: 'accepted' } : s,
          ),
        },
        'Agendado',
      );
    },
    dismissSuggestion: (id: string) => {
      const sug = present.suggestions.find(
        (s) => s.id === id && s.status === 'pending',
      );
      if (!sug) return;
      commit(
        {
          blocks: present.blocks,
          suggestions: present.suggestions.map((s) =>
            s.id === id ? { ...s, status: 'dismissed' } : s,
          ),
        },
        'Descartado',
      );
    },
    openModifySuggestion: (id: string) => {
      const sug = present.suggestions.find(
        (s) => s.id === id && s.status === 'pending',
      );
      if (sug) setDialogState({ mode: 'modify-suggestion', suggestion: sug });
    },
    createBlock: (values: BlockFormValues) => {
      const newBlock: CalendarBlock = {
        id: `blk-manual-${nextBlockIdRef.current++}`,
        kind: 'flexible',
        tag: 6,
        origin: 'manual',
        ...values,
      };
      commit({ ...present, blocks: [...present.blocks, newBlock] }, 'Agregada');
      setDialogState(null);
    },
    editBlock: (block: CalendarBlock, values: BlockFormValues) => {
      commit(
        {
          ...present,
          blocks: present.blocks.map((b) =>
            b.id === block.id ? { ...b, ...values } : b,
          ),
        },
        'Guardado',
      );
      setDialogState(null);
    },
    moveBlock: (blockId: string, day: Day, start: string, end: string) => {
      commit(
        {
          ...present,
          blocks: present.blocks.map((b) =>
            b.id === blockId ? { ...b, day, start, end } : b,
          ),
        },
        'Movido',
      );
    },
    deleteBlock: (blockId: string) => {
      commit(
        { ...present, blocks: present.blocks.filter((b) => b.id !== blockId) },
        'Eliminada',
      );
      setDialogState(null);
    },
    saveModifiedSuggestion: (sug: Suggestion, values: BlockFormValues) => {
      commit(
        {
          blocks: [...present.blocks, { ...sug.block, ...values }],
          suggestions: present.suggestions.map((s) =>
            s.id === sug.id ? { ...s, status: 'modificada' } : s,
          ),
        },
        'Agendado',
      );
      setDialogState(null);
    },
  };
}
