import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { resolve } from 'node:path';

const ORIGIN = 'http://127.0.0.1:45173';

async function gotoApp(page: Page, path = '/') {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
}

async function setFormValue(locator: Locator, value: string) {
  await locator.evaluate((element, nextValue) => {
    const prototype = element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    if (!setter) throw new Error('Form control has no native value setter');
    setter.call(element, nextValue);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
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

test.beforeEach(async ({ page }, testInfo) => {
  const safeTitle = testInfo.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 38);
  const actor = `e2e-${testInfo.project.name}-${safeTitle}`.slice(0, 64);
  const identityHeader = { 'X-Idea-Map-Fixture-Actor': actor };
  await page.setExtraHTTPHeaders(identityHeader);
  const sessionResponse = await page.request.get('/api/account/session', { headers: identityHeader });
  expect(sessionResponse.ok()).toBe(true);
  const pending = await sessionResponse.json() as {
    session: {
      csrfToken: string;
      policyVersions: { terms: string; privacy: string; adult: string };
    };
  };
  const activation = await page.request.post('/api/account/activation', {
    headers: {
      ...identityHeader,
      Origin: ORIGIN,
      'Sec-Fetch-Site': 'same-origin',
      'X-Idea-Map-CSRF': pending.session.csrfToken,
    },
    data: {
      termsAccepted: true,
      privacyAcknowledged: true,
      adultDeclared: true,
      versions: pending.session.policyVersions,
    },
  });
  expect(activation.ok()).toBe(true);
});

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

  await gotoApp(page);

  await expect(page.getByText('The map is ready.')).toBeVisible();
  await expect(page.getByText('The first accepted idea will appear here.')).toBeVisible();
  await expect(page.getByText('Family Recipe App')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Idea Map statistics' }).getByText('0', { exact: true }))
    .toHaveCount(3);
});

test('keeps browsing public while anonymous publishing fails closed', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'X-Idea-Map-Fixture-Actor': 'anonymous' });
  await gotoApp(page);

  await expect(page.getByText('Just discovered')).toBeVisible();
  await expect(page.getByPlaceholder(/public project link/i)).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Sign in to submit' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Verified account required · Browsing stays public')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in', exact: true }).dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Continue to sign in' }))
    .toHaveAttribute('href', '/api/account/session?returnTo=%2F%3Faccount%3D1');
});

test('returns from sign in to the private account panel instead of raw JSON', async ({ page }) => {
  await gotoApp(page, '/api/account/session?returnTo=%2F%3Faccount%3D1');

  const dialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Verified email · active/)).toBeVisible();
  await expect(dialog.getByText('Publishing')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('shows a suspended member the bounded reason and private appeal action', async ({ page }, testInfo) => {
  const active = await page.request.get('/api/account/session').then((response) => response.json()) as {
    session: Record<string, unknown> & {
      actor: { id: string; email: string };
      account: Record<string, unknown>;
    };
  };
  const suspendedSession = {
    ...active.session,
    account: {
      ...active.session.account,
      status: 'suspended',
      suspensionReasonCode: 'risk_review',
    },
    canPublish: false,
  };
  let appeals: Array<Record<string, unknown>> = [];
  await page.route('**/api/account/session', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ session: suspendedSession }),
  }));
  await page.route('**/api/account/appeals', (route) => {
    if (route.request().method() === 'POST') {
      const appeal = {
        id: 'visual-account-appeal',
        targetKind: 'account',
        targetId: active.session.actor.id,
        appellantActorId: active.session.actor.id,
        reasonCode: 'decision_incorrect',
        status: 'pending',
        decisionCode: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        resolvedAt: null,
      };
      appeals = [appeal];
      return route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ appeal }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ appeals }) });
  });

  await gotoApp(page);
  await page.getByRole('button', { name: 'Paused', exact: true }).dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await expect(dialog.getByText('Reason: risk review')).toBeVisible();
  await dialog.getByRole('button', { name: 'Appeal account restriction' }).dispatchEvent('click');
  await expect(dialog.getByText('Your appeal is pending private operator review.')).toBeVisible();
  await expect(dialog.getByText('Account appeal recorded for private operator review.')).toBeVisible();
  await dialog.locator('.account-identity b').evaluate((element) => {
    element.textContent = 'Test identity hidden in visual evidence';
  });
  await page.screenshot({ path: `output/t4-account-appeal-${testInfo.project.name}.png` });
});

test('starts a private source-control claim without exposing claimant identity', async ({ page }, testInfo) => {
  const privateSession = await page.request.get('/api/account/session').then((response) => response.json()) as {
    session: { actor: { id: string; email: string } };
  };
  await gotoApp(page);
  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
    `https://fixture.ideamap.local/family-recipes?claim-flow=${testInfo.project.name}`,
  );
  await page.getByRole('button', { name: 'Discover' }).click();
  await expect(page.getByText('Leftover Recipe Planner').first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'View AI interpretation for Leftover Recipe Planner' })
    .first().dispatchEvent('click');
  const ideaDialog = page.getByRole('dialog', { name: /.+/ });
  await expect(ideaDialog.getByRole('heading', { name: 'Project control' })).toBeVisible();
  await expect(ideaDialog.getByText(/Email verification does not prove ownership/)).toBeVisible();
  await ideaDialog.getByRole('button', { name: /Start a source-control claim for/ }).dispatchEvent('click');
  await expect(ideaDialog.getByText(/Claim created.*private account panel/i)).toBeVisible();
  await ideaDialog.getByRole('button', { name: 'Open private claim controls' }).dispatchEvent('click');

  const accountDialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await expect(accountDialog.getByRole('heading', { name: 'My projects & organizations' })).toBeVisible();
  await expect(accountDialog.getByText(/pending/).first()).toBeVisible();
  await accountDialog.getByRole('button', { name: 'Create proof' }).first().dispatchEvent('click');
  await expect(accountDialog.getByText(/Shown once.*expires after 24 hours/i)).toBeVisible();
  await expect(accountDialog.getByText(/^idea-map-verification=/)).toBeVisible();
  await accountDialog.locator('.account-identity b').evaluate((element) => {
    element.textContent = 'Test identity hidden in visual evidence';
  });
  await accountDialog.locator('.proof-instructions code').evaluateAll((elements) => {
    for (const element of elements) element.textContent = 'One-time proof value hidden in visual evidence';
  });
  await page.screenshot({
    path: `output/t3-claim-controls-${testInfo.project.name}.png`,
  });

  const publicPayload = await page.request.get('/api/ideas?limit=30').then((response) => response.json());
  expect(JSON.stringify(publicPayload)).not.toContain(privateSession.session.actor.id);
  expect(JSON.stringify(publicPayload)).not.toContain(privateSession.session.actor.email);
});

test('activates a new verified account with current policies', async ({ page }, testInfo) => {
  const actor = `pending-${testInfo.project.name}`;
  await page.setExtraHTTPHeaders({ 'X-Idea-Map-Fixture-Actor': actor });
  await gotoApp(page);

  await expect(page.getByRole('button', { name: 'Complete setup' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Complete setup' }).dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await expect(dialog.getByText(`${actor}@example.test`)).toBeVisible();
  for (const checkbox of await dialog.getByRole('checkbox').all()) {
    await checkbox.dispatchEvent('click');
    await expect(checkbox).toBeChecked();
  }
  await dialog.locator('.account-identity b').evaluate((element) => {
    element.textContent = 'Test identity hidden in visual evidence';
  });
  await page.screenshot({
    path: `output/t2-account-activation-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await dialog.getByRole('button', { name: 'Activate account' }).dispatchEvent('click');
  await expect(dialog.getByText('Account activated. You can now submit public project links.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close account panel' }).dispatchEvent('click');
  await expect(page.getByRole('button', { name: 'Discover' })).toBeEnabled();
});

test('deletes private account data through a deliberate two-step action', async ({ page }) => {
  await gotoApp(page);
  await expect(page.getByRole('button', { name: 'Verified' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Verified' }).dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await dialog.getByRole('button', { name: 'Delete account data' }).dispatchEvent('click');
  await expect(dialog.getByText(/removes private identity links/i)).toBeVisible();
  await dialog.getByRole('button', { name: 'Permanently delete' }).dispatchEvent('click');
  await expect(dialog).not.toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({
    hasText: 'Account data deleted. Browsing remains public.',
  })).toBeVisible();
});

test('separates private folder names from user-approved publication proposals', async ({ page }) => {
  await gotoApp(page);
  await page.getByRole('button', { name: 'Verified' }).dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await expect(dialog.getByRole('heading', { name: 'Folder → public proposal' })).toBeVisible();

  await dialog.getByLabel('Project folder files').setInputFiles(resolve('tests/fixtures/corpus-review'));
  await expect(dialog.getByText(/2 private workspaces turned into editable proposals/i)).toBeVisible();
  await expect(dialog.getByText('Internal Documentation')).toHaveCount(0);

  const publicProposal = dialog.locator('.corpus-proposal').filter({ hasText: 'rough_internal_folder_2026' });
  await expect(publicProposal).toBeVisible();
  await expect(publicProposal.getByLabel(/Suggested public title/i)).toHaveValue('Bright Path');
  await expect(publicProposal.getByLabel(/Suggested public summary/i)).not.toHaveValue(/must-not-leak/);
  await expect(publicProposal.getByLabel('Canonical public link')).toHaveValue('https://bright-path.example/');
  await expect(publicProposal.getByText('Draft only')).toBeVisible();
  await publicProposal.getByRole('button', { name: 'Approve this proposal' }).dispatchEvent('click');
  await expect(publicProposal.getByText('Approved locally')).toBeVisible();

  const privateProposal = dialog.locator('.corpus-proposal').filter({ hasText: 'private_notes' });
  await expect(privateProposal.getByRole('button', { name: 'Approve this proposal' })).toBeDisabled();
  await expect(privateProposal.getByText(/Still needed: public link, private draft/i)).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export 1 approved proposal' }).dispatchEvent('click');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^idea-map-review-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(dialog.getByText('Exported 1 approved proposal. No publication request was sent.')).toBeVisible();
});

test('renders the living map and publishes fixture ideas', async ({ page }, testInfo) => {
  await gotoApp(page);

  await expect(page.getByText('IDEA MAP', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Discover' })).toBeVisible();
  await expect(page.getByText('Just discovered')).toBeVisible();
  if (testInfo.project.name === 'desktop') await expect(page.getByText('Legacy submission').first()).toBeVisible();

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  const initialPulseId = await globe.getAttribute('data-pulse-id');
  const initialPointCount = Number(await globe.getAttribute('data-point-count'));
  await globe.locator('canvas').click({ position: { x: 80, y: 80 } });
  await expect(globe).toHaveAttribute('data-rotation-paused', 'true');
  const centerBeforePublication = centerFrom(await globe.getAttribute('data-center'));

  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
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
  await gotoApp(page);

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  const pointCountBefore = await globe.getAttribute('data-point-count');

  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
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
  await gotoApp(page);

  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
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
  await gotoApp(page);
  await expect(page.getByText('Just discovered')).toBeVisible();

  const results = await new AxeBuilder({ page })
    .analyze();
  const material = results.violations.filter((violation) =>
    ['serious', 'critical'].includes(violation.impact ?? '')
  );

  expect(material).toEqual([]);
});

test('keeps keyboard focus inside account and idea dialogs', async ({ page }) => {
  await gotoApp(page);

  const accountTrigger = page.getByRole('button', { name: 'Verified' });
  await expect(accountTrigger).toBeVisible({ timeout: 15_000 });
  await accountTrigger.focus();
  await page.keyboard.press('Enter');
  const accountDialog = page.getByRole('dialog', { name: 'Your Idea Map account' });
  await expect(accountDialog.getByRole('button', { name: 'Close account panel' })).toBeFocused();
  for (let index = 0; index < 8; index += 1) {
    await page.keyboard.press('Tab');
    await expectFocusInside(accountDialog, `account Tab ${index + 1}`);
  }
  await page.keyboard.press('Shift+Tab');
  await expectFocusInside(accountDialog, 'account Shift+Tab');
  await page.keyboard.press('Escape');
  await expect(accountDialog).not.toBeVisible();
  await expect(accountTrigger).toBeFocused();

  const ideaTrigger = page.getByRole('button', { name: /View AI interpretation for/ }).first();
  await ideaTrigger.focus();
  await page.keyboard.press('Enter');
  const ideaDialog = page.getByRole('dialog', { name: /.+/ });
  await expect(ideaDialog.getByRole('button', { name: 'Close idea interpretation' })).toBeFocused();
  for (let index = 0; index < 8; index += 1) {
    await page.keyboard.press('Tab');
    await expectFocusInside(ideaDialog, `idea Tab ${index + 1}`);
  }
  await page.keyboard.press('Shift+Tab');
  await expectFocusInside(ideaDialog, 'idea Shift+Tab');
  await page.keyboard.press('Escape');
  await expect(ideaDialog).not.toBeVisible();
  await expect(ideaTrigger).toBeFocused();
});

test('mobile layout avoids horizontal overflow', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile');
  await gotoApp(page);

  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));

  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);
  await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
});

test('provides real Explore and Stats views and opens interpretation before the source', async ({ page }) => {
  await gotoApp(page);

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
  await expect(dialog.locator('.idea-detail-header').getByText('AI interpretation', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Public trust signals')
    .getByText(/^(Legacy submission|Verified member submission)$/)).toBeVisible();
  await expect(dialog.getByText('Project control')).toBeVisible();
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

test('provides directly addressable legal pages and persistent legal navigation', async ({ page }, testInfo) => {
  await gotoApp(page, '/impressum');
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
  const accountPrivacyHeading = page.getByRole('heading', { name: '8. Mitgliedskonto und geschützter Bereich' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  await accountPrivacyHeading.evaluate((element) => element.scrollIntoView({ block: 'start' }));
  await expect(accountPrivacyHeading).toBeInViewport();
  await page.screenshot({ path: `output/t4-privacy-${testInfo.project.name}.png` });

  await page.getByRole('link', { name: 'Nutzungsbedingungen' }).click();
  await expect(page).toHaveURL(/\/nutzungsbedingungen$/);
  await expect(page.getByRole('heading', { name: 'Nutzungsbedingungen', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to Idea Map' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Discover' })).toBeVisible();
});

test('locks the Project Signal Loop treatment for a privacy-minimal moderated session', async ({ page }, testInfo) => {
  await page.goto('/prototypes/project-signal-loop/?v=orbit&mode=session');
  await expect(page.getByRole('heading', { name: 'Welche Projekte liegen inhaltlich nah?' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Prototype variants' })).toHaveCount(0);
  await expect(page.getByLabel('Research prototype boundary')).toContainText('no responses are stored');

  await page.keyboard.press('2');
  await expect(page.getByRole('heading', { name: 'Welche Projekte liegen inhaltlich nah?' })).toBeVisible();
  await expect(page.getByText('Was wissen wir wirklich?')).toHaveCount(0);
  await page.keyboard.press('R');
  await expect(page).toHaveURL(/v=orbit&mode=session/);
  await page.screenshot({
    path: `output/project-signal-loop-session-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
});

test('lets a visitor submit a correction request from an idea', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setExtraHTTPHeaders({ 'X-Idea-Map-Fixture-Actor': 'anonymous' });
  await gotoApp(page);
  await page.getByRole('button', { name: /View AI interpretation for/ }).first().dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: /.+/ });
  await dialog.getByRole('button', { name: 'Report or correct' }).dispatchEvent('click');
  await expect(dialog.getByRole('heading', { name: 'Report, correct or remove' })).toBeVisible();
  await dialog.getByLabel('Reason').evaluate((element) => {
    const select = element as HTMLSelectElement;
    select.value = 'personal_data';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await setFormValue(
    dialog.getByLabel(/Details/),
    'Please review the source link and remove personal details.',
  );
  await setFormValue(dialog.getByLabel(/Email for a reply/), 'rights-holder@example.org');
  await dialog.getByRole('button', { name: 'Send report' }).dispatchEvent('click');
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

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setExtraHTTPHeaders({ 'X-Idea-Map-Fixture-Actor': 'anonymous' });
  await gotoApp(page);
  await page.getByRole('button', { name: /View AI interpretation for/ }).first().dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: /.+/ });
  await expect(dialog).toHaveAttribute('data-ai-generated', 'true');
  await dialog.getByRole('button', { name: 'Report or correct' }).dispatchEvent('click');
  await dialog.getByLabel('Reason').selectOption('illegal');
  await expect(dialog.getByText(/This notice concerns idea/)).toBeVisible();
  await setFormValue(dialog.getByLabel('Name of person submitting notice', { exact: true }), 'Alex Example');
  await setFormValue(dialog.getByLabel('Details'), 'The linked page appears to impersonate another service.');
  await setFormValue(dialog.getByLabel('Email for a reply'), 'alex@example.org');
  await dialog.getByLabel(/I confirm in good faith/).check();
  await dialog.getByRole('button', { name: 'Send report' }).dispatchEvent('click');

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
  await gotoApp(page);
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
  await gotoApp(page);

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
  await gotoApp(page);

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  await expect(globe).toHaveAttribute('data-reduced-motion', 'true');
  const centerBefore = centerFrom(await globe.getAttribute('data-center'));
  await page.waitForTimeout(400);
  const centerAfter = centerFrom(await globe.getAttribute('data-center'));
  expect(longitudeDistance(centerBefore[0], centerAfter[0])).toBeLessThan(0.001);
  expect(Math.abs(centerBefore[1] - centerAfter[1])).toBeLessThan(0.001);

  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
    `https://fixture.ideamap.local/family-recipes?run=reduced-${testInfo.project.name}`
  );
  await page.getByRole('button', { name: 'Discover' }).click();
  const pulse = globe.locator('.globe-pulse');
  await expect(pulse).toBeVisible({ timeout: 20_000 });
  const animationName = await pulse.evaluate((element) => getComputedStyle(element, '::before').animationName);
  expect(['', 'none']).toContain(animationName);
});
