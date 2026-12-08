/**
 * PostgreSQL integration tests for BE-20 performance certificates:
 * atomic issuance in session save, retry deduplication, owner PDF download,
 * public verification privacy, Admin revocation audit, and deleted-account tombstones.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import request from 'supertest';
import {
  CERTIFICATE_LABEL,
  certificateListResponseSchema,
  publicCertificateSchema,
  sessionResultSchema,
} from '@typeflow/shared';
import { createApp } from '../../src/app.js';
import { createDatabase } from '../../src/db/prisma.js';
import { assertLocalDatabase } from '../../../scripts/database-target.js';
import { seedStarter } from '../../src/modules/settings/starter.js';
import { createSessionService } from '../../src/modules/sessions/service.js';

const config = {
  JWT_SECRET: 'test-only-certificate-integration-secret-longer-than-32',
  NODE_ENV: 'test',
  CLIENT_URL: 'http://localhost:5173',
};
const password = 'StrongPass123';

test('BE-20 PostgreSQL atomic certificate issuance, PDF download, revocation audit and account deletion privacy', async () => {
  const database = createDatabase(
    assertLocalDatabase(process.env.DATABASE_URL, 'typeflow_test'),
  );
  const stamp = randomUUID();
  const createdEmails = [];
  const createdCertIds = [];
  let instant = new Date('2026-12-08T12:00:00.000Z');

  const app = createApp({
    database,
    clientUrl: config.CLIENT_URL,
    config,
    now: () => instant,
    random: () => 0.2,
    sendMail: async () => {},
  });

  async function createAccount(role = 'STUDENT', name = 'Certificate Learner') {
    const email = `be20-${stamp}-${createdEmails.length}@example.test`;
    createdEmails.push(email);
    return database.user.create({
      data: {
        email,
        name,
        passwordHash: await bcrypt.hash(password, 10),
        emailVerifiedAt: instant,
        role,
      },
    });
  }

  async function loginAgent(person) {
    const client = request.agent(app);
    const res = await client
      .post('/api/v1/auth/login')
      .send({ email: person.email, password })
      .expect(200);
    return { client, csrf: res.body.csrfToken };
  }

  try {
    await seedStarter(database);
    const settings = (
      await database.settingVersion.findUnique({
        where: { id: 'teammate-migration-v1' },
      })
    ).values;

    const student = await createAccount('STUDENT', 'Nour El-Din');
    const otherStudent = await createAccount('STUDENT', 'Other Learner');
    const admin = await createAccount('ADMIN', 'Platform Admin');

    const studentSession = await loginAgent(student);
    const otherSession = await loginAgent(otherStudent);
    const adminSession = await loginAgent(admin);

    const rules = {
      ...settings,
      settingsVersion: 'teammate-migration-v1',
      certificateDurationSeconds: 180,
      certificateMinNetWpm: 30,
      certificateMinRawAccuracy: 95,
      targetWpm: 40,
      timezone: 'UTC',
    };

    // 500 characters over 180,000 ms (100 words / 3 min = 33.33 WPM, 100% raw accuracy).
    const passage = Array.from({ length: 500 }, (_, index) =>
      index % 5 === 4 ? ' ' : 'f',
    ).join('');

    const qualifyingSession = await database.typingSession.create({
      data: {
        userId: student.id,
        mode: 'certified',
        text: passage,
        rules,
        settingsId: 'teammate-migration-v1',
        startedAt: instant,
        expiresAt: new Date(instant.getTime() + 3600000),
      },
    });

    // Below-threshold certified session (many errors drop net WPM below 30 and raw accuracy below 95%).
    const failingSession = await database.typingSession.create({
      data: {
        userId: student.id,
        mode: 'certified',
        text: passage,
        rules,
        settingsId: 'teammate-migration-v1',
        startedAt: instant,
        expiresAt: new Date(instant.getTime() + 3600000),
      },
    });

    instant = new Date(instant.getTime() + 181000);
    const sessionService = createSessionService({
      database,
      now: () => instant,
    });

    const qualifyingPayload = {
      events: [...passage].map((char, seq) => ({
        seq,
        type: 'insert',
        t: Math.round((seq * 180000) / (passage.length - 1)),
        char,
      })),
      finishTimeMs: 180000,
    };

    const failingPayload = {
      events: [...passage].map((char, seq) => ({
        seq,
        type: 'insert',
        t: Math.round((seq * 180000) / (passage.length - 1)),
        char: seq % 4 === 0 ? 'x' : char,
      })),
      finishTimeMs: 180000,
    };

    const failedResult = await sessionService.submit(
      student.id,
      failingSession.id,
      failingPayload,
    );
    assert.equal(failedResult.certificate, null);

    const issuedResult = await sessionService.submit(
      student.id,
      qualifyingSession.id,
      qualifyingPayload,
    );
    sessionResultSchema.parse(issuedResult);
    assert.ok(issuedResult.certificate);
    createdCertIds.push(issuedResult.certificate.id);

    // Identical retry via HTTP returns the exact same certificate and never duplicates rows.
    const retriedHttp = await studentSession.client
      .post(`/api/v1/sessions/${qualifyingSession.id}/submit`)
      .set('X-CSRF-Token', studentSession.csrf)
      .send(qualifyingPayload)
      .expect(200);
    assert.deepEqual(retriedHttp.body, issuedResult);
    assert.equal(
      await database.certificate.count({ where: { userId: student.id } }),
      1,
    );

    // Owner listing and PDF download succeed; non-owner receives 404.
    const listRes = await studentSession.client
      .get('/api/v1/certificates')
      .expect(200);
    certificateListResponseSchema.parse(listRes.body);
    assert.equal(listRes.body.certificates.length, 1);

    await otherSession.client
      .get(`/api/v1/certificates/${issuedResult.certificate.id}/pdf`)
      .expect(404);

    const pdfRes = await studentSession.client
      .get(`/api/v1/certificates/${issuedResult.certificate.id}/pdf`)
      .expect(200);
    assert.equal(pdfRes.headers['content-type'], 'application/pdf');

    // Public verification exposes only consented fields and never leaks email.
    const publicValid = await request(app)
      .get(`/api/v1/certificates/verify/${issuedResult.certificate.code}`)
      .expect(200);
    publicCertificateSchema.parse(publicValid.body);
    assert.equal(publicValid.body.status, 'valid');
    assert.equal(publicValid.body.label, CERTIFICATE_LABEL);
    assert.equal(publicValid.body.name, 'Nour El-Din');
    assert.equal(
      JSON.stringify(publicValid.body).includes(student.email),
      false,
    );

    // Admin revocation records audit metadata and changes public status to 'revoked'.
    await adminSession.client
      .post(`/api/v1/certificates/${issuedResult.certificate.id}/revoke`)
      .set('X-CSRF-Token', adminSession.csrf)
      .send({ reason: 'Test audit revocation check' })
      .expect(200);

    const auditEntry = await database.adminAuditLog.findFirst({
      where: {
        adminId: admin.id,
        action: 'certificate.revoke',
        targetId: issuedResult.certificate.id,
      },
    });
    assert.ok(auditEntry);

    const publicRevoked = await request(app)
      .get(`/api/v1/certificates/verify/${issuedResult.certificate.code}`)
      .expect(200);
    assert.equal(publicRevoked.body.status, 'revoked');
    assert.equal(publicRevoked.body.name, null);

    // Issue a second certificate on another student, then delete their account and verify tombstone privacy.
    const secondQualifying = await database.typingSession.create({
      data: {
        userId: otherStudent.id,
        mode: 'certified',
        text: passage,
        rules,
        settingsId: 'teammate-migration-v1',
        startedAt: instant,
        expiresAt: new Date(instant.getTime() + 3600000),
      },
    });
    instant = new Date(instant.getTime() + 181000);
    const secondIssued = await sessionService.submit(
      otherStudent.id,
      secondQualifying.id,
      qualifyingPayload,
    );
    createdCertIds.push(secondIssued.certificate.id);

    await otherSession.client
      .delete('/api/v1/users/me')
      .set('X-CSRF-Token', otherSession.csrf)
      .send({ password })
      .expect(200);

    const deletedLookup = await request(app)
      .get(`/api/v1/certificates/verify/${secondIssued.certificate.code}`)
      .expect(200);
    publicCertificateSchema.parse(deletedLookup.body);
    assert.equal(deletedLookup.body.status, 'unavailable');
    assert.equal(deletedLookup.body.name, null);
    assert.equal(deletedLookup.body.netWpm, null);
    assert.equal(
      JSON.stringify(deletedLookup.body).includes('Other Learner'),
      false,
    );
  } finally {
    if (createdCertIds.length) {
      await database.adminAuditLog.deleteMany({
        where: { targetId: { in: createdCertIds } },
      });
      await database.certificate.deleteMany({
        where: { id: { in: createdCertIds } },
      });
    }
    await database.user.deleteMany({
      where: { email: { in: createdEmails } },
    });
    await database.$disconnect();
  }
});
