import type { ButtonHTMLAttributes, MouseEvent } from 'react';
import styles from './Chip.module.css';

export interface ChipProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed'> {
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
}

export function Chip({
  selected = false,
  onSelectedChange,
  onClick,
  type = 'button',
  className,
  ...props
}: ChipProps) {
  const classes = [styles.chip, className].filter(Boolean).join(' ');

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event);
    if (!event.defaultPrevented) {
      onSelectedChange?.(!selected);
    }
  }

  return (
    <button
      type={type}
      aria-pressed={selected}
      className={classes}
      onClick={handleClick}
      {...props}
    />
  );
}
