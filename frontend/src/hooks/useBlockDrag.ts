import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { getScheduleAlerts } from '../lib/alerts';
import { calculateDropTarget, shouldStartDrag } from '../lib/dragMath';
import { toMinutes } from '../lib/time';
import {
  type CalendarBlock,
  DAYS,
  type Day,
  type TravelMatrix,
} from '../types/calendar';

export interface DragPreview {
  block: CalendarBlock;
  day: Day;
  start: string;
  end: string;
  hasConflict: boolean;
  conflictLabel?: string;
}

interface ActiveDragSession {
  pointerId: number;
  block: CalendarBlock;
  durationMinutes: number;
  startX: number;
  startY: number;
  grabOffsetY: number;
  moved: boolean;
  element: HTMLElement;
}

export interface UseBlockDragOptions {
  blocks: ReadonlyArray<CalendarBlock>;
  travelMatrix: TravelMatrix;
  activeDay: Day;
  onMoveBlock?: (blockId: string, day: Day, start: string, end: string) => void;
}

export function useBlockDrag({
  blocks,
  travelMatrix,
  activeDay,
  onMoveBlock,
}: UseBlockDragOptions) {
  const daysContainerRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<ActiveDragSession | null>(null);
  const justDraggedRef = useRef(false);
  const [preview, setPreview] = useState<DragPreview | null>(null);

  function clearSession() {
    const session = sessionRef.current;
    if (session?.element.hasPointerCapture(session.pointerId)) {
      session.element.releasePointerCapture(session.pointerId);
    }
    sessionRef.current = null;
    setPreview(null);
  }

  useEffect(() => {
    if (!preview) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        clearSession();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  function computePreview(
    session: ActiveDragSession,
    clientX: number,
    clientY: number,
  ): DragPreview | null {
    const container = daysContainerRef.current;
    if (!container) return null;

    const rect = container.getBoundingClientRect();
    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    const visibleDays: ReadonlyArray<Day> = isMobile ? [activeDay] : DAYS;
    const rowHeight = rect.height / 30;

    const target = calculateDropTarget({
      pointerX: clientX,
      pointerY: clientY,
      grabOffsetY: session.grabOffsetY,
      gridLeft: rect.left,
      gridWidth: rect.width,
      gridTop: rect.top,
      rowHeight,
      durationMinutes: session.durationMinutes,
      visibleDays,
    });

    const candidate: CalendarBlock = {
      ...session.block,
      day: target.day,
      start: target.start,
      end: target.end,
    };
    const others = blocks.filter((item) => item.id !== session.block.id);
    const alerts = getScheduleAlerts([...others, candidate], travelMatrix);
    const ownAlerts = alerts.filter((alert) =>
      alert.blockIds.includes(candidate.id),
    );
    const hasConflict = ownAlerts.length > 0;
    const conflictLabel = ownAlerts.some((alert) => alert.kind === 'overlap')
      ? 'Cruce'
      : ownAlerts.length > 0
        ? 'Traslado'
        : undefined;

    return {
      block: session.block,
      day: target.day,
      start: target.start,
      end: target.end,
      hasConflict,
      conflictLabel,
    };
  }

  function onPointerDown(
    event: PointerEvent<HTMLElement>,
    block: CalendarBlock,
  ) {
    if (!onMoveBlock || block.kind !== 'flexible') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const isCoarse =
      event.pointerType !== 'mouse' ||
      window.matchMedia('(pointer: coarse)').matches;
    if (isCoarse) {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-drag-handle="true"]')) return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const session: ActiveDragSession = {
      pointerId: event.pointerId,
      block,
      durationMinutes: Math.max(
        30,
        toMinutes(block.end) - toMinutes(block.start),
      ),
      startX: event.clientX,
      startY: event.clientY,
      grabOffsetY: event.clientY - rect.top,
      moved: false,
      element: event.currentTarget,
    };
    sessionRef.current = session;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    if (!session.moved) {
      if (
        !shouldStartDrag(
          session.startX,
          session.startY,
          event.clientX,
          event.clientY,
        )
      ) {
        return;
      }
      session.moved = true;
    }

    const nextPreview = computePreview(session, event.clientX, event.clientY);
    if (nextPreview) setPreview(nextPreview);
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const finalPreview = session.moved
      ? computePreview(session, event.clientX, event.clientY)
      : null;
    const wasMoved = session.moved;
    clearSession();

    if (wasMoved) {
      justDraggedRef.current = true;
      window.setTimeout(() => {
        justDraggedRef.current = false;
      }, 0);
    }

    if (
      finalPreview &&
      onMoveBlock &&
      (finalPreview.day !== session.block.day ||
        finalPreview.start !== session.block.start ||
        finalPreview.end !== session.block.end)
    ) {
      onMoveBlock(
        session.block.id,
        finalPreview.day,
        finalPreview.start,
        finalPreview.end,
      );
    }
  }

  function onPointerCancel() {
    clearSession();
  }

  function consumeJustDragged(): boolean {
    if (!justDraggedRef.current) return false;
    justDraggedRef.current = false;
    return true;
  }

  return {
    daysContainerRef,
    dragPreview: preview,
    draggingBlockId: preview?.block.id ?? null,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    consumeJustDragged,
  };
}
