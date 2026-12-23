import React, { memo } from 'react';
import { X, Monitor, Globe, Smartphone, Download, ExternalLink } from 'lucide-react';
import { GlassModal } from './ui/GlassModal.jsx';
import { GlassButton } from './ui/GlassButton.jsx';

const WINDOWS_PORTABLE_URL =
  'https://github.com/ShankVerse/prism-rush/releases/latest/download/Prism-Rush-Portable.exe';
const ANDROID_APK_URL =
  'https://github.com/ShankVerse/prism-rush/releases/latest/download/Prism-Rush-Android.apk';
const RELEASES_LATEST_URL =
  'https://github.com/ShankVerse/prism-rush/releases/latest';

export const DownloadsModal = memo(function DownloadsModal({
  open,
  onClose,
  installPrompt,
  onInstallPwa,
}) {
  return (
    <GlassModal open={open} onClose={onClose} labelledBy="downloads-dialog-title">
      <div className="dialog-header">
        <div>
          <h2 id="downloads-dialog-title">Get Prism Rush</h2>
          <p className="dialog-subtitle">
            Play on Windows Desktop, install as a Web App, or grab the Android build.
          </p>
        </div>
        <GlassButton variant="icon" aria-label="Close downloads" onClick={onClose}>
          <X size={18} />
        </GlassButton>
      </div>

      <div className="downloads-grid">
        <div className="download-card">
          <div className="download-icon" aria-hidden="true">
            <Monitor size={22} />
          </div>
          <h3>Windows Desktop (.exe)</h3>
          <p>Offline play + permanent local SQLite saves stored in your Windows user folder.</p>
          <a
            href={WINDOWS_PORTABLE_URL}
            className="glass-btn glass-btn--primary download-link"
            target="_blank"
            rel="noreferrer"
          >
            <span className="glass-btn-content">
              <Download size={15} />
              <span>Download Portable .exe</span>
            </span>
          </a>
          <a
            href={RELEASES_LATEST_URL}
            className="fallback-link"
            target="_blank"
            rel="noreferrer"
          >
            All releases (Setup installer) <ExternalLink size={12} />
          </a>
        </div>

        <div className="download-card">
          <div className="download-icon" aria-hidden="true">
            <Globe size={22} />
          </div>
          <h3>Install Web App (PWA)</h3>
          <p>Standalone window, offline app-shell cache, and instant launch from your dock/home screen.</p>
          {installPrompt ? (
            <GlassButton variant="primary" onClick={onInstallPwa}>
              <Download size={15} />
              <span>Install App Now</span>
            </GlassButton>
          ) : (
            <div className="pwa-hint">
              Chrome/Edge: click the <strong>Install</strong> icon in the address bar.
              iOS Safari: tap <strong>Share → Add to Home Screen</strong>.
            </div>
          )}
        </div>

        <div className="download-card">
          <div className="download-icon" aria-hidden="true">
            <Smartphone size={22} />
          </div>
          <h3>Android App (.apk)</h3>
          <p>Native Capacitor build with touch-tuned controls and haptic feedback.</p>
          <a
            href={ANDROID_APK_URL}
            className="glass-btn glass-btn--primary download-link"
            target="_blank"
            rel="noreferrer"
          >
            <span className="glass-btn-content">
              <Download size={15} />
              <span>Download Android .apk</span>
            </span>
          </a>
          <span className="pwa-hint">
            Android 8+ • Enable “Install unknown apps” when installing APK
          </span>
        </div>
      </div>
    </GlassModal>
  );
});
