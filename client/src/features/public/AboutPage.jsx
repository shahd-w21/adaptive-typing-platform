/**
 * Public About Us page explaining TypeFlow's mission, accuracy-first learning
 * philosophy, and separation between deterministic courses and adaptive practice.
 * Styled as an editorial notebook + precision keyboard-grid showcase using only
 * semantic DESIGN.md tokens and existing EN/AR translation keys.
 */
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n/useTranslation.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useScrollReveal } from '../../hooks/useScrollReveal.js';
import { PublicFooter } from '../../components/layout/PublicFooter.jsx';
import {
  ArrowRightIcon,
  BookOpenIcon,
  KeyboardIcon,
  ShieldIcon,
  TrendingUpIcon,
} from '../../components/ui/Icons.jsx';

/**
 * Render the public About Us page using semantic design tokens so Light/Dark
 * themes and EN/AR RTL/LTR layouts remain consistent with the landing page.
 *
 * @returns {import('react').ReactElement} About page landmark content.
 */
export function AboutPage() {
  const { t, isRTL } = useTranslation();
  const { status, user } = useAuth();
  const rootRef = useRef(null);
  useScrollReveal(rootRef);

  const accountDestination = status === 'authenticated'
    ? user?.role === 'admin'
      ? '/admin'
      : '/dashboard'
    : '/register';

  const pillars = [
    {
      id: 'adaptive',
      index: '01',
      icon: TrendingUpIcon,
      title: t('publicPages.about.pillarAdaptiveTitle'),
      body: t('publicPages.about.pillarAdaptiveBody'),
    },
    {
      id: 'courses',
      index: '02',
      icon: BookOpenIcon,
      title: t('publicPages.about.pillarCoursesTitle'),
      body: t('publicPages.about.pillarCoursesBody'),
    },
    {
      id: 'keyboard',
      index: '03',
      icon: KeyboardIcon,
      title: t('publicPages.about.pillarKeyboardTitle'),
      body: t('publicPages.about.pillarKeyboardBody'),
    },
    {
      id: 'privacy',
      index: '04',
      icon: ShieldIcon,
      title: t('publicPages.about.pillarPrivacyTitle'),
      body: t('publicPages.about.pillarPrivacyBody'),
    },
  ];

  const [adaptivePillar, coursesPillar, keyboardPillar, privacyPillar] = pillars;
  const AdaptiveIcon = adaptivePillar.icon;
  const CoursesIcon = coursesPillar.icon;
  const KeyboardPillarIcon = keyboardPillar.icon;
  const PrivacyIcon = privacyPillar.icon;

  return (
    <div ref={rootRef} className="flex min-h-full flex-col bg-page text-ink">
      {/* Dark-navy editorial hero with subtle graph-paper grid */}
      <section
        className="tf-editorial-hero relative flex min-h-[420px] flex-col justify-center overflow-hidden bg-inverse px-4 pt-24 pb-12 text-on-inverse sm:min-h-[520px] sm:px-6 sm:pt-28 sm:pb-16 lg:h-[600px] lg:pt-28 lg:pb-16 xl:px-8"
        aria-labelledby="about-page-title"
      >
        <div className="tf-editorial-hero__grid" aria-hidden="true" />
        {/* Clean editorial schematic art matching the Privacy hero style */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 600"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-80 max-sm:opacity-25"
        >
          {/* Left slate quarter-arc + concentric ring */}
          <path d="M0 0H190V160C106 160 36 102 0 20V0Z" fill="#354962" fillOpacity="0.58" />
          <path d="M0 212C94 212 172 138 178 40L180 0" stroke="#B8C9E2" strokeOpacity="0.32" strokeWidth="1.2" />

          {/* Left progress-curve schematic card */}
          <g transform="translate(88 262) rotate(-5)">
            <rect width="144" height="90" rx="14" fill="#242E3E" stroke="#B5C9FA" strokeOpacity="0.46" strokeWidth="1.4" />
            <rect x="16" y="16" width="42" height="5" rx="2.5" fill="#FF8D43" />
            <path d="M18 68C38 62 50 48 68 46C86 44 98 32 126 26" stroke="#86EFAC" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="68" cy="46" r="3.5" fill="#86EFAC" />
            <circle cx="126" cy="26" r="4" fill="#145EFF" stroke="#FFFFFF" strokeWidth="1.5" />
            <line x1="18" y1="74" x2="126" y2="74" stroke="#B5C9FA" strokeOpacity="0.22" strokeWidth="1.2" />
          </g>
          <path d="M236 322H272" stroke="#FF8D43" strokeWidth="1.5" strokeDasharray="4 4" strokeOpacity="0.7" />
          <circle cx="280" cy="322" r="4" fill="#FF8D43" />

          {/* Right electric-blue arc + hairline */}
          <path d="M1250 0H1440V182C1334 182 1250 102 1250 0Z" fill="#145EFF" fillOpacity="0.64" />
          <path d="M1284 0C1284 82 1354 148 1440 148" stroke="#B5C9FA" strokeOpacity="0.42" strokeWidth="1.2" />

          {/* Right learning-path schematic card */}
          <g transform="translate(1204 268) rotate(5)">
            <rect width="140" height="98" rx="14" fill="#242E3E" stroke="#B8C9E2" strokeOpacity="0.44" strokeWidth="1.4" />
            <line x1="28" y1="24" x2="28" y2="74" stroke="#B5C9FA" strokeOpacity="0.32" strokeWidth="1.5" strokeDasharray="3 3" />
            <circle cx="28" cy="24" r="6" fill="#86EFAC" />
            <rect x="46" y="20" width="72" height="5.5" rx="2.75" fill="#F5F3F0" fillOpacity="0.54" />
            <circle cx="28" cy="49" r="6" fill="#145EFF" stroke="#FFFFFF" strokeWidth="1.5" />
            <rect x="46" y="45" width="60" height="5.5" rx="2.75" fill="#FF8D43" fillOpacity="0.88" />
            <circle cx="28" cy="74" r="5.5" fill="#1C2432" stroke="#B5C9FA" strokeOpacity="0.48" strokeWidth="1.5" />
            <rect x="46" y="70" width="50" height="5.5" rx="2.75" fill="#B5C9FA" fillOpacity="0.3" />
          </g>
        </svg>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-learning-accent via-[var(--tf-color-illustration-tangerine)] to-learning-accent/40"
        />

        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/8 px-4 py-1.5 font-mono text-xs font-semibold tracking-wider uppercase text-on-inverse">
            <span
              className="size-2 rounded-full bg-[var(--tf-color-illustration-tangerine)]"
              aria-hidden="true"
            />
            {t('publicPages.about.eyebrow')}
          </span>
          <h1
            id="about-page-title"
            className="mt-6 font-editorial rtl:font-arabic text-4xl font-normal tracking-[-0.03em] text-on-inverse sm:text-6xl sm:leading-[1.06]"
          >
            {t('publicPages.about.title')}
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-on-inverse/78 sm:text-lg">
            {t('publicPages.about.lead')}
          </p>
          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:mt-9 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
            <Link to={accountDestination} className="landing-primary tf-btn-shine tf-pressable">
              {status === 'authenticated'
                ? t('nav.dashboard')
                : t('landing.start')}
              <ArrowRightIcon
                size={19}
                className={isRTL ? 'rotate-180' : ''}
              />
            </Link>
            <Link
              to="/practice"
              className="tf-pressable inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-white/22 bg-white/8 px-6 py-3 font-bold text-on-inverse transition-colors hover:border-white/40 hover:bg-white/16"
            >
              {t('guest.tryAsGuest')}
              <ArrowRightIcon
                size={18}
                className={isRTL ? 'rotate-180' : ''}
              />
            </Link>
          </div>
        </div>
      </section>

      {/* Asymmetric Editorial Bento Grid */}
      <div className="mx-auto w-full max-w-[var(--content-max)] flex-1 px-4 py-14 sm:px-6 lg:py-20 xl:px-8">
        <div
          data-reveal
          className="grid gap-6 lg:grid-cols-12"
        >
          {/* 01 — Featured Dark-Navy Adaptive Card */}
          <article className="relative overflow-hidden rounded-[24px] border border-border-subtle bg-inverse p-7 text-on-inverse shadow-card sm:p-9 lg:col-span-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[var(--tf-color-illustration-tangerine)]"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl border border-white/18 bg-white/10 text-on-inverse">
                <AdaptiveIcon size={22} />
              </div>
              <span className="font-mono text-xs font-bold tracking-widest text-[var(--tf-color-illustration-tangerine)]" dir="ltr">
                {adaptivePillar.index}
              </span>
            </div>
            <h2 className="mt-7 font-editorial rtl:font-arabic text-2xl font-normal tracking-[-0.02em] text-on-inverse sm:text-4xl">
              {adaptivePillar.title}
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-on-inverse/78 sm:text-[15.5px]">
              {adaptivePillar.body}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-2.5" aria-hidden="true" dir="ltr" lang="en">
              {['F', 'J', 'D', 'K', ';'].map((key) => (
                <span
                  key={key}
                  className={`inline-flex size-10 items-center justify-center rounded-lg border font-mono text-sm font-bold ${
                    key === 'F' || key === 'J'
                      ? 'border-[var(--tf-color-illustration-tangerine)] bg-learning-accent text-learning-foreground'
                      : 'border-white/20 bg-white/8 text-on-inverse/82'
                  }`}
                >
                  {key}
                </span>
              ))}
            </div>
          </article>

          {/* 02 — Structured Courses (Warm Sand Accent) */}
          <article className="flex flex-col justify-between overflow-hidden rounded-[24px] border border-border-subtle bg-map-sand p-7 text-ink shadow-card sm:p-9 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border-subtle bg-surface text-learning-strong shadow-card">
                  <CoursesIcon size={22} />
                </div>
                <span className="font-mono text-xs font-bold tracking-widest text-muted" dir="ltr">
                  {coursesPillar.index}
                </span>
              </div>
              <h2 className="mt-7 font-display rtl:font-arabic text-2xl font-bold tracking-tight text-ink">
                {coursesPillar.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted sm:text-[15px]">
                {coursesPillar.body}
              </p>
            </div>
            <div className="mt-8 flex items-center gap-2 font-mono text-xs font-semibold text-muted" dir="ltr">
              <span className="size-2 rounded-full bg-success-accent" aria-hidden="true" />
              <span>01 → 02 → 03</span>
            </div>
          </article>

          {/* 03 — Physical Keyboard Focus (Soft Evidence Blue) */}
          <article className="flex flex-col justify-between rounded-[24px] border border-border-subtle bg-selected-key-evidence p-7 text-ink shadow-card sm:p-9 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border-subtle bg-surface text-learning-strong shadow-card">
                  <KeyboardPillarIcon size={22} />
                </div>
                <span className="font-mono text-xs font-bold tracking-widest text-muted" dir="ltr">
                  {keyboardPillar.index}
                </span>
              </div>
              <h2 className="mt-7 font-display rtl:font-arabic text-2xl font-bold tracking-tight text-ink">
                {keyboardPillar.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted sm:text-[15px]">
                {keyboardPillar.body}
              </p>
            </div>
            <p className="mt-8 font-mono text-xs font-semibold uppercase tracking-wider text-learning-strong" dir="ltr">
              EN · QWERTY · LTR
            </p>
          </article>

          {/* 04 — Privacy First (Soft Sage Band) */}
          <article className="flex flex-col justify-between rounded-[24px] border border-border-subtle bg-suggested-drill p-7 text-ink shadow-card sm:p-9 lg:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex size-12 items-center justify-center rounded-xl border border-border-subtle bg-surface text-success-text shadow-card">
                  <PrivacyIcon size={22} />
                </div>
                <span className="font-mono text-xs font-bold tracking-widest text-success-text" dir="ltr">
                  {privacyPillar.index}
                </span>
              </div>
              <h2 className="mt-7 font-display rtl:font-arabic text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {privacyPillar.title}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted sm:text-[15.5px]">
                {privacyPillar.body}
              </p>
            </div>
            <div className="mt-8 border-t border-border-subtle/70 pt-4">
              <Link to="/privacy" className="inline-flex items-center gap-2 text-sm font-bold text-ink hover:text-action-link">
                <span>{t('publicPages.about.readHowItWorks')}</span>
                <ArrowRightIcon size={16} className={isRTL ? 'rotate-180' : ''} />
              </Link>
            </div>
          </article>
        </div>

        {/* Notebook Manifesto Sheet */}
        <section
          data-reveal
          aria-labelledby="about-who-title"
          className="tf-notebook-card mt-14 rounded-[24px] border border-border-subtle bg-surface p-7 shadow-card sm:p-10 lg:p-12"
        >
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--tf-color-illustration-tangerine)]" dir="ltr">
            TYPEFLOW · NOTEBOOK
          </span>
          <h2
            id="about-who-title"
            className="mt-3 font-editorial rtl:font-arabic text-3xl font-normal tracking-[-0.02em] text-ink sm:text-5xl sm:leading-[1.08]"
          >
            {t('publicPages.about.storyTitle')}
          </h2>
          <p className="mt-5 max-w-3xl text-sm leading-relaxed text-muted sm:text-base sm:leading-8">
            {t('publicPages.about.storyBody')}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-border-subtle pt-6">
            <Link to="/privacy" className="landing-text-link">
              {t('publicPages.about.readHowItWorks')}
            </Link>
            <Link to="/" className="landing-text-link">
              {t('guest.backHome')}
            </Link>
          </div>
        </section>
      </div>

      <PublicFooter />
    </div>
  );
}
