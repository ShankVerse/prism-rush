import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';

const POOL_SIZE = 72;
const TONE_COLORS = {
  hit: '#7dd3fc',
  gold: '#fde047',
  echo: '#d8b4fe',
  bad: '#fda4af',
};

export const ParticleCanvas = forwardRef(function ParticleCanvas({ reducedMotion = false }, ref) {
  const canvasRef = useRef(null);
  const poolRef = useRef([]);
  const rafRef = useRef(0);
  const activeRef = useRef(false);

  // Pre-allocate pooled particle objects
  useEffect(() => {
    poolRef.current = Array.from({ length: POOL_SIZE }, () => ({
      alive: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      alpha: 0,
      decay: 0.03,
      color: '#7dd3fc',
    }));
  }, []);

  const drawFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    let anyAlive = false;
    const pool = poolRef.current;
    for (let i = 0; i < pool.length; i += 1) {
      const p = pool[i];
      if (!p.alive) continue;
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.alpha -= p.decay;

      if (p.alpha <= 0.02) {
        p.alive = false;
        continue;
      }

      anyAlive = true;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.alpha + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (anyAlive) {
      rafRef.current = requestAnimationFrame(drawFrame);
    } else {
      activeRef.current = false;
    }
  };

  useImperativeHandle(ref, () => ({
    burst(cellIdx, tone = 'hit') {
      if (reducedMotion) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;

      const col = cellIdx % 4;
      const row = Math.floor(cellIdx / 4);
      const cx = ((col + 0.5) / 4) * w;
      const cy = ((row + 0.5) / 4) * h;
      const color = TONE_COLORS[tone] || TONE_COLORS.hit;

      const pool = poolRef.current;
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < 10; i += 1) {
        if (!pool[i].alive) {
          const angle = (Math.PI * 2 * spawned) / 10 + (Math.random() - 0.5) * 0.4;
          const speed = 1.8 + Math.random() * 2.8;
          pool[i].alive = true;
          pool[i].x = cx;
          pool[i].y = cy;
          pool[i].vx = Math.cos(angle) * speed;
          pool[i].vy = Math.sin(angle) * speed;
          pool[i].size = 2.4 + Math.random() * 2.4;
          pool[i].alpha = 1;
          pool[i].decay = 0.036 + Math.random() * 0.02;
          pool[i].color = color;
          spawned += 1;
        }
      }

      if (!activeRef.current && spawned > 0) {
        activeRef.current = true;
        rafRef.current = requestAnimationFrame(drawFrame);
      }
    },
  }));

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  return <canvas ref={canvasRef} className="particle-canvas" aria-hidden="true" />;
});
