import React, { useEffect, useRef } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { GlassButton } from './ui/GlassButton.jsx';

export function GoogleSignInButton({
  player,
  onCredential,
  onLogout,
  compact = false,
}) {
  const isNative =
    typeof window !== 'undefined' &&
    (Boolean(window.Capacitor?.isNativePlatform?.()) ||
      Boolean(window.prismElectron?.isElectron));
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const gsiHostRef = useRef(null);

  useEffect(() => {
    if (isNative || !clientId || player?.authProvider === 'google') return;
    let tries = 0;
    const init = () => {
      if (window.google?.accounts?.id && gsiHostRef.current) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (resp) => {
            if (resp?.credential) onCredential?.(resp.credential);
          },
        });
        window.google.accounts.id.renderButton(gsiHostRef.current, {
          theme: 'filled_black',
          size: compact ? 'medium' : 'large',
          shape: 'pill',
          text: 'continue_with',
          width: compact ? 210 : 280,
        });
        return;
      }
      if (tries < 15) {
        tries += 1;
        setTimeout(init, 250);
      }
    };
    init();
  }, [clientId, compact, onCredential, player?.authProvider]);

  if (player?.authProvider === 'google') {
    return (
      <div className="google-connected-row">
        <span className="google-status-pill">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Signed in with Google{player.email ? ` · ${player.email}` : ''}</span>
        </span>
        {onLogout && (
          <GlassButton variant="secondary" onClick={onLogout}>
            <LogOut size={14} />
            <span>Sign out</span>
          </GlassButton>
        )}
      </div>
    );
  }

  if (isNative) {
    return (
      <div className="google-awaiting-pill" role="status">
        Using local/handle profile in the native app (Google Sign-In is available on Web/PWA).
      </div>
    );
  }

  if (!clientId) {
    return (
      <div className="google-awaiting-pill" role="status">
        Google Sign-In awaiting Client ID (Guest mode active)
      </div>
    );
  }

  return (
    <div className="google-btn-wrap">
      <div ref={gsiHostRef} aria-label="Continue with Google" />
    </div>
  );
}
