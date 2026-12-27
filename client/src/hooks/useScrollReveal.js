/**
 * Shared one-shot IntersectionObserver hook that reveals `[data-reveal]`
 * sections smoothly as they enter the viewport. Respects
 * `prefers-reduced-motion: reduce` by revealing all elements immediately.
 */
import { useEffect } from 'react';

/**
 * Observe `[data-reveal]` descendants inside `rootRef` and mark them with
 * `data-visible="true"` once they scroll into view.
 *
 * @param {import('react').RefObject<HTMLElement | null>} rootRef Container element ref.
 * @param {object} [options] Optional observer options.
 * @param {number} [options.threshold=0.08] Fraction of the element required before revealing.
 * @param {string} [options.rootMargin='0px 0px -48px 0px'] Viewport margin offset for reveal timing.
 */
export function useScrollReveal(
  rootRef,
  {
    threshold = 0.08,
    rootMargin = '0px 0px -48px 0px',
  } = {},
) {
  useEffect(() => {
    const root = rootRef?.current;
    if (!root) {
      return undefined;
    }

    const targets = [...root.querySelectorAll('[data-reveal]')];
    if (targets.length === 0) {
      return undefined;
    }

    const prefersReduced = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    )?.matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      for (const element of targets) {
        element.setAttribute('data-visible', 'true');
      }
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-visible', 'true');
            observer.unobserve(entry.target);
          }
        }
      },
      {
        threshold,
        rootMargin,
      },
    );

    for (const element of targets) {
      observer.observe(element);
    }

    return () => observer.disconnect();
  }, [rootRef, threshold, rootMargin]);
}

export default useScrollReveal;
