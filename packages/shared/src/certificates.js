/**
 * Shared performance-certificate DTOs and validation schemas (BE-20).
 * Keeps public verification strictly separate from owner and admin records
 * so private identity, email, and keystroke data never leak publicly.
 */
import { z } from 'zod';

/** Official unproctored label required across public, owner, and PDF views (SYS-38). */
export const CERTIFICATE_LABEL = 'Unproctored TypeFlow performance certificate';

/**
 * Unguessable public verification code format, e.g. TF-2026-8F4A9C2D1B3E.
 * Normalizes surrounding whitespace and lowercase user input on lookup.
 */
export const certificateCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^TF-[0-9]{4}-[A-Z0-9]{4,16}$/);

/** Lifecycle status for public verification and owned certificate records. */
export const certificateStatusSchema = z.enum([
  'valid',
  'revoked',
  'unavailable',
]);

/**
 * Public verification response returned by GET /certificates/verify/:code.
 * Exposes only allowlisted consented fields for valid records, or minimal
 * non-identifying status metadata when revoked or after account deletion (SYS-9, SYS-38).
 */
export const publicCertificateSchema = z
  .object({
    code: certificateCodeSchema,
    status: certificateStatusSchema.default('valid'),
    label: z.literal(CERTIFICATE_LABEL).default(CERTIFICATE_LABEL),
    name: z.string().min(1).max(100).nullable(),
    issueDate: z.string().date().nullable(),
    durationSeconds: z.number().int().positive().nullable().optional(),
    netWpm: z.number().finite().nonnegative().nullable(),
    rawAccuracy: z.number().finite().min(0).max(100).nullable(),
  })
  .strict();

/**
 * Captured certified-test eligibility thresholds saved with each issued record
 * so later policy updates never retroactively invalidate or alter past awards.
 */
export const capturedCertificatePolicySchema = z
  .object({
    settingsVersion: z.string().min(1),
    durationSeconds: z.number().int().positive(),
    minNetWpm: z.number().finite().nonnegative(),
    minRawAccuracy: z.number().finite().min(0).max(100),
  })
  .strict();

/**
 * Summary certificate record returned to the authenticated owner in GET /certificates
 * and attached to a qualifying certified session's official result.
 */
export const ownedCertificateSchema = z
  .object({
    id: z.uuid(),
    sessionId: z.uuid().nullable(),
    code: certificateCodeSchema,
    status: z.enum(['valid', 'revoked']),
    label: z.literal(CERTIFICATE_LABEL),
    displayName: z.string().min(1).max(100),
    issuedAt: z.iso.datetime(),
    revokedAt: z.iso.datetime().nullable(),
    durationSeconds: z.number().int().positive(),
    netWpm: z.number().finite().nonnegative(),
    rawAccuracy: z.number().finite().min(0).max(100),
    policy: capturedCertificatePolicySchema,
  })
  .strict();

/** Response envelope for GET /certificates (authenticated owner list). */
export const certificateListResponseSchema = z
  .object({
    certificates: z.array(ownedCertificateSchema),
  })
  .strict();

/**
 * Request body for POST /certificates/:id/revoke (protected Admin action).
 * Requires a brief, non-private administrative reason recorded in the audit log.
 */
export const revokeCertificateSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

/** Response envelope for POST /certificates/:id/revoke. */
export const revokeCertificateResponseSchema = z
  .object({
    certificate: ownedCertificateSchema,
  })
  .strict();
