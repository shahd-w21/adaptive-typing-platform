/**
 * Hook for timed and certified test session setup and mode controls (FE-20).
 *
 * Encapsulates the policy rules that differ between practice and test modes:
 *
 *   - Timed tests:     fixed durations from the SRS (1, 3, 5 minutes);
 *                      no pause permitted; focus loss continues the timer.
 *   - Certified tests: duration and eligibility are supplied by server policy,
 *                      not hardcoded here; focus loss emits an integrity event.
 *
 * The hook itself never starts a session or changes the database — that is the
 * responsibility of the session controller (sessionController.js / useTypingSession).
 * It exposes mode configuration and UI state so TestsView can render enabled/
 * disabled options and pass the correct mode to the controller.
 *
 * @returns {{
 *   timedDurations: number[],
 *   selectedDuration: number | null,
 *   selectDuration: (minutes: number) => void,
 *   isCertifiedAvailable: boolean,
 *   certifiedUnavailableReason: string,
 *   canStartTimed: boolean,
 *   canStartCertified: boolean,
 *   buildTimedSessionOptions: () => object,
 *   buildCertifiedSessionOptions: () => object,
 * }}
 */
import { useState } from 'react';

// SRS-approved timed-test durations (minutes). Do not add durations without an SRS update.
const TIMED_DURATIONS_MINUTES = [1, 3, 5];

/**
 * Default selection matches the most common short practice interval.
 * The user can change it before starting.
 */
const DEFAULT_DURATION_MINUTES = 1;

export function useTests() {
  const [selectedDuration, setSelectedDuration] = useState(
    DEFAULT_DURATION_MINUTES,
  );

  /**
   * Update the selected timed-test duration.
   * Silently ignores values not in the approved list to prevent UI injection.
   *
   * @param {number} minutes One of the SRS-approved durations.
   */
  function selectDuration(minutes) {
    if (TIMED_DURATIONS_MINUTES.includes(minutes)) {
      setSelectedDuration(minutes);
    }
  }

  /**
   * Whether a timed session can be started.
   * Currently blocked because the backend timed-mode contract (BE-04) is not
   * yet implemented. When BE-04 ships, remove this gate.
   */
  const canStartTimed = false;

  /**
   * Certified tests require the server to confirm eligibility; the frontend
   * never calculates it. This flag reflects the current implementation status.
   * Update when BE-04 / certified-session API is available.
   */
  const isCertifiedAvailable = false;
  const certifiedUnavailableReason =
    'Certified testing requires a server-verified session. ' +
    'This mode will be enabled once the backend implementation is complete.';

  /**
   * Whether a certified session can be started from the current UI state.
   * Always false until isCertifiedAvailable becomes true.
   */
  const canStartCertified = isCertifiedAvailable;

  /**
   * Build the session-start options for the chosen timed duration.
   * The mode value sent to the server is the machine identifier 'timed', not
   * the display label. Duration is expressed in milliseconds so callers never
   * need to convert units themselves.
   *
   * Important: do not send timing policy from the client — this object is
   * passed to the controller which forwards it to the server; the server
   * enforces the actual deadline.
   *
   * @returns {{ mode: string, durationMs: number }}
   */
  function buildTimedSessionOptions() {
    return {
      mode: 'timed',
      durationMs: selectedDuration * 60 * 1000,
    };
  }

  /**
   * Build the session-start options for a certified-mode request.
   * Eligibility and duration are determined entirely by the server.
   *
   * @returns {{ mode: string }}
   */
  function buildCertifiedSessionOptions() {
    return { mode: 'certified' };
  }

  return {
    timedDurations: TIMED_DURATIONS_MINUTES,
    selectedDuration,
    selectDuration,
    isCertifiedAvailable,
    certifiedUnavailableReason,
    canStartTimed,
    canStartCertified,
    buildTimedSessionOptions,
    buildCertifiedSessionOptions,
  };
}
