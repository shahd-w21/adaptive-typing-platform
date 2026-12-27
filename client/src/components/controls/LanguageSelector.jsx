// One-click English/Arabic interface toggle preserving save feedback and retry.
import { usePreferences } from '../../context/preferences.js';
import { useTranslation } from '../../i18n/useTranslation.js';
import { GlobeIcon } from '../ui/Icons.jsx';

/**
 * Toggle interface locale immediately between English and Arabic without a
 * dropdown menu while keeping English exercise content independent.
 *
 * @param {object} [props] Component properties.
 * @param {boolean} [props.compact=false] Render compact code label.
 * @returns {import('react').ReactElement} Locale toggle button and save status toast.
 */
export function LanguageSelector({ compact = false }) {
  const { uiLocale, setUiLocale, saveStatus, retryPreferenceSave } = usePreferences();
  const { t } = useTranslation();
  const isArabic = uiLocale === 'ar';
  const nextLocale = isArabic ? 'en' : 'ar';
  const nextLabel = t(isArabic ? 'preferences.langEn' : 'preferences.langAr');

  return (
    <>
      <button
        type="button"
        onClick={() => setUiLocale(nextLocale)}
        aria-label={`${t('preferences.language')}: ${nextLabel}`}
        title={nextLabel}
        lang={nextLocale}
        className={`inline-flex items-center justify-center gap-1.5 rounded-control border border-border-control bg-surface font-bold text-ink transition-colors hover:bg-subtle ${
          compact ? 'min-h-9 px-2.5 text-xs' : 'min-h-11 px-3 py-2 text-sm'
        }`}
      >
        <GlobeIcon size={17} aria-hidden="true" />
        <span className={compact ? 'font-mono text-[11px] uppercase' : undefined}>
          {compact ? (isArabic ? 'EN' : 'AR') : nextLabel}
        </span>
      </button>
      {(saveStatus === 'saving' || saveStatus === 'error') && (
        <div
          className="fixed end-3 top-[calc(var(--header-height)+0.5rem)] z-100 flex w-[min(22rem,calc(100vw_-_1.5rem))] items-center gap-3 rounded-control border border-border-subtle bg-surface p-3 text-sm shadow-popover"
          role={saveStatus === 'error' ? 'alert' : 'status'}
        >
          <span className="min-w-0 flex-1 text-ink">
            {t(saveStatus === 'saving' ? 'preferences.saving' : 'preferences.saveFailed')}
          </span>
          {saveStatus === 'error' && (
            <button
              type="button"
              onClick={retryPreferenceSave}
              className="min-h-11 shrink-0 rounded-full px-3 py-2 font-bold text-action-link hover:bg-learning-soft"
            >
              {t('preferences.saveRetry')}
            </button>
          )}
        </div>
      )}
    </>
  );
}
