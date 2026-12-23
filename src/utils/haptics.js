// Cross-platform light haptic feedback: Capacitor Haptics on Android/iOS, Web vibrate fallback
export function triggerLightHaptic() {
  if (typeof window === 'undefined') return;
  try {
    const capHaptics = window.Capacitor?.Plugins?.Haptics;
    if (window.Capacitor?.isNativePlatform?.() && capHaptics?.impact) {
      capHaptics.impact({ style: 'LIGHT' }).catch(() => {});
      return;
    }
  } catch {
    // ignore native plugin errors
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(10);
    } catch {
      // ignore restricted contexts
    }
  }
}
