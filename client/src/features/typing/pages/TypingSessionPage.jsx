// Existing typing lifecycle and recorder; shared confirmations only control presentation.
import { useState, useEffect, useRef, useMemo } from 'react';
import { usePreferences } from '../../../context/preferences.js';
import { useTranslation } from '../../../i18n/useTranslation.js';
import { KeystrokeRecorder } from '../engine/keystrokeRecorder.js';
import {
  computeLiveMetrics,
  computeOfficialResults,
} from '../engine/liveMetrics.js';
import { useViewportGuard } from '../hooks/useViewportGuard.js';
import { DeviceGuidance } from '../../../components/layout/DeviceGuidance.jsx';
import { TypingStage } from '../components/TypingStage.jsx';
import { KeyboardGuide } from '../components/KeyboardGuide.jsx';
import { HandGuide } from '../components/HandGuide.jsx';
import { OfficialResult } from '../../result/OfficialResult.jsx';
import { AppearanceSelector } from '../../../components/controls/AppearanceSelector.jsx';
import { LanguageSelector } from '../../../components/controls/LanguageSelector.jsx';
import {
  PlayIcon,
  PauseIcon,
  RotateCcwIcon,
  ArrowLeftIcon,
} from '../../../components/ui/Icons.jsx';
import { useSubmitSession } from '../hooks/useSubmitSession.js';
import { ErrorMessage } from '../../../components/ErrorMessage.jsx';
import { ConfirmDialog } from '../../../components/ConfirmDialog.jsx';

export function TypingSessionPage({
  sessionId = 'session-101',
  mode = 'Adaptive Practice',
  assignedText = 'asdf jkl; asdf jkl; fdsa ;lkj asdf jkl; reed feed seek keel free',
  durationMs = null,
  isFixture = true,
  isGuest = false,
  controller,
  onRetrySession,
  onNextLesson,
  onGuestRegister,
  onNextPassage,
  isActive = true,
  onExit,
  onViewProgress,
}) {
  const submission = useSubmitSession(controller);
  const { largeText, setLargeText, reducedPressure, setReducedPressure } =
    usePreferences();
  const { t, isRTL } = useTranslation();

  // FE-30: viewport guard — tracks narrow viewports (< 1024px) and touch-primary devices.
  // The recorder stays mounted; this only controls initiation blocking, guidance, and mode pause rules.
  const { showGuidance, canInitiateSession, pauseAllowed, isAssessmentMode } =
    useViewportGuard({ mode });
  const modeLabel =
    mode === 'practice' || mode === 'Adaptive Practice'
      ? t('practice.cardTitle')
      : mode;

  // Engine state
  const [buffer, setBuffer] = useState('');
  const [totalInserts, setTotalInserts] = useState(0);
  const [correctInserts, setCorrectInserts] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [showHandGuide, setShowHandGuide] = useState(true);
  const isSubmitting = !isFixture && submission.isSubmitting;
  const [fixtureCompleted, setFixtureCompleted] = useState(false);
  const isCompleted = isFixture
    ? fixtureCompleted
    : submission.status === 'completed';
  const [fixtureResult, setFixtureResult] = useState(null);
  const officialResult = isFixture
    ? fixtureResult
    : submission.result
      ? {
          ...submission.result.metrics,
          durationMs: submission.result.metrics.activeDurationMs,
          xpEarned: submission.result.xpEarned,
          streakDays: submission.result.streak,
          passed: submission.result.passed,
          courseEffect: submission.result.courseEffect ?? null,
        }
      : null;
  const inputLocked = !isFixture && submission.inputLocked;

  // Dialog states
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showRestartConfirm, setShowRestartConfirm] = useState(false);

  // Monotonic recorder ref
  const recorderRef = useRef(null);
  const autoPausedRef = useRef(false);
  const timerIntervalRef = useRef(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  const timedAutoSubmittedRef = useRef(false);

  // Initialise recorder once per session
  useEffect(() => {
    recorderRef.current = new KeystrokeRecorder();
    autoPausedRef.current = false;
    timedAutoSubmittedRef.current = false;
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [sessionId]);

  useEffect(() => {
    if (
      pauseAllowed &&
      !isActive &&
      buffer.length > 0 &&
      !isPaused &&
      !isCompleted &&
      !inputLocked
    ) {
      recorderRef.current?.recordPause();
      autoPausedRef.current = true;
      // Pause the recorder when navigation or narrow-viewport guidance hides a learning session.
      // Assessment modes (placement/timed) must continue timing without pausing (SRS 8.3).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsPaused(true);
    } else if (isActive && autoPausedRef.current && isPaused) {
      recorderRef.current?.recordResume();
      autoPausedRef.current = false;
      setIsPaused(false);
    }
  }, [pauseAllowed, isActive, buffer.length, isPaused, isCompleted, inputLocked]);

  // Active elapsed timer: in assessment modes, timing continues even when focus or
  // viewport visibility changes (isActive false) so tests obey SRS 8.3 no-pause rules.
  useEffect(() => {
    const shouldTick =
      buffer.length > 0 &&
      !isPaused &&
      !isCompleted &&
      !inputLocked &&
      (isActive || isAssessmentMode);

    if (shouldTick) {
      timerIntervalRef.current = setInterval(() => {
        if (recorderRef.current) {
          setElapsedMs(recorderRef.current.getElapsedMs());
        }
      }, 200);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [buffer.length, isPaused, isCompleted, inputLocked, isActive, isAssessmentMode]);

  // Handle Printable Character Input
  const handleCharInput = (char) => {
    // FE-30: block new input on incompatible viewports to protect the event buffer
    // from accidental on-screen keyboard activity. Practice sessions can be paused;
    // assessment modes continue timing but input remains blocked until viewport widens.
    if (!canInitiateSession && buffer.length === 0) return;
    if (isCompleted || isPaused || !isActive || isSubmitting || inputLocked)
      return;

    const currentPos = buffer.length;
    if (currentPos >= assignedText.length) return;

    const expectedChar = assignedText[currentPos];
    const isCorrect = char === expectedChar;

    // Record monotonic event
    recorderRef.current?.recordInsert(char);
    if (!isFixture) controller.setPhase('typing');

    const newBuffer = buffer + char;
    setBuffer(newBuffer);
    setTotalInserts((prev) => prev + 1);
    if (isCorrect) {
      setCorrectInserts((prev) => prev + 1);
    }

    // Check completion condition
    if (newBuffer.length >= assignedText.length) {
      handleComplete(
        newBuffer,
        totalInserts + 1,
        correctInserts + (isCorrect ? 1 : 0),
      );
    }
  };

  // Handle End-of-Buffer Backspace
  const handleBackspace = () => {
    if (
      buffer.length === 0 ||
      isCompleted ||
      isPaused ||
      !isActive ||
      isSubmitting ||
      inputLocked
    )
      return;

    recorderRef.current?.recordBackspace();
    setBuffer((prev) => prev.slice(0, -1));
  };

  // Toggle Pause (valid pause intervals are excluded from duration; disabled in assessment modes)
  const togglePause = () => {
    if (!pauseAllowed || isCompleted || inputLocked) return;
    if (isPaused) {
      recorderRef.current?.recordResume();
      setIsPaused(false);
      if (!isFixture) controller.setPhase('typing');
    } else {
      recorderRef.current?.recordPause();
      setIsPaused(true);
      if (!isFixture) controller.setPhase('paused');
    }
  };

  /** Freeze only wire events/timing; official scoring always comes from the API. */
  const handleComplete = async (
    finalBuffer,
    finalTotalInserts,
    finalCorrectInserts,
  ) => {
    if (isFixture) {
      const result = computeOfficialResults({
        totalInserts: finalTotalInserts,
        correctInserts: finalCorrectInserts,
        buffer: finalBuffer,
        assignedText,
        activeDurationMs: recorderRef.current?.getElapsedMs() ?? 0,
      });
      setFixtureResult({ ...result, sample: true });
      setFixtureCompleted(true);
      return;
    }
    const payload = recorderRef.current.getSubmissionPayload(sessionId);
    await submission.submit({
      events: payload.events,
      finishTimeMs: payload.finishTime,
    });
  };

  // Restart attempt
  const handleRestart = () => {
    if (!isFixture) {
      setShowRestartConfirm(false);
      void onRetrySession();
      return;
    }
    recorderRef.current?.reset();
    setBuffer('');
    setTotalInserts(0);
    setCorrectInserts(0);
    setElapsedMs(0);
    setIsPaused(false);
    setFixtureCompleted(false);
    setShowRestartConfirm(false);
  };

  // Next expected key for keyboard guide
  const nextChar =
    buffer.length < assignedText.length ? assignedText[buffer.length] : '';

  const remainingMs =
    mode === 'timed' && durationMs > 0
      ? Math.max(0, durationMs - elapsedMs)
      : null;

  const handleCompleteRef = useRef(null);
  useEffect(() => {
    handleCompleteRef.current = handleComplete;
  });

  // Auto-submit a timed test once its server-captured duration expires.
  useEffect(() => {
    if (
      mode !== 'timed' ||
      !(durationMs > 0) ||
      buffer.length === 0 ||
      isCompleted ||
      isSubmitting ||
      inputLocked ||
      timedAutoSubmittedRef.current
    ) {
      return;
    }
    if (elapsedMs >= durationMs) {
      timedAutoSubmittedRef.current = true;
      void handleCompleteRef.current?.(buffer, totalInserts, correctInserts);
    }
  }, [
    mode,
    durationMs,
    elapsedMs,
    buffer,
    totalInserts,
    correctInserts,
    isCompleted,
    isSubmitting,
    inputLocked,
  ]);

  // Live Provisional Metrics (Net WPM with error penalty + 1s ramp guard)
  const live = useMemo(() => {
    return computeLiveMetrics({
      totalInserts,
      correctInserts,
      bufferLength: buffer.length,
      buffer,
      assignedText,
      activeDurationMs: elapsedMs,
    });
  }, [totalInserts, correctInserts, buffer, assignedText, elapsedMs]);

  // If the server rejects a completed attempt (e.g. too short or above max WPM),
  // transition cleanly to the result screen with provisional metrics and Try again
  // instead of leaving the typing surface locked at 100%.
  const rejectedCompletedResult = useMemo(() => {
    if (
      isFixture ||
      submission.error?.code !== 'INVALID_SUBMISSION' ||
      buffer.length < assignedText.length
    ) {
      return null;
    }
    const provisional = computeOfficialResults({
      totalInserts,
      correctInserts,
      buffer,
      assignedText,
      activeDurationMs: elapsedMs,
    });
    return {
      ...provisional,
      sample: true,
      passed: false,
      courseEffect: submission.courseContext
        ? {
            enrollmentId: submission.courseContext.enrollmentId,
            lessonId: submission.courseContext.lessonId,
            lessonCompleted: false,
            courseCompleted: false,
            nextLessonId: null,
          }
        : null,
    };
  }, [
    isFixture,
    submission.error,
    submission.courseContext,
    buffer,
    assignedText,
    totalInserts,
    correctInserts,
    elapsedMs,
  ]);

  // Render Official Result on completion (or provisional Try-again result if rejected)
  const isPlacement =
    typeof mode === 'string' && mode.toLowerCase().includes('placement');
  const displayResult =
    isCompleted && officialResult ? officialResult : rejectedCompletedResult;
  if (displayResult) {
    return (
      <>
        {!isFixture &&
          submission.error &&
          submission.error.code !== 'INVALID_SUBMISSION' && (
            <ErrorMessage error={submission.error} />
          )}
        <OfficialResult
          result={displayResult}
          assignedText={assignedText}
          typedText={buffer}
          isOfficial={!displayResult.sample}
          isGuest={isGuest}
          showRewards={!isPlacement && !displayResult.sample && !isGuest}
          xpEarned={displayResult.xpEarned}
          streakDays={displayResult.streakDays}
          onContinue={onExit}
          onNextLesson={onNextLesson}
          onGuestRegister={onGuestRegister}
          onNextPassage={onNextPassage}
          onViewProgress={onViewProgress}
          reason={
            isFixture || displayResult.sample
              ? undefined
              : t('sessionFlow.savedResultReason')
          }
          busy={['starting', 'submitting'].includes(submission.status)}
          onRetry={isFixture ? handleRestart : onRetrySession}
        />
      </>
    );
  }

  const progressPercent = Math.min(
    100,
    Math.round((buffer.length / assignedText.length) * 100),
  );

  const nextKeyDisplay = nextChar === ' ' ? 'SPACE' : nextChar ? nextChar.toUpperCase() : '—';

  return (
    <div className="min-h-screen bg-page lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden">
      {/* Sleek Studio Top Bar */}
      <header className="sticky top-0 z-40 shrink-0 border-b border-white/10 bg-inverse/95 text-on-inverse backdrop-blur-xl">
        <div className="mx-auto flex min-h-14 w-full max-w-[1280px] flex-wrap items-center justify-between gap-2.5 px-4 py-1.5 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                if (buffer.length > 0) setShowExitConfirm(true);
                else onExit();
              }}
              className="tf-pressable inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/16 bg-white/6 px-3.5 text-[13px] font-bold text-on-inverse transition-colors hover:border-white/30 hover:bg-white/14"
            >
              <ArrowLeftIcon
                size={16}
                className={[isRTL ? 'rotate-180' : 'transform-none']
                  .filter(Boolean)
                  .join(' ')}
              />
              <span>{t('common.exit')}</span>
            </button>

            <span
              className="inline-flex min-h-9 items-center gap-2 rounded-full border border-white/12 bg-white/6 px-3.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-on-inverse/90"
              lang="en"
              dir="ltr"
            >
              <span
                className="size-1.5 rounded-full bg-[var(--tf-color-illustration-tangerine)]"
                aria-hidden="true"
              />
              <span>{modeLabel}</span>
            </span>
          </div>

          {/* Grouped View Options Dock + One-Click Preference Controls */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/12 bg-white/6 p-1">
              <button
                type="button"
                onClick={() => setLargeText(!largeText)}
                aria-pressed={largeText}
                className={`min-h-8 rounded-full px-3 text-[12px] transition-colors ${
                  largeText
                    ? 'bg-surface font-bold text-ink shadow-sm'
                    : 'bg-transparent font-medium text-on-inverse/82 hover:bg-white/10 hover:text-on-inverse'
                }`}
              >
                {t('typing.largeText')}: {largeText ? t('typing.on') : t('typing.off')}
              </button>

              <button
                type="button"
                onClick={() => setShowHandGuide(visible => !visible)}
                aria-pressed={showHandGuide}
                className={`min-h-8 rounded-full px-3 text-[12px] transition-colors ${
                  showHandGuide
                    ? 'bg-surface font-bold text-ink shadow-sm'
                    : 'bg-transparent font-medium text-on-inverse/82 hover:bg-white/10 hover:text-on-inverse'
                }`}
              >
                {t('typing.handGuide')}: {showHandGuide ? t('typing.on') : t('typing.off')}
              </button>

              <button
                type="button"
                onClick={() => setReducedPressure(!reducedPressure)}
                aria-pressed={reducedPressure}
                className={`min-h-8 rounded-full px-3 text-[12px] transition-colors ${
                  reducedPressure
                    ? 'bg-surface font-bold text-ink shadow-sm'
                    : 'bg-transparent font-medium text-on-inverse/82 hover:bg-white/10 hover:text-on-inverse'
                }`}
              >
                {t('typing.reducedPressure')}: {reducedPressure ? t('typing.on') : t('typing.off')}
              </button>
            </div>

            <div className="public-header-controls flex items-center gap-0.5 text-on-inverse/85">
              <LanguageSelector compact />
              <AppearanceSelector compact />
            </div>
          </div>
        </div>
      </header>

      {/* Main 960px Focus Studio Stage — fits cleanly inside one desktop screen */}
      <div className="relative mx-auto flex w-full max-w-[var(--study-max)] flex-1 flex-col justify-center px-4 py-3 sm:px-6 sm:py-4">
        {/* Studio Header & Live Telemetry Readout */}
        <div className="relative mb-3 overflow-hidden rounded-[20px] border border-border-subtle bg-inverse px-4 py-3 text-on-inverse shadow-card sm:px-5 sm:py-3.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-learning-accent via-[var(--tf-color-illustration-tangerine)] to-learning-accent/40"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-editorial text-[22px] leading-[1.15] font-normal tracking-[-0.02em] text-on-inverse rtl:font-arabic rtl:font-bold sm:text-[26px]">
                {t('practice.cardTitle')}
              </h1>
              <p className="text-[13px] text-on-inverse/76">
                {t('practice.description')}
              </p>
            </div>

            {/* Live Provisional Telemetry Strip */}
            {!reducedPressure ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/14 bg-white/8 px-3.5 py-2">
                <div className="[direction:ltr]! text-left! [unicode-bidi:isolate] flex items-center gap-3.5">
                  {remainingMs !== null && (() => {
                    const totalSec = Math.ceil(remainingMs / 1000);
                    return (
                      <div className="flex flex-col">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-inverse/65">
                          TIME
                        </span>
                        <span className="rounded-lg bg-learning-accent px-2 py-0.5 font-mono text-[16px] font-extrabold text-learning-foreground tabular-nums" data-testid="timed-countdown">
                          {Math.floor(totalSec / 60)}:
                          {String(totalSec % 60).padStart(2, '0')}
                        </span>
                      </div>
                    );
                  })()}
                  <div className="flex flex-col">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-inverse/65">
                      WPM
                    </span>
                    <span className="font-mono text-[18px] font-extrabold leading-tight text-on-inverse tabular-nums">
                      {live.formattedNetWpm}
                    </span>
                  </div>
                  <span className="h-6 w-px bg-white/16" aria-hidden="true" />
                  <div className="flex flex-col">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-inverse/65">
                      ACC
                    </span>
                    <span className="font-mono text-[18px] font-extrabold leading-tight text-[#86EFAC] tabular-nums">
                      {live.formattedRawAccuracy}
                    </span>
                  </div>
                  {nextChar && (
                    <>
                      <span className="h-6 w-px bg-white/16 max-sm:hidden" aria-hidden="true" />
                      <div className="flex flex-col items-center max-sm:hidden">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-on-inverse/65">
                          NEXT
                        </span>
                        <span className="mt-0.5 inline-flex min-w-8 items-center justify-center rounded-lg border border-[var(--tf-color-illustration-tangerine)] bg-learning-accent px-2 py-0.5 font-mono text-[11px] font-bold text-learning-foreground">
                          {nextKeyDisplay}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-full border border-white/14 bg-white/8 px-3.5 py-1 text-[12px] text-on-inverse/82 italic">
                {t('typing.timerContinues')}
              </div>
            )}
          </div>
        </div>

        {/* Immediate progress track */}
        <div className="mb-3">
          <div className="mb-1 flex items-center justify-between text-xs text-muted">
            <span className="font-semibold">{t('courses.progressLabel')}</span>
            <span dir="ltr" className="font-mono font-semibold tabular-nums">
              {buffer.length} / {assignedText.length} · {progressPercent}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-border-subtle/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-learning-accent to-[var(--tf-color-illustration-tangerine)] transition-[width] duration-150 ease-out motion-reduce:transition-none"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* FE-30: Narrow viewport / touch-device guidance.
            Rendered inside the study shell so the recorder stays mounted and
            the existing event buffer is preserved. The student can dismiss this
            by widening the viewport or switching to a keyboard-primary device.
            Assessment modes do not pause; practice is auto-paused above. */}
        {showGuidance && !isCompleted && (
          <div
            className="mb-5 rounded-card border border-warning-text/30 bg-warning-soft p-4 text-warning-text text-sm"
            role="alert"
            aria-live="polite"
          >
            <DeviceGuidance
              onBack={onExit}
              backLabel={t('typingGuidance.backToDashboard')}
            />
          </div>
        )}

        {/* Interactive Typing Surface */}
        <TypingStage
          assignedText={assignedText}
          buffer={buffer}
          onCharInput={handleCharInput}
          onBackspace={handleBackspace}
          isActive={isActive && !isCompleted && !isSubmitting && !inputLocked}
          isPaused={isPaused}
          inputLabel={t('typing.inputLabel')}
        />

        {!isFixture &&
          submission.error &&
          submission.error.code !== 'INVALID_SUBMISSION' && (
            <ErrorMessage
              error={submission.error}
              onRetry={submission.canRetry ? submission.retry : undefined}
              retrying={isSubmitting}
            />
          )}
        {!isFixture && ['expired', 'abandoned'].includes(submission.status) && (
          <p role="alert" className="mt-4 text-error-text">
            {t(`sessionFlow.${submission.status}`)}
          </p>
        )}

        {/* Controls Bar — kept directly below TypingStage so blur never shifts Pause/Restart */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            {pauseAllowed && (
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex min-h-11 items-center justify-center gap-2 font-body rtl:font-arabic font-bold text-ink bg-surface border-2 border-border-control rounded-full cursor-pointer no-underline [transition:background-color_var(--motion-fast),_border-color_var(--motion-fast)] enabled:hover:bg-subtle enabled:hover:border-ink disabled:border-border-subtle disabled:text-disabled-text disabled:cursor-not-allowed py-0 px-4 text-[14px]"
              >
                {isPaused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}
                <span>{isPaused ? t('typing.resume') : t('typing.pause')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowRestartConfirm(true)}
              className="inline-flex min-h-11 items-center justify-center gap-2 font-body rtl:font-arabic font-bold text-ink bg-surface border-2 border-border-control rounded-full cursor-pointer no-underline [transition:background-color_var(--motion-fast),_border-color_var(--motion-fast)] enabled:hover:bg-subtle enabled:hover:border-ink disabled:border-border-subtle disabled:text-disabled-text disabled:cursor-not-allowed py-0 px-4 text-[14px]"
            >
              <RotateCcwIcon size={16} />
              <span>{t('common.restart')}</span>
            </button>
          </div>

          <div className="text-[13px] text-muted">
            {buffer.length === 0
              ? t('typing.startPrompt')
              : t('typing.charactersProgress', {
                  current: buffer.length,
                  total: assignedText.length,
                })}
          </div>
        </div>

        {/* Physical QWERTY Keyboard Guide with overlaid Hand Guide */}
        <KeyboardGuide
          nextChar={nextChar}
          overlay={
            showHandGuide ? (
              <HandGuide
                nextChar={nextChar}
                label={t('typing.handGuideDescription')}
                overlay
              />
            ) : null
          }
        />

        {/* Pause Overlay */}
        {isPaused && (
          <div className="absolute inset-0 bg-overlay [backdrop-filter:blur(3px)] rounded-card flex flex-col items-center justify-center z-50">
            <div className="bg-surface border border-border-subtle rounded-card p-6 shadow-card [transition:translate_var(--motion-fast),_box-shadow_var(--motion-fast),_border-color_var(--motion-fast)] text-center max-w-90">
              <div className="mb-4 text-learning-strong">
                <PauseIcon size={36} />
              </div>
              <h2 className="font-display rtl:font-arabic leading-[34px] font-bold text-[20px] mb-2">
                {t('typing.pausedTitle')}
              </h2>
              <p className="text-muted text-[14px] mb-5">
                {t('typing.pausedState')}
              </p>
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex items-center justify-center gap-2 h-12 py-0 px-6 font-body rtl:font-arabic text-[16px] font-bold text-action-foreground bg-action-primary border-0 rounded-full cursor-pointer no-underline shadow-primary [transition:background-color_var(--motion-fast),_box-shadow_var(--motion-fast)] enabled:hover:bg-action-hover enabled:active:bg-action-pressed enabled:active:shadow-none disabled:bg-disabled-bg disabled:text-disabled-text disabled:cursor-not-allowed disabled:shadow-none w-full"
              >
                <PlayIcon size={18} />
                <span>{t('typing.resume')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Submitting Loading Overlay */}
        {isSubmitting && (
          <div className="absolute inset-0 bg-overlay rounded-card flex flex-col items-center justify-center z-60 text-on-inverse">
            <div className="text-[18px] font-bold">
              {t('typing.submitting')}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={showExitConfirm}
        title={t('interfaceStates.exitTitle')}
        description={t('typing.abandonWarning')}
        confirmLabel={t('common.exit')}
        onCancel={() => setShowExitConfirm(false)}
        onConfirm={onExit}
        destructive
      />
      <ConfirmDialog
        open={showRestartConfirm}
        title={t('interfaceStates.restartTitle')}
        description={t('typing.restartWarning')}
        confirmLabel={t('common.restart')}
        onCancel={() => setShowRestartConfirm(false)}
        onConfirm={handleRestart}
      />
    </div>
  );
}
