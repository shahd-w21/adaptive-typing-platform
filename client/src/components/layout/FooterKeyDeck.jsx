/**
 * Decorative interactive home-row keycap strip for the public landing footer.
 * Reacts to pointer taps/clicks and passive physical key presses (ignoring
 * editable form controls) to give visitors a tactile keyboard-native touch
 * without starting a session or capturing keystroke logs.
 */
import { useEffect, useState } from 'react';

const HOME_ROW_KEYS = [
  { key: 'a', label: 'A', finger: 'Left pinky' },
  { key: 's', label: 'S', finger: 'Left ring' },
  { key: 'd', label: 'D', finger: 'Left middle' },
  { key: 'f', label: 'F', finger: 'Left index anchor', anchor: true },
  { key: 'j', label: 'J', finger: 'Right index anchor', anchor: true },
  { key: 'k', label: 'K', finger: 'Right middle' },
  { key: 'l', label: 'L', finger: 'Right ring' },
  { key: ';', label: ';', finger: 'Right pinky' },
];

const HOME_ROW_MAP = new Map(HOME_ROW_KEYS.map((item) => [item.key, item]));

/**
 * Determine whether an event target accepts text input so passive footer
 * highlights never interfere with typing inside forms or dialogs.
 *
 * @param {EventTarget | null} target Event target element.
 * @returns {boolean} True when key presses should be ignored.
 */
function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Render the compact interactive home-row keycap strip.
 *
 * @returns {import('react').ReactElement} Interactive decorative key deck.
 */
export function FooterKeyDeck() {
  const [activeKey, setActiveKey] = useState(null);

  useEffect(() => {
    let releaseTimer = null;

    const triggerKey = (rawKey) => {
      const normalized = rawKey.toLowerCase();
      if (!HOME_ROW_MAP.has(normalized)) {
        return;
      }

      setActiveKey(normalized);
      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
      }
      releaseTimer = window.setTimeout(() => {
        setActiveKey((current) => (current === normalized ? null : current));
      }, 280);
    };

    const handleKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isEditableTarget(event.target)) {
        return;
      }
      triggerKey(event.key);
    };

    window.addEventListener('keydown', handleKeyDown, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
      }
    };
  }, []);

  const activeItem = activeKey ? HOME_ROW_MAP.get(activeKey) : null;

  return (
    <div className="tf-keydeck" dir="ltr" lang="en">
      <div className="tf-keydeck__rail" role="group" aria-label="Home row preview keys">
        {HOME_ROW_KEYS.map((item) => {
          const isPressed = activeKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              data-anchor={item.anchor ? 'true' : undefined}
              data-pressed={isPressed ? 'true' : undefined}
              onClick={() => {
                setActiveKey(item.key);
                window.setTimeout(() => {
                  setActiveKey((current) => (current === item.key ? null : current));
                }, 260);
              }}
              aria-label={`${item.label} — ${item.finger}`}
              className="tf-keydeck__cap"
            >
              <span>{item.label}</span>
              {item.anchor && <span className="tf-keydeck__ridge" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <div className="tf-keydeck__meta">
        <span className="tf-keydeck__dot" data-active={activeItem ? 'true' : undefined} aria-hidden="true" />
        <span className="tf-keydeck__status">
          {activeItem ? `${activeItem.label} · ${activeItem.finger}` : 'Press A–; on your keyboard'}
        </span>
      </div>
    </div>
  );
}

export default FooterKeyDeck;
