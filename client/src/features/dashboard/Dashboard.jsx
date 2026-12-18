// Existing server-backed dashboard reuses shared request and empty states.
import { Loading } from '../../components/Loading.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { useTranslation } from '../../i18n/useTranslation.js';
import {
  PlayIcon,
  FlameIcon,
  TrophyIcon,
  TrendingUpIcon,
  BookOpenIcon,
} from '../../components/ui/Icons.jsx';
import { useDashboard } from './hooks/useDashboard.js';
import { formatMetricNumber } from '../../lib/formatMetricNumber.js';

/** Display current request state without replacing the dashboard's data ownership. */
function RequestState({ error, onRetry, loading = false, retrying = false }) {
  if (loading) {
    return <Loading compact />;
  }
  return error ? (
    <ErrorMessage error={error} onRetry={onRetry} retrying={retrying} />
  ) : null;
}

function formatSessionDate(value, locale) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
}

/** Localize activity labels only; the server owns the actual adaptive reason. */
function getRecommendationCopy(recommendation, t) {
  const titles = {
    placement: 'dashboard.placementTitle',
    timed: 'dashboard.timedTitle',
    practice: 'dashboard.nextPractice',
  };
  return {
    title: t(titles[recommendation.activity]),
    reason: recommendation.reason,
  };
}

export function Dashboard({
  onStartPractice,
  onResumeSession,
  onNavigate,
  launchPending = false,
  hasActiveSession = false,
}) {
  const { isRTL, locale, t } = useTranslation();
  const dashboardQuery = useDashboard();

  if (dashboardQuery.isPending) {
    return <Loading labelKey="dashboard.loading" />;
  }
  if (dashboardQuery.isError && !dashboardQuery.data) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-4 font-display text-3xl font-bold">
          {t('dashboard.title')}
        </h1>
        <RequestState
          error={dashboardQuery.error}
          onRetry={() => dashboardQuery.refetch()}
          retrying={dashboardQuery.isFetching}
        />
      </div>
    );
  }

  const data = dashboardQuery.data;
  const user = data.user;
  const dailyGoal = data.dailyGoal;
  const goal = dailyGoal.goalMinutes;
  const minutes = dailyGoal.minutesToday;
  const goalPercent =
    goal > 0 ? Math.min(100, Math.round((minutes / goal) * 100)) : 0;
  const recentSessions = data.recentSessions;
  const recommendation = data.recommendation;
  const recommendationCopy = getRecommendationCopy(recommendation, t);

  return (
    <div className="grid grid-cols-[minmax(0,_1fr)_280px] gap-6 max-xl:grid-cols-1">
      <div className="flex min-w-0 flex-col gap-6">
        {dashboardQuery.isError && (
          <div>
            <p role="status" className="mb-2 text-muted">
              {t('dashboard.refreshFailed')}
            </p>
            <RequestState
              error={dashboardQuery.error}
              onRetry={() => dashboardQuery.refetch()}
              retrying={dashboardQuery.isFetching}
            />
          </div>
        )}
        <header>
          <h1 className="mb-1.5 font-display text-[32px] font-bold leading-[44px] max-md:text-[24px] max-md:leading-[32px]">
            {t('dashboard.welcome', {
              suffix: user.name ? `${isRTL ? '، ' : ', '}${user.name}` : '',
            })}
          </h1>
          <p className="text-muted">{t('dashboard.syncedActivity')}</p>
        </header>

        <section
          className="relative overflow-hidden rounded-card border border-border-subtle bg-inverse p-5 text-on-inverse shadow-card sm:p-8"
          aria-labelledby="recommendation-title"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[var(--tf-color-illustration-tangerine)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-16 -top-16 size-56 rounded-full bg-learning-accent/15 blur-2xl"
          />
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-xs font-semibold text-on-inverse">
            <span
              className="size-2 rounded-full bg-[var(--tf-color-illustration-tangerine)]"
              aria-hidden="true"
            />
            {t('dashboard.serverRecommendation')}
          </div>
          <h2
            id="recommendation-title"
            className="mb-2 font-display text-2xl font-extrabold tracking-tight text-on-inverse"
          >
            {recommendationCopy.title}
          </h2>
          {/* NOTE FOR DEVS ? BE-06/BE-07: replace English prose with reviewed
              reason codes/parameters when available; do not infer or translate policy. */}
          <p className="mb-6 max-w-2xl leading-relaxed text-on-inverse/80" lang="en" dir="ltr">
            {recommendationCopy.reason}
          </p>
          {recommendation.activity !== 'practice' && recommendation.activity !== 'placement' && (
            <p className="mb-4 text-sm text-on-inverse/75">
              {t('dashboard.modeUnavailable')}
            </p>
          )}
          {recommendation?.weakestKey && (
            <div className="mb-6 flex items-center gap-2.5 text-sm font-bold text-on-inverse">
              <span>{t('dashboard.focusKey')}</span>
              <kbd
                className="inline-flex size-11 items-center justify-center rounded-control border border-[var(--tf-color-illustration-tangerine)] bg-learning-accent font-mono text-base font-extrabold text-learning-foreground shadow-node"
                dir="ltr"
              >
                {recommendation.weakestKey.toUpperCase()}
              </kbd>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={
                hasActiveSession && onResumeSession
                  ? onResumeSession
                  : recommendation.activity === 'placement'
                    ? () => onNavigate('placement')
                    : onStartPractice
              }
              disabled={launchPending}
              aria-busy={launchPending}
              className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-control bg-learning-accent px-7 font-bold text-learning-foreground shadow-node transition hover:bg-action-hover active:translate-y-[1px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <PlayIcon size={18} />
              <span>
                {t(
                  launchPending
                    ? 'common.loading'
                    : hasActiveSession
                      ? 'sessionFlow.returnToSession'
                      : recommendation.activity === 'placement'
                        ? 'placement.startPlacement'
                        : recommendation.activity !== 'practice'
                          ? 'dashboard.practiceAlternative'
                          : 'dashboard.startPractice',
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-control border border-white/25 bg-white/10 px-5 text-sm font-bold text-on-inverse transition-colors hover:bg-white/20"
            >
              <BookOpenIcon size={16} />
              <span>{t('nav.courses')}</span>
            </button>
          </div>
        </section>

        <section
          className="tf-panel overflow-hidden rounded-card border border-border-subtle bg-surface shadow-card"
          aria-labelledby="recent-sessions-title"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-subtle/30 px-4 py-4 sm:px-6 sm:py-5">
            <h2
              id="recent-sessions-title"
              className="font-display text-xl font-bold"
            >
              {t('dashboard.recentSessions')}
            </h2>
            {recentSessions.length > 0 && (
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold tabular-nums text-muted border border-border-subtle">
                {recentSessions.length}
              </span>
            )}
          </div>
          {recentSessions.length === 0 ? (
            <EmptyState description={t('dashboard.emptySessions')} />
          ) : (
            <div
              className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-focus-ring"
              tabIndex={0}
              role="region"
              aria-labelledby="recent-sessions-title"
            >
              <table
                className={`w-full min-w-[520px] border-collapse ${isRTL ? 'text-right' : 'text-left'}`}
              >
                <thead>
                  <tr className="border-b border-border-subtle text-xs text-muted">
                    <th className="px-5 py-3">{t('dashboard.activity')}</th>
                    <th className="px-5 py-3">{t('dashboard.netSpeed')}</th>
                    <th className="px-5 py-3">{t('dashboard.rawAccuracy')}</th>
                    <th className="px-5 py-3">{t('dashboard.completed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSessions.map((session) => (
                    <tr
                      key={session.id}
                      className="border-b border-border-subtle text-sm transition-colors hover:bg-subtle/40 last:border-0"
                    >
                      <td className="px-5 py-3.5 font-semibold">
                        {t('dashboard.practiceLabel')}
                      </td>
                      <td className="px-5 py-3.5 font-mono font-bold text-learning-strong" dir="ltr">
                        {session.netWpm == null
                          ? t('dashboard.unavailable')
                          : `${formatMetricNumber(session.netWpm)} WPM`}
                      </td>
                      <td className="px-5 py-3.5 font-mono" dir="ltr">
                        {session.rawAccuracy == null ? (
                          t('dashboard.unavailable')
                        ) : (
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              session.rawAccuracy >= 95
                                ? 'bg-success-soft text-success-text'
                                : 'bg-subtle text-ink'
                            }`}
                          >
                            {`${formatMetricNumber(session.rawAccuracy)}%`}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-muted">
                        {formatSessionDate(session.completedAt, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <aside className="flex min-w-0 flex-col gap-5">
        <section
          className="tf-panel rounded-card border border-border-subtle bg-surface p-4 shadow-card sm:p-6"
          aria-labelledby="daily-goal-title"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="daily-goal-title" className="font-bold">
              {t('dashboard.dailyGoal')}
            </h2>
            <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-bold tabular-nums text-muted" dir="ltr">
              {minutes.toFixed(1)} / {goal} min
            </span>
          </div>
          <div
            className="h-3 overflow-hidden rounded-full bg-subtle"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax={goal || 1}
            aria-valuenow={Math.min(minutes, goal)}
            aria-label={t('dashboard.dailyGoal')}
          >
            <div
              className="h-full rounded-full bg-success-accent transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${goalPercent}%` }}
            />
          </div>
          <p className="mt-3 text-sm text-muted">
            {dailyGoal.done
              ? t('dashboard.goalComplete')
              : goal > 0
                ? t('dashboard.minutesRemaining', {
                    minutes: Math.max(0, goal - minutes).toFixed(1),
                  })
                : t('dashboard.setGoal')}
          </p>
        </section>

        <section
          className="rounded-card border border-warning-accent/25 bg-streak-panel p-4 shadow-card sm:p-6"
          aria-labelledby="account-level-title"
        >
          <div className="mb-3 flex items-center gap-2.5 text-streak-text">
            <FlameIcon size={20} />
            <h2 id="account-level-title" className="font-bold text-ink">
              {t('dashboard.dayStreak', { days: data.streak })}
            </h2>
          </div>
          <p className="mb-4 text-sm text-muted">
            {t('dashboard.accountProgress')}
          </p>
          <div className="flex items-center justify-between border-t border-border-subtle/70 pt-3 text-sm">
            <span className="inline-flex items-center gap-1.5 font-bold text-ink">
              <TrophyIcon size={15} />
              <span>
                {t('dashboard.level')} {user.level}
              </span>
            </span>
            <span className="font-mono font-bold text-ink" dir="ltr">
              {user.xp} XP
            </span>
          </div>
        </section>

        <section
          className="rounded-card border border-success-accent/25 bg-suggested-drill p-4 shadow-card sm:p-6"
          aria-labelledby="dashboard-review-title"
        >
          <h2 id="dashboard-review-title" className="mb-2 font-bold text-ink">
            {t('nav.review')}
          </h2>
          <p className="mb-4 text-sm text-muted">
            {t('dashboard.viewProgress')}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onNavigate('review')}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-border-control bg-surface px-4 text-sm font-bold text-ink transition hover:border-learning-accent hover:bg-learning-soft"
            >
              <span>{t('nav.review')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-control border border-transparent bg-transparent px-4 text-sm font-bold text-action-link transition hover:bg-surface/70"
            >
              <TrendingUpIcon size={16} />
              <span>{t('dashboard.viewProgress')}</span>
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}
