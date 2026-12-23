import React, { useCallback, useRef } from 'react';
import { sound } from '../../utils/audio.js';

export function GlassButton({
  variant = 'secondary',
  className = '',
  silent = false,
  haptic = true,
  onPointerDown,
  onPointerMove,
  onClick,
  type = 'button',
  disabled = false,
  children,
  ...rest
}) {
  const btnRef = useRef(null);

  const updatePointerHighlight = useCallback((e) => {
    const el = btnRef.current;
    if (!el || disabled) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--px', `${px.toFixed(1)}%`);
    el.style.setProperty('--py', `${py.toFixed(1)}%`);
  }, [disabled]);

  const handlePointerDown = (e) => {
    updatePointerHighlight(e);
    if (!disabled) {
      if (!silent) sound.playPop();
      if (haptic && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(10);
        } catch {
          // ignore vibration errors on restricted contexts
        }
      }
    }
    onPointerDown?.(e);
  };

  const handlePointerMove = (e) => {
    updatePointerHighlight(e);
    onPointerMove?.(e);
  };

  return (
    <button
      ref={btnRef}
      type={type}
      disabled={disabled}
      className={`glass-btn glass-btn--${variant} ${className}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onClick={onClick}
      {...rest}
    >
      <span className="glass-btn-shine" aria-hidden="true" />
      <span className="glass-btn-content">{children}</span>
    </button>
  );
}
