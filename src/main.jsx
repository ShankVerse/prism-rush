import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/glass.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register PWA Service Worker on Web production only (skip inside Electron/Capacitor)
const isNative =
  Boolean(window.Capacitor?.isNativePlatform?.()) ||
  Boolean(window.prismElectron?.isElectron);

if (!isNative && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
