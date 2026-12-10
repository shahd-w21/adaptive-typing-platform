/**
 * Unit tests for BE-15: reviewed starter course content files, BE-12 validator
 * reuse, non-destructive idempotent import, and shared skill transfer with
 * separate per-course progress (SYS-57–64).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadContentBundle } from '../../src/modules/generation/content.js';
import {
  coursesContentDirectory,
  importReviewedCourses,
  loadReviewedCourses,
  validateReviewedCourses,
} from '../../src/modules/courses/importer.js';
import {
  buildEnrollmentPath,
} from '../../src/modules/courses/path.js';
import {
  evaluateCourseSessionEffect,
} from '../../src/modules/courses/service.js';
import {
  evaluateAuditableExemption,
} from '../../src/modules/courses/progress.js';

function createImportStubDb() {
  const coursesBySlug = new Map();
  const versionsByKey = new Map();
  let updateVersionCalls = 0;

  return {
    course: {
      upsert: async ({ where, create }) => {
        if (!coursesBySlug.has(where.slug)) {
          coursesBySlug.set(where.slug, {
            id: randomUUID(),
            slug: create.slug,
            createdAt: new Date('2026-12-01T00:00:00.000Z'),
          });
        }
        return structuredClone(coursesBySlug.get(where.slug));
      },
    },
    courseVersion: {
      findUnique: async ({ where }) => {
        const key = `${where.courseId_versionLabel.courseId}:${where.courseId_versionLabel.versionLabel}`;
        const found = versionsByKey.get(key);
        return found ? structuredClone(found) : null;
      },
      create: async ({ data }) => {
        const key = `${data.courseId}:${data.versionLabel}`;
        const created = { id: randomUUID(), revision: 1, ...structuredClone(data) };
        versionsByKey.set(key, created);
        return structuredClone(created);
      },
      update: async () => {
        updateVersionCalls += 1;
        throw new Error('Non-destructive importer must never overwrite existing CourseVersion snapshots');
      },
    },
    getState: () => ({
      coursesBySlug,
      versionsByKey,
      updateVersionCalls,
    }),
  };
}

test('BE-15 reviewed course files pass schema, source/license, DAG, feasibility, and checkpoint validation', async () => {
  const { bundle, errors: bundleErrors } = await loadContentBundle();
  assert.deepEqual(bundleErrors, []);

  const { courses, errors: loadErrors } = await loadReviewedCourses(coursesContentDirectory);
  assert.deepEqual(loadErrors, []);
  assert.ok(courses.length >= 2, 'Expected at least two reviewed courses');

  const slugs = courses.map((entry) => entry.data.slug).sort();
  assert.ok(slugs.includes('foundations-touch-typing'));
  assert.ok(slugs.includes('fluency-and-cadence'));

  const validation = validateReviewedCourses(courses, bundle);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
  assert.deepEqual(validation.errors, []);
  assert.deepEqual(validation.warnings, []);

  // Verify shared overlapping keys between foundational and fluency paths.
  const foundations = validation.courses.find((c) => c.slug === 'foundations-touch-typing');
  const fluency = validation.courses.find((c) => c.slug === 'fluency-and-cadence');
  const keysOf = (course) =>
    new Set(
      course.units.flatMap((u) => u.lessons.flatMap((l) => l.keysIntroduced ?? [])),
    );
  const fKeys = keysOf(foundations);
  const flKeys = keysOf(fluency);
  const sharedKeys = [...flKeys].filter((k) => fKeys.has(k));
  assert.ok(sharedKeys.length >= 8, 'Expected substantial shared key overlap between paths');
});

test('BE-15 importer fails closed on missing license, cycles, unreachable nodes, or missing final checkpoint', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'typeflow-be15-'));
  try {
    const { courses: validLoaded } = await loadReviewedCourses(coursesContentDirectory);
    const baseCourse = structuredClone(validLoaded[0].data);

    // 1. Missing license fails schema validation.
    const noLicense = structuredClone(baseCourse);
    delete noLicense.license;
    const res1 = validateReviewedCourses([{ file: 'no-license.json', data: noLicense }]);
    assert.equal(res1.ok, false);
    assert.ok(res1.errors.some((e) => e.code === 'INVALID_COURSE_SCHEMA'));

    // 2. Prerequisite cycle fails BE-12 validateCourseDraft.
    const cyclic = structuredClone(baseCourse);
    cyclic.units[0].lessons[0].prerequisites = [cyclic.units[0].lessons[1].id];
    const res2 = validateReviewedCourses([{ file: 'cyclic.json', data: cyclic }]);
    assert.equal(res2.ok, false);
    assert.ok(res2.errors.some((e) => e.code === 'CYCLE_DETECTED'));

    // 3. Final lesson not a checkpoint fails MISSING_FINAL_CHECKPOINT.
    const noCheckpoint = structuredClone(baseCourse);
    const lastUnit = noCheckpoint.units.at(-1);
    lastUnit.lessons.at(-1).type = 'practice';
    const res3 = validateReviewedCourses([{ file: 'no-checkpoint.json', data: noCheckpoint }]);
    assert.equal(res3.ok, false);
    assert.ok(res3.errors.some((e) => e.code === 'MISSING_FINAL_CHECKPOINT'));

    // 4. Duplicate (slug, versionLabel) fails DUPLICATE_COURSE_VERSION.
    const res4 = validateReviewedCourses([
      { file: 'dup1.json', data: baseCourse },
      { file: 'dup2.json', data: baseCourse },
    ]);
    assert.equal(res4.ok, false);
    assert.ok(res4.errors.some((e) => e.code === 'DUPLICATE_COURSE_VERSION'));

    // 5. Importing a directory with a broken file writes ZERO rows to the database.
    await writeFile(path.join(tmpDir, 'broken.json'), JSON.stringify(cyclic), 'utf8');
    const db = createImportStubDb();
    await assert.rejects(
      () => importReviewedCourses(db, { directory: tmpDir }),
      /validation errors/i,
    );
    assert.equal(db.getState().coursesBySlug.size, 0);
    assert.equal(db.getState().versionsByKey.size, 0);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('BE-15 importReviewedCourses is idempotent and preserves existing snapshots and IDs without overwriting', async () => {
  const db = createImportStubDb();
  const fixedNow = new Date('2026-12-10T10:00:00.000Z');

  // First import creates both reviewed courses.
  const first = await importReviewedCourses(db, { now: () => fixedNow });
  assert.equal(first.createdCount, 2);
  assert.equal(first.skippedCount, 0);

  const fCourseBefore = db.getState().coursesBySlug.get('foundations-touch-typing');
  const fVersionKey = `${fCourseBefore.id}:v1.0.0`;
  const fVersionBefore = db.getState().versionsByKey.get(fVersionKey);

  // Simulate an admin-authored custom description or archived status on the stored snapshot.
  fVersionBefore.title = 'Custom Authored Title Preserved';

  // Second import skips existing versions without touching or overwriting them.
  const second = await importReviewedCourses(db, { now: () => new Date('2026-12-11T10:00:00.000Z') });
  assert.equal(second.createdCount, 0);
  assert.equal(second.skippedCount, 2);
  assert.equal(db.getState().updateVersionCalls, 0);
  assert.equal(db.getState().coursesBySlug.get('foundations-touch-typing').id, fCourseBefore.id);
  assert.equal(
    db.getState().versionsByKey.get(fVersionKey).title,
    'Custom Authored Title Preserved',
  );
});

test('BE-15 reviewed courses demonstrate shared skill transfer with separate progress and non-exempt final checkpoints', async () => {
  const { courses } = await loadReviewedCourses(coursesContentDirectory);
  const foundations = courses.find((c) => c.data.slug === 'foundations-touch-typing').data;
  const fluency = courses.find((c) => c.data.slug === 'fluency-and-cadence').data;

  const now = new Date('2026-12-10T12:00:00.000Z');
  const versionF = { id: randomUUID(), courseId: randomUUID(), ...foundations };
  const versionFl = { id: randomUUID(), courseId: randomUUID(), ...fluency };

  // Experienced learner has strong, fresh shared skill evidence across home-row & core vowel keys.
  const experiencedProfile = {
    keys: ['a', 's', 'd', 'f', 'j', 'k', 'l', 'e', 'i', 'r', 't', 'o', 'u', 'n', 'h'].map(
      (key) => ({
        key,
        status: 'mastered',
        accuracy: 98,
        avgMs: 170,
        attempts: 40,
        latencySamples: 35,
        sessions: 3,
        updatedAt: now,
      }),
    ),
  };

  const fluencyFirstLesson = fluency.units[0].lessons[0];
  const fluencyCheckpoint = fluency.units.at(-1).lessons.at(-1);

  const firstExemption = evaluateAuditableExemption(fluencyFirstLesson, experiencedProfile, {
    now,
    targetWpm: 35,
  });
  const checkpointExemption = evaluateAuditableExemption(fluencyCheckpoint, experiencedProfile, {
    now,
    targetWpm: 35,
  });

  // Eligible practice/lesson nodes can be exempted by shared skill evidence,
  // while the final checkpoint (fac-l4) MUST NEVER be auto-exempted or auto-completed (SYS-60, SYS-64).
  assert.equal(firstExemption.exempt, true);
  assert.equal(checkpointExemption.exempt, false);
  assert.equal(checkpointExemption.reasonCode, 'EXEMPTION_BLOCKED_CHECKPOINT');

  // Completing lesson 1 in Foundations advances Foundations without altering Fluency's enrollment progress.
  const enrF = {
    id: randomUUID(),
    courseId: versionF.courseId,
    courseVersionId: versionF.id,
    status: 'active',
    completedLessonIds: [],
    completedAt: null,
  };
  const enrFl = {
    id: randomUUID(),
    courseId: versionFl.courseId,
    courseVersionId: versionFl.id,
    status: 'active',
    completedLessonIds: [],
    completedAt: null,
  };

  const evalF = evaluateCourseSessionEffect({
    enrollment: enrF,
    version: versionF,
    lessonId: 'ftt-l1',
    courseContext: { minAccuracy: 92, targetWpm: 15 },
    metrics: { rawAccuracy: 97, netWpm: 30 },
    accuracyGate: 90,
    instant: now,
  });
  assert.equal(evalF.effect.lessonCompleted, true);
  assert.deepEqual(evalF.enrollmentUpdate.completedLessonIds, ['ftt-l1']);
  assert.deepEqual(enrFl.completedLessonIds, []);

  // Novice path for Foundations starts deterministically at ftt-l1 with zero exemptions.
  const novicePath = buildEnrollmentPath({
    course: { id: versionF.courseId, slug: foundations.slug },
    version: versionF,
    enrollment: enrF,
  });
  assert.equal(novicePath.nextAction.lessonId, 'ftt-l1');
  assert.equal(novicePath.placementExemptionsCount, 0);
});
