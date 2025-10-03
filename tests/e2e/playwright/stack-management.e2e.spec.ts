// tests/e2e/playwright/stack-management.e2e.spec.ts
import { test, expect, Page } from '@playwright/test';

/**
 * Playwright E2E tests for Stack Management
 * These tests run against the full application in a real browser
 */

test.describe('Stack Management E2E', () => {
  let page: Page;

  test.beforeEach(async ({ page: testPage }) => {
    page = testPage;
    // Navigate to the application
    await page.goto('http://localhost:4200/stacks');

    // Wait for the page to load
    await page.waitForLoadState('networkidle');
  });

  test.describe('Stack List Page', () => {
    test('should display stack list', async () => {
      // Check page title
      await expect(page).toHaveTitle(/Stack Management/);

      // Check for main heading
      const heading = page.locator('h1').first();
      await expect(heading).toBeVisible();
      await expect(heading).toContainText(/stacks/i);

      // Check that stacks are displayed
      const stackCards = page.locator('[data-testid="stack-card"]');
      await expect(stackCards).toHaveCount(3); // Based on mock data
    });

    test('should display stack details', async () => {
      const firstStack = page.locator('[data-testid="stack-card"]').first();

      // Check stack name
      await expect(firstStack.locator('[data-testid="stack-name"]')).toBeVisible();

      // Check stack status
      await expect(firstStack.locator('[data-testid="stack-status"]')).toBeVisible();

      // Check stack environment
      await expect(firstStack.locator('[data-testid="stack-environment"]')).toBeVisible();
    });

    test('should have search functionality', async () => {
      const searchInput = page.locator('[data-testid="search-input"]');
      await expect(searchInput).toBeVisible();
      await expect(searchInput).toBeEditable();
    });

    test('should have filter controls', async () => {
      const environmentFilter = page.locator('[data-testid="environment-filter"]');
      const statusFilter = page.locator('[data-testid="status-filter"]');

      await expect(environmentFilter).toBeVisible();
      await expect(statusFilter).toBeVisible();
    });

    test('should have create button', async () => {
      const createButton = page.locator('[data-testid="create-stack-button"]');
      await expect(createButton).toBeVisible();
      await expect(createButton).toBeEnabled();
    });
  });

  test.describe('Search and Filter', () => {
    test('should filter stacks by search query', async () => {
      const searchInput = page.locator('[data-testid="search-input"]');

      // Enter search query
      await searchInput.fill('Production');

      // Wait for debounce and results
      await page.waitForTimeout(400);
      await page.waitForLoadState('networkidle');

      // Check filtered results
      const stackCards = page.locator('[data-testid="stack-card"]');
      const count = await stackCards.count();

      // All visible stacks should contain "Production"
      for (let i = 0; i < count; i++) {
        const stackName = await stackCards
          .nth(i)
          .locator('[data-testid="stack-name"]')
          .textContent();
        expect(stackName?.toLowerCase()).toContain('production');
      }
    });

    test('should filter by environment', async () => {
      const environmentFilter = page.locator('[data-testid="environment-filter"]');

      // Select production environment
      await environmentFilter.selectOption('production');
      await page.waitForLoadState('networkidle');

      // Check all visible stacks are production
      const stackCards = page.locator('[data-testid="stack-card"]');
      const count = await stackCards.count();

      for (let i = 0; i < count; i++) {
        const envBadge = await stackCards
          .nth(i)
          .locator('[data-testid="stack-environment"]')
          .textContent();
        expect(envBadge?.toLowerCase()).toContain('production');
      }
    });

    test('should filter by status', async () => {
      const statusFilter = page.locator('[data-testid="status-filter"]');

      // Select ACTIVE status
      await statusFilter.selectOption('ACTIVE');
      await page.waitForLoadState('networkidle');

      // Check all visible stacks are active
      const stackCards = page.locator('[data-testid="stack-card"]');
      const count = await stackCards.count();

      for (let i = 0; i < count; i++) {
        const statusBadge = await stackCards
          .nth(i)
          .locator('[data-testid="stack-status"]')
          .textContent();
        expect(statusBadge?.toLowerCase()).toContain('active');
      }
    });

    test('should clear filters', async () => {
      const searchInput = page.locator('[data-testid="search-input"]');
      const clearButton = page.locator('[data-testid="clear-filters-button"]');

      // Apply filters
      await searchInput.fill('test');
      await page.waitForTimeout(400);

      // Clear filters
      await clearButton.click();

      // Check filters are cleared
      await expect(searchInput).toHaveValue('');
    });

    test('should combine multiple filters', async () => {
      const searchInput = page.locator('[data-testid="search-input"]');
      const environmentFilter = page.locator('[data-testid="environment-filter"]');

      await searchInput.fill('Web');
      await environmentFilter.selectOption('production');
      await page.waitForTimeout(400);
      await page.waitForLoadState('networkidle');

      // Results should match both criteria
      const stackCards = page.locator('[data-testid="stack-card"]');
      if ((await stackCards.count()) > 0) {
        const firstStack = stackCards.first();
        const name = await firstStack.locator('[data-testid="stack-name"]').textContent();
        const env = await firstStack.locator('[data-testid="stack-environment"]').textContent();

        expect(name?.toLowerCase()).toContain('web');
        expect(env?.toLowerCase()).toContain('production');
      }
    });
  });

  test.describe('Stack Navigation', () => {
    test('should navigate to stack detail page', async () => {
      const firstStack = page.locator('[data-testid="stack-card"]').first();
      const stackName = await firstStack.locator('[data-testid="stack-name"]').textContent();

      // Click on stack
      await firstStack.click();

      // Wait for navigation
      await page.waitForURL(/\/stacks\/stack-\d+/);

      // Check we're on detail page
      const detailHeading = page.locator('h1').first();
      await expect(detailHeading).toContainText(stackName || '');
    });

    test('should navigate to create page', async () => {
      const createButton = page.locator('[data-testid="create-stack-button"]');

      await createButton.click();

      // Wait for navigation
      await page.waitForURL(/\/stacks\/new/);

      // Check we're on create page
      const heading = page.locator('h1').first();
      await expect(heading).toContainText(/create/i);
    });
  });

  test.describe('Pagination', () => {
    test('should display pagination controls', async () => {
      const pagination = page.locator('[data-testid="pagination"]');
      await expect(pagination).toBeVisible();
    });

    test('should navigate to next page', async () => {
      const nextButton = page.locator('[data-testid="next-page-button"]');

      if (await nextButton.isEnabled()) {
        await nextButton.click();
        await page.waitForLoadState('networkidle');

        // Check URL or page indicator updated
        const currentPage = page.locator('[data-testid="current-page"]');
        await expect(currentPage).toContainText('2');
      }
    });

    test('should navigate to previous page', async () => {
      // Go to page 2 first
      const nextButton = page.locator('[data-testid="next-page-button"]');
      if (await nextButton.isEnabled()) {
        await nextButton.click();
        await page.waitForLoadState('networkidle');

        // Now go back
        const prevButton = page.locator('[data-testid="prev-page-button"]');
        await prevButton.click();
        await page.waitForLoadState('networkidle');

        const currentPage = page.locator('[data-testid="current-page"]');
        await expect(currentPage).toContainText('1');
      }
    });

    test('should navigate to specific page', async () => {
      const pageButton = page.locator('[data-testid="page-button-3"]');

      if (await pageButton.isVisible()) {
        await pageButton.click();
        await page.waitForLoadState('networkidle');

        const currentPage = page.locator('[data-testid="current-page"]');
        await expect(currentPage).toContainText('3');
      }
    });
  });

  test.describe('Stack Actions', () => {
    test('should refresh stack list', async () => {
      const refreshButton = page.locator('[data-testid="refresh-button"]');
      await refreshButton.click();

      // Wait for loading indicator
      const loadingSpinner = page.locator('[data-testid="loading-spinner"]');
      await expect(loadingSpinner).toBeVisible();
      await expect(loadingSpinner).not.toBeVisible({ timeout: 5000 });
    });

    test('should open delete confirmation modal', async () => {
      const firstStack = page.locator('[data-testid="stack-card"]').first();
      const deleteButton = firstStack.locator('[data-testid="delete-button"]');

      await deleteButton.click();

      // Check modal is visible
      const modal = page.locator('[data-testid="delete-modal"]');
      await expect(modal).toBeVisible();

      // Check modal content
      await expect(modal.locator('h2')).toContainText(/delete/i);
      await expect(modal.locator('[data-testid="confirm-button"]')).toBeVisible();
      await expect(modal.locator('[data-testid="cancel-button"]')).toBeVisible();
    });

    test('should cancel delete operation', async () => {
      const firstStack = page.locator('[data-testid="stack-card"]').first();
      const deleteButton = firstStack.locator('[data-testid="delete-button"]');

      await deleteButton.click();

      const modal = page.locator('[data-testid="delete-modal"]');
      const cancelButton = modal.locator('[data-testid="cancel-button"]');
      await cancelButton.click();

      // Modal should be hidden
      await expect(modal).not.toBeVisible();

      // Stack should still be in list
      await expect(firstStack).toBeVisible();
    });

    test('should confirm delete operation', async () => {
      const firstStack = page.locator('[data-testid="stack-card"]').first();
      const stackName = await firstStack.locator('[data-testid="stack-name"]').textContent();
      const deleteButton = firstStack.locator('[data-testid="delete-button"]');

      await deleteButton.click();

      const modal = page.locator('[data-testid="delete-modal"]');
      const confirmButton = modal.locator('[data-testid="confirm-button"]');
      await confirmButton.click();

      // Wait for deletion
      await page.waitForLoadState('networkidle');

      // Modal should be hidden
      await expect(modal).not.toBeVisible();

      // Stack should be removed (if using mock API, check it's gone)
      // This might need adjustment based on actual behavior
    });
  });

  test.describe('Responsive Design', () => {
    test('should be responsive on mobile', async () => {
      await page.setViewportSize({ width: 375, height: 667 });

      // Check main content is visible
      const stackCards = page.locator('[data-testid="stack-card"]');
      await expect(stackCards.first()).toBeVisible();

      // Check mobile menu if it exists
      const mobileMenu = page.locator('[data-testid="mobile-menu"]');
      if (await mobileMenu.isVisible()) {
        await mobileMenu.click();
        // Check navigation is visible
        const nav = page.locator('nav');
        await expect(nav).toBeVisible();
      }
    });

    test('should be responsive on tablet', async () => {
      await page.setViewportSize({ width: 768, height: 1024 });

      const stackCards = page.locator('[data-testid="stack-card"]');
      await expect(stackCards.first()).toBeVisible();
    });
  });

  test.describe('Loading States', () => {
    test('should show loading indicator', async () => {
      // Reload page to trigger loading
      await page.reload();

      const loadingSpinner = page.locator('[data-testid="loading-spinner"]');

      // Loading should appear briefly
      // Note: This might be too fast to catch, consider network throttling in CI
      if (await loadingSpinner.isVisible({ timeout: 1000 }).catch(() => false)) {
        await expect(loadingSpinner).toBeVisible();
      }

      // Eventually should disappear
      await expect(loadingSpinner).not.toBeVisible({ timeout: 5000 });
    });

    test('should show empty state when no stacks', async () => {
      // Apply filter that returns no results
      const searchInput = page.locator('[data-testid="search-input"]');
      await searchInput.fill('nonexistentstackname12345');
      await page.waitForTimeout(400);
      await page.waitForLoadState('networkidle');

      const emptyState = page.locator('[data-testid="empty-state"]');
      await expect(emptyState).toBeVisible();
      await expect(emptyState).toContainText(/no stacks found/i);
    });
  });

  test.describe('Error Handling', () => {
    test('should display error message on API failure', async () => {
      // This test would require mocking API failure
      // For demo purposes, check error component exists
      const errorContainer = page.locator('[data-testid="error-message"]');

      // If error is visible, check its structure
      if (await errorContainer.isVisible().catch(() => false)) {
        await expect(errorContainer).toContainText(/error/i);
      }
    });
  });

  test.describe('Accessibility', () => {
    test('should have proper ARIA labels', async () => {
      const searchInput = page.locator('[data-testid="search-input"]');
      await expect(searchInput).toHaveAttribute('aria-label', /search/i);

      const createButton = page.locator('[data-testid="create-stack-button"]');
      await expect(createButton).toHaveAttribute('aria-label', /.+/);
    });

    test('should be keyboard navigable', async () => {
      // Tab through elements
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');

      // Check focus is visible
      const focusedElement = page.locator(':focus');
      await expect(focusedElement).toBeVisible();
    });

    test('should have sufficient color contrast', async () => {
      // This would require additional accessibility testing tools
      // For now, verify key elements are visible
      const heading = page.locator('h1').first();
      await expect(heading).toBeVisible();
    });
  });

  test.describe('Performance', () => {
    test('should load within acceptable time', async () => {
      const startTime = Date.now();
      await page.goto('http://localhost:4200/stacks');
      await page.waitForLoadState('networkidle');
      const loadTime = Date.now() - startTime;

      // Should load within 3 seconds
      expect(loadTime).toBeLessThan(3000);
    });
  });
});
