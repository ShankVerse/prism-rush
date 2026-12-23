import React from 'react';

export function GlassPanel({
  as: Tag = 'div',
  variant = 'card',
  className = '',
  children,
  ...rest
}) {
  return (
    <Tag className={`glass-panel glass-panel--${variant} ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}
