import type { CSSProperties, KeyboardEvent } from 'react';
import { type CalendarBlock, DAY_LABELS } from '../types/calendar';
import { AgentIcon, AlertIcon, GripIcon, LockIcon } from './CalendarIcons';
import styles from './WeekCalendar.module.css';

export interface CalendarBlockCardProps {
  block: CalendarBlock;
  isProposal?: boolean;
  hasAlert?: boolean;
  onSelect?: (block: CalendarBlock) => void;
  style: CSSProperties;
}

export function CalendarBlockCard({
  block,
  isProposal = false,
  hasAlert = false,
  onSelect,
  style,
}: CalendarBlockCardProps) {
  const kindClass = isProposal
    ? styles.proposal
    : block.kind === 'fixed'
      ? styles.fixed
      : styles.flexible;
  const interactive = !isProposal && Boolean(onSelect);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!interactive || !onSelect) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(block);
    }
  }

  return (
    <article
      data-tag={isProposal ? undefined : block.tag}
      data-alert={hasAlert ? 'true' : undefined}
      className={`${styles.block} ${kindClass} ${interactive ? styles.interactive : ''}`}
      style={style}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `${block.title}, ${DAY_LABELS[block.day]} ${block.start} a ${block.end}${block.kind === 'fixed' ? ' (solo lectura)' : ''}`
          : undefined
      }
      onClick={interactive && onSelect ? () => onSelect(block) : undefined}
      onKeyDown={handleKeyDown}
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
              <GripIcon />
            )}
          </span>
        </span>
      </div>
      <p className={styles.blockMeta}>
        <span>
          {block.start}–{block.end}
        </span>
        {block.courseCode ? (
          <span className={styles.courseCode}>{block.courseCode}</span>
        ) : null}
      </p>
    </article>
  );
}
