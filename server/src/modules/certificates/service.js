/**
 * Certificate persistence, public verification, on-demand PDF download,
 * and audited Admin revocation service (BE-20: SYS-32, SYS-37, SYS-38, SYS-45).
 */
import { randomBytes as nodeRandomBytes } from 'node:crypto';
import {
  CERTIFICATE_LABEL,
  capturedCertificatePolicySchema,
  certificateCodeSchema,
  certificateListResponseSchema,
  ownedCertificateSchema,
  publicCertificateSchema,
  revokeCertificateResponseSchema,
} from '@typeflow/shared';
import { HttpError } from '../../middleware/validate.js';
import { transaction } from '../../db/transaction.js';
import { renderCertificatePdf } from '../../integrations/pdf/certificate.js';
import {
  buildVerificationCode,
  evaluateCertificateEligibility,
  resolveConsentedCertificateName,
} from './eligibility.js';

const DEFAULT_CAPTURED_POLICY = {
  settingsVersion: 'teammate-migration-v1',
  durationSeconds: 180,
  minNetWpm: 30,
  minRawAccuracy: 95,
};

/**
 * Normalize stored policy JSON (or backfill defaults for pre-migration rows)
 * into a validated `capturedCertificatePolicySchema` object.
 *
 * @param {object} certificate Database Certificate row.
 * @returns {object} Validated captured policy DTO.
 */
function normalizeStoredPolicy(certificate) {
  const candidate = {
    settingsVersion:
      certificate.policy?.settingsVersion || DEFAULT_CAPTURED_POLICY.settingsVersion,
    durationSeconds:
      certificate.policy?.durationSeconds ??
      certificate.durationSeconds ??
      DEFAULT_CAPTURED_POLICY.durationSeconds,
    minNetWpm:
      certificate.policy?.minNetWpm ?? DEFAULT_CAPTURED_POLICY.minNetWpm,
    minRawAccuracy:
      certificate.policy?.minRawAccuracy ?? DEFAULT_CAPTURED_POLICY.minRawAccuracy,
  };
  const parsed = capturedCertificatePolicySchema.safeParse(candidate);
  return parsed.success
    ? parsed.data
    : {
        ...DEFAULT_CAPTURED_POLICY,
        durationSeconds:
          certificate.durationSeconds || DEFAULT_CAPTURED_POLICY.durationSeconds,
      };
}

/**
 * Map a database Certificate row to the validated owner/result DTO.
 * Never exposes email addresses, raw logs, or internal deletion flags.
 *
 * @param {object} certificate Database Certificate row (optionally including user.name).
 * @returns {object} Validated `ownedCertificateSchema` DTO.
 */
export function toOwnedCertificateDto(certificate) {
  const policy = normalizeStoredPolicy(certificate);
  const displayName = resolveConsentedCertificateName({
    consentedName: certificate.displayName,
    profileName: certificate.user?.name,
  });

  return ownedCertificateSchema.parse({
    id: certificate.id,
    sessionId: certificate.sessionId ?? null,
    code: certificate.code,
    status: certificate.isRevoked ? 'revoked' : 'valid',
    label: CERTIFICATE_LABEL,
    displayName,
    issuedAt: certificate.issuedAt.toISOString(),
    revokedAt: certificate.revokedAt ? certificate.revokedAt.toISOString() : null,
    durationSeconds: certificate.durationSeconds || policy.durationSeconds,
    netWpm: certificate.netWpm,
    rawAccuracy: certificate.accuracy,
    policy,
  });
}

/**
 * Atomically evaluate and issue at most one performance certificate inside
 * an active session-submission transaction (`tx`).
 *
 * Guarantees:
 * - Only completed `certified` mode sessions meeting captured thresholds qualify.
 * - No PDF rendering or network call executes inside the database transaction.
 * - If a certificate already exists for `session.id`, returns its DTO without duplicate writes.
 * - Retries verification-code generation on unlikely unique-code collisions.
 *
 * @param {object} tx Prisma transaction client holding the user row lock.
 * @param {object} params Session completion context.
 * @param {object} params.session Active `TypingSession` database record.
 * @param {object} params.user Active `User` database record.
 * @param {object} params.score Authoritative server replay output (`metrics`, `inserts`, etc.).
 * @param {Date} params.issuedAt Effective completion timestamp.
 * @param {Function} [params.entropy=nodeRandomBytes] Byte generator `(size) => Uint8Array|Buffer`.
 * @returns {Promise<object | null>} Validated owned certificate DTO when eligible, else `null`.
 */
export async function issueSessionCertificateInTx(
  tx,
  {
    session,
    user,
    score,
    issuedAt,
    entropy = nodeRandomBytes,
  },
) {
  const eligibility = evaluateCertificateEligibility({
    mode: session.mode,
    status: 'completed',
    metrics: score?.metrics,
    inserts: score?.inserts,
    rules: session.rules,
    exhaustedEarly: Boolean(score?.exhaustedEarly),
    settingsVersion: session.settingsId,
  });

  if (!eligibility.eligible || !eligibility.policy) {
    return null;
  }

  const existing = await tx.certificate.findUnique({
    where: { sessionId: session.id },
  });
  if (existing) {
    return toOwnedCertificateDto({ ...existing, user });
  }

  // Respect explicit consent flags if captured in session rules; default true for certified tests.
  const publicConsent = session.rules?.publicConsent !== false;
  const displayName = resolveConsentedCertificateName({
    consentedName: session.rules?.certificateDisplayName,
    profileName: user?.name,
  });
  const issueYear = issuedAt.getUTCFullYear();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = buildVerificationCode({
      year: issueYear,
      randomBytes: entropy(16),
    });
    const collision = await tx.certificate.findUnique({
      where: { code },
      select: { id: true },
    });
    if (collision) {
      continue;
    }

    const created = await tx.certificate.create({
      data: {
        userId: user.id,
        sessionId: session.id,
        code,
        displayName,
        publicConsent,
        durationSeconds: eligibility.policy.durationSeconds,
        netWpm: score.metrics.netWpm,
        accuracy: score.metrics.rawAccuracy,
        policy: eligibility.policy,
        issuedAt,
      },
    });
    return toOwnedCertificateDto({ ...created, user });
  }

  throw new HttpError(
    503,
    'SERVICE_UNAVAILABLE',
    'Could not allocate a unique certificate verification code',
  );
}

/**
 * Create the certificate domain service for owned listings, PDF downloads,
 * privacy-safe public verification, and audited Admin revocations.
 *
 * @param {object} deps Service dependencies.
 * @param {object} deps.database Prisma database client.
 * @param {object} [deps.config={}] Validated server environment configuration.
 * @param {Function} [deps.now] Clock function returning current `Date`.
 * @param {Function} [deps.renderPdf] Injected PDF renderer (defaults to `renderCertificatePdf`).
 * @returns {object} Certificate service methods.
 */
export function createCertificateService({
  database,
  config = {},
  now = () => new Date(),
  renderPdf = renderCertificatePdf,
}) {
  return {
    /**
     * List all performance certificates owned by `userId`, newest first.
     *
     * @param {string} userId Authenticated owner UUID.
     * @returns {Promise<{ certificates: Array<object> }>} Validated certificate list response.
     */
    async listForOwner(userId) {
      const rows = await database.certificate.findMany({
        where: {
          userId,
          isAccountDeleted: false,
        },
        include: {
          user: { select: { name: true } },
        },
        orderBy: { issuedAt: 'desc' },
      });

      return certificateListResponseSchema.parse({
        certificates: rows.map((row) => toOwnedCertificateDto(row)),
      });
    },

    /**
     * Verify a public certificate code without authentication (SYS-38, SRS 10.4).
     *
     * Privacy rules:
     * - Malformed or unknown codes return 404 `NOT_FOUND`.
     * - Deleted-account tombstones or records without public consent return
     *   `status: 'unavailable'` with all personal and metric fields set to `null`.
     * - Revoked records return `status: 'revoked'` with personal identity suppressed (`name: null`)
     *   so revocation cannot be used to harvest learner names or emails.
     * - Valid records return only allowlisted consented public fields (never email or keystrokes).
     *
     * @param {string} rawCode Candidate verification code from URL parameter.
     * @returns {Promise<object>} Validated `publicCertificateSchema` DTO.
     */
    async verify(rawCode) {
      const codeResult = certificateCodeSchema.safeParse(rawCode);
      if (!codeResult.success) {
        throw new HttpError(404, 'NOT_FOUND', 'Certificate was not found');
      }

      const certificate = await database.certificate.findUnique({
        where: { code: codeResult.data },
        include: {
          user: { select: { name: true } },
        },
      });
      if (!certificate) {
        throw new HttpError(404, 'NOT_FOUND', 'Certificate was not found');
      }

      if (
        certificate.isAccountDeleted ||
        !certificate.userId ||
        certificate.publicConsent === false
      ) {
        return publicCertificateSchema.parse({
          code: certificate.code,
          status: 'unavailable',
          label: CERTIFICATE_LABEL,
          name: null,
          issueDate: null,
          durationSeconds: null,
          netWpm: null,
          rawAccuracy: null,
        });
      }

      if (certificate.isRevoked) {
        return publicCertificateSchema.parse({
          code: certificate.code,
          status: 'revoked',
          label: CERTIFICATE_LABEL,
          name: null,
          issueDate: certificate.issuedAt.toISOString().slice(0, 10),
          durationSeconds: certificate.durationSeconds,
          netWpm: null,
          rawAccuracy: null,
        });
      }

      const recipientName = resolveConsentedCertificateName({
        consentedName: certificate.displayName,
        profileName: certificate.user?.name,
      });

      return publicCertificateSchema.parse({
        code: certificate.code,
        status: 'valid',
        label: CERTIFICATE_LABEL,
        name: recipientName,
        issueDate: certificate.issuedAt.toISOString().slice(0, 10),
        durationSeconds: certificate.durationSeconds,
        netWpm: certificate.netWpm,
        rawAccuracy: certificate.accuracy,
      });
    },

    /**
     * Render a print-friendly PDF on demand for the authenticated certificate owner.
     * Executes outside database transactions and stays retryable if rendering fails;
     * PDF errors never erase or mutate the persisted certificate record (SYS-38).
     *
     * @param {string} userId Authenticated owner UUID.
     * @param {string} certificateId Target certificate UUID.
     * @returns {Promise<{ filename: string, buffer: Buffer }>} PDF filename and binary content.
     */
    async downloadPdf(userId, certificateId) {
      const certificate = await database.certificate.findFirst({
        where: {
          id: certificateId,
          userId,
          isAccountDeleted: false,
        },
        include: {
          user: { select: { name: true } },
        },
      });

      // Return uniform 404 when missing or owned by another user to avoid resource enumeration.
      if (!certificate) {
        throw new HttpError(404, 'NOT_FOUND', 'Certificate was not found');
      }

      if (certificate.isRevoked) {
        throw new HttpError(
          409,
          'CERTIFICATE_REVOKED',
          'Revoked certificates cannot be downloaded as valid PDFs',
        );
      }

      const dto = toOwnedCertificateDto(certificate);
      const verificationUrl = config.CLIENT_URL
        ? `${String(config.CLIENT_URL).replace(/\/$/, '')}/verify-certificate?code=${encodeURIComponent(dto.code)}`
        : undefined;

      let buffer;
      try {
        buffer = await renderPdf({
          code: dto.code,
          displayName: dto.displayName,
          issuedAt: certificate.issuedAt,
          durationSeconds: dto.durationSeconds,
          netWpm: dto.netWpm,
          rawAccuracy: dto.rawAccuracy,
          verificationUrl,
        });
      } catch {
        throw new HttpError(
          503,
          'PDF_UNAVAILABLE',
          'Certificate PDF generation failed; the issued record is preserved and can be retried',
        );
      }

      return {
        filename: `${dto.code}.pdf`,
        buffer,
      };
    },

    /**
     * Revoke an issued certificate as an authorized Admin and record an audit entry
     * atomically (SYS-38, SYS-45). Rejects already-revoked or deleted-account records.
     *
     * @param {string} adminId Authenticated Admin user UUID.
     * @param {string} certificateId Target certificate UUID.
     * @param {{ reason: string }} input Validated revocation reason.
     * @returns {Promise<{ certificate: object }>} Updated certificate DTO.
     */
    async revoke(adminId, certificateId, { reason }) {
      const instant = now();

      const updated = await transaction(database, async (tx) => {
        const existing = await tx.certificate.findUnique({
          where: { id: certificateId },
          include: {
            user: { select: { name: true } },
          },
        });
        if (!existing || existing.isAccountDeleted) {
          throw new HttpError(404, 'NOT_FOUND', 'Certificate was not found');
        }
        if (existing.isRevoked) {
          throw new HttpError(
            409,
            'ALREADY_REVOKED',
            'Certificate is already revoked',
          );
        }

        const changed = await tx.certificate.updateMany({
          where: {
            id: certificateId,
            isRevoked: false,
            isAccountDeleted: false,
          },
          data: {
            isRevoked: true,
            revokedAt: instant,
            revokedReason: reason,
          },
        });
        if (changed.count !== 1) {
          throw new HttpError(
            409,
            'ALREADY_REVOKED',
            'Certificate is already revoked',
          );
        }

        await tx.adminAuditLog.create({
          data: {
            adminId,
            action: 'certificate.revoke',
            targetType: 'certificate',
            targetId: certificateId,
            details: {
              code: existing.code,
              reason,
            },
            createdAt: instant,
          },
        });

        const reloaded = await tx.certificate.findUnique({
          where: { id: certificateId },
          include: {
            user: { select: { name: true } },
          },
        });
        return reloaded;
      });

      return revokeCertificateResponseSchema.parse({
        certificate: toOwnedCertificateDto(updated),
      });
    },
  };
}
