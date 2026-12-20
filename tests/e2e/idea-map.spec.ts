import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';

function centerFrom(value: string | null): [number, number] {
  if (!value) throw new Error('Globe center diagnostic is missing');
  const [longitude, latitude] = value.split(',').map(Number);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) throw new Error(`Invalid globe center: ${value}`);
  return [longitude, latitude];
}

function longitudeDistance(a: number, b: number): number {
  const direct = Math.abs(a - b);
  return Math.min(direct, 360 - direct);
}

async function expectFocusInside(dialog: Locator, step: string) {
  const state = await dialog.evaluate((element) => {
    const active = document.activeElement;
    return {
      inside: element.contains(active),
      active: active instanceof HTMLElement
        ? active.getAttribute('aria-label') || active.textContent?.trim().slice(0, 80) || active.tagName
        : String(active),
    };
  });
  expect(state.inside, `${step}: focus moved to ${state.active}`).toBe(true);
}

test('renders an honest empty state instead of decorative demo data', async ({ page }) => {
  await page.route('**/api/ideas?limit=30', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ideas: [] }),
  }));
  await page.route('**/api/stats', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ totalIdeas: 0, countries: 0, today: 0 }),
  }));
  await page.route('**/api/events', (route) => route.fulfill({ status: 204 }));

  await page.goto('/');

  await expect(page.getByText('The map is ready.')).toBeVisible();
  await expect(page.getByText('The first accepted idea will appear here.')).toBeVisible();
  await expect(page.getByText('Family Recipe App')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Idea Map statistics' }).getByText('0', { exact: true }))
    .toHaveCount(3);
});

test('renders the living map and publishes fixture ideas', async ({ page }, testInfo) => {
  // Publishing must not recenter the globe; without auto-rotation that is measurable exactly.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  await expect(page.getByText('IDEA MAP', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Discover' })).toBeVisible();
  await expect(page.getByText('Just discovered')).toBeVisible();

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  const initialPulseId = await globe.getAttribute('data-pulse-id');
  const initialPointCount = Number(await globe.getAttribute('data-point-count'));
  await globe.locator('canvas').click({ position: { x: 80, y: 80 } });
  await expect(globe).toHaveAttribute('data-rotation-paused', 'true');
  const centerBeforePublication = centerFrom(await globe.getAttribute('data-center'));

  await page.getByPlaceholder(/paste a link/i).fill(
    `https://fixture.ideamap.local/family-recipes?run=${testInfo.project.name}`
  );
  await page.getByRole('button', { name: 'Discover' }).click();

  await expect(page.getByText('Leftover Recipe Planner').first()).toBeVisible({
    timeout: 20_000
  });
  await expect(page.getByText('Family Pantry List').first()).toBeVisible();
  await expect.poll(() => globe.getAttribute('data-pulse-id')).not.toBe(initialPulseId);
  await expect(globe.locator('.globe-pulse')).toBeVisible();
  await expect.poll(async () => Number(await globe.getAttribute('data-point-count')))
    .toBeGreaterThanOrEqual(initialPointCount + 2);
  const centerAfterPublication = centerFrom(await globe.getAttribute('data-center'));
  expect(longitudeDistance(centerBeforePublication[0], centerAfterPublication[0])).toBeLessThan(0.08);
  expect(Math.abs(centerBeforePublication[1] - centerAfterPublication[1])).toBeLessThan(0.08);
});

test('publishes an unlocated idea to the feed without creating a map point', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await page.goto('/');

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  const pointCountBefore = await globe.getAttribute('data-point-count');

  await page.getByPlaceholder(/paste a link/i).fill(
    `https://fixture.ideamap.local/no-location?run=${testInfo.project.name}`
  );
  await page.getByRole('button', { name: 'Discover' }).click();

  const row = page.getByRole('listitem').filter({ hasText: 'Device-only focus timer' });
  await expect(row).toBeVisible({ timeout: 20_000 });
  await expect(row.getByText('Worldwide')).toHaveText('Worldwide');
  await expect(globe).toHaveAttribute('data-point-count', pointCountBefore ?? '');
  await expect(globe).not.toHaveAttribute('data-pulse-id', /.+/);

  const ideasResponse = await page.request.get('/api/ideas?limit=100');
  const ideas = await ideasResponse.json() as { ideas: Array<{ title: string; country: string | null }> };
  expect(ideas.ideas).toContainEqual(expect.objectContaining({
    title: 'Device-only focus timer',
    country: null,
  }));
});

test('shows a bounded rejection instead of publishing', async ({ page }, testInfo) => {
  await page.goto('/');

  await page.getByPlaceholder(/paste a link/i).fill(
    `https://fixture.ideamap.local/no-idea?run=${testInfo.project.name}`
  );
  await page.getByRole('button', { name: 'Discover' }).click();

  await expect(page.getByRole('status').filter({
    hasText: /no concrete app or tool idea|not enough|rejected/i
  })).toBeVisible({
    timeout: 20_000
  });
});

test('has no serious or critical automated accessibility violations', async ({
  page
}) => {
  await page.goto('/');
  await expect(page.getByText('Just discovered')).toBeVisible();

  const results = await new AxeBuilder({ page })
    .analyze();
  const material = results.violations.filter((violation) =>
    ['serious', 'critical'].includes(violation.impact ?? '')
  );

  expect(material).toEqual([]);
});

test('keeps keyboard focus inside the idea dialog and restores its trigger', async ({ page }) => {
  await page.goto('/');

  const ideaTrigger = page.getByRole('button', { name: /View AI interpretation for/ }).first();
  await ideaTrigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: /.+/ });
  await expect(dialog.getByRole('button', { name: 'Close idea interpretation' })).toBeFocused();
  for (let index = 0; index < 8; index += 1) {
    await page.keyboard.press('Tab');
    await expectFocusInside(dialog, `idea Tab ${index + 1}`);
  }
  await page.keyboard.press('Shift+Tab');
  await expectFocusInside(dialog, 'idea Shift+Tab');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(ideaTrigger).toBeFocused();
});

test('mobile layout avoids horizontal overflow', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile');
  await page.goto('/');

  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));

  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
});

test('provides real Explore and Stats views and opens interpretation before the source', async ({ page }) => {
  await page.goto('/');

  const liveUrl = page.url();
  await page.getByRole('button', { name: /View AI interpretation for/ }).first().click();
  let dialog = page.getByRole('dialog', { name: /.+/ });
  await expect(dialog).toBeVisible();
  expect(page.url()).toBe(liveUrl);
  await dialog.getByRole('button', { name: 'Close idea interpretation' }).click();

  await page.getByRole('button', { name: 'Explore' }).click();
  await expect(page.getByRole('heading', { name: 'Explore discoveries' })).toBeVisible();
  await expect(page.getByPlaceholder('Search ideas, tags, categories')).toBeVisible();

  await page.getByRole('button', { name: /View AI interpretation for/ }).first().click();
  dialog = page.getByRole('dialog', { name: /.+/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('AI interpretation')).toBeVisible();
  await expect(dialog).toHaveAttribute('data-ai-generated', 'true');
  await expect(dialog.getByText('Connection layer')).toBeVisible();
  const source = dialog.getByRole('link', { name: 'Open original source' });
  await expect(source).toHaveAttribute('target', '_blank');
  await expect(source).toHaveAttribute('href', /^https:\/\//);
  await dialog.getByRole('button', { name: 'Close idea interpretation' }).click();
  await expect(dialog).not.toBeVisible();

  await page.getByRole('button', { name: 'Stats' }).click();
  await expect(page.getByRole('heading', { name: 'Stats across the map' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Category signals' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Location signals' })).toBeVisible();
});

test('provides directly addressable legal pages and persistent legal navigation', async ({ page }) => {
  await page.goto('/impressum');
  await expect(page).toHaveTitle('Impressum · Idea Map');
  await expect(page.getByRole('heading', { name: 'Impressum', exact: true })).toBeVisible();
  await expect(page.getByText('Ulrich Diedrichsen').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'business@moinsen.dev' }).first())
    .toHaveAttribute('href', 'mailto:business@moinsen.dev');
  await expect(page.getByRole('link', { name: 'Datenschutz' })).toBeVisible();

  await page.getByRole('link', { name: 'Datenschutz' }).click();
  await expect(page).toHaveURL(/\/datenschutz$/);
  await expect(page.getByRole('heading', { name: 'Datenschutzerklärung' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '6. Cloudflare Turnstile' })).toBeVisible();

  await page.getByRole('link', { name: 'Nutzungsbedingungen' }).click();
  await expect(page).toHaveURL(/\/nutzungsbedingungen$/);
  await expect(page.getByRole('heading', { name: 'Nutzungsbedingungen', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to Idea Map' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Discover' })).toBeVisible();
});

test('lets a visitor submit a correction request from an idea', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /View AI interpretation for/ }).first().click();
  const dialog = page.getByRole('dialog', { name: /.+/ });
  await dialog.getByRole('button', { name: 'Report or correct' }).click();
  await expect(dialog.getByRole('heading', { name: 'Report, correct or remove' })).toBeVisible();
  await dialog.getByLabel('Reason').selectOption('personal_data');
  await dialog.getByLabel(/Details/).fill('Please review the source link and remove personal details.');
  await dialog.getByLabel(/Email for a reply/).fill('rights-holder@example.org');
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(dialog.getByText(/Report received\. Reference: [0-9a-f-]+\./)).toBeVisible();
});

test('collects a complete unlawful-content notice and returns a reference', async ({ page }) => {
  let submitted: Record<string, unknown> | null = null;
  await page.route('**/api/ideas/*/reports', async (route) => {
    submitted = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({
        report: {
          id: '11111111-2222-4333-8444-555555555555',
          ideaId: 'fixture-idea',
          kind: 'illegal',
          status: 'pending',
          createdAt: new Date().toISOString(),
        },
      }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /View AI interpretation for/ }).first().click();
  const dialog = page.getByRole('dialog', { name: /.+/ });
  await dialog.getByRole('button', { name: 'Report or correct' }).click();
  await dialog.getByLabel('Reason').selectOption('illegal');
  await expect(dialog.getByText(/This notice concerns idea/)).toBeVisible();
  await dialog.getByLabel('Name of person submitting notice', { exact: true }).fill('Alex Example');
  await dialog.getByLabel('Details').fill('The linked page appears to impersonate another service.');
  await dialog.getByLabel('Email for a reply').fill('alex@example.org');
  await dialog.getByLabel(/I confirm in good faith/).check();
  await dialog.getByRole('button', { name: 'Send report' }).click();

  await expect(dialog.getByText('Report received. Reference: 11111111-2222-4333-8444-555555555555. We will review the idea and its source.')).toBeVisible();
  expect(submitted).toMatchObject({
    kind: 'illegal',
    name: 'Alex Example',
    email: 'alex@example.org',
    details: 'The linked page appears to impersonate another service.',
    goodFaith: true,
    sensitiveOffence: false,
  });
});

test('pointer drag rotates the globe, pauses idle motion, and then resumes it', async ({ page }, testInfo) => {
  await page.goto('/');
  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  const canvas = globe.locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Globe canvas has no bounding box');

  await canvas.click({ position: { x: 120, y: 120 } });
  await expect(globe).toHaveAttribute('data-interacted', 'true');
  await expect(globe).toHaveAttribute('data-rotation-paused', 'true');
  const centerBefore = centerFrom(await globe.getAttribute('data-center'));
  if (testInfo.project.name === 'desktop') {
    const start = { clientX: box.x + box.width * 0.45, clientY: box.y + box.height * 0.5 };
    await globe.dispatchEvent('pointerdown', { ...start, pointerId: 77, isPrimary: true, button: 0, buttons: 1 });
    await globe.dispatchEvent('pointermove', {
      clientX: box.x + box.width * 0.62,
      clientY: box.y + box.height * 0.52,
      pointerId: 77,
      isPrimary: true,
      button: 0,
      buttons: 1,
    });
    await globe.dispatchEvent('pointerup', {
      clientX: box.x + box.width * 0.62,
      clientY: box.y + box.height * 0.52,
      pointerId: 77,
      isPrimary: true,
      button: 0,
      buttons: 0,
    });
  } else {
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.52, { steps: 8 });
    await page.mouse.up();
  }
  const centerAfterDrag = centerFrom(await globe.getAttribute('data-center'));
  expect(longitudeDistance(centerBefore[0], centerAfterDrag[0])).toBeGreaterThan(0.2);
  await expect(globe).toHaveAttribute('data-rotation-paused', 'false', { timeout: 6_000 });
  const centerBeforeResume = centerFrom(await globe.getAttribute('data-center'));
  await page.waitForTimeout(250);
  const centerAfterResume = centerFrom(await globe.getAttribute('data-center'));
  expect(longitudeDistance(centerBeforeResume[0], centerAfterResume[0])).toBeGreaterThan(0.02);
});

test('renders 1,000 local markers and remains interactive', async ({ page }) => {
  const ideas = Array.from({ length: 1_000 }, (_, index) => ({
    id: `stress-${index}`,
    title: `Stress idea ${index}`,
    summary: 'Deterministic rendering probe.',
    category: index % 2 ? 'Productivity' : 'Developer Tools',
    tags: ['stress'],
    type: 'app',
    sourceUrl: `https://example.org/${index}`,
    sourceDomain: 'example.org',
    countryCode: index % 2 ? 'DE' : 'US',
    latitude: -58 + (index % 116),
    longitude: -179 + ((index * 17) % 358),
    publishedAt: new Date(1_800_000_000_000 - index * 1_000).toISOString()
  }));

  await page.route('**/api/ideas?limit=30', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ideas })
  }));
  await page.goto('/');

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  await expect.poll(async () => Number(await globe.getAttribute('data-point-count'))).toBeGreaterThanOrEqual(1_000);
  await expect(globe.locator('canvas')).toBeVisible();

  const canvas = globe.locator('canvas');
  await canvas.click({ position: { x: 120, y: 120 } });
  await expect(globe).toHaveAttribute('data-interacted', 'true');
  await expect(globe).toHaveAttribute('data-rotation-paused', 'true');
  await expect(page.getByRole('button', { name: 'Discover' })).toBeEnabled();
});

test('honors reduced motion for automatic globe movement', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  await expect(globe).toHaveAttribute('data-reduced-motion', 'true');
  const centerBefore = centerFrom(await globe.getAttribute('data-center'));
  await page.waitForTimeout(400);
  const centerAfter = centerFrom(await globe.getAttribute('data-center'));
  expect(longitudeDistance(centerBefore[0], centerAfter[0])).toBeLessThan(0.001);
  expect(Math.abs(centerBefore[1] - centerAfter[1])).toBeLessThan(0.001);

  await page.getByPlaceholder(/paste a link/i).fill(
    `https://fixture.ideamap.local/family-recipes?run=reduced-${testInfo.project.name}`
  );
  await page.getByRole('button', { name: 'Discover' }).click();
  const pulse = globe.locator('.globe-pulse');
  await expect(pulse).toBeVisible({ timeout: 20_000 });
  const animationName = await pulse.evaluate((element) => getComputedStyle(element, '::before').animationName);
  expect(['', 'none']).toContain(animationName);
});
