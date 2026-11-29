import { request, ApiError } from './client.js';
import {
  mockCoursePathFoundations,
  mockCoursePathNovice,
  mockCoursePathSparse,
  mockCoursePathUnmetPrerequisites,
} from '../mocks/courses.js';

/**
 * Review-scenario switches for the development course-path fixtures.
 * Catalog, course detail, enrollments and enrollment use the real API.
 */
let activeReviewScenario = 'default';
let activeCoursePathScenario = 'default'; // 'default' | 'novice' | 'sparse' | 'unmet_prerequisites' | 'path_error' | 'start_error'

/** Set an active review scenario for manual test verification */
export function setCourseReviewScenario(scenario) {
  activeReviewScenario = scenario;
}

export function getCourseReviewScenario() {
  return activeReviewScenario;
}

export function setCoursePathScenario(scenario) {
  activeCoursePathScenario = scenario;
}

export function getCoursePathScenario() {
  return activeCoursePathScenario;
}

export function resetCourseFixtureState() {
  activeReviewScenario = 'default';
  activeCoursePathScenario = 'default';
}

/**
 * Fetch the published course catalog.
 *
 * @param {object} [filters={}]
 * @returns {Promise<{ courses: Array<object>, isFixture: boolean }>}
 */
export async function fetchCourses(filters = {}) {
  const data = await request('/courses', {
    query: filters,
  });
  return { courses: data.courses, isFixture: false };
}

/**
 * Fetch a single course by ID with its units/lessons path preview.
 *
 * @param {string} courseId
 * @returns {Promise<{ course: object, isFixture: boolean }>}
 */
export async function fetchCourseById(courseId) {
  const data = await request(`/courses/${encodeURIComponent(courseId)}`);
  return { course: data, isFixture: false };
}

/**
 * Fetch the current student's enrolled courses.
 *
 * @returns {Promise<{ enrollments: Array<object>, isFixture: boolean }>}
 */
export async function fetchMyEnrollments() {
  const data = await request('/users/me/enrollments');
  return { enrollments: data.enrollments, isFixture: false };
}

/**
 * Enroll the student in a published course.
 *
 * @param {string} courseId Opaque course ID
 * @param {object} [options]
 * @param {string} [options.csrfToken] Required for authenticated server writes
 * @returns {Promise<{ enrollment: object, isFixture: boolean }>}
 */
export async function enrollCourse(courseId, { csrfToken } = {}) {
  const data = await request(
    `/courses/${encodeURIComponent(courseId)}/enrollments`,
    {
      method: 'POST',
      body: { courseId },
      csrfToken,
      authenticated: true,
    },
  );
  return { enrollment: data, isFixture: false };
}

/**
 * Fetch ordered units, lessons and progress for an enrolled course path.
 * No server endpoint exists yet, so this returns labelled development fixtures.
 *
 * @param {string} courseId Course identifier
 * @returns {Promise<{ path: object, isFixture: boolean }>}
 */
export async function fetchCoursePath(courseId) {
  try {
    const data = await request(
      `/courses/${encodeURIComponent(courseId)}/path`,
      { available: false },
    );
    return { path: data, isFixture: false };
  } catch {
    if (activeCoursePathScenario === 'path_error') {
      throw new ApiError('Failed to load course learning path from server.', {
        status: 500,
        code: 'SERVICE_UNAVAILABLE',
      });
    }

    if (activeCoursePathScenario === 'novice') {
      return { path: mockCoursePathNovice, isFixture: true };
    }

    if (activeCoursePathScenario === 'sparse') {
      return { path: mockCoursePathSparse, isFixture: true };
    }

    if (activeCoursePathScenario === 'unmet_prerequisites') {
      return { path: mockCoursePathUnmetPrerequisites, isFixture: true };
    }

    // Default scenario: c-speed-02 has unmet prerequisites; everything else uses foundations
    if (courseId === 'c-speed-02') {
      return { path: mockCoursePathUnmetPrerequisites, isFixture: true };
    }

    return { path: mockCoursePathFoundations, isFixture: true };
  }
}