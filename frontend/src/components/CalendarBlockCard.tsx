import type { CSSProperties } from 'react';
import type { CalendarBlock } from '../types/calendar';
import { AgentIcon, AlertIcon, GripIcon, LockIcon } from './CalendarIcons';
import styles from './WeekCalendar.module.css';

export interface CalendarBlockCardProps {
  block: CalendarBlock;
  isProposal?: boolean;
  hasAlert?: boolean;
  style: CSSProperties;
}

export function CalendarBlockCard({
  block,
  isProposal = false,
  hasAlert = false,
  style,
}: CalendarBlockCardProps) {
  const kindClass = isProposal
    ? styles.proposal
    : block.kind === 'fixed'
      ? styles.fixed
      : styles.flexible;

  return (
    <article
      data-tag={isProposal ? undefined : block.tag}
      data-alert={hasAlert ? 'true' : undefined}
      className={`${styles.block} ${kindClass}`}
      style={style}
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
