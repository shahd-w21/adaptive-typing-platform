// FE-33 public-certificate and unavailable owned-list browser checks.
import { test, expect } from '../support/browser.js';
import AxeBuilder from '@axe-core/playwright';

test.describe('Certificates supporting flows (FE-33)', () => {
  test('verifies a valid public record and explains revoked or missing codes', async ({ page }) => {
    await page.route('**/api/v1/certificates/verify/**', async (route) => {
      const code = decodeURIComponent(
        new URL(route.request().url()).pathname
          .split('/certificates/verify/')
          .pop(),
      );
      if (code === 'TF-2026-REVOK') {
        return route.fulfill({
          status: 404,
          json: { error: { code: 'NOT_FOUND' } },
        });
      }
      if (code === 'TF-2026-X98B') {
        return route.fulfill({
          json: {
            code,
            name: 'Layla Mahmoud',
            issueDate: '2026-11-20',
            netWpm: 42,
            rawAccuracy: 97,
          },
        });
      }
      return route.fulfill({
        status: 503,
        json: { error: { code: 'SERVICE_UNAVAILABLE' } },
      });
    });

    await page.goto('/verify-certificate');
    await page.getByLabel('Certificate code').fill('TF-2026-X98B');
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    await expect(page.getByText('Layla Mahmoud')).toBeVisible();
    await expect(page.getByText('Official valid record')).toBeVisible();
    await expect(page.getByText(/Unproctored TypeFlow performance certificate/i)).toBeVisible();

    await page.getByLabel('Certificate code').fill('TF-2026-REVOK');
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('No valid certificate');

    await page.getByLabel('Certificate code').fill('TF-2026-OFFLN');
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('temporarily unavailable');
  });

  test('keeps owned certificate listing unavailable and mobile visible', async ({ page }) => {
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/auth/me')) {
        return route.fulfill({
          json: {
            user: {
              id: '10000000-0000-4000-8000-000000000100',
              name: 'Layla',
              email: 'layla@example.test',
              role: 'student',
              timezone: 'UTC',
              targetWpm: 40,
              dailyGoalMinutes: 20,
              largeText: false,
              reducedPressure: false,
              xp: 0,
              level: 1,
              streak: 0,
              preferences: {
                themePreference: 'light',
                uiLocale: 'en',
              },
            },
            csrfToken: 'a'.repeat(64),
          },
        });
      }
      return route.fulfill({
        status: 404,
        json: { error: { code: 'NOT_FOUND' } },
      });
    });

    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/certificates');
    await expect(page.getByRole('heading', { name: 'Certificate list not available yet' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Verify a certificate' })).toBeEnabled();

    const results = await new AxeBuilder({ page })
      .include('#main-content')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('supports Arabic dark public verification with no overflow', async ({ page }) => {
    await page.route('**/api/v1/certificates/verify/**', (route) =>
      route.fulfill({
        status: 404,
        json: { error: { code: 'NOT_FOUND' } },
      }),
    );
    await page.goto('/verify-certificate');
    await page.getByRole('button', { name: 'Appearance: System' }).click();
    await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click();
    await page.getByRole('button', { name: 'Language: English' }).click();
    await page.getByRole('menuitemradio', { name: 'العربية', exact: true }).click();
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(page.getByRole('heading', { name: 'التحقق من الشهادة' })).toBeVisible();

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(noOverflow).toBe(true);
  });
});
