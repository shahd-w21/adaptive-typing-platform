/**
 * Shared public navigation header used across the landing page, About Us,
 * Privacy & How It Works, and guest/auth recovery screens.
 *
 * Implements the Figma navy opening bar (node 6:2) with interactive "How it works"
 * (node 142:1452) and "Courses" (node 142:1957) wide paper mega-menus on desktop,
 * while preserving direct public page links and the accessible mobile drawer.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from '../../i18n/useTranslation.js';
import { AppearanceSelector } from '../controls/AppearanceSelector.jsx';
import { LanguageSelector } from '../controls/LanguageSelector.jsx';
import { Dialog } from '../ui/Dialog.jsx';
import {
  ChevronDownIcon,
  KeyboardIcon,
  MenuIcon,
  TrendingUpIcon,
  BookOpenIcon,
  XIcon,
} from '../ui/Icons.jsx';
import { BrandLogo } from '../ui/BrandLogo.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useScrollDirection } from '../../hooks/useScrollDirection.js';

/**
 * Render the public top navigation bar, wide desktop mega-menus, and mobile drawer.
 *
 * @param {object} props Component properties.
 * @param {string} props.activeTab Currently active public view identifier.
 * @param {(view: string) => void} props.onNavigate View navigation callback.
 * @returns {import('react').ReactElement} Public header and mobile dialog.
 */
export function PublicHeader({ activeTab, onNavigate }) {
  const { t, isRTL } = useTranslation();
  const { status, user, signOut } = useAuth();
  const location = useLocation();
  const routerNavigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [openMega, setOpenMega] = useState(null);
  const [hasFocusWithin, setHasFocusWithin] = useState(false);
  const { isScrolled, isHidden } = useScrollDirection();
  const shouldHide = isHidden && !openMega && !menuOpen && !hasFocusWithin;

  const menuId = useId();
  const megaPanelId = useId();
  const previousTab = useRef(activeTab);
  const headerRef = useRef(null);
  const howTriggerRef = useRef(null);
  const coursesTriggerRef = useRef(null);
  const hoverCloseTimerRef = useRef(null);

  useEffect(() => {
    if (previousTab.current !== activeTab) {
      document.getElementById('main-content')?.focus({ preventScroll: true });
      previousTab.current = activeTab;
    }
  }, [activeTab]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const handleBreakpoint = () => {
      if (desktop.matches) {
        setMenuOpen(false);
      } else {
        setOpenMega(null);
      }
    };
    desktop.addEventListener('change', handleBreakpoint);
    return () => desktop.removeEventListener('change', handleBreakpoint);
  }, []);

  // Close any open mega-menu when clicking outside the header or pressing Escape.
  useEffect(() => {
    if (!openMega) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setOpenMega(null);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        const triggerToFocus =
          openMega === 'how' ? howTriggerRef.current : coursesTriggerRef.current;
        setOpenMega(null);
        triggerToFocus?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMega]);

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  /** Cancel a scheduled pointer-leave close so diagonal movement into the panel stays open. */
  function cancelScheduledMegaClose() {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }

  /** Schedule mega-menu dismissal after pointer leaves both trigger and panel. */
  function scheduleMegaClose() {
    cancelScheduledMegaClose();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setOpenMega(null);
    }, 130);
  }

  /** Open a mega-menu on hover only for fine pointers so touch devices use explicit tap. */
  function handleMegaHover(kind) {
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches) {
      return;
    }
    cancelScheduledMegaClose();
    setOpenMega(kind);
  }

  /** Close overlays before invoking the route owner's navigation callback. */
  function navigate(view) {
    setMenuOpen(false);
    setOpenMega(null);
    onNavigate(view);
  }

  /**
   * Jump to a section anchor on the landing page, navigating to `/` first when
   * triggered from another public page such as `/about` or `/privacy`.
   *
   * @param {string} sectionId Target element ID on the landing page.
   */
  function navigateToLandingSection(sectionId) {
    setMenuOpen(false);
    setOpenMega(null);
    if (location.pathname === '/') {
      const section = document.getElementById(sectionId);
      if (section) {
        section.scrollIntoView({ behavior: 'smooth' });
        section.focus({ preventScroll: true });
      }
      return;
    }
    routerNavigate(`/#${sectionId}`);
  }

  const drawerDestinations = [
    { id: 'landing', label: t('nav.home') },
    { id: 'guestPractice', label: t('nav.guestPractice') },
    { id: 'about', label: t('nav.about') },
    { id: 'privacy', label: t('nav.privacy') },
  ];

  const headerPageDestinations = [
    { id: 'guestPractice', label: t('nav.guestPractice') },
    { id: 'about', label: t('nav.about') },
    { id: 'privacy', label: t('nav.privacy') },
  ];

  /**
   * Render navigation destinations with surface-appropriate contrast for either
   * the dark-navy desktop bar or the light/dark mobile drawer.
   *
   * @param {'header' | 'drawer'} surface Rendering surface context.
   * @returns {import('react').ReactElement[]} Navigation buttons.
   */
  function renderLinks(surface = 'header') {
    const isHeader = surface === 'header';
    const list = isHeader ? headerPageDestinations : drawerDestinations;

    return list.map((item) => {
      const isActive = activeTab === item.id;
      const surfaceClasses = isHeader
        ? isActive
          ? 'font-bold text-on-inverse'
          : 'font-medium text-on-inverse/72 hover:text-on-inverse'
        : isActive
          ? 'bg-learning-soft font-bold text-learning-strong'
          : 'font-medium text-muted hover:bg-subtle hover:text-ink';

      return (
        <button
          key={item.id}
          type="button"
          aria-current={isActive ? 'page' : undefined}
          onClick={() => navigate(item.id)}
          className={`tf-pressable inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
            isHeader
              ? 'public-header-link relative min-h-9 rounded-full px-3 py-1.5 text-[13px] xl:px-3.5 xl:text-[13.5px]'
              : 'min-h-11 rounded-control px-2.5 py-2 text-start text-[13px]'
          } ${surfaceClasses}`}
        >
          {isHeader && isActive && (
            <span
              className="size-1.5 shrink-0 rounded-full bg-[var(--tf-color-illustration-tangerine)]"
              aria-hidden="true"
            />
          )}
          <span>{item.label}</span>
        </button>
      );
    });
  }

  const megaContent =
    openMega === 'how'
      ? {
          intro: t('publicMenu.howIntro'),
          featuredLabel: t('publicMenu.howFeatured'),
          onFeatured: () => navigateToLandingSection('how-it-works'),
          items: [
            {
              key: 'level',
              icon: <TrendingUpIcon size={20} />,
              title: t('publicMenu.howItem1Title'),
              description: t('publicMenu.howItem1Desc'),
              onClick: () =>
                navigate(
                  status === 'authenticated'
                    ? user?.role === 'admin'
                      ? 'admin'
                      : 'dashboard'
                    : 'register',
                ),
            },
            {
              key: 'course',
              icon: <BookOpenIcon size={20} />,
              title: t('publicMenu.howItem2Title'),
              description: t('publicMenu.howItem2Desc'),
              onClick: () => navigateToLandingSection('course-preview'),
            },
            {
              key: 'adapts',
              icon: <KeyboardIcon size={20} />,
              title: t('publicMenu.howItem3Title'),
              description: t('publicMenu.howItem3Desc'),
              onClick: () => navigateToLandingSection('how-it-works'),
            },
          ],
        }
      : openMega === 'courses'
        ? {
            intro: t('publicMenu.coursesIntro'),
            featuredLabel: t('publicMenu.coursesFeatured'),
            onFeatured: () => navigateToLandingSection('course-preview'),
            items: [
              {
                key: 'foundations',
                icon: <BookOpenIcon size={20} />,
                title: t('publicMenu.coursesItem1Title'),
                description: t('publicMenu.coursesItem1Desc'),
                onClick: () => navigateToLandingSection('course-preview'),
              },
              {
                key: 'starting',
                icon: <TrendingUpIcon size={20} />,
                title: t('publicMenu.coursesItem2Title'),
                description: t('publicMenu.coursesItem2Desc'),
                onClick: () =>
                  navigate(
                    status === 'authenticated'
                      ? user?.role === 'admin'
                        ? 'admin'
                        : 'dashboard'
                      : 'register',
                  ),
              },
              {
                key: 'drill',
                icon: <KeyboardIcon size={20} />,
                title: t('publicMenu.coursesItem3Title'),
                description: t('publicMenu.coursesItem3Desc'),
                onClick: () => navigate('guestPractice'),
              },
            ],
          }
        : null;

  return (
    <>
      <a href="#main-content" className="skip-link">
        {t('navigation.skipToContent')}
      </a>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 px-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3">
        <header
          ref={headerRef}
          data-scrolled={isScrolled ? 'true' : undefined}
          data-hidden={shouldHide ? 'true' : undefined}
          onFocus={() => setHasFocusWithin(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setHasFocusWithin(false);
            }
          }}
          onMouseLeave={openMega ? scheduleMegaClose : undefined}
          className="site-header public-site-header pointer-events-auto relative mx-auto w-full max-w-[1320px] rounded-full border"
        >
          <div className="public-site-header__inner flex min-h-[52px] w-full flex-nowrap items-center justify-between gap-2 px-3 py-1 sm:min-h-[58px] sm:gap-3 sm:px-4 sm:py-1.5 lg:px-5 xl:px-6">
            {/* Brand Logo + Mobile Menu Trigger (start side: Left in EN · Right in AR) + Desktop Nav */}
            <div className="flex min-w-0 items-center gap-2 xl:gap-5">
              <button
                type="button"
                className="tf-pressable flex size-9 shrink-0 items-center justify-center rounded-full text-on-inverse/90 hover:bg-white/10 hover:text-on-inverse lg:hidden"
                aria-label={t('nav.openMenu')}
                aria-expanded={menuOpen}
                aria-controls={menuOpen ? menuId : undefined}
                onClick={() => setMenuOpen(true)}
              >
                <MenuIcon size={20} />
              </button>

              <Link
                to="/"
                aria-label={t('navigation.homeLabel')}
                onClick={() => setOpenMega(null)}
                className="flex min-h-9 shrink-0 items-center rounded-full text-on-inverse transition-opacity hover:opacity-90"
              >
                <BrandLogo compact={isScrolled} />
              </Link>

              <nav
                aria-label={t('navigation.public')}
                className="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1"
              >
                <button
                  ref={howTriggerRef}
                  type="button"
                  aria-expanded={openMega === 'how'}
                  aria-controls={openMega === 'how' ? megaPanelId : undefined}
                  onMouseEnter={() => handleMegaHover('how')}
                  onClick={() =>
                    setOpenMega((current) => (current === 'how' ? null : 'how'))
                  }
                  className={`public-header-link public-header-trigger tf-pressable inline-flex min-h-9 items-center gap-1 rounded-full px-3 py-1.5 text-[13px] whitespace-nowrap transition-colors xl:px-3.5 xl:text-[13.5px] ${
                    openMega === 'how'
                      ? 'bg-white/14 font-bold text-on-inverse'
                      : 'font-medium text-on-inverse/82 hover:bg-white/10 hover:text-on-inverse'
                  }`}
                >
                  <span>{t('nav.howItWorksMenu')}</span>
                  <ChevronDownIcon
                    size={14}
                    className={`transition-transform duration-150 ${
                      openMega === 'how' ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <button
                  ref={coursesTriggerRef}
                  type="button"
                  aria-expanded={openMega === 'courses'}
                  aria-controls={openMega === 'courses' ? megaPanelId : undefined}
                  onMouseEnter={() => handleMegaHover('courses')}
                  onClick={() =>
                    setOpenMega((current) =>
                      current === 'courses' ? null : 'courses',
                    )
                  }
                  className={`public-header-link public-header-trigger tf-pressable inline-flex min-h-9 items-center gap-1 rounded-full px-3 py-1.5 text-[13px] whitespace-nowrap transition-colors xl:px-3.5 xl:text-[13.5px] ${
                    openMega === 'courses'
                      ? 'bg-white/14 font-bold text-on-inverse'
                      : 'font-medium text-on-inverse/82 hover:bg-white/10 hover:text-on-inverse'
                  }`}
                >
                  <span>{t('nav.coursesMenu')}</span>
                  <ChevronDownIcon
                    size={14}
                    className={`transition-transform duration-150 ${
                      openMega === 'courses' ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {renderLinks('header')}
              </nav>
            </div>

            {/* Mobile Right/End: Primary CTA pill */}
            <div className="flex shrink-0 items-center lg:hidden">
              {status === 'authenticated' ? (
                <button
                  type="button"
                  onClick={() =>
                    navigate(user?.role === 'admin' ? 'admin' : 'dashboard')
                  }
                  className="tf-pressable min-h-9 whitespace-nowrap rounded-full bg-action-primary px-3.5 py-1.5 text-xs font-bold text-action-foreground hover:bg-action-hover sm:px-4 sm:text-[13px]"
                >
                  {t('nav.dashboard')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('register')}
                  className="tf-pressable min-h-9 whitespace-nowrap rounded-full bg-action-primary px-3.5 py-1.5 text-xs font-bold text-action-foreground hover:bg-action-hover sm:px-4 sm:text-[13px]"
                >
                  {t('nav.register')}
                </button>
              )}
            </div>

            {/* Desktop Right: Subtle controls + Login link + Pill primary CTA */}
            <div className="hidden shrink-0 items-center justify-end gap-2 lg:flex xl:gap-2.5">
              <div className="public-header-controls flex items-center gap-0.5 text-on-inverse/82">
                <span className="sr-only">{t('preferences.appearance')}</span>
                <AppearanceSelector compact />
                <span className="sr-only">{t('preferences.language')}</span>
                <LanguageSelector compact />
              </div>

              <span className="h-4 w-px bg-white/16" aria-hidden="true" />

              {status === 'authenticated' ? (
                <>
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="public-header-login tf-pressable inline-flex h-9 items-center rounded-full border border-white/16 px-3.5 text-[13px] font-medium text-on-inverse/88 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-on-inverse xl:text-[13.5px]"
                  >
                    {t('nav.logout')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(user?.role === 'admin' ? 'admin' : 'dashboard')
                    }
                    className="public-header-cta tf-pressable inline-flex h-9 items-center rounded-full bg-action-primary px-5 text-[13px] font-bold text-action-foreground transition-colors hover:bg-action-hover xl:text-[13.5px]"
                  >
                    {t('nav.dashboard')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('login')}
                    className="public-header-login tf-pressable inline-flex h-9 items-center rounded-full border border-white/16 px-3.5 text-[13px] font-medium text-on-inverse/88 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-on-inverse xl:text-[13.5px]"
                  >
                    {t('nav.login')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('register')}
                    className="public-header-cta tf-pressable inline-flex h-9 items-center rounded-full bg-action-primary px-5 text-[13px] font-bold text-action-foreground transition-colors hover:bg-action-hover xl:text-[13.5px]"
                  >
                    {t('nav.register')}
                  </button>
                </>
              )}
            </div>
          </div>

          {megaContent && (
            <div
              id={megaPanelId}
              onMouseEnter={cancelScheduledMegaClose}
              onMouseLeave={scheduleMegaClose}
              className="tf-menu-panel absolute inset-x-0 top-full z-50 mt-2.5 hidden rounded-card border border-border-subtle bg-surface p-6 text-ink shadow-popover before:absolute before:inset-x-0 before:-top-3 before:h-3 before:content-[''] lg:block"
            >
              <div className="grid grid-cols-[270px_1px_minmax(0,1fr)] items-stretch gap-7">
                <div className="flex flex-col justify-between gap-5">
                  <p className="m-0 font-editorial text-[30px] leading-[1.18] tracking-[-0.02em] text-ink">
                    {megaContent.intro}
                  </p>
                  <button
                    type="button"
                    onClick={megaContent.onFeatured}
                    className="tf-pressable inline-flex h-12 w-fit items-center gap-2 rounded-control border border-border-control bg-surface px-4 text-sm font-bold text-ink hover:border-learning-accent hover:bg-subtle"
                  >
                    <span>{megaContent.featuredLabel}</span>
                    <span aria-hidden="true">{isRTL ? '←' : '→'}</span>
                  </button>
                </div>

                <div className="bg-border-subtle" aria-hidden="true" />

                <div className="grid grid-cols-3 gap-4">
                  {megaContent.items.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onClick}
                      className="tf-pressable flex flex-col items-start gap-3 rounded-control border border-transparent p-3.5 text-start transition-colors hover:border-border-subtle hover:bg-page"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-12 items-center justify-center rounded-control border border-border-subtle bg-learning-soft text-learning-strong"
                      >
                        {item.icon}
                      </span>
                      <span className="text-base font-bold leading-snug text-ink">
                        {item.title}
                      </span>
                      <span className="text-sm leading-relaxed text-muted">
                        {item.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </header>
      </div>

      <Dialog
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        id={menuId}
        label={t('navigation.public')}
        className="tf-drawer m-0 me-auto h-dvh w-[min(21rem,88vw)] rounded-none border-0 border-e border-border-subtle p-0"
      >
        <div className="flex h-full flex-col bg-surface">
          {/* Drawer Header */}
          <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-page/60 px-5 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
            <Link
              to="/"
              onClick={() => setMenuOpen(false)}
              aria-label={t('navigation.homeLabel')}
              className="inline-flex items-center rounded-full"
            >
              <BrandLogo compact />
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label={t('common.close')}
              className="tf-pressable flex size-10 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface text-ink hover:bg-subtle"
            >
              <XIcon size={18} />
            </button>
          </div>

          {/* Drawer Navigation */}
          <nav
            aria-label={t('navigation.public')}
            className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-4 py-5"
          >
            <p className="mb-1 px-2.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
              {t('landing.exploreTitle')}
            </p>
            {drawerDestinations.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                  className={`tf-drawer__item tf-pressable flex min-h-12 w-full items-center justify-between gap-3 rounded-control px-3 py-2.5 text-start text-[14.5px] transition-colors ${
                    isActive
                      ? 'bg-learning-soft font-bold text-learning-strong'
                      : 'font-semibold text-ink hover:bg-subtle/80'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      className="size-2 shrink-0 rounded-full bg-learning-accent"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}

            <div className="my-4 border-t border-border-subtle" />

            <p className="mb-1 px-2.5 font-mono text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
              {t('landing.accountTitle')}
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              {status === 'authenticated' ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(user?.role === 'admin' ? 'admin' : 'dashboard')
                    }
                    className="tf-pressable flex min-h-12 w-full items-center justify-center rounded-full bg-action-primary px-4 py-2.5 text-sm font-bold text-action-foreground hover:bg-action-hover"
                  >
                    {t('nav.dashboard')}
                  </button>
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="tf-pressable flex min-h-11 w-full items-center justify-center rounded-full border border-border-control bg-surface px-4 py-2 text-sm font-bold text-ink hover:bg-subtle"
                  >
                    {t('nav.logout')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('register')}
                    className="tf-pressable flex min-h-12 w-full items-center justify-center rounded-full bg-action-primary px-4 py-2.5 text-sm font-bold text-action-foreground hover:bg-action-hover"
                  >
                    {t('nav.register')}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('login')}
                    className="tf-pressable flex min-h-11 w-full items-center justify-center rounded-full border border-border-control bg-surface px-4 py-2 text-sm font-bold text-ink hover:bg-subtle"
                  >
                    {t('nav.login')}
                  </button>
                </>
              )}
            </div>
          </nav>

          {/* Bottom Preferences Card */}
          <div className="mt-auto border-t border-border-subtle bg-page/60 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="grid gap-2.5 rounded-card border border-border-subtle bg-surface p-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] font-bold text-ink">
                  {t('preferences.language')}
                </span>
                <LanguageSelector compact />
              </div>
              <div className="h-px bg-border-subtle" aria-hidden="true" />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] font-bold text-ink">
                  {t('preferences.appearance')}
                </span>
                <AppearanceSelector compact />
              </div>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
