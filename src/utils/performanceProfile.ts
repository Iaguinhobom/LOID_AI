export type PerformanceTier = 'full' | 'balanced' | 'lite';

interface NavigatorWithMemory extends Navigator {
  deviceMemory?: number;
}

export function detectHardwarePerformanceTier(): PerformanceTier {
  if (typeof window === 'undefined') return 'balanced';
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const reducedTransparency = window.matchMedia?.('(prefers-reduced-transparency: reduce)')?.matches;
  if (reducedMotion || reducedTransparency) return 'lite';

  const nav = navigator as NavigatorWithMemory;
  const memory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : undefined;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches;

  if ((memory !== undefined && memory <= 3) || (cores !== undefined && cores <= 2)) {
    return 'lite';
  }
  if (coarsePointer || (memory !== undefined && memory <= 6) || (cores !== undefined && cores <= 4)) {
    return 'balanced';
  }
  return 'full';
}

export function getEffectiveCanvasDpr(tier: PerformanceTier = detectHardwarePerformanceTier()): number {
  if (typeof window === 'undefined') return 1;
  const raw = window.devicePixelRatio || 1;
  if (tier === 'lite') return 1;
  if (tier === 'balanced') return Math.min(raw, 1.35);
  return Math.min(raw, 2);
}

/**
 * Installs adaptive Liquid Glass & animation guardrails:
 * 1) Applies initial hardware/accessibility class (.loid-reduced-glass on low-spec or reduced-transparency).
 * 2) Pauses background CSS animations while tab is hidden (.loid-doc-hidden).
 * 3) Samples initial & visibility-resumed frame pacing via rAF; if sustained drops occur (< 40 FPS),
 *    gracefully degrades expensive backdrop-filter layers so scrolling and touch gestures stay 60fps.
 */
export function installPerformanceProfile(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const root = document.documentElement;
  const initialTier = detectHardwarePerformanceTier();

  if (initialTier === 'lite') {
    root.classList.add('loid-reduced-glass');
  } else {
    root.classList.remove('loid-reduced-glass');
  }

  const syncVisibility = () => {
    if (document.hidden) {
      root.classList.add('loid-doc-hidden');
    } else {
      root.classList.remove('loid-doc-hidden');
    }
  };
  syncVisibility();
  document.addEventListener('visibilitychange', syncVisibility);

  // One-shot adaptive FPS probe (runs briefly for ~1.5s, zero permanent background loop)
  let rafId: number | null = null;
  let lastTs = 0;
  let slowFrames = 0;
  let sampledFrames = 0;
  const maxSamples = 60;

  const probe = (ts: number) => {
    if (document.hidden || root.classList.contains('loid-reduced-glass')) {
      rafId = null;
      return;
    }
    if (lastTs > 0) {
      const dt = ts - lastTs;
      // Ignore massive background switch gaps (>250ms)
      if (dt < 250) {
        sampledFrames++;
        if (dt > 26) {
          slowFrames++;
        }
      }
    }
    lastTs = ts;

    if (sampledFrames >= maxSamples) {
      if (slowFrames >= 24) {
        root.classList.add('loid-reduced-glass');
      }
      rafId = null;
      return;
    }

    rafId = window.requestAnimationFrame(probe);
  };

  if (initialTier !== 'lite') {
    rafId = window.requestAnimationFrame(probe);
  }

  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const onMotionChange = () => {
    if (motionQuery?.matches) {
      root.classList.add('loid-reduced-glass');
    }
  };
  motionQuery?.addEventListener?.('change', onMotionChange);

  return () => {
    document.removeEventListener('visibilitychange', syncVisibility);
    motionQuery?.removeEventListener?.('change', onMotionChange);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
  };
}
