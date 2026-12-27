/**
 * Architectural footer shared across standalone public reference pages
 * (About Us, Privacy & How It Works) matching the landing page keyboard deck
 * footer so navigation and brand voice stay unified across public routes.
 */
import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n/useTranslation.js';
import { useAuth } from '../../hooks/useAuth.js';
import { BrandLogo } from '../ui/BrandLogo.jsx';

/**
 * Render the compact public page footer.
 *
 * @returns {import('react').ReactElement} Footer landmark.
 */
export function PublicFooter() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const accountDestination = status === 'authenticated'
    ? user?.role === 'admin'
      ? '/admin'
      : '/dashboard'
    : '/login';

  return (
    <footer className="tf-deck-footer mt-16 border-t border-white/10 bg-inverse text-on-inverse">
      <div className="mx-auto flex w-full max-w-[var(--content-max)] flex-col gap-6 px-4 py-10 sm:px-6 xl:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2">
            <Link
              to="/"
              aria-label={t('navigation.homeLabel')}
              className="inline-flex w-fit items-center rounded-full text-on-inverse transition-opacity hover:opacity-90"
            >
              <BrandLogo compact />
            </Link>
            <p className="text-xs text-on-inverse/68">
              © {new Date().getFullYear()} TypeFlow · {t('landing.footerNote')}
            </p>
          </div>

          <nav
            aria-label={t('landing.exploreTitle')}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold"
          >
            <Link to="/" className="min-h-10 inline-flex items-center text-on-inverse/82 transition-colors hover:text-on-inverse">
              {t('nav.home')}
            </Link>
            <Link to="/practice" className="min-h-10 inline-flex items-center text-on-inverse/82 transition-colors hover:text-on-inverse">
              {t('nav.guestPractice')}
            </Link>
            <Link to="/about" className="min-h-10 inline-flex items-center text-on-inverse/82 transition-colors hover:text-on-inverse">
              {t('nav.about')}
            </Link>
            <Link to="/privacy" className="min-h-10 inline-flex items-center text-on-inverse/82 transition-colors hover:text-on-inverse">
              {t('nav.privacy')}
            </Link>
            <Link to={accountDestination} className="min-h-10 inline-flex items-center text-on-inverse transition-colors hover:text-[var(--tf-color-illustration-tangerine)]">
              {status === 'authenticated' ? t('nav.dashboard') : t('auth.loginAction')}
            </Link>
          </nav>

          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="tf-footer-top-btn tf-pressable w-fit"
          >
            <span aria-hidden="true">↑</span>
            <span>Back to top</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
