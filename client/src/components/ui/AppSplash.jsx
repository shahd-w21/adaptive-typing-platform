/**
 * Signature TypeFlow opening animation: "Journey of a Keystroke".
 * A sculpted physical `F` keycap glides and tilts along an SVG learning path
 * through three milestones (Anchor → Rhythm → Flow), snaps into a glowing
 * landing socket with spark ticks, reveals a live mono evidence readout and
 * typed `TypeFlow|` wordmark, then smoothly dissolves into the app.
 *
 * Uses SVG `<animateMotion>` in one shared coordinate space so the keycap stays
 * pixel-locked to the curve at every viewport width (320px → 4K). Plays once
 * per tab session, respects `prefers-reduced-motion: reduce`, stays strictly
 * decorative (`aria-hidden`, `pointer-events: none`), and unmounts cleanly.
 */
import { useEffect, useState } from 'react';

const SPLASH_STORAGE_KEY = 'typeflow_splash_seen';
const SPLASH_HOLD_MS = 2200;
const SPLASH_EXIT_MS = 480;

const FLIGHT_PATH =
  'M 72 178 C 184 178, 206 58, 320 58 C 434 58, 456 178, 568 178';

const MILESTONES = [
  { id: 'anchor', x: 72, y: 178, label: '01 ANCHOR', delay: '100ms' },
  { id: 'rhythm', x: 320, y: 58, label: '02 RHYTHM', delay: '780ms' },
  { id: 'flow', x: 568, y: 178, label: '03 FLOW', delay: '1460ms' },
];

/**
 * Determine whether the opening splash should run for this tab session.
 *
 * @returns {boolean} True when the intro animation should play.
 */
function shouldPlaySplash() {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      return false;
    }

    return window.sessionStorage.getItem(SPLASH_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

/**
 * Render the one-time "Journey of a Keystroke" splash overlay.
 *
 * @returns {import('react').ReactElement | null} Splash element while active, else null.
 */
export function AppSplash() {
  const [phase, setPhase] = useState(() => (shouldPlaySplash() ? 'playing' : 'done'));

  useEffect(() => {
    if (phase === 'done') {
      return undefined;
    }

    try {
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }

    const exitTimer = window.setTimeout(() => {
      setPhase('exiting');
    }, SPLASH_HOLD_MS);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, SPLASH_HOLD_MS + SPLASH_EXIT_MS);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase]);

  if (phase === 'done') {
    return null;
  }

  return (
    <div
      className="tf-splash"
      data-phase={phase}
      dir="ltr"
      lang="en"
      aria-hidden="true"
    >
      <div className="tf-splash__grid" />
      <div className="tf-splash__vignette" />

      <div className="tf-splash__stage">
        {/* Compact top status pill */}
        <div className="tf-splash__hud">
          <span className="tf-splash__hud-dot" />
          <span className="tf-splash__hud-item">KEY F</span>
          <span className="tf-splash__hud-sep">·</span>
          <span className="tf-splash__hud-item tf-splash__hud-item--accent">
            LEARNING PATH
          </span>
        </div>

        {/* Centerpiece: sculpted physical F keycap riding the SVG curve */}
        <div className="tf-splash__flight">
          <svg
            viewBox="0 0 640 244"
            fill="none"
            className="tf-splash__flight-svg"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <linearGradient
                id="tf-splash-route-grad"
                x1="72"
                y1="0"
                x2="568"
                y2="0"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#93C5FD" />
                <stop offset="52%" stopColor="#145EFF" />
                <stop offset="100%" stopColor="#FF8D43" />
              </linearGradient>
              <radialGradient id="tf-splash-aura-grad">
                <stop offset="0%" stopColor="#145EFF" stopOpacity="0.42" />
                <stop offset="65%" stopColor="#145EFF" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#145EFF" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Architectural baseline & center apex guide */}
            <line x1="72" y1="178" x2="568" y2="178" className="tf-splash__baseline" />
            <line x1="320" y1="58" x2="320" y2="178" className="tf-splash__guide" />

            {/* Subtle docking socket halo awaiting the F key at 03 FLOW */}
            <circle cx="568" cy="178" r="30" className="tf-splash__socket" />

            {/* Dashed unvisited route */}
            <path
              id="tf-splash-route"
              d={FLIGHT_PATH}
              className="tf-splash__route-track"
            />

            {/* Illuminated cobalt-to-tangerine trail drawn behind the gliding key */}
            <path
              d={FLIGHT_PATH}
              pathLength="100"
              className="tf-splash__route-draw"
            />

            {/* Soft moving aura using a radial gradient (no per-frame blur filter) */}
            <circle r="34" fill="url(#tf-splash-aura-grad)">
              <animateMotion
                dur="1.38s"
                begin="0.1s"
                fill="freeze"
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.32 0 0.2 1"
              >
                <mpath href="#tf-splash-route" />
              </animateMotion>
            </circle>

            {/* Milestone nodes + expanding shockwave rings + crisp labels */}
            {MILESTONES.map((node) => (
              <g
                key={node.id}
                className={`tf-splash__milestone tf-splash__milestone--${node.id}`}
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="10"
                  className="tf-splash__ripple"
                  style={{ '--node-delay': node.delay }}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="8"
                  className="tf-splash__node"
                  style={{ '--node-delay': node.delay }}
                />
                <text
                  x={node.x}
                  y={node.id === 'rhythm' ? node.y - 26 : node.y + 38}
                  textAnchor="middle"
                  className="tf-splash__milestone-label"
                  style={{ '--node-delay': node.delay }}
                >
                  {node.label}
                </text>
              </g>
            ))}

            {/* Landing spark ticks at 03 FLOW when the key snaps in */}
            <g className="tf-splash__sparks" transform="translate(568 178)">
              <line x1="0" y1="-34" x2="0" y2="-48" />
              <line x1="28" y1="-26" x2="38" y2="-36" />
              <line x1="36" y1="0" x2="49" y2="0" />
              <line x1="-28" y1="-26" x2="-38" y2="-36" />
              <line x1="0" y1="34" x2="0" y2="44" />
            </g>

            {/* Sculpted physical `F` keycap traveling along the exact curve */}
            <g>
              <g className="tf-splash__traveler">
                {/* Crisp zero-cost contact shadow (replaces expensive SVG feDropShadow) */}
                <rect
                  x="-25"
                  y="-17"
                  width="50"
                  height="52"
                  rx="13"
                  fill="#070B12"
                  fillOpacity="0.42"
                />
                {/* 3D tactile bevel lip */}
                <rect
                  x="-26"
                  y="-22"
                  width="52"
                  height="52"
                  rx="13"
                  fill="#0E3799"
                  stroke="#93C5FD"
                  strokeOpacity="0.48"
                  strokeWidth="1.2"
                />
                {/* Top face */}
                <rect
                  x="-26"
                  y="-26"
                  width="52"
                  height="50"
                  rx="12"
                  fill="#145EFF"
                  stroke="#DCE8FF"
                  strokeOpacity="0.6"
                  strokeWidth="1"
                />
                {/* Inner sheen highlight */}
                <rect
                  x="-18"
                  y="-20"
                  width="36"
                  height="10"
                  rx="5"
                  fill="#FFFFFF"
                  fillOpacity="0.15"
                />
                {/* Engraved legend */}
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#FFFFFF"
                  fontFamily="var(--tf-font-mono)"
                  fontSize="24"
                  fontWeight="700"
                >
                  F
                </text>
                {/* Home-row tangerine tactile ridge */}
                <rect
                  x="-9"
                  y="14"
                  width="18"
                  height="3"
                  rx="1.5"
                  fill="#FF8D43"
                />
              </g>
              <animateMotion
                dur="1.38s"
                begin="0.1s"
                fill="freeze"
                rotate="auto"
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.32 0 0.2 1"
              >
                <mpath href="#tf-splash-route" />
              </animateMotion>
            </g>
          </svg>
        </div>

        {/* Typed editorial wordmark + live lock readout after key docks */}
        <div className="tf-splash__brand">
          <div className="tf-splash__wordmark-wrap">
            <span className="tf-splash__wordmark">TypeFlow</span>
            <span className="tf-splash__caret" />
          </div>
          <div className="tf-splash__telemetry">
            <span>98% ACC</span>
            <span className="tf-splash__telemetry-dot" />
            <span>142ms</span>
            <span className="tf-splash__telemetry-dot" />
            <span className="tf-splash__telemetry-ok">READY</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AppSplash;
