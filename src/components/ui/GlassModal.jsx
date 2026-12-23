import React, { useEffect, useRef } from 'react';

export function GlassModal({
  open,
  onClose,
  labelledBy,
  className = '',
  children,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current) {
      onClose?.();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className={`glass-dialog ${className}`.trim()}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <div className="dialog-inner">{children}</div>
    </dialog>
  );
}
