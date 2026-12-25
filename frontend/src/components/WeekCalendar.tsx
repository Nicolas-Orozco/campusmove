import { useState } from 'react';
import { fromMinutes } from '../lib/time';
import {
  type CalendarBlock,
  DAYS,
  DAY_LABELS,
  type Day,
  type Suggestion,
} from '../types/calendar';
import { Tabs } from './Tabs';
import styles from './WeekCalendar.module.css';
import {
  DAY_START_MIN,
  SLOT_COUNT,
  SLOT_MINUTES,
  WeekCalendarDay,
} from './WeekCalendarDay';

const TIME_SLOTS = Array.from({ length: SLOT_COUNT }, (_, index) => {
  const minutes = DAY_START_MIN + index * SLOT_MINUTES;
  return {
    minutes,
    label: minutes % 60 === 0 ? fromMinutes(minutes) : '',
    isHour: minutes % 60 === 0,
  };
});

const DAY_TABS = DAYS.map((day) => ({ id: day, label: DAY_LABELS[day] }));

export interface WeekCalendarProps {
  blocks: ReadonlyArray<CalendarBlock>;
  suggestions?: ReadonlyArray<Suggestion>;
  alertBlockIds?: ReadonlySet<string>;
  onSelectBlock?: (block: CalendarBlock) => void;
}

const EMPTY_ALERT_IDS: ReadonlySet<string> = new Set();

export function WeekCalendar({
  blocks,
  suggestions = [],
  alertBlockIds = EMPTY_ALERT_IDS,
  onSelectBlock,
}: WeekCalendarProps) {
  const [activeDay, setActiveDay] = useState<Day>('LU');
  const pendingSuggestions = suggestions.filter(
    (item) => item.status === 'pending',
  );

  return (
    <div className={styles.wrapper}>
      <div className={styles.mobileTabs}>
        <Tabs
          items={DAY_TABS}
          value={activeDay}
          onChange={setActiveDay}
          ariaLabel="Seleccionar día"
        />
      </div>

      <div className={styles.calendarFrame}>
        <div className={styles.headerRow}>
          <div className={styles.cornerCell} aria-hidden="true" />
          {DAYS.map((day) => (
            <div
              key={day}
              data-active={day === activeDay}
              className={styles.dayHeader}
            >
              {DAY_LABELS[day]}
            </div>
          ))}
        </div>

        <div className={styles.gridBody}>
          <div className={styles.timeColumn} aria-hidden="true">
            {TIME_SLOTS.map((slot) => (
              <div key={slot.minutes} className={styles.timeSlot}>
                {slot.label}
              </div>
            ))}
          </div>

          {DAYS.map((day) => (
            <WeekCalendarDay
              key={day}
              day={day}
              active={day === activeDay}
              blocks={blocks}
              proposals={pendingSuggestions}
              alertBlockIds={alertBlockIds}
              slotFlags={TIME_SLOTS}
              onSelectBlock={onSelectBlock}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
