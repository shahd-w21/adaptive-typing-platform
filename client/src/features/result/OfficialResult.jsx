// Render saved server results or explicitly labelled fixtures; never calculate rewards here.
import { useTranslation } from '../../i18n/useTranslation.js';
import { formatMetricNumber } from '../../lib/formatMetricNumber.js';
import {
  TrophyIcon,
  FlameIcon,
  ArrowRightIcon,
  CheckIcon,
  RotateCcwIcon,
} from '../../components/ui/Icons.jsx';

export function OfficialResult({
  result,
  xpEarned,
  streakDays,
  reason,
  assignedText = '',
  typedText = '',
  isOfficial = true,
  isGuest = false,
  showRewards = true,
  busy = false,
  onContinue,
  onRetry,
  onNextLesson,
  onGuestRegister,
  onNextPassage,
  onViewProgress,
}) {
  const { t, isRTL } = useTranslation();
  const expectedCharacters = Array.from(assignedText);
  const typedCharacters = Array.from(typedText);
  const courseEffect = result?.courseEffect ?? null;
  const isCourseLesson = Boolean(courseEffect);
  const canGoToNextLesson = Boolean(
    courseEffect?.lessonCompleted &&
      !courseEffect?.courseCompleted &&
      courseEffect?.nextLessonId &&
      courseEffect?.enrollmentId &&
      onNextLesson,
  );

  /** Format a display value/unit without turning absent evidence into zero. */
  function formatMetric(value, suffix = '') {
    const formatted = formatMetricNumber(value);
    if (formatted === null) {
      return t('dashboard.unavailable');
    }
    return `${formatted}${suffix}`;
  }

  const hasGrossWpm = result?.grossWpm != null;

  return (
    <div className="mx-auto my-0 max-w-4xl px-4 py-8">
      {/* Heading matching Figma Official Result */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display rtl:font-arabic text-[32px] font-bold leading-[44px] max-md:text-[24px] max-md:leading-[32px]">
            {t('results.completedTitle')}
          </h1>
          <p className="mt-1 text-[16px] font-normal leading-[26px] text-muted">
            {isGuest
              ? t('guest.resultDescription')
              : isOfficial
                ? t('results.officialDescription')
                : t('results.developmentSampleDescription')}
          </p>
        </div>
        <div className="inline-flex shrink-0 items-center gap-2 rounded-full bg-success-soft px-3.5 py-1.5 text-[14px] font-bold text-success-text">
          <CheckIcon size={16} />
          <span>
            {isGuest
              ? t('guest.resultBadge')
              : isOfficial
                ? t('results.officialResult')
                : t('results.developmentSampleLabel')}
          </span>
        </div>
      </div>

      {/* Notebook-style Session Results card */}
      <section
        aria-label={t('results.completedTitle')}
        className="tf-notebook-card mb-6 rounded-card border border-border-subtle bg-surface p-5 shadow-card sm:p-7"
      >
        <div
          className={`grid grid-cols-1 gap-5 sm:gap-6 ${
            hasGrossWpm ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
          }`}
        >
          {/* Net WPM */}
          <div>
            <div className="mb-1 text-[13px] font-semibold text-muted">
              {t('typing.wpm')}
            </div>
            <div className="font-mono text-[32px] font-extrabold leading-[40px] [font-variant-numeric:tabular-nums] text-learning-strong sm:text-[36px]">
              {formatMetric(result.netWpm)}
            </div>
          </div>

          {/* Gross WPM (shown only when returned by server) */}
          {hasGrossWpm && (
            <div>
              <div className="mb-1 text-[13px] font-semibold text-muted">
                {t('progress.grossWpm')}
              </div>
              <div className="font-mono text-[32px] font-extrabold leading-[40px] [font-variant-numeric:tabular-nums] text-ink sm:text-[36px]">
                {formatMetric(result.grossWpm)}
              </div>
            </div>
          )}

          {/* Raw Accuracy */}
          <div>
            <div className="mb-1 text-[13px] font-semibold text-muted">
              {t('typing.rawAccuracy')}
            </div>
            <div
              className={[
                'font-mono text-[32px] font-extrabold leading-[40px] [font-variant-numeric:tabular-nums] sm:text-[36px]',
                result.rawAccuracy == null ? 'text-muted' : 'text-learning-strong',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {formatMetric(result.rawAccuracy, '%')}
            </div>
          </div>

          {/* Final Accuracy */}
          <div>
            <div className="mb-1 text-[13px] font-semibold text-muted">
              {t('typing.finalAccuracy')}
            </div>
            <div className="font-mono text-[32px] font-extrabold leading-[40px] [font-variant-numeric:tabular-nums] text-ink sm:text-[36px]">
              {formatMetric(result.finalAccuracy, '%')}
            </div>
          </div>
        </div>
      </section>

      {/* 2-Column Evidence + Rewards Row */}
      <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        {(expectedCharacters.length > 0 || typedCharacters.length > 0) && (
          <section
            className="rounded-card border border-border-subtle bg-selected-key-evidence p-5 sm:p-6"
            aria-labelledby="session-evidence-title"
          >
            <h2
              id="session-evidence-title"
              className="mb-2 font-display text-xl font-bold text-ink"
            >
              {t('results.sessionEvidence')}
            </h2>
            <p className="mb-4 text-sm text-muted">
              {t('results.sessionEvidenceHelp')}
            </p>
            <p
              className="wrap-anywhere rounded-control border border-border-subtle bg-worked-paper p-4 font-mono text-lg leading-9 [font-variant-ligatures:none]"
              lang="en"
              dir="ltr"
              aria-label={t('results.sessionEvidence')}
            >
              {expectedCharacters.map((expected, index) => {
                const entered = typedCharacters[index];
                if (entered === undefined) {
                  return (
                    <span key={index} className="text-muted">
                      {expected === ' ' ? ' ' : expected}
                    </span>
                  );
                }
                const isMistake = entered !== expected;
                return (
                  <span
                    key={index}
                    className={isMistake
                      ? 'rounded-sm bg-error-soft text-error-text underline decoration-double decoration-2 underline-offset-4'
                      : 'text-ink'}
                    aria-label={isMistake
                      ? t('results.typedInsteadOf', {
                          typed:
                            entered === ' ' ? t('typing.spaceKey') : entered,
                          expected:
                            expected === ' ' ? t('typing.spaceKey') : expected,
                        })
                      : undefined}
                  >
                    {entered === ' ' && isMistake ? '␣' : entered}
                  </span>
                );
              })}
            </p>
          </section>
        )}

        {isOfficial && showRewards && (Number.isFinite(xpEarned) || Number.isFinite(streakDays)) && (
          <aside className="flex flex-col justify-between rounded-card border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
            <div>
              <div className="mb-3 flex items-center gap-2 text-reward-text">
                <TrophyIcon size={20} />
                <span className="font-bold text-[15px] text-ink">
                  {t('results.rewardsEarned')}
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                {Number.isFinite(xpEarned) && (
                  <div className="flex items-center gap-2 rounded-control bg-reward-soft px-3.5 py-2 text-[15px] font-bold text-reward-text">
                    <span aria-hidden="true">⭐</span>
                    <span>{t('results.xpEarned', { count: xpEarned })}</span>
                  </div>
                )}
                {Number.isFinite(streakDays) && (
                  <div className="flex items-center gap-2 rounded-control bg-streak-panel px-3.5 py-2 text-[15px] font-bold text-streak-text">
                    <FlameIcon size={18} />
                    <span>
                      {t('results.streakMaintained', { days: streakDays })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Dark Banner: Reason + Primary/Secondary Actions */}
      <section className="rounded-card border border-border-subtle bg-inverse p-5 text-on-inverse shadow-card sm:p-7">
        {isOfficial && reason && (
          <div className="mb-5">
            <h2 className="mb-1.5 font-display text-xl font-bold text-on-inverse">
              {t('results.whyPractice')}
            </h2>
            <p className="max-w-2xl text-[14px] leading-[22px] text-on-inverse/80">
              {reason}
            </p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
        {isCourseLesson ? (
          <>
            {canGoToNextLesson ? (
              <button
                type="button"
                onClick={() =>
                  onNextLesson({
                    enrollmentId: courseEffect.enrollmentId,
                    lessonId: courseEffect.nextLessonId,
                  })
                }
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-action-foreground bg-action-primary border-0 rounded-full cursor-pointer no-underline shadow-primary [transition:background-color_var(--motion-fast),_box-shadow_var(--motion-fast)] enabled:hover:bg-action-hover enabled:active:bg-action-pressed enabled:active:shadow-none disabled:bg-disabled-bg disabled:text-disabled-text disabled:cursor-not-allowed disabled:shadow-none h-12 py-0 px-8"
              >
                <span>{t('sessionFlow.nextLesson')}</span>
                <ArrowRightIcon
                  size={18}
                  className={[isRTL ? 'rotate-180' : 'transform-none']
                    .filter(Boolean)
                    .join(' ')}
                />
              </button>
            ) : !courseEffect.lessonCompleted ? (
              <button
                type="button"
                onClick={onRetry}
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-action-foreground bg-action-primary border-0 rounded-full cursor-pointer no-underline shadow-primary [transition:background-color_var(--motion-fast),_box-shadow_var(--motion-fast)] enabled:hover:bg-action-hover enabled:active:bg-action-pressed enabled:active:shadow-none disabled:bg-disabled-bg disabled:text-disabled-text disabled:cursor-not-allowed disabled:shadow-none h-12 py-0 px-8"
              >
                <RotateCcwIcon size={18} />
                <span>{t('sessionFlow.tryAgain')}</span>
              </button>
            ) : null}

            {onViewProgress && (
              <button
                type="button"
                onClick={onViewProgress}
                disabled={busy}
                className="inline-flex min-h-12 items-center justify-center rounded-control border border-border-control bg-surface px-6 font-bold text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('results.viewProgress')}
              </button>
            )}

            <button
              type="button"
              onClick={onContinue}
              disabled={busy}
              className={
                canGoToNextLesson || !courseEffect.lessonCompleted
                  ? 'inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-ink bg-surface border-2 border-border-control rounded-full cursor-pointer no-underline [transition:background-color_var(--motion-fast),_border-color_var(--motion-fast)] enabled:hover:bg-subtle enabled:hover:border-ink disabled:border-border-subtle disabled:text-disabled-text disabled:cursor-not-allowed h-12 py-0 px-6'
                  : 'inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-action-foreground bg-action-primary border-0 rounded-full cursor-pointer no-underline shadow-primary [transition:background-color_var(--motion-fast),_box-shadow_var(--motion-fast)] enabled:hover:bg-action-hover enabled:active:bg-action-pressed enabled:active:shadow-none disabled:bg-disabled-bg disabled:text-disabled-text disabled:cursor-not-allowed disabled:shadow-none h-12 py-0 px-8'
              }
            >
              <span>{t('sessionFlow.backToCoursePath')}</span>
              <ArrowRightIcon
                size={18}
                className={[isRTL ? 'rotate-180' : 'transform-none']
                  .filter(Boolean)
                  .join(' ')}
              />
            </button>
          </>
        ) : isGuest ? (
          <>
            <button
              type="button"
              onClick={onRetry}
              disabled={busy}
              className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-border-control bg-surface px-6 font-body text-[16px] font-bold text-ink rtl:font-arabic hover:border-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RotateCcwIcon size={18} />
              <span>{t('sessionFlow.practiceAgain')}</span>
            </button>

            {onNextPassage && (
              <button
                type="button"
                onClick={onNextPassage}
                disabled={busy}
                className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-border-control bg-surface px-6 font-body text-[16px] font-bold text-ink rtl:font-arabic hover:border-learning-accent hover:bg-learning-soft hover:text-learning-strong disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{t('guest.tryAnotherPassage')}</span>
              </button>
            )}

            {onGuestRegister && (
              <button
                type="button"
                onClick={onGuestRegister}
                disabled={busy}
                className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-action-primary px-8 font-body text-[16px] font-bold text-action-foreground shadow-primary rtl:font-arabic hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{t('guest.createAccountToSave')}</span>
                <ArrowRightIcon
                  size={18}
                  className={isRTL ? 'rotate-180' : 'transform-none'}
                />
              </button>
            )}

            <button
              type="button"
              onClick={onContinue}
              disabled={busy}
              className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-surface px-5 text-sm font-bold text-muted hover:border-border-control hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t('guest.backToGuestPractice')}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onRetry}
              disabled={busy}
              className={
                result.passed === false
                  ? 'inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-action-foreground bg-action-primary border-0 rounded-full cursor-pointer no-underline shadow-primary [transition:background-color_var(--motion-fast),_box-shadow_var(--motion-fast)] enabled:hover:bg-action-hover enabled:active:bg-action-pressed enabled:active:shadow-none disabled:bg-disabled-bg disabled:text-disabled-text disabled:cursor-not-allowed disabled:shadow-none h-12 py-0 px-8'
                  : 'inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-ink bg-surface border-2 border-border-control rounded-full cursor-pointer no-underline [transition:background-color_var(--motion-fast),_border-color_var(--motion-fast)] enabled:hover:bg-subtle enabled:hover:border-ink disabled:border-border-subtle disabled:text-disabled-text disabled:cursor-not-allowed h-12 py-0 px-6'
              }
            >
              <RotateCcwIcon size={18} />
              <span>
                {result.passed === false
                  ? t('sessionFlow.tryAgain')
                  : t('sessionFlow.practiceAgain')}
              </span>
            </button>

            {onViewProgress && (
              <button
                type="button"
                onClick={onViewProgress}
                disabled={busy}
                className="inline-flex min-h-12 items-center justify-center rounded-control border border-border-control bg-surface px-6 font-bold text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t('results.viewProgress')}
              </button>
            )}

            <button
              type="button"
              onClick={onContinue}
              disabled={busy}
              className={
                result.passed === false
                  ? 'inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-ink bg-surface border-2 border-border-control rounded-full cursor-pointer no-underline [transition:background-color_var(--motion-fast),_border-color_var(--motion-fast)] enabled:hover:bg-subtle enabled:hover:border-ink disabled:border-border-subtle disabled:text-disabled-text disabled:cursor-not-allowed h-12 py-0 px-6'
                  : 'inline-flex items-center justify-center gap-2 font-body rtl:font-arabic text-[16px] font-bold text-action-foreground bg-action-primary border-0 rounded-full cursor-pointer no-underline shadow-primary [transition:background-color_var(--motion-fast),_box-shadow_var(--motion-fast)] enabled:hover:bg-action-hover enabled:active:bg-action-pressed enabled:active:shadow-none disabled:bg-disabled-bg disabled:text-disabled-text disabled:cursor-not-allowed disabled:shadow-none h-12 py-0 px-8'
              }
            >
              <span>{t('sessionFlow.returnToDashboard')}</span>
              <ArrowRightIcon
                size={18}
                className={[isRTL ? 'rotate-180' : 'transform-none']
                  .filter(Boolean)
                  .join(' ')}
              />
            </button>
          </>
        )}
        </div>
      </section>
    </div>
  );
}
