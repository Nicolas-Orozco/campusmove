import type { PointerEvent } from 'react';
import type { DragPreview } from '../hooks/useBlockDrag';
import { getFreeSlots } from '../lib/freeSlots';
import { formatFreeHours, toMinutes } from '../lib/time';
import type { CalendarBlock, Day, Suggestion } from '../types/calendar';
import { CalendarBlockCard } from './CalendarBlockCard';
import { AlertIcon } from './CalendarIcons';
import styles from './WeekCalendar.module.css';

export const DAY_START = '07:00';
export const DAY_END = '22:00';
export const DAY_START_MIN = toMinutes(DAY_START);
export const SLOT_MINUTES = 30;
export const SLOT_COUNT = (toMinutes(DAY_END) - DAY_START_MIN) / SLOT_MINUTES;

function getVerticalStyle(start: string, end: string) {
  const topSlots = (toMinutes(start) - DAY_START_MIN) / SLOT_MINUTES;
  const spanSlots = Math.max(
    1,
    (toMinutes(end) - toMinutes(start)) / SLOT_MINUTES,
  );
  return {
    top: `calc(${topSlots} * var(--row-h) + 1px)`,
    height: `calc(${spanSlots} * var(--row-h) - 2px)`,
  };
}

export interface WeekCalendarDayProps {
  day: Day;
  active: boolean;
  blocks: ReadonlyArray<CalendarBlock>;
  proposals: ReadonlyArray<Suggestion>;
  alertBlockIds: ReadonlySet<string>;
  slotFlags: ReadonlyArray<{ minutes: number; isHour: boolean }>;
  draggingBlockId: string | null;
  dragPreview: DragPreview | null;
  onSelectBlock?: (block: CalendarBlock) => void;
  onPointerDown: (
    event: PointerEvent<HTMLElement>,
    block: CalendarBlock,
  ) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel: () => void;
  consumeJustDragged: () => boolean;
}

export function WeekCalendarDay({
  day,
  active,
  blocks,
  proposals,
  alertBlockIds,
  slotFlags,
  draggingBlockId,
  dragPreview,
  onSelectBlock,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  consumeJustDragged,
}: WeekCalendarDayProps) {
  const dayBlocks = blocks.filter((block) => block.day === day);
  const dayProposals = proposals.filter((item) => item.block.day === day);
  const longFreeSlots = getFreeSlots(blocks, day, DAY_START, DAY_END).filter(
    (slot) => slot.isLong,
  );
  const showPreview = dragPreview && dragPreview.day === day;

  return (
    <div data-active={active} className={styles.dayColumn}>
      {slotFlags.map((slot) => (
        <div
          key={slot.minutes}
          className={slot.isHour ? styles.slotLineHour : styles.slotLineHalf}
          aria-hidden="true"
        />
      ))}

      {longFreeSlots.map((slot) => (
        <div
          key={`${slot.start}-${slot.end}`}
          className={styles.freeLabel}
          style={{
            top: `calc(${(toMinutes(slot.start) - DAY_START_MIN) / SLOT_MINUTES} * var(--row-h) + 2px)`,
          }}
        >
          {formatFreeHours(slot.durationMinutes)}
        </div>
      ))}

      {dayBlocks.map((block) => (
        <CalendarBlockCard
          key={block.id}
          block={block}
          hasAlert={alertBlockIds.has(block.id)}
          isDragging={draggingBlockId === block.id}
          onSelect={onSelectBlock}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          consumeJustDragged={consumeJustDragged}
          style={getVerticalStyle(block.start, block.end)}
        />
      ))}

      {dayProposals.map((suggestion) => (
        <CalendarBlockCard
          key={suggestion.id}
          block={suggestion.block}
          isProposal
          style={getVerticalStyle(suggestion.block.start, suggestion.block.end)}
        />
      ))}

      {showPreview ? (
        <div
          data-conflict={dragPreview.hasConflict ? 'true' : undefined}
          className={`${styles.block} ${styles.dragPreview}`}
          style={getVerticalStyle(dragPreview.start, dragPreview.end)}
          aria-hidden="true"
        >
          <div className={styles.blockHeader}>
            <span className={styles.blockTitle}>{dragPreview.block.title}</span>
            {dragPreview.hasConflict ? (
              <span className={styles.alertIcon}>
                <AlertIcon />
              </span>
            ) : null}
          </div>
          <p className={styles.blockMeta}>
            <span>
              {dragPreview.start}–{dragPreview.end}
            </span>
            {dragPreview.conflictLabel ? (
              <span className={styles.conflictTag}>
                {dragPreview.conflictLabel}
              </span>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}
