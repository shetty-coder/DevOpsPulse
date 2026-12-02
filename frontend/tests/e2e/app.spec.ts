import { expect, test } from '@playwright/test';

test.describe('DevOpsPulse End-to-End Flow', () => {
  test('navigates across core views and exercises DevOps Lifecycle stage traversal', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /CI\/CD Intelligence Overview/i })).toBeVisible();

    // Navigate to DevOps Lifecycle page and traverse stages
    await page.getByRole('link', { name: 'DevOps Lifecycle' }).click();
    await expect(page.getByRole('heading', { name: /DevOps Lifecycle Explorer/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: '1. Plan' })).toBeVisible();
    await page.getByRole('button', { name: 'Next Stage' }).click();
    await expect(page.getByRole('heading', { name: '2. Code' })).toBeVisible();

    // Navigate to Monitoring & verify real check trigger button
    await page.getByRole('link', { name: 'Monitoring' }).click();
    await expect(page.getByRole('heading', { name: /Monitoring & Observability/i })).toBeVisible();
    await expect(page.getByText(/Host resource metrics unavailable/i)).toBeVisible();

    // Navigate to Security Center
    await page.getByRole('link', { name: 'Security' }).click();
    await expect(page.getByRole('heading', { name: /Automated Security Center/i })).toBeVisible();

    // Navigate to Settings
    await page.getByRole('link', { name: 'GitHub & Settings' }).click();
    await expect(page.getByRole('heading', { name: /GitHub Integration & Platform Settings/i })).toBeVisible();
  });
});
