/**
 * Minimal reusable AdminAuditLog helper for protected admin mutations (BE-21, SYS-48).
 *
 * Strips any accidental secret-like keys from audit details before persistence so
 * passwords, tokens, cookies, and private learner logs are never written to audit records.
 */

const FORBIDDEN_DETAIL_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'cookie',
  'secret',
  'jwt',
  'csrfToken',
  'events',
  'keystrokes',
]);

/**
 * Removes forbidden secret or private-log keys from an audit details object.
 *
 * @param {object|null|undefined} details Arbitrary metadata object.
 * @returns {object|null} Sanitized shallow copy safe for AdminAuditLog.details.
 */
export function sanitizeAuditDetails(details) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    return null;
  }

  const sanitized = {};
  for (const [key, value] of Object.entries(details)) {
    if (FORBIDDEN_DETAIL_KEYS.has(key) || value === undefined) {
      continue;
    }
    sanitized[key] = value;
  }

  return sanitized;
}

/**
 * Records a minimal AdminAuditLog entry when the database/transaction exposes
 * `adminAuditLog.create`.
 *
 * @param {object} tx Prisma client or transaction handle.
 * @param {{
 *   adminId: string|null,
 *   action: string,
 *   targetType?: string|null,
 *   targetId?: string|null,
 *   details?: object|null,
 *   createdAt?: Date,
 * }} entry Audit record payload.
 * @returns {Promise<object|null>} Created audit row, or null when unavailable in minimal mocks.
 */
export async function recordAdminAudit(
  tx,
  {
    adminId,
    action,
    targetType = null,
    targetId = null,
    details = null,
    createdAt = new Date(),
  },
) {
  if (typeof tx?.adminAuditLog?.create !== 'function') {
    return null;
  }

  return tx.adminAuditLog.create({
    data: {
      adminId: adminId ?? null,
      action,
      targetType,
      targetId: targetId ?? null,
      details: sanitizeAuditDetails(details),
      createdAt,
    },
  });
}
