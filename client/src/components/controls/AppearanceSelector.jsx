// One-click light/dark theme toggle using the existing preferences provider.
import { usePreferences } from '../../context/preferences.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import { SunIcon, MoonIcon } from '../ui/Icons.jsx';

/**
 * Toggle presentation immediately between Light and Dark without a dropdown menu.
 *
 * @param {object} [props] Component properties.
 * @param {boolean} [props.compact=false] Render icon-only compact control.
 * @returns {import('react').ReactElement} Theme toggle button.
 */
export function AppearanceSelector({ compact = false }) {
  const { resolvedTheme, setThemePreference } = usePreferences();
  const { t } = useTranslation();
  const isDark = resolvedTheme === 'dark';
  const nextTheme = isDark ? 'light' : 'dark';
  const nextLabel = t(isDark ? 'preferences.light' : 'preferences.dark');
  const Icon = isDark ? SunIcon : MoonIcon;

  return (
    <button
      type="button"
      onClick={() => setThemePreference(nextTheme)}
      aria-label={`${t('preferences.appearance')}: ${nextLabel}`}
      aria-pressed={isDark}
      title={nextLabel}
      className={`inline-flex items-center justify-center gap-2 rounded-control border border-border-control bg-surface font-bold text-ink transition-colors hover:bg-subtle ${
        compact ? 'min-h-9 min-w-9 px-2 text-xs' : 'min-h-11 px-3 py-2 text-sm'
      }`}
    >
      <Icon size={18} aria-hidden="true" />
      {!compact && <span>{nextLabel}</span>}
    </button>
  );
}
