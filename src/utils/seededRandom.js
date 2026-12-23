// Deterministic Mulberry32 PRNG with step-count tracking for refresh-safe Daily Seed resume
export function createSeededRandom(seed, initialStep = 0) {
  let state = seed >>> 0;
  let steps = 0;

  function next() {
    steps += 1;
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const skipCount = Math.max(0, Math.floor(Number(initialStep) || 0));
  for (let i = 0; i < skipCount; i += 1) {
    next();
  }

  next.getStepCount = () => steps;
  return next;
}
