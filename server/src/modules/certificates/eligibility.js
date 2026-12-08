/**
 * Pure performance-certificate eligibility rules and code generation (BE-20).
 * Evaluates server-computed session replay metrics against captured session
 * policy without database, network, environment, or hidden clock access.
 * Course completion or non-certified modes never qualify for a certificate.
 */
import { capturedCertificatePolicySchema } from '@typeflow/shared';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_CODE_LENGTH = 12;

/**
 * Normalize captured certificate policy fields from immutable session rules.
 * Returns null if the session did not capture a complete valid certification policy.
 *
 * @param {object} [rules={}] Captured session rules from TypingSession.rules.
 * @param {string} [fallbackSettingsVersion='teammate-migration-v1'] Settings ID fallback.
 * @returns {object | null} Validated policy object or null when incomplete/invalid.
 */
export function resolveCapturedCertificatePolicy(
  rules = {},
  fallbackSettingsVersion = 'teammate-migration-v1',
) {
  if (!rules || typeof rules !== 'object') {
    return null;
  }

  const candidate = {
    settingsVersion:
      rules.settingsVersion ||
      rules.certificatePolicy?.settingsVersion ||
      fallbackSettingsVersion,
    durationSeconds:
      rules.certificatePolicy?.durationSeconds ??
      rules.certificateDurationSeconds ??
      rules.durationSeconds,
    minNetWpm:
      rules.certificatePolicy?.minNetWpm ??
      rules.certificateMinNetWpm,
    minRawAccuracy:
      rules.certificatePolicy?.minRawAccuracy ??
      rules.certificateMinRawAccuracy,
  };

  const parsed = capturedCertificatePolicySchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/**
 * Determine whether a completed session qualifies for a TypeFlow performance
 * certificate under its captured policy (SYS-37, SRS 8.2, 8.3, 9.5).
 *
 * Rules:
 * - Only completed `certified` mode sessions can qualify; practice, lesson,
 *   review, placement, timed tests, and course completion never qualify.
 * - Requires positive printable inserts, valid unrounded numeric metrics, and
 *   no premature assignment exhaustion (`exhaustedEarly`).
 * - Active duration must reach the captured required test duration in milliseconds.
 * - Unrounded `netWpm` and `rawAccuracy` must meet or exceed captured thresholds
 *   without exceeding the captured `maxWpm` plausibility bound.
 *
 * @param {object} params Explicit evaluation inputs.
 * @param {string} params.mode Session machine mode (must be `'certified'`).
 * @param {string} params.status Session completion status (must be `'completed'`).
 * @param {object} params.metrics Authoritative server replay metrics.
 * @param {number} params.inserts Count of printable insert events in the attempt.
 * @param {object} params.rules Captured session rules containing certificate policy.
 * @param {boolean} [params.exhaustedEarly=false] True if timed passage ran out of text early.
 * @param {string} [params.settingsVersion] Captured settings version identifier.
 * @returns {{ eligible: boolean, reason: string, policy: object | null }} Decision and reason code.
 */
export function evaluateCertificateEligibility({
  mode,
  status,
  metrics,
  inserts,
  rules,
  exhaustedEarly = false,
  settingsVersion,
} = {}) {
  if (mode !== 'certified') {
    return {
      eligible: false,
      reason: 'WRONG_MODE',
      policy: null,
    };
  }

  if (status !== 'completed') {
    return {
      eligible: false,
      reason: 'SESSION_NOT_COMPLETED',
      policy: null,
    };
  }

  const policy = resolveCapturedCertificatePolicy(rules, settingsVersion);
  if (!policy) {
    return {
      eligible: false,
      reason: 'POLICY_NOT_CONFIGURED',
      policy: null,
    };
  }

  if (exhaustedEarly) {
    return {
      eligible: false,
      reason: 'TEXT_EXHAUSTED_EARLY',
      policy,
    };
  }

  if (!Number.isInteger(inserts) || inserts <= 0) {
    return {
      eligible: false,
      reason: 'NO_PRINTABLE_ATTEMPTS',
      policy,
    };
  }

  if (
    !metrics ||
    typeof metrics !== 'object' ||
    !Number.isFinite(metrics.activeDurationMs) ||
    metrics.activeDurationMs <= 0 ||
    metrics.netWpm === null ||
    metrics.rawAccuracy === null ||
    !Number.isFinite(metrics.netWpm) ||
    !Number.isFinite(metrics.rawAccuracy)
  ) {
    return {
      eligible: false,
      reason: 'METRICS_UNAVAILABLE',
      policy,
    };
  }

  const requiredDurationMs = policy.durationSeconds * 1000;
  if (metrics.activeDurationMs < requiredDurationMs) {
    return {
      eligible: false,
      reason: 'DURATION_TOO_SHORT',
      policy,
    };
  }

  const maxWpm = rules?.maxWpm;
  if (
    Number.isFinite(maxWpm) &&
    (metrics.netWpm > maxWpm ||
      (Number.isFinite(metrics.grossWpm) && metrics.grossWpm > maxWpm))
  ) {
    return {
      eligible: false,
      reason: 'SPEED_EXCEEDS_POLICY',
      policy,
    };
  }

  // SRS 8.2: Threshold comparisons use unrounded values; display rounding is separate.
  if (metrics.netWpm < policy.minNetWpm) {
    return {
      eligible: false,
      reason: 'NET_WPM_BELOW_THRESHOLD',
      policy,
    };
  }

  if (metrics.rawAccuracy < policy.minRawAccuracy) {
    return {
      eligible: false,
      reason: 'RAW_ACCURACY_BELOW_THRESHOLD',
      policy,
    };
  }

  return {
    eligible: true,
    reason: 'ELIGIBLE',
    policy,
  };
}

/**
 * Resolve the consented display name captured on the certificate record.
 * Never falls back to the learner's email address or private identifiers (SYS-38, SRS 10.4).
 *
 * @param {object} [options={}] Candidate display name inputs.
 * @param {string | null} [options.consentedName] Explicit certificate display name chosen by learner.
 * @param {string | null} [options.profileName] Learner's public profile name.
 * @returns {string} Sanitized non-email display name between 1 and 100 characters.
 */
export function resolveConsentedCertificateName({
  consentedName,
  profileName,
} = {}) {
  const candidate = [consentedName, profileName]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .find((value) => value.length > 0 && !value.includes('@'));

  if (!candidate) {
    return 'TypeFlow learner';
  }

  return candidate.slice(0, 100);
}

/**
 * Generate an unguessable verification code matching `certificateCodeSchema`
 * (`TF-YYYY-XXXXXXXXXXXX`) from explicit year and byte entropy inputs.
 * Excludes visually ambiguous characters (`0`, `O`, `1`, `I`) for reliable manual entry.
 *
 * @param {object} params Explicit generation inputs.
 * @param {number} params.year Four-digit UTC issue year (1000–9999).
 * @param {Uint8Array | Buffer | Array<number>} params.randomBytes At least 12 random bytes.
 * @param {number} [params.length=12] Suffix character length (between 8 and 16).
 * @returns {string} Canonical uppercase verification code.
 */
export function buildVerificationCode({
  year,
  randomBytes,
  length = DEFAULT_CODE_LENGTH,
} = {}) {
  if (!Number.isInteger(year) || year < 1000 || year > 9999) {
    throw new Error('Verification code requires a four-digit issue year');
  }
  if (!Number.isInteger(length) || length < 8 || length > 16) {
    throw new Error('Verification code suffix length must be between 8 and 16');
  }
  if (!randomBytes || typeof randomBytes.length !== 'number' || randomBytes.length < length) {
    throw new Error(`Verification code requires at least ${length} random bytes`);
  }

  let suffix = '';
  for (let index = 0; index < length; index += 1) {
    const byte = Number(randomBytes[index]) & 0xff;
    suffix += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }

  return `TF-${year}-${suffix}`;
}
