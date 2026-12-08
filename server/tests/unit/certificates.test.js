/**
 * BE-20 unit and HTTP boundary tests for performance-certificate eligibility,
 * atomic session issuance, retryable PDF rendering, public verification privacy,
 * account-deletion tombstones, and audited Admin revocations (SYS-32, SYS-37, SYS-38, SYS-45).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import {
  CERTIFICATE_LABEL,
  certificateCodeSchema,
  certificateListResponseSchema,
  ownedCertificateSchema,
  publicCertificateSchema,
  sessionResultSchema,
} from '@typeflow/shared';
import {
  buildVerificationCode,
  evaluateCertificateEligibility,
  resolveCapturedCertificatePolicy,
  resolveConsentedCertificateName,
} from '../../src/modules/certificates/eligibility.js';
import { renderCertificatePdf } from '../../src/integrations/pdf/certificate.js';
import {
  createCertificateService,
  issueSessionCertificateInTx,
} from '../../src/modules/certificates/service.js';
import { createSessionService } from '../../src/modules/sessions/service.js';
import { createUserService } from '../../src/modules/users/service.js';
import { createApp } from '../../src/app.js';
import { csrfToken } from '../../src/modules/auth/tokens.js';

const basePolicyRules = {
  settingsVersion: 'teammate-migration-v1',
  accuracyGate: 95,
  alpha: 0.2,
  masteryAccuracy: 97,
  masteryAttempts: 30,
  masteryLatencySamples: 30,
  masterySessions: 2,
  latencyCutoffMs: 2000,
  maxKeystrokes: 5000,
  maxWpm: 250,
  clockToleranceMs: 3000,
  minimumRewardMs: 1000,
  xpPerLevel: 500,
  xpFormula: 'floor(finalCorrect * rawAccuracy / 100)',
  logRetentionDays: 30,
  sessionExpiryMs: 3600000,
  certificateDurationSeconds: 180,
  certificateMinNetWpm: 30,
  certificateMinRawAccuracy: 95,
  targetWpm: 40,
  timezone: 'UTC',
};

const qualifyingMetrics = {
  grossWpm: 44.5,
  netWpm: 42.25,
  rawAccuracy: 96.5,
  finalAccuracy: 99.0,
  activeDurationMs: 180000,
};

/**
 * Build an in-memory mock Prisma client that enforces session/code uniqueness,
 * supports interactive Serializable `$transaction` callbacks, and verifies
 * privacy/audit behavior without requiring a live Docker daemon for unit tests.
 */
function createInMemoryDatabase({ passwordHash = '' } = {}) {
  const state = {
    users: new Map(),
    authSessions: new Map(),
    typingSessions: new Map(),
    keystrokeLogs: new Map(),
    keyStats: new Map(),
    keyGroups: new Map([
      [1, { id: 1, name: 'Home row', keys: 'asdfjkl;', prerequisiteId: null, isActive: true }],
    ]),
    dailyActivities: new Map(),
    certificates: new Map(),
    auditLogs: [],
    settingVersions: new Map([
      ['teammate-migration-v1', { id: 'teammate-migration-v1', values: basePolicyRules }],
    ]),
  };

  function selectUser(user, select) {
    if (!user) {
      return null;
    }
    if (!select) {
      return { ...user };
    }
    const picked = {};
    for (const [key, enabled] of Object.entries(select)) {
      if (enabled) {
        picked[key] = user[key];
      }
    }
    return picked;
  }

  function hydrateCertificate(cert, include) {
    if (!cert) {
      return null;
    }
    const copy = { ...cert };
    if (include?.user) {
      const owner = copy.userId ? state.users.get(copy.userId) ?? null : null;
      copy.user = selectUser(owner, include.user.select);
    }
    return copy;
  }

  function matchesCertificateWhere(cert, where = {}) {
    if (where.id !== undefined && cert.id !== where.id) {
      return false;
    }
    if (where.userId !== undefined && cert.userId !== where.userId) {
      return false;
    }
    if (where.sessionId !== undefined && cert.sessionId !== where.sessionId) {
      return false;
    }
    if (where.code !== undefined && cert.code !== where.code) {
      return false;
    }
    if (where.isRevoked !== undefined && cert.isRevoked !== where.isRevoked) {
      return false;
    }
    if (where.isAccountDeleted !== undefined && cert.isAccountDeleted !== where.isAccountDeleted) {
      return false;
    }
    return true;
  }

  const db = {
    state,
    async $transaction(fn) {
      return fn(db);
    },
    async $queryRaw() {
      return [{ id: 'locked' }];
    },
    async $executeRaw() {
      return 1;
    },
    settingVersion: {
      async findUnique({ where }) {
        return state.settingVersions.get(where.id) ?? null;
      },
    },
    user: {
      async create({ data }) {
        const record = {
          id: data.id ?? randomUUID(),
          email: data.email,
          pendingEmail: null,
          passwordHash: data.passwordHash ?? passwordHash,
          role: data.role ?? 'STUDENT',
          isActive: data.isActive ?? true,
          emailVerifiedAt: data.emailVerifiedAt ?? new Date('2026-12-01T00:00:00.000Z'),
          name: data.name ?? null,
          timezone: data.timezone ?? 'UTC',
          targetWpm: data.targetWpm ?? 40,
          dailyGoalMinutes: 10,
          largeText: false,
          reducedPressure: false,
          themePreference: 'system',
          uiLocale: 'en',
          xp: data.xp ?? 0,
          level: data.level ?? 1,
          streak: data.streak ?? 0,
          lastPracticeDate: data.lastPracticeDate ?? null,
        };
        state.users.set(record.id, record);
        return { ...record };
      },
      async findUnique({ where }) {
        if (where.id) {
          const found = state.users.get(where.id);
          return found ? { ...found } : null;
        }
        for (const item of state.users.values()) {
          if (item.email === where.email) {
            return { ...item };
          }
        }
        return null;
      },
      async update({ where, data }) {
        const existing = state.users.get(where.id);
        const updated = { ...existing, ...data };
        state.users.set(where.id, updated);
        return { ...updated };
      },
      async count({ where = {} } = {}) {
        let total = 0;
        for (const item of state.users.values()) {
          if (where.role && item.role !== where.role) {
            continue;
          }
          if (where.isActive !== undefined && item.isActive !== where.isActive) {
            continue;
          }
          if (where.id?.not && item.id === where.id.not) {
            continue;
          }
          total += 1;
        }
        return total;
      },
      async delete({ where }) {
        const existing = state.users.get(where.id);
        state.users.delete(where.id);
        for (const [id, session] of state.typingSessions.entries()) {
          if (session.userId === where.id) {
            state.typingSessions.delete(id);
            state.keystrokeLogs.delete(id);
          }
        }
        for (const [id, auth] of state.authSessions.entries()) {
          if (auth.userId === where.id) {
            state.authSessions.delete(id);
          }
        }
        for (const cert of state.certificates.values()) {
          if (cert.userId === where.id) {
            cert.userId = null;
          }
        }
        return existing;
      },
    },
    authSession: {
      async create({ data }) {
        const record = {
          id: data.id ?? randomUUID(),
          userId: data.userId,
          createdAt: new Date('2026-12-08T10:00:00.000Z'),
          expiresAt: data.expiresAt ?? new Date('2026-12-15T10:00:00.000Z'),
          revokedAt: data.revokedAt ?? null,
        };
        state.authSessions.set(record.id, record);
        return { ...record };
      },
      async findUnique({ where, include }) {
        const found = state.authSessions.get(where.id);
        if (!found) {
          return null;
        }
        const copy = { ...found };
        if (include?.user) {
          copy.user = state.users.get(found.userId) ?? null;
        }
        return copy;
      },
    },
    keyGroup: {
      async findMany() {
        return [...state.keyGroups.values()];
      },
    },
    keyStat: {
      async findMany({ where }) {
        return [...state.keyStats.values()].filter((row) => row.userId === where.userId);
      },
      async findUnique({ where }) {
        const key = `${where.userId_key.userId}:${where.userId_key.key}`;
        const existing = state.keyStats.get(key);
        return existing ? { ...existing } : null;
      },
      async createMany({ data }) {
        let count = 0;
        for (const item of data) {
          const key = `${item.userId}:${item.key}`;
          if (!state.keyStats.has(key)) {
            state.keyStats.set(key, {
              attempts: 0,
              latencySamples: 0,
              sessions: 0,
              accuracy: null,
              avgMs: null,
              ...item,
            });
            count += 1;
          }
        }
        return { count };
      },
      async update({ where, data }) {
        const key = `${where.userId_key.userId}:${where.userId_key.key}`;
        const existing = state.keyStats.get(key);
        const next = { ...existing, ...data };
        state.keyStats.set(key, next);
        return { ...next };
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const [mapKey, item] of state.keyStats.entries()) {
          if (
            item.userId === where.userId &&
            item.key === where.key &&
            (where.status === undefined || item.status === where.status)
          ) {
            state.keyStats.set(mapKey, { ...item, ...data });
            count += 1;
          }
        }
        return { count };
      },
    },
    dailyActivity: {
      async upsert({ where, create, update }) {
        const key = `${where.userId_localDate.userId}:${where.userId_localDate.localDate}`;
        const existing = state.dailyActivities.get(key);
        const next = existing
          ? {
              ...existing,
              durationMs: existing.durationMs + (update.durationMs?.increment ?? 0),
            }
          : { ...create };
        state.dailyActivities.set(key, next);
        return { ...next };
      },
    },
    typingSession: {
      async create({ data }) {
        const record = {
          id: data.id ?? randomUUID(),
          userId: data.userId,
          mode: data.mode ?? 'practice',
          text: data.text,
          source: data.source ?? 'fallback',
          status: data.status ?? 'created',
          rules: data.rules,
          settingsId: data.settingsId ?? 'teammate-migration-v1',
          startedAt: data.startedAt ?? new Date('2026-12-08T10:00:00.000Z'),
          expiresAt: data.expiresAt ?? new Date('2026-12-08T11:00:00.000Z'),
          completedAt: null,
          payloadHash: null,
          result: null,
        };
        state.typingSessions.set(record.id, record);
        return { ...record };
      },
      async findFirst({ where }) {
        for (const item of state.typingSessions.values()) {
          if (item.id === where.id && item.userId === where.userId) {
            return { ...item };
          }
        }
        return null;
      },
      async update({ where, data }) {
        const existing = state.typingSessions.get(where.id);
        const { log, ...fields } = data;
        const updated = { ...existing, ...fields };
        state.typingSessions.set(where.id, updated);
        if (log?.create) {
          state.keystrokeLogs.set(where.id, { sessionId: where.id, ...log.create });
        }
        return { ...updated };
      },
    },
    certificate: {
      async findUnique({ where, include, select }) {
        let found = null;
        for (const item of state.certificates.values()) {
          if (
            (where.id && item.id === where.id) ||
            (where.code && item.code === where.code) ||
            (where.sessionId && item.sessionId === where.sessionId)
          ) {
            found = item;
            break;
          }
        }
        if (!found) {
          return null;
        }
        if (select) {
          const picked = {};
          for (const [k, v] of Object.entries(select)) {
            if (v) {
              picked[k] = found[k];
            }
          }
          return picked;
        }
        return hydrateCertificate(found, include);
      },
      async findFirst({ where, include }) {
        for (const item of state.certificates.values()) {
          if (matchesCertificateWhere(item, where)) {
            return hydrateCertificate(item, include);
          }
        }
        return null;
      },
      async findMany({ where = {}, include, orderBy }) {
        const rows = [...state.certificates.values()]
          .filter((item) => matchesCertificateWhere(item, where))
          .map((item) => hydrateCertificate(item, include));
        if (orderBy?.issuedAt === 'desc') {
          rows.sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());
        }
        return rows;
      },
      async create({ data }) {
        for (const item of state.certificates.values()) {
          if (data.sessionId && item.sessionId === data.sessionId) {
            throw Object.assign(new Error('Duplicate sessionId'), { code: 'P2002' });
          }
          if (item.code === data.code) {
            throw Object.assign(new Error('Duplicate code'), { code: 'P2002' });
          }
        }
        const record = {
          id: data.id ?? randomUUID(),
          userId: data.userId ?? null,
          sessionId: data.sessionId ?? null,
          code: data.code,
          displayName: data.displayName ?? null,
          publicConsent: data.publicConsent ?? true,
          durationSeconds: data.durationSeconds ?? 180,
          netWpm: data.netWpm,
          accuracy: data.accuracy,
          policy: data.policy ?? null,
          isRevoked: data.isRevoked ?? false,
          revokedAt: data.revokedAt ?? null,
          revokedReason: data.revokedReason ?? null,
          isAccountDeleted: data.isAccountDeleted ?? false,
          issuedAt: data.issuedAt ?? new Date('2026-12-08T10:03:00.000Z'),
        };
        state.certificates.set(record.id, record);
        return { ...record };
      },
      async updateMany({ where = {}, data }) {
        let count = 0;
        for (const item of state.certificates.values()) {
          if (matchesCertificateWhere(item, where)) {
            Object.assign(item, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    adminAuditLog: {
      async create({ data }) {
        const record = {
          id: randomUUID(),
          adminId: data.adminId ?? null,
          action: data.action,
          targetType: data.targetType ?? null,
          targetId: data.targetId ?? null,
          details: data.details ?? null,
          createdAt: data.createdAt ?? new Date('2026-12-08T10:10:00.000Z'),
        };
        state.auditLogs.push(record);
        return { ...record };
      },
    },
  };

  return db;
}

test('pure eligibility approves only completed certified sessions meeting captured unrounded thresholds', () => {
  const approved = evaluateCertificateEligibility({
    mode: 'certified',
    status: 'completed',
    metrics: qualifyingMetrics,
    inserts: 180,
    rules: basePolicyRules,
  });
  assert.equal(approved.eligible, true);
  assert.equal(approved.reason, 'ELIGIBLE');
  assert.deepEqual(approved.policy, {
    settingsVersion: 'teammate-migration-v1',
    durationSeconds: 180,
    minNetWpm: 30,
    minRawAccuracy: 95,
  });

  // Wrong modes (including practice, timed, lesson, placement, review) never qualify.
  for (const mode of ['practice', 'lesson', 'review', 'placement', 'timed', 'course']) {
    const rejected = evaluateCertificateEligibility({
      mode,
      status: 'completed',
      metrics: qualifyingMetrics,
      inserts: 180,
      rules: basePolicyRules,
    });
    assert.equal(rejected.eligible, false);
    assert.equal(rejected.reason, 'WRONG_MODE');
  }

  // Unrounded threshold comparison: 94.994% displays as 94.99/95.0% if rounded, but must fail a 95% gate.
  const unroundedAccuracyFail = evaluateCertificateEligibility({
    mode: 'certified',
    status: 'completed',
    metrics: { ...qualifyingMetrics, rawAccuracy: 94.994 },
    inserts: 180,
    rules: basePolicyRules,
  });
  assert.equal(unroundedAccuracyFail.eligible, false);
  assert.equal(unroundedAccuracyFail.reason, 'RAW_ACCURACY_BELOW_THRESHOLD');

  const belowNetWpm = evaluateCertificateEligibility({
    mode: 'certified',
    status: 'completed',
    metrics: { ...qualifyingMetrics, netWpm: 29.99 },
    inserts: 180,
    rules: basePolicyRules,
  });
  assert.equal(belowNetWpm.eligible, false);
  assert.equal(belowNetWpm.reason, 'NET_WPM_BELOW_THRESHOLD');

  const shortDuration = evaluateCertificateEligibility({
    mode: 'certified',
    status: 'completed',
    metrics: { ...qualifyingMetrics, activeDurationMs: 179999 },
    inserts: 180,
    rules: basePolicyRules,
  });
  assert.equal(shortDuration.eligible, false);
  assert.equal(shortDuration.reason, 'DURATION_TOO_SHORT');

  const exhaustedEarly = evaluateCertificateEligibility({
    mode: 'certified',
    status: 'completed',
    metrics: qualifyingMetrics,
    inserts: 180,
    rules: basePolicyRules,
    exhaustedEarly: true,
  });
  assert.equal(exhaustedEarly.eligible, false);
  assert.equal(exhaustedEarly.reason, 'TEXT_EXHAUSTED_EARLY');

  const zeroInserts = evaluateCertificateEligibility({
    mode: 'certified',
    status: 'completed',
    metrics: { ...qualifyingMetrics, rawAccuracy: null },
    inserts: 0,
    rules: basePolicyRules,
  });
  assert.equal(zeroInserts.eligible, false);
  assert.equal(zeroInserts.reason, 'NO_PRINTABLE_ATTEMPTS');

  const missingPolicy = resolveCapturedCertificatePolicy({});
  assert.equal(missingPolicy, null);
});

test('consented display name and verification code builders never leak emails or ambiguous glyphs', () => {
  assert.equal(
    resolveConsentedCertificateName({
      consentedName: '  Layla Hassan  ',
      profileName: 'layla@example.test',
    }),
    'Layla Hassan',
  );
  assert.equal(
    resolveConsentedCertificateName({
      consentedName: 'private@example.test',
      profileName: 'private@example.test',
    }),
    'TypeFlow learner',
  );
  assert.equal(resolveConsentedCertificateName({}), 'TypeFlow learner');

  const entropy = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  const code = buildVerificationCode({ year: 2026, randomBytes: entropy });
  assert.equal(certificateCodeSchema.parse(code.toLowerCase()), code);
  assert.doesNotMatch(code.slice(8), /[01IO]/);
});

test('PDF renderer builds a valid PDF 1.4 document with unproctored label and no private data', () => {
  const pdf = renderCertificatePdf({
    code: 'TF-2026-ABCDEFGHJKLM',
    displayName: 'Layla (Test) \\ Learner',
    issuedAt: '2026-12-08T14:30:00.000Z',
    durationSeconds: 180,
    netWpm: 48.356,
    rawAccuracy: 97.5,
    verificationUrl: 'http://localhost:5173/verify-certificate?code=TF-2026-ABCDEFGHJKLM',
  });

  assert.ok(Buffer.isBuffer(pdf));
  const text = pdf.toString('ascii');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.endsWith('%%EOF\n'));
  assert.match(text, /Unproctored TypeFlow performance certificate/);
  assert.match(text, /TF-2026-ABCDEFGHJKLM/);
  assert.match(text, /Layla \\\(Test\\\) \\\\ Learner/);
  assert.match(text, /48\.36 WPM/);
  assert.match(text, /97\.5 %/);
  assert.match(text, /3 minutes \\\(180 seconds\\\)/);
  assert.match(text, /Issued UTC Date: 2026-12-08/);

  assert.throws(
    () =>
      renderCertificatePdf({
        code: 'TF-2026-ABCDEFGHJKLM',
        displayName: 'secret@example.test',
        issuedAt: new Date(),
        durationSeconds: 180,
        netWpm: 40,
        rawAccuracy: 96,
      }),
    /non-email consented display name/,
  );
});

test('session submission issues one certificate atomically for certified mode, ignores practice, and preserves retry idempotency', async () => {
  const database = createInMemoryDatabase();
  const student = await database.user.create({
    data: {
      email: 'student-private@example.test',
      name: 'Layla Hassan',
      role: 'STUDENT',
    },
  });

  const startedAt = new Date('2026-12-08T10:00:00.000Z');
  const completedAt = new Date('2026-12-08T10:03:01.000Z');

  // Create a 500-character certified assignment typed over 180,000 ms (1000/3 = 33.33 WPM, 100% accuracy).
  const passage = Array.from({ length: 500 }, (_, i) => (i % 5 === 4 ? ' ' : 'a')).join('');
  const certifiedSession = await database.typingSession.create({
    data: {
      userId: student.id,
      mode: 'certified',
      text: passage,
      rules: basePolicyRules,
      settingsId: 'teammate-migration-v1',
      startedAt,
      expiresAt: new Date(startedAt.getTime() + 3600000),
    },
  });

  const events = [...passage].map((char, seq) => ({
    seq,
    type: 'insert',
    t: Math.round((seq * 180000) / (passage.length - 1)),
    char,
  }));
  const submission = { events, finishTimeMs: 180000 };

  let entropyCounter = 1;
  const sessionService = createSessionService({
    database,
    now: () => completedAt,
    certificateEntropy: (size) =>
      Uint8Array.from({ length: size }, (_, index) => entropyCounter + index),
  });

  const firstResult = await sessionService.submit(
    student.id,
    certifiedSession.id,
    submission,
  );
  sessionResultSchema.parse(firstResult);
  assert.ok(firstResult.certificate);
  ownedCertificateSchema.parse(firstResult.certificate);
  assert.equal(firstResult.certificate.status, 'valid');
  assert.equal(firstResult.certificate.label, CERTIFICATE_LABEL);
  assert.equal(firstResult.certificate.displayName, 'Layla Hassan');
  assert.equal(firstResult.certificate.durationSeconds, 180);
  assert.equal(database.state.certificates.size, 1);

  // Certified tests must not mutate curriculum mastery/unlocks (SRS 8.3).
  assert.deepEqual(firstResult.masteredKeys, []);
  assert.deepEqual(firstResult.unlockedKeys, []);

  // Identical retry returns the exact saved certificate without creating a second record.
  entropyCounter = 99;
  const retryResult = await sessionService.submit(
    student.id,
    certifiedSession.id,
    submission,
  );
  assert.deepEqual(retryResult, firstResult);
  assert.equal(database.state.certificates.size, 1);

  // Direct re-invocation of issueSessionCertificateInTx for the same session is also idempotent.
  const duplicateTxAttempt = await issueSessionCertificateInTx(database, {
    session: certifiedSession,
    user: student,
    score: { metrics: firstResult.metrics, inserts: passage.length },
    issuedAt: completedAt,
  });
  assert.equal(duplicateTxAttempt.code, firstResult.certificate.code);
  assert.equal(database.state.certificates.size, 1);

  // Practice mode with identical speed/accuracy and duration never issues a certificate.
  const practiceSession = await database.typingSession.create({
    data: {
      userId: student.id,
      mode: 'practice',
      text: passage,
      rules: basePolicyRules,
      settingsId: 'teammate-migration-v1',
      startedAt,
      expiresAt: new Date(startedAt.getTime() + 3600000),
    },
  });
  const practiceResult = await sessionService.submit(
    student.id,
    practiceSession.id,
    submission,
  );
  assert.equal(practiceResult.certificate, null);
  assert.equal(database.state.certificates.size, 1);
});

test('HTTP routes enforce owner PDF isolation, retryable PDF failures, Admin revocation audit, and deleted-account privacy', async () => {
  const rawPassword = 'StrongPassword123';
  const passwordHash = await bcrypt.hash(rawPassword, 10);
  const database = createInMemoryDatabase({ passwordHash });
  const config = {
    JWT_SECRET: 'unit-test-certificate-signing-secret-at-least-32-chars',
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
  };
  const instant = new Date('2026-12-08T12:00:00.000Z');

  const owner = await database.user.create({
    data: {
      email: 'owner-secret@example.test',
      name: 'Karim Darwish',
      role: 'STUDENT',
      passwordHash,
    },
  });
  const stranger = await database.user.create({
    data: {
      email: 'stranger@example.test',
      name: 'Stranger',
      role: 'STUDENT',
      passwordHash,
    },
  });
  const admin = await database.user.create({
    data: {
      email: 'admin@example.test',
      name: 'Admin Reviewer',
      role: 'ADMIN',
      passwordHash,
    },
  });

  async function issueCookieAndCsrf(person) {
    const authSession = await database.authSession.create({
      data: {
        userId: person.id,
        expiresAt: new Date(instant.getTime() + 86400000),
      },
    });
    const token = jwt.sign(
      { sub: person.id, jti: authSession.id },
      config.JWT_SECRET,
      { algorithm: 'HS256', issuer: 'typeflow', audience: 'typeflow-client', expiresIn: '1d' },
    );
    return {
      cookie: `token=${token}`,
      csrf: csrfToken(authSession.id, config.JWT_SECRET),
    };
  }

  const ownerAuth = await issueCookieAndCsrf(owner);
  const strangerAuth = await issueCookieAndCsrf(stranger);
  const adminAuth = await issueCookieAndCsrf(admin);

  const issuedCert = await database.certificate.create({
    data: {
      userId: owner.id,
      sessionId: randomUUID(),
      code: 'TF-2026-K9M4P7R2W8X3',
      displayName: 'Karim Darwish',
      publicConsent: true,
      durationSeconds: 180,
      netWpm: 52.4,
      accuracy: 98.2,
      policy: {
        settingsVersion: 'teammate-migration-v1',
        durationSeconds: 180,
        minNetWpm: 30,
        minRawAccuracy: 95,
      },
      issuedAt: new Date('2026-12-08T11:30:00.000Z'),
    },
  });

  const app = createApp({
    database,
    clientUrl: config.CLIENT_URL,
    config,
    now: () => instant,
    sendMail: async () => {},
  });

  // 1. Public verification returns only consented allowlisted fields (no email, userId, sessionId).
  const verified = await request(app)
    .get(`/api/v1/certificates/verify/${issuedCert.code.toLowerCase()}`)
    .expect(200);
  publicCertificateSchema.parse(verified.body);
  assert.deepEqual(verified.body, {
    code: 'TF-2026-K9M4P7R2W8X3',
    status: 'valid',
    label: CERTIFICATE_LABEL,
    name: 'Karim Darwish',
    issueDate: '2026-12-08',
    durationSeconds: 180,
    netWpm: 52.4,
    rawAccuracy: 98.2,
  });
  assert.equal(JSON.stringify(verified.body).includes('owner-secret@example.test'), false);

  // Unknown and malformed codes return 404.
  await request(app).get('/api/v1/certificates/verify/not-a-valid-code').expect(404);
  await request(app).get('/api/v1/certificates/verify/TF-2026-ZZZZ9999YYYY').expect(404);

  // 2. Owner list returns owned records; stranger sees empty list and gets 404 on owner's PDF.
  const ownerList = await request(app)
    .get('/api/v1/certificates')
    .set('Cookie', ownerAuth.cookie)
    .expect(200);
  certificateListResponseSchema.parse(ownerList.body);
  assert.equal(ownerList.body.certificates.length, 1);

  const strangerList = await request(app)
    .get('/api/v1/certificates')
    .set('Cookie', strangerAuth.cookie)
    .expect(200);
  assert.deepEqual(strangerList.body.certificates, []);

  await request(app)
    .get(`/api/v1/certificates/${issuedCert.id}/pdf`)
    .set('Cookie', strangerAuth.cookie)
    .expect(404);

  // 3. Simulated PDF failure leaves the certificate intact and retryable.
  const failingService = createCertificateService({
    database,
    config,
    now: () => instant,
    renderPdf: () => {
      throw new Error('Transient renderer failure');
    },
  });
  await assert.rejects(
    failingService.downloadPdf(owner.id, issuedCert.id),
    { status: 503, code: 'PDF_UNAVAILABLE' },
  );
  assert.equal((await database.certificate.findUnique({ where: { id: issuedCert.id } })).isRevoked, false);

  // Retry through the real HTTP PDF endpoint succeeds cleanly.
  const pdfResponse = await request(app)
    .get(`/api/v1/certificates/${issuedCert.id}/pdf`)
    .set('Cookie', ownerAuth.cookie)
    .buffer(true)
    .parse((res, callback) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    })
    .expect(200);
  assert.equal(pdfResponse.headers['content-type'], 'application/pdf');
  assert.match(pdfResponse.headers['content-disposition'], /TF-2026-K9M4P7R2W8X3\.pdf/);
  assert.ok(pdfResponse.body.toString('ascii').startsWith('%PDF-1.4\n'));

  // 4. Revocation requires Admin + CSRF, writes minimal audit record, and suppresses public identity/PDF.
  await request(app)
    .post(`/api/v1/certificates/${issuedCert.id}/revoke`)
    .set('Cookie', ownerAuth.cookie)
    .set('X-CSRF-Token', ownerAuth.csrf)
    .send({ reason: 'Student attempt to revoke' })
    .expect(403);

  await request(app)
    .post(`/api/v1/certificates/${issuedCert.id}/revoke`)
    .set('Cookie', adminAuth.cookie)
    .send({ reason: 'Missing CSRF token' })
    .expect(403);

  const revokedResponse = await request(app)
    .post(`/api/v1/certificates/${issuedCert.id}/revoke`)
    .set('Cookie', adminAuth.cookie)
    .set('X-CSRF-Token', adminAuth.csrf)
    .send({ reason: 'Integrity review invalidated test run' })
    .expect(200);
  assert.equal(revokedResponse.body.certificate.status, 'revoked');
  assert.equal(database.state.auditLogs.length, 1);
  assert.equal(database.state.auditLogs[0].action, 'certificate.revoke');
  assert.equal(database.state.auditLogs[0].adminId, admin.id);
  assert.equal(database.state.auditLogs[0].targetId, issuedCert.id);

  // Second revocation attempt returns 409 ALREADY_REVOKED.
  await request(app)
    .post(`/api/v1/certificates/${issuedCert.id}/revoke`)
    .set('Cookie', adminAuth.cookie)
    .set('X-CSRF-Token', adminAuth.csrf)
    .send({ reason: 'Duplicate revocation' })
    .expect(409);

  // Public verification of revoked record shows status='revoked' and hides recipient name/metrics.
  const revokedVerify = await request(app)
    .get(`/api/v1/certificates/verify/${issuedCert.code}`)
    .expect(200);
  publicCertificateSchema.parse(revokedVerify.body);
  assert.equal(revokedVerify.body.status, 'revoked');
  assert.equal(revokedVerify.body.name, null);
  assert.equal(revokedVerify.body.netWpm, null);
  assert.equal(revokedVerify.body.rawAccuracy, null);

  // Revoked PDF download is blocked with 409.
  await request(app)
    .get(`/api/v1/certificates/${issuedCert.id}/pdf`)
    .set('Cookie', ownerAuth.cookie)
    .expect(409);

  // 5. Account deletion scrubs certificate identity and PDF availability; public lookup reports 'unavailable'.
  const secondCert = await database.certificate.create({
    data: {
      userId: owner.id,
      sessionId: randomUUID(),
      code: 'TF-2026-D3L3T3DACCNT',
      displayName: 'Karim Darwish',
      publicConsent: true,
      durationSeconds: 180,
      netWpm: 45.0,
      accuracy: 96.0,
      issuedAt: new Date('2026-12-08T11:45:00.000Z'),
    },
  });

  const userService = createUserService({
    database,
    config,
    now: () => instant,
    sendMail: async () => {},
  });
  await userService.remove(owner, { password: rawPassword });

  const deletedVerify = await request(app)
    .get(`/api/v1/certificates/verify/${secondCert.code}`)
    .expect(200);
  publicCertificateSchema.parse(deletedVerify.body);
  assert.deepEqual(deletedVerify.body, {
    code: 'TF-2026-D3L3T3DACCNT',
    status: 'unavailable',
    label: CERTIFICATE_LABEL,
    name: null,
    issueDate: null,
    durationSeconds: null,
    netWpm: null,
    rawAccuracy: null,
  });
  assert.equal(JSON.stringify(deletedVerify.body).includes('Karim'), false);
  assert.equal(JSON.stringify(deletedVerify.body).includes('owner-secret'), false);
});
