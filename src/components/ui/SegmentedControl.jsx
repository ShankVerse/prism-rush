import React from 'react';
import { sound } from '../../utils/audio.js';

export function SegmentedControl({
  items,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  className = '',
  silent = false,
}) {
  return (
    <div
      className={`segmented-control ${className}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled}
            className={`segmented-item ${active ? 'active' : ''}`}
            onClick={() => {
              if (disabled || active) return;
              if (!silent) sound.playPop();
              onChange?.(item.id);
            }}
          >
            {Icon && <Icon size={14} aria-hidden="true" />}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
