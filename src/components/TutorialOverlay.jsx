import React, { useState } from 'react';
import { Sparkles, Crosshair, AlertTriangle, Zap, ArrowRight, X } from 'lucide-react';
import { GlassPanel } from './ui/GlassPanel.jsx';
import { GlassButton } from './ui/GlassButton.jsx';

const STEPS = [
  {
    icon: Crosshair,
    title: '1. Hit the Sweet-Spot Ring',
    desc: 'Tap or press the matching key (1–4, Q–R, A–F, Z–V) when the shrinking white ring is in the middle for a PERFECT (1.5×) hit!',
  },
  {
    icon: AlertTriangle,
    title: '2. Dodge Crimson Void Shards',
    desc: 'Never tap red Void Shards — let them expire. During Prism Fever, Void Shards automatically transmute into safe Golden Prisms!',
  },
  {
    icon: Zap,
    title: '3. Trigger Fusions, Bosses & Events',
    desc: 'Chain Nova, Echo, and Chrono prisms back-to-back to trigger Fusions, break Boss weak-point tiles, and adapt to Dynamic Events!',
  },
];

export function TutorialOverlay({ onDone }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const Icon = current.icon;

  return (
    <div className="tutorial-backdrop" role="dialog" aria-modal="true" aria-labelledby="tut-title">
      <GlassPanel variant="elevated" className="tutorial-card">
        <div className="tutorial-top">
          <span className="pill-badge">
            <Sparkles size={12} aria-hidden="true" /> Quick Tutorial ({step + 1}/{STEPS.length})
          </span>
          <GlassButton variant="icon" aria-label="Skip tutorial" onClick={onDone}>
            <X size={16} />
          </GlassButton>
        </div>

        <div className="tutorial-body">
          <div className="tutorial-icon-circle" aria-hidden="true">
            <Icon size={26} />
          </div>
          <h2 id="tut-title">{current.title}</h2>
          <p>{current.desc}</p>
        </div>

        <div className="tutorial-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={`tut-dot ${i === step ? 'active' : ''}`} />
          ))}
        </div>

        <div className="btn-row">
          <GlassButton variant="secondary" onClick={onDone}>
            Skip
          </GlassButton>
          {step < STEPS.length - 1 ? (
            <GlassButton variant="primary" onClick={() => setStep((s) => s + 1)}>
              <span>Next</span>
              <ArrowRight size={15} />
            </GlassButton>
          ) : (
            <GlassButton variant="primary" onClick={onDone}>
              <span>Let’s Play!</span>
            </GlassButton>
          )}
        </div>
      </GlassPanel>
    </div>
  );
}
