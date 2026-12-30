/**
 * Public Privacy & How It Works page documenting TypeFlow's official scoring,
 * adaptive practice vs. deterministic courses, Guest Mode boundaries, and
 * account privacy controls. Styled as a clean technical spec sheet using only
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
  CheckIcon,
  KeyboardIcon,
  LockIcon,
  ShieldIcon,
} from '../../components/ui/Icons.jsx';

/**
 * Render the public Privacy & How It Works reference page accessible from
 * `/privacy` and `/how-it-works`.
 *
 * @returns {import('react').ReactElement} Privacy and methodology page.
 */
export function PrivacyHowItWorksPage() {
  const { t, isRTL } = useTranslation();
  const { status, user } = useAuth();
  const rootRef = useRef(null);
  useScrollReveal(rootRef);

  const accountDestination = status === 'authenticated'
    ? user?.role === 'admin'
      ? '/admin'
      : '/dashboard'
    : '/register';

  const howItWorksItems = [
    {
      id: 'scoring',
      step: '01',
      icon: CheckIcon,
      title: t('publicPages.privacy.howScoringTitle'),
      body: t('publicPages.privacy.howScoringBody'),
    },
    {
      id: 'adaptation',
      step: '02',
      icon: KeyboardIcon,
      title: t('publicPages.privacy.howAdaptationTitle'),
      body: t('publicPages.privacy.howAdaptationBody'),
    },
    {
      id: 'guest',
      step: '03',
      icon: ShieldIcon,
      title: t('publicPages.privacy.howGuestTitle'),
      body: t('publicPages.privacy.howGuestBody'),
    },
  ];

  const privacyPoints = [
    {
      id: 'stored',
      code: 'P-01',
      title: t('publicPages.privacy.dataStoredTitle'),
      body: t('publicPages.privacy.dataStoredBody'),
    },
    {
      id: 'keystrokes',
      code: 'P-02',
      title: t('publicPages.privacy.keystrokeRetentionTitle'),
      body: t('publicPages.privacy.keystrokeRetentionBody'),
    },
    {
      id: 'auth',
      code: 'P-03',
      title: t('publicPages.privacy.authSecurityTitle'),
      body: t('publicPages.privacy.authSecurityBody'),
    },
    {
      id: 'control',
      code: 'P-04',
      title: t('publicPages.privacy.accountControlTitle'),
      body: t('publicPages.privacy.accountControlBody'),
    },
  ];

  return (
    <div ref={rootRef} className="flex min-h-full flex-col bg-page text-ink">
      {/* Dark-navy technical header with quick jump pills */}
      <header className="tf-editorial-hero relative flex min-h-[420px] flex-col justify-center overflow-hidden bg-inverse px-4 pt-24 pb-12 text-on-inverse sm:min-h-[520px] sm:px-6 sm:pt-28 sm:pb-16 lg:h-[600px] lg:pt-28 lg:pb-16 xl:px-8">
        <div className="tf-editorial-hero__grid" aria-hidden="true" />
        {/* Layered geometric technical art matching the About hero */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 600"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-90 max-sm:opacity-30"
        >
          {/* Left slate quarter-arc + concentric ring */}
          <path d="M0 0H210V176C116 176 40 112 0 22V0Z" fill="#354962" fillOpacity="0.62" />
          <path d="M0 228C104 228 190 146 196 42L198 0" stroke="#B8C9E2" strokeOpacity="0.34" strokeWidth="1.2" />
          <rect x="234" y="0" width="34" height="68" rx="17" fill="#86EFAC" fillOpacity="0.28" stroke="#86EFAC" strokeOpacity="0.55" strokeWidth="1.2" />

          {/* Left shield blueprint + verified badge + pulse line */}
          <g transform="translate(86 218) rotate(-5)">
            <path d="M46 0L88 16V52C88 80 69 102 46 112C23 102 4 80 4 52V16L46 0Z" fill="#242E3E" stroke="#B5C9FA" strokeOpacity="0.55" strokeWidth="1.5" />
            <path d="M31 54L41 64L62 41" stroke="#86EFAC" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <path d="M180 288H236" stroke="#FF8D43" strokeWidth="1.6" strokeDasharray="4 4" strokeOpacity="0.8" />
          <circle cx="244" cy="288" r="5" fill="#FF8D43" />
          <g transform="translate(114 374) rotate(4)">
            <rect width="128" height="44" rx="10" fill="#1C2432" stroke="#B5C9FA" strokeOpacity="0.35" strokeWidth="1.2" />
            <circle cx="22" cy="22" r="6" fill="#86EFAC" fillOpacity="0.8" />
            <rect x="38" y="14" width="62" height="5" rx="2.5" fill="#F5F3F0" fillOpacity="0.55" />
            <rect x="38" y="25" width="44" height="4" rx="2" fill="#B5C9FA" fillOpacity="0.35" />
          </g>
          <path d="M0 448C92 436 168 462 248 520" stroke="#B5C9FA" strokeOpacity="0.2" strokeWidth="1.2" />

          {/* Right electric-blue arc + hairline */}
          <path d="M1230 0H1440V202C1324 202 1230 112 1230 0Z" fill="#145EFF" fillOpacity="0.7" />
          <path d="M1268 0C1268 92 1344 166 1440 166" stroke="#B5C9FA" strokeOpacity="0.46" strokeWidth="1.3" />
          <circle cx="1186" cy="116" r="14" stroke="#FF8D43" strokeOpacity="0.65" strokeWidth="1.5" />
          <circle cx="1186" cy="116" r="4" fill="#FF8D43" />

          {/* Right stacked spec schematic cards */}
          <g transform="translate(1202 222) rotate(6)">
            <rect width="136" height="86" rx="14" fill="#242E3E" stroke="#B8C9E2" strokeOpacity="0.45" strokeWidth="1.4" />
            <rect x="16" y="18" width="48" height="6" rx="3" fill="#FF8D43" />
            <rect x="16" y="36" width="102" height="4.5" rx="2.25" fill="#B5C9FA" fillOpacity="0.52" />
            <rect x="16" y="50" width="84" height="4.5" rx="2.25" fill="#B5C9FA" fillOpacity="0.36" />
            <rect x="16" y="64" width="60" height="4.5" rx="2.25" fill="#86EFAC" fillOpacity="0.5" />
          </g>
          <g transform="translate(1158 344) rotate(-5)">
            <rect width="98" height="58" rx="12" fill="#1C2432" stroke="#B5C9FA" strokeOpacity="0.36" strokeWidth="1.2" />
            <rect x="14" y="14" width="28" height="28" rx="7" fill="#145EFF" fillOpacity="0.85" />
            <path d="M24 28V24C24 21.8 25.8 20 28 20C30.2 20 32 21.8 32 24V28M22 28H34V35H22V28Z" stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="52" y="19" width="32" height="4.5" rx="2.25" fill="#F5F3F0" fillOpacity="0.5" />
            <rect x="52" y="30" width="22" height="4" rx="2" fill="#B5C9FA" fillOpacity="0.3" />
          </g>
          <path d="M1248 456H1440V520H1180C1200 482 1222 460 1248 456Z" fill="#354962" fillOpacity="0.35" />
        </svg>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--tf-color-illustration-tangerine)] via-learning-accent to-success-accent/60"
        />

        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/8 px-4 py-1.5 font-mono text-xs font-semibold tracking-wider uppercase text-on-inverse">
            <span
              className="size-2 rounded-full bg-[var(--tf-color-illustration-tangerine)]"
              aria-hidden="true"
            />
            {t('publicPages.privacy.eyebrow')}
          </span>
          <h1 className="mt-6 font-editorial rtl:font-arabic text-4xl font-normal tracking-[-0.03em] text-on-inverse sm:text-6xl sm:leading-[1.06]">
            {t('publicPages.privacy.title')}
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-on-inverse/78 sm:text-lg">
            {t('publicPages.privacy.lead')}
          </p>

          <nav
            aria-label={t('publicPages.privacy.title')}
            className="mt-8 flex flex-wrap items-center justify-center gap-2.5"
          >
            <a
              href="#how-it-works-heading"
              className="tf-pressable inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/8 px-4 py-2 text-xs font-bold text-on-inverse transition-colors hover:border-white/35 hover:bg-white/16"
            >
              <span className="font-mono text-[var(--tf-color-illustration-tangerine)]">01</span>
              <span>{t('publicPages.privacy.howHeading')}</span>
            </a>
            <a
              href="#privacy-policy-heading"
              className="tf-pressable inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/8 px-4 py-2 text-xs font-bold text-on-inverse transition-colors hover:border-white/35 hover:bg-white/16"
            >
              <span className="font-mono text-[var(--tf-color-illustration-tangerine)]">02</span>
              <span>{t('publicPages.privacy.privacyHeading')}</span>
            </a>
          </nav>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[var(--content-max)] flex-1 px-4 py-14 sm:px-6 lg:py-20 xl:px-8">
        {/* Section 01: How It Works Stepper Cards */}
        <section
          data-reveal
          aria-labelledby="how-it-works-heading"
        >
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
            <div>
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--tf-color-illustration-tangerine)]" dir="ltr">
                SECTION 01
              </span>
              <h2
                id="how-it-works-heading"
                className="mt-1 font-editorial rtl:font-arabic text-3xl font-normal tracking-[-0.02em] text-ink sm:text-4xl"
              >
                {t('publicPages.privacy.howHeading')}
              </h2>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {howItWorksItems.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.id}
                  className="tf-card-interactive flex flex-col justify-between gap-5 rounded-[22px] border border-border-subtle bg-surface p-6 shadow-card sm:p-8"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex size-12 items-center justify-center rounded-xl border border-learning-accent/20 bg-learning-soft text-learning-strong">
                        <Icon size={20} />
                      </div>
                      <span
                        className="rounded-full border border-border-subtle bg-page px-3 py-1 font-mono text-xs font-bold text-muted"
                        dir="ltr"
                      >
                        {item.step}
                      </span>
                    </div>
                    <h3 className="mt-6 font-display rtl:font-arabic text-xl font-bold tracking-tight text-ink">
                      {item.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-muted sm:text-[15px]">
                      {item.body}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 02: Privacy Spec Sheet Ledger */}
        <section
          data-reveal
          aria-labelledby="privacy-policy-heading"
          className="tf-notebook-card mt-16 rounded-[24px] border border-border-subtle bg-surface p-7 shadow-card sm:p-10 lg:p-12"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-6">
            <div className="flex items-center gap-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-suggested-drill text-success-text">
                <LockIcon size={20} />
              </div>
              <div>
                <span className="font-mono text-xs font-bold uppercase tracking-widest text-muted" dir="ltr">
                  SECTION 02 · SPEC
                </span>
                <h2
                  id="privacy-policy-heading"
                  className="font-editorial rtl:font-arabic text-3xl font-normal tracking-[-0.02em] text-ink sm:text-4xl"
                >
                  {t('publicPages.privacy.privacyHeading')}
                </h2>
              </div>
            </div>
          </div>

          <div className="grid divide-y divide-border-subtle md:grid-cols-2 md:divide-y-0 md:gap-x-10">
            {privacyPoints.map((point, index) => (
              <article
                key={point.id}
                className={`py-7 ${
                  index >= 2 ? 'md:border-t md:border-border-subtle' : ''
                }`}
              >
                <span
                  className="inline-flex rounded-full bg-page px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-learning-strong"
                  dir="ltr"
                >
                  {point.code}
                </span>
                <h3 className="mt-3 font-display rtl:font-arabic text-lg font-bold text-ink">
                  {point.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-[15px]">
                  {point.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Bottom Dark-Navy Callout Strip */}
        <section
          data-reveal
          className="relative mt-14 overflow-hidden rounded-[24px] border border-border-subtle bg-inverse p-8 text-on-inverse shadow-card sm:p-10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[var(--tf-color-illustration-tangerine)]"
          />
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="font-editorial rtl:font-arabic text-2xl font-normal tracking-[-0.02em] text-on-inverse sm:text-4xl">
                {t('landing.closingTitle')}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-on-inverse/78 sm:text-base">
                {t('landing.closingDescription')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3.5">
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
                className="tf-pressable inline-flex min-h-[52px] items-center justify-center rounded-full border border-white/22 bg-white/8 px-5 text-sm font-bold text-on-inverse transition-colors hover:border-white/40 hover:bg-white/16"
              >
                {t('guest.tryAsGuest')}
              </Link>
            </div>
          </div>
        </section>
      </div>

      <PublicFooter />
    </div>
  );
}
