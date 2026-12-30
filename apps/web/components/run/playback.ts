import { useCallback, useEffect, useState } from 'react';
import type { Step } from '@specforge/spec-runtime';

/** Pause between steps, long enough to follow the run by eye. */
const STEP_DELAY = 280;

export const isOpen = (step: Step): boolean =>
  step.hole !== undefined && step.hole.waivedReason === undefined;

/** Reveal steps one at a time, up to and including the first open question. */
export function usePlayback<T extends Step>(steps: T[]) {
  const [cursor, setCursor] = useState(1);
  const stopIndex = steps.findIndex(isOpen);
  const end = stopIndex < 0 ? steps.length : stopIndex + 1;
  const shownCount = Math.min(cursor, end);
  const isRunning = shownCount < end;

  useEffect(() => {
    if (!isRunning) return;
    const isInstant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setCursor(shownCount + 1), isInstant ? 0 : STEP_DELAY);
    return () => clearTimeout(timer);
  }, [isRunning, shownCount]);

  return {
    shown: steps.slice(0, shownCount),
    isRunning,
    stopIndex,
    restart: useCallback(() => setCursor(1), []),
  };
}
