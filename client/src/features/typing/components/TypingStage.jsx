// Stable English passage feedback; presentation changes preserve the capture input.
import { useRef, useEffect, useLayoutEffect, useState } from 'react';
import { usePreferences } from '../../../context/preferences.js';
import { useTranslation } from '../../../i18n/useTranslation.js';

/**
 * Render assigned text in a clean 2-line sliding window with immediate character feedback.
 * Input callbacks remain owned by the session; theme, text size and reduced motion
 * only change presentation and never create or restart an attempt.
 */
export function TypingStage({
  assignedText = '',
  buffer = '',
  onCharInput,
  onBackspace,
  inputLabel,
  isActive = true,
  isPaused = false,
  inputRef: externalInputRef,
  onFocusChange,
}) {
  const { largeText } = usePreferences();
  const { t } = useTranslation();
  const localInputRef = useRef(null);
  const inputRef = externalInputRef || localInputRef;
  const caretRef = useRef(null);
  const lineHeightPx = largeText ? 56 : 46;
  const [lineOffsetPx, setLineOffsetPx] = useState(0);

  // Keep focus in the typing surface while active
  useEffect(() => {
    if (isActive && !isPaused && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isActive, isPaused, inputRef]);

  // Handle keyboard events directly
  const handleKeyDown = (e) => {
    if (!isActive || isPaused) return;

    // Suppress auto-repeat keys
    if (e.repeat) {
      e.preventDefault();
      return;
    }

    // End-of-buffer backspace
    if (e.key === 'Backspace') {
      e.preventDefault();
      onBackspace();
      return;
    }

    // Ignore navigation / modifier keys (arrows, Home, End, Ctrl, Alt, etc.)
    if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    // Single printable character (including space)
    e.preventDefault();
    onCharInput(e.key);
  };

  const bufferLen = buffer.length;

  // Keep a maximum of 2 lines visible: slide past finished lines smoothly so
  // the active caret stays on the 2nd visible line (1 line of prior context).
  useLayoutEffect(() => {
    const caretEl = caretRef.current;
    if (!caretEl) {
      return;
    }
    const rowIndex = Math.floor(caretEl.offsetTop / lineHeightPx);
    const nextOffset = rowIndex >= 2 ? (rowIndex - 1) * lineHeightPx : 0;
    setLineOffsetPx(nextOffset);
  }, [bufferLen, assignedText, lineHeightPx]);

  // Derive a concise, non-colour error summary for screen readers and forced-colour modes
  // without flooding assistive technology on every correct keystroke (DESIGN.md 8.2 & 10).
  const latestMismatch = (() => {
    if (bufferLen === 0) {
      return null;
    }
    const lastIndex = bufferLen - 1;
    const expected = assignedText[lastIndex];
    const entered = buffer[lastIndex];
    if (expected === undefined || entered === expected) {
      return null;
    }
    return {
      position: lastIndex + 1,
      expected: expected === ' ' ? t('typing.spaceKey') : expected,
      entered: entered === ' ' ? t('typing.spaceKey') : entered,
    };
  })();

  return (
    <div
      className="tf-typing-stage tf-notebook-card [direction:ltr]! text-left! [unicode-bidi:isolate] font-mono! relative overflow-hidden px-7 py-5 pl-10 sm:px-9 sm:py-6 sm:pl-12 cursor-text bg-surface rounded-[24px] shadow-card border border-border-control/70 outline-none flex flex-col justify-center transition-[border-color,box-shadow] duration-150 focus-within:border-learning-accent focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--tf-color-learning-accent)_14%,transparent)]"
      lang="en"
      dir="ltr"
      onClick={() => inputRef.current?.focus()}
    >
      {/* Hidden capture input */}
      <input
        ref={inputRef}
        type="text"
        aria-label={inputLabel || t('typing.inputLabel')}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck="false"
        onKeyDown={handleKeyDown}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        onPaste={(e) => e.preventDefault()}
        onDrop={(e) => e.preventDefault()}
        className="absolute opacity-0 pointer-events-none w-[1px] h-[1px]"
      />

      {/* 2-line clipped sliding viewport so long passages never push the keyboard off-screen */}
      <div
        className="relative overflow-hidden"
        style={{ height: `${lineHeightPx * 2}px` }}
      >
        <div
          className={[
            'relative select-none transition-transform duration-200 ease-out motion-reduce:transition-none',
            largeText
              ? 'font-mono! text-[34px] leading-[56px] font-normal tracking-[0] [font-variant-ligatures:none] whitespace-pre-wrap break-words max-md:text-[24px] max-md:leading-[42px]'
              : 'font-mono! text-[26px] leading-[46px] font-normal tracking-[0] [font-variant-ligatures:none] whitespace-pre-wrap break-words max-md:text-[20px] max-md:leading-[36px]',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{ transform: `translateY(-${lineOffsetPx}px)` }}
        >
          {assignedText.split('').map((char, index) => {
            let charClass = 'text-ink opacity-85';
            let displayChar = char;
            const isActiveChar = index === bufferLen;

            if (index < bufferLen) {
              const entered = buffer[index];
              if (entered === char) {
                charClass =
                  'text-success-text underline [text-decoration-thickness:1.5px] [text-underline-offset:4px] bg-success-soft rounded-xs';
              } else {
                charClass =
                  entered === ' '
                    ? 'text-error-text bg-error-soft relative py-0 px-1 rounded-[3px] border border-dashed border-error-text'
                    : 'text-error-text bg-error-soft underline [text-decoration-style:double] [text-decoration-thickness:2.5px] [text-underline-offset:4px] rounded-xs';
                displayChar = entered === ' ' ? '␣' : entered;
              }
            } else if (isActiveChar) {
              charClass =
                "tf-caret-active text-ink relative bg-learning-soft rounded-xs before:[content:''] before:absolute before:start-0 before:top-1 before:bottom-1 before:w-[3px] before:bg-focus-ring before:rounded-xs";
            }

            return (
              <span
                key={index}
                ref={isActiveChar ? caretRef : null}
                className={charClass}
              >
                {displayChar}
              </span>
            );
          })}
        </div>
      </div>
      {/* Non-colour persistent error summary for assistive technology and forced-colour modes */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {latestMismatch
          ? t('typing.mismatchSummary', {
              position: latestMismatch.position,
              entered: latestMismatch.entered,
              expected: latestMismatch.expected,
            })
          : ''}
      </div>
    </div>
  );
}
