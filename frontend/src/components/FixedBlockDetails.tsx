import {
  CAMPUS_LABELS,
  type CalendarBlock,
  DAY_LABELS,
} from '../types/calendar';
import { Button } from './Button';
import { LockIcon } from './CalendarIcons';
import styles from './FixedBlockDetails.module.css';

export interface FixedBlockDetailsProps {
  block: CalendarBlock;
  onClose: () => void;
}

export function FixedBlockDetails({ block, onClose }: FixedBlockDetailsProps) {
  return (
    <div className={styles.details}>
      <dl className={styles.list}>
        {block.courseCode ? (
          <>
            <dt className={styles.term}>Código</dt>
            <dd className={`${styles.value} ${styles.code}`}>
              {block.courseCode}
            </dd>
          </>
        ) : null}
        <dt className={styles.term}>Horario</dt>
        <dd className={styles.value}>
          {DAY_LABELS[block.day]} {block.start}–{block.end}
        </dd>
        {block.campus ? (
          <>
            <dt className={styles.term}>Campus</dt>
            <dd className={styles.value}>{CAMPUS_LABELS[block.campus]}</dd>
          </>
        ) : null}
      </dl>
      <p className={styles.note}>
        <LockIcon />
        <span>Las sesiones fijas son de solo lectura.</span>
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </div>
  );
}
