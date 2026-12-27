/**
 * Tracks window vertical scroll position, scroll direction, scrolled state, and
 * normalized page progress (0..1) using a passive listener throttled via
 * requestAnimationFrame so scroll-reactive headers stay smooth and cheap.
 */
import { useEffect, useRef, useState } from 'react';

const DEFAULT_DIRECTION_THRESHOLD = 8;
const DEFAULT_TOP_REVEAL_THRESHOLD = 32;
const DEFAULT_SCROLLED_THRESHOLD = 24;

/**
 * Compute normalized scroll progress across the document height.
 *
 * @param {number} scrollY Current vertical scroll offset in pixels.
 * @returns {number} Value clamped between 0 and 1.
 */
function readScrollProgress(scrollY) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return 0;
  }

  const maxScroll = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );

  if (maxScroll === 0) {
    return 0;
  }

  return Math.min(1, Math.max(0, scrollY / maxScroll));
}

/**
 * React hook returning reactive scroll depth, compact-state boolean,
 * direction-driven hide state, and normalized scroll progress.
 *
 * @param {object} [options] Optional scroll threshold configuration.
 * @param {number} [options.directionThreshold=8] Minimum pixel delta before toggling hide/show.
 * @param {number} [options.topRevealThreshold=32] Pixel range near the top where the header stays visible.
 * @param {number} [options.scrolledThreshold=24] Pixel offset where the header shifts to its compact style.
 * @returns {{ scrollY: number, isScrolled: boolean, isHidden: boolean, progress: number }} Scroll state snapshot.
 */
export function useScrollDirection({
  directionThreshold = DEFAULT_DIRECTION_THRESHOLD,
  topRevealThreshold = DEFAULT_TOP_REVEAL_THRESHOLD,
  scrolledThreshold = DEFAULT_SCROLLED_THRESHOLD,
} = {}) {
  const [state, setState] = useState(() => {
    const initialY = typeof window !== 'undefined' ? window.scrollY : 0;
    return {
      scrollY: initialY,
      isScrolled: initialY > scrolledThreshold,
      isHidden: false,
      progress: readScrollProgress(initialY),
    };
  });

  const lastYRef = useRef(state.scrollY);
  const frameRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const update = () => {
      frameRef.current = null;
      const current = window.scrollY;
      const delta = current - lastYRef.current;
      const nextScrolled = current > scrolledThreshold;
      const nextProgress = readScrollProgress(current);

      setState((previous) => {
        let nextHidden = previous.isHidden;

        if (current <= topRevealThreshold) {
          nextHidden = false;
        } else if (delta > directionThreshold) {
          nextHidden = true;
        } else if (delta < -directionThreshold) {
          nextHidden = false;
        }

        // Skip redundant renders when none of the header-driving values moved meaningfully.
        const progressChanged = Math.abs(previous.progress - nextProgress) > 0.002;
        if (
          previous.isHidden === nextHidden &&
          previous.isScrolled === nextScrolled &&
          previous.scrollY === current &&
          !progressChanged
        ) {
          return previous;
        }

        return {
          scrollY: current,
          isScrolled: nextScrolled,
          isHidden: nextHidden,
          progress: nextProgress,
        };
      });

      // Only advance the direction baseline when near the top or past the jitter threshold.
      if (current <= topRevealThreshold || Math.abs(delta) > directionThreshold) {
        lastYRef.current = current;
      }
    };

    const handleScroll = () => {
      if (frameRef.current === null) {
        frameRef.current = window.requestAnimationFrame(update);
      }
    };

    // Sync immediately on mount and resize so restored scroll positions stay accurate.
    update();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [directionThreshold, topRevealThreshold, scrolledThreshold]);

  return state;
}

export default useScrollDirection;
