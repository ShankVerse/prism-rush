import React from 'react';
import { Diamond, Sparkles, Star, AlertTriangle, Sun, Clock } from 'lucide-react';

export function PrismGlyph({ kind }) {
  if (kind === 'gold') {
    return <Star size={28} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />;
  }
  if (kind === 'echo') {
    return <Sparkles size={27} strokeWidth={2.2} aria-hidden="true" />;
  }
  if (kind === 'nova') {
    return <Sun size={27} strokeWidth={2.2} aria-hidden="true" />;
  }
  if (kind === 'chrono') {
    return <Clock size={26} strokeWidth={2.2} aria-hidden="true" />;
  }
  if (kind === 'void') {
    return <AlertTriangle size={27} strokeWidth={2.3} aria-hidden="true" />;
  }
  return <Diamond size={26} strokeWidth={2.2} fill="currentColor" aria-hidden="true" />;
}
