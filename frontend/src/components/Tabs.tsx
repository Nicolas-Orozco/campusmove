import { type KeyboardEvent, useRef } from 'react';
import styles from './Tabs.module.css';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: TabsProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const classes = [styles.tablist, className].filter(Boolean).join(' ');

  function moveFocus(startIndex: number, step: 1 | -1) {
    const count = items.length;
    if (count === 0) return;

    for (let offset = 1; offset <= count; offset++) {
      const nextIndex = (startIndex + step * offset + count) % count;
      const nextItem = items[nextIndex];
      if (nextItem && !nextItem.disabled) {
        onChange(nextItem.id);
        tabRefs.current[nextIndex]?.focus();
        return;
      }
    }
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveFocus(index, 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveFocus(index, -1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      moveFocus(items.length - 1, 1);
    } else if (event.key === 'End') {
      event.preventDefault();
      moveFocus(0, -1);
    }
  }

  return (
    <div role="tablist" aria-label={ariaLabel} className={classes}>
      {items.map((item, index) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            disabled={item.disabled}
            className={styles.tab}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
