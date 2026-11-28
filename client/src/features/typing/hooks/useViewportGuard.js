/**
 * Hook for typing viewport, accessibility and stability states (FE-30).
 *
 * Tracks whether the current viewport meets the minimum requirements for a
 * scored typing assignment:
 *   - Minimum width of 768 px (tablet/desktop with a physical keyboard).
 *   - Touch-primary devices are excluded from scored sessions per SRS SYS-11.
 *
 * Rules:
 *   - The recorder stays mounted when an active viewport narrows so the event
 *     buffer is not lost. The hook reports the guidance state; it never pauses
 *     or resets the recorder itself.
 *   - Practice can be paused on narrow viewports. Assessment modes continue
 *     timing regardless of viewport width (no pause in assessment modes per
 *     SYS-13 / FE-20 mode contract).
 *   - Initiating a new scored assignment is blocked on touch-primary devices.
 *     An in-progress session on a device that narrowed is NOT abandoned; the
 *     student must pause manually.
 *
 * @param {{ mode?: string }} [options]
 *   mode — current session mode string; 'timed' and 'certified' are assessment modes.
 * @returns {{
 *   isNarrow: boolean,
 *   isTouchPrimary: boolean,
 *   canInitiateSession: boolean,
 *   showGuidance: boolean,
 *   viewportWidth: number,
 * }}
 */
import { useState, useEffect } from 'react';

/** Minimum viewport width (px) for a scored typing session per SRS SYS-11. */
const MIN_TYPING_WIDTH_PX = 768;

/**
 * Heuristic for touch-primary devices.
 * We check for a coarse pointer — physical keyboards may still be attached,
 * but cannot be guaranteed. The guidance nudges rather than hard-blocks in-
 * progress sessions.
 *
 * @returns {boolean}
 */
function detectTouchPrimary() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

// Assessment modes (timed/certified) do not pause on narrow viewports but still
// show guidance; this is reserved for future mode-aware behaviour (FE-20 / BE-04).
const ASSESSMENT_MODES = new Set(['timed', 'certified']);

export function useViewportGuard({ mode = 'practice' } = {}) {
  // Record whether this is an assessment mode so the guidance message can differ
  // in a future iteration without changing the hook's public API.
  const isAssessmentMode = ASSESSMENT_MODES.has(mode);
  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const [isTouchPrimary] = useState(detectTouchPrimary);

  // Listen for resize events; throttle via requestAnimationFrame to avoid
  // layout thrashing during rapid resize (e.g. browser chrome appearing).
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId = null;

    function handleResize() {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        setViewportWidth(window.innerWidth);
        rafId = null;
      });
    }

    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const isNarrow = viewportWidth < MIN_TYPING_WIDTH_PX;

  /**
   * Whether the student can START a new scored session on this device.
   * An existing session is never force-abandoned; only new initiations are
   * blocked when the device cannot support reliable typed input.
   */
  const canInitiateSession = !isTouchPrimary && !isNarrow;

  /**
   * Whether the guidance overlay should be shown.
   * Assessment modes do not pause on narrow viewports but still show guidance.
   * Practice mode shows guidance while narrow so the student knows why input
   * is temporarily blocked.
   */
  const showGuidance = isNarrow || isTouchPrimary;

  return {
    isNarrow,
    isTouchPrimary,
    isAssessmentMode,
    canInitiateSession,
    showGuidance,
    viewportWidth,
  };
}
