import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { type CalendarBlock, DAY_LABELS } from '../types/calendar';
import { AgentIcon, AlertIcon, GripIcon, LockIcon } from './CalendarIcons';
import styles from './WeekCalendar.module.css';

export interface CalendarBlockCardProps {
  block: CalendarBlock;
  isProposal?: boolean;
  proposalPlace?: string;
  hasAlert?: boolean;
  isDragging?: boolean;
  onSelect?: (block: CalendarBlock) => void;
  onPointerDown?: (
    event: PointerEvent<HTMLElement>,
    block: CalendarBlock,
  ) => void;
  onPointerMove?: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp?: (event: PointerEvent<HTMLElement>) => void;
  onPointerCancel?: () => void;
  consumeJustDragged?: () => boolean;
  style: CSSProperties;
}

export function CalendarBlockCard({
  block,
  isProposal = false,
  proposalPlace,
  hasAlert = false,
  isDragging = false,
  onSelect,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  consumeJustDragged,
  style,
}: CalendarBlockCardProps) {
  const kindClass = isProposal
    ? styles.proposal
    : block.kind === 'fixed'
      ? styles.fixed
      : styles.flexible;
  const interactive = !isProposal && Boolean(onSelect);
  const draggable = !isProposal && block.kind === 'flexible';

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!interactive || !onSelect) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(block);
    }
  }

  function handleClick() {
    if (consumeJustDragged?.()) return;
    if (interactive && onSelect) onSelect(block);
  }

  return (
    <article
      data-tag={isProposal ? undefined : block.tag}
      data-alert={hasAlert ? 'true' : undefined}
      className={`${styles.block} ${kindClass} ${interactive ? styles.interactive : ''} ${isDragging ? styles.dragging : ''}`}
      style={style}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `${block.title}, ${DAY_LABELS[block.day]} ${block.start} a ${block.end}${block.kind === 'fixed' ? ' (solo lectura)' : ''}`
          : undefined
      }
      onClick={interactive ? handleClick : undefined}
      onKeyDown={handleKeyDown}
      onPointerDown={
        draggable && onPointerDown
          ? (event) => onPointerDown(event, block)
          : undefined
      }
      onPointerMove={draggable ? onPointerMove : undefined}
      onPointerUp={draggable ? onPointerUp : undefined}
      onPointerCancel={draggable ? onPointerCancel : undefined}
    >
      <div className={styles.blockHeader}>
        <h3 className={styles.blockTitle}>{block.title}</h3>
        <span className={styles.blockIcons}>
          {hasAlert ? (
            <span
              className={styles.alertIcon}
              role="img"
              aria-label="Tiene un aviso de cruce o traslado"
              title="Aviso de cruce o traslado"
            >
              <AlertIcon />
            </span>
          ) : null}
          <span className={styles.blockIcon}>
            {isProposal ? (
              <AgentIcon />
            ) : block.kind === 'fixed' ? (
              <LockIcon />
            ) : (
              <span
                data-drag-handle="true"
                className={styles.dragHandle}
                role="img"
                aria-label="Mover bloque"
                title="Mover bloque"
              >
                <GripIcon />
              </span>
            )}
          </span>
        </span>
      </div>
      <p className={styles.blockMeta}>
        <span>
          {block.start}–{block.end}
        </span>
        {isProposal && proposalPlace ? <span>{proposalPlace}</span> : null}
        {block.courseCode ? (
          <span className={styles.courseCode}>{block.courseCode}</span>
        ) : null}
      </p>
    </article>
  );
}
