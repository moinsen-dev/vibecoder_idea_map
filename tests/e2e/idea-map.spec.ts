import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { resolve } from 'node:path';

const ORIGIN = `http://127.0.0.1:${process.env.E2E_WEB_PORT ?? 45173}`;
const API_ORIGIN = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 43000}`;

async function gotoApp(page: Page, path = '/live') {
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
  await page.route('**/api/ideas?limit=200', (route) => route.fulfill({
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

test('lets a visitor suggest a link that the local AI reads', async ({ page }, testInfo) => {
  await page.setExtraHTTPHeaders({ 'X-Idea-Map-Fixture-Actor': 'anonymous' });
  await gotoApp(page);

  await expect(page.getByText('Just discovered')).toBeVisible();
  const field = page.getByRole('textbox', { name: 'Public idea URL' });
  await expect(page.getByRole('button', { name: 'Suggest' })).toBeVisible({ timeout: 15_000 });
  await expect(field).toBeEnabled();
  await expect(page.getByText(/No account needed · Checked by the local AI/)).toBeVisible();
  await field.fill(`https://fixture.ideamap.local/no-idea?suggested=${testInfo.project.name}`);
  await page.getByRole('button', { name: 'Suggest' }).click();
  await expect(page.getByRole('status')).toContainText('The local AI is reading it now');
  await expect(field).toHaveValue('');
  await page.getByRole('button', { name: 'Sign in to publish directly' }).click();
  const dialog = page.getByRole('dialog', { name: 'Profile' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Sign in now' }))
    .toHaveAttribute('href', '/api/account/session?returnTo=%2F%3Faccount%3D1');
});

test('treats the Cloudflare Access login redirect of the session probe as signed out', async ({ page }) => {
  // With redirect: 'manual' a browser reports Access's cross-origin login redirect as an opaque redirect
  // (status 0); Playwright cannot fulfil a 302, so the stand-in is injected at the fetch boundary.
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.includes('/api/account/session') && init?.redirect === 'manual') {
        return Promise.resolve({ type: 'opaqueredirect', ok: false, status: 0, headers: new Headers() } as Response);
      }
      return original(input, init);
    };
  });
  await gotoApp(page);

  await expect(page.getByRole('button', { name: 'Suggest' })).toBeVisible({ timeout: 15_000 });
  await page.locator('.account-button').dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Profile' });
  await expect(dialog.getByRole('link', { name: 'Sign in now' })).toBeVisible();
  await expect(dialog.getByText('temporarily unavailable')).toHaveCount(0);
});

test('returns from sign in to the private account panel instead of raw JSON', async ({ page }) => {
  await gotoApp(page, '/api/account/session?returnTo=%2F%3Faccount%3D1');

  const dialog = page.getByRole('dialog', { name: 'Profile' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.account-identity-copy small')).toHaveText(/@example\.test$/);
  await expect(dialog.getByText('Email confirmed')).toBeVisible();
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
  await page.locator('.account-button').dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Profile' });
  await expect(dialog.getByText('Reason: risk review')).toBeVisible();
  await dialog.getByRole('button', { name: 'Appeal account restriction' }).dispatchEvent('click');
  await expect(dialog.getByText('Your appeal is pending private operator review.')).toBeVisible();
  await expect(dialog.getByText('Account appeal recorded for private operator review.')).toBeVisible();
  await dialog.locator('.account-identity-copy b, .account-identity-copy small').evaluateAll((elements) => {
    for (const element of elements) element.textContent = 'Test identity hidden in visual evidence';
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
  await page.getByRole('radio', { name: 'My own project' }).check();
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

  const trustCenter = page.locator('.trust-center-page');
  await expect(trustCenter.getByRole('heading', { name: 'Projekt-Vertrauen' })).toBeVisible();
  await expect(trustCenter.getByRole('heading', { name: 'My projects & organizations' })).toBeVisible();
  await expect(trustCenter.getByText(/pending/).first()).toBeVisible();
  await trustCenter.getByRole('button', { name: 'Create proof' }).first().dispatchEvent('click');
  await expect(trustCenter.getByText(/Shown once.*expires after 24 hours/i)).toBeVisible();
  await expect(trustCenter.getByText(/^idea-map-verification=/)).toBeVisible();
  await trustCenter.locator('.proof-instructions code').evaluateAll((elements) => {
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

  await expect(page.locator('.account-button')).toContainText(new RegExp(actor.replaceAll('-', ' '), 'i'), { timeout: 15_000 });
  await page.locator('.account-button').dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Profile' });
  await expect(dialog.getByText(`${actor}@example.test`)).toBeVisible();
  for (const checkbox of await dialog.getByRole('checkbox').all()) {
    await checkbox.dispatchEvent('click');
    await expect(checkbox).toBeChecked();
  }
  await dialog.locator('.account-identity-copy b, .account-identity-copy small').evaluateAll((elements) => {
    for (const element of elements) element.textContent = 'Test identity hidden in visual evidence';
  });
  await page.screenshot({
    path: `output/t2-account-activation-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await dialog.getByRole('button', { name: 'Activate account' }).dispatchEvent('click');
  await expect(dialog.getByText('Account activated. You can now submit public project links.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close profile' }).dispatchEvent('click');
  await expect(page.getByRole('button', { name: 'Discover' })).toBeEnabled();
});

test('lets an active member confirm a changed privacy notice from the profile', async ({ page }, testInfo) => {
  const actor = `reconsent-${testInfo.project.name}`;
  await page.setExtraHTTPHeaders({ 'X-Idea-Map-Fixture-Actor': actor });
  await fixtureMember(page, actor);
  let stale = true;
  await page.route('**/api/account/session', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (stale && body.session) {
      body.session.policies.privacy = false;
      body.session.canPublish = false;
    }
    await route.fulfill({ response, json: body });
  });
  await gotoApp(page);
  const setup = page.getByRole('button', { name: 'Complete setup' });
  await expect(setup).toBeVisible({ timeout: 15_000 });
  await setup.dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Profile' });
  await expect(dialog.getByText(/terms or privacy notice changed/i)).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: /terms of use/i })).toBeChecked();
  const privacy = dialog.getByRole('checkbox', { name: /privacy notice/i });
  await expect(privacy).not.toBeChecked();
  await privacy.dispatchEvent('click');
  stale = false;
  await dialog.getByRole('button', { name: 'Confirm and continue' }).dispatchEvent('click');
  await expect(dialog.getByText('Confirmed. You can submit public project links again.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close profile' }).dispatchEvent('click');
  await expect(page.getByRole('button', { name: 'Discover' })).toBeEnabled();
});

test('deletes private account data through a deliberate two-step action', async ({ page }) => {
  await gotoApp(page);
  // "Profile" is there from the start; the panel is only ready for clicks once the session has loaded.
  await expect(page.locator('.account-button-copy em')).not.toHaveText('Loading', { timeout: 15_000 });
  await page.locator('.account-button').dispatchEvent('click');
  const dialog = page.getByRole('dialog', { name: 'Profile' });
  await dialog.getByRole('button', { name: 'Delete account data' }).dispatchEvent('click');
  await expect(dialog.getByText(/removes private identity links/i)).toBeVisible();
  await dialog.getByRole('button', { name: 'Permanently delete' }).dispatchEvent('click');
  await expect(dialog).not.toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.account-button')).toContainText('Sign in');
  await expect(page.getByRole('status').filter({
    hasText: 'Account data deleted. Browsing remains public.',
  })).toBeVisible();
});

test('keeps a click on "Delete account data" that lands the moment the session arrives', async ({ page }) => {
  await page.route('**/api/account/session', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await route.continue();
  });
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const button = [...document.querySelectorAll('button')].find((item) => item.textContent === 'Delete account data');
      if (!button) return;
      observer.disconnect();
      button.click();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await gotoApp(page);
  await page.locator('.account-button').dispatchEvent('click');
  await expect(page.getByRole('dialog', { name: 'Profile' }).getByRole('button', { name: 'Permanently delete' })).toBeVisible();
});

test('separates private folder names from user-approved publication proposals', async ({ page }, testInfo) => {
  await gotoApp(page);
  await expect(page.locator('.account-button-copy em')).not.toHaveText('Loading', { timeout: 15_000 });
  await page.locator(testInfo.project.name === 'mobile' ? '.mobile-nav' : '.desktop-nav')
    .getByRole('button', { name: 'Portfolio' }).dispatchEvent('click');
  const workspace = page.getByRole('region', { name: 'Portfolio' });
  await expect(workspace).toBeVisible();

  await workspace.getByLabel('Project folder files').setInputFiles(resolve('tests/fixtures/corpus-review'));
  await expect(workspace.getByText(/2 private projects were turned into editable proposals locally/i)).toBeVisible();
  await expect(workspace.getByText('Internal Documentation')).toHaveCount(0);

  const inspector = workspace.getByRole('complementary', { name: 'Selected project' });
  await expect(inspector.getByLabel(/Public title/i)).toHaveValue('Bright Path');
  await expect(inspector.getByLabel(/Short description/i)).not.toHaveValue(/must-not-leak/);
  await expect(inspector.getByLabel('Canonical public link')).toHaveValue('https://bright-path.example/');
  await inspector.getByRole('button', { name: 'Approve proposal' }).dispatchEvent('click');
  await expect(workspace.getByRole('button', { name: 'Approved 1' })).toBeVisible();

  await workspace.getByRole('button', { name: /Private Product Notes Early notes/i }).dispatchEvent('click');
  await expect(inspector.getByRole('button', { name: 'Approve proposal' })).toBeDisabled();
  await expect(inspector.getByText(/Missing: public link, review intent/i)).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await workspace.getByRole('button', { name: 'Export manifest 1' }).dispatchEvent('click');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^idea-map-review-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(workspace.getByText(/1 approved proposal exported locally/i)).toBeVisible();
});

test('renders the living map and publishes fixture ideas', async ({ page }, testInfo) => {
  // A missing MapLibre worker still reports the map as ready but leaves the globe without land.
  const mapErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /worker/i.test(message.text())) mapErrors.push(message.text());
  });
  // Publishing must not recenter the globe; without auto-rotation that is measurable exactly.
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  await page.getByRole('radio', { name: 'My own project' }).check();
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
  expect(mapErrors).toEqual([]);
});

test('publishes an unlocated idea to the feed without creating a map point', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await gotoApp(page);

  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  // The event stream may put a few ideas on the globe before the first list arrives, so count only once all are there.
  // An idea that only knows its country sits in the middle of it.
  const listed = await (await page.request.get('/api/ideas?limit=200')).json() as { ideas: Array<{ latitude: number | null; country: string | null }> };
  const pointCountBefore = String(listed.ideas.filter((idea) => typeof idea.latitude === 'number' || idea.country).length);
  await expect(globe).toHaveAttribute('data-point-count', pointCountBefore);

  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
    `https://fixture.ideamap.local/no-location?run=${testInfo.project.name}`
  );
  await page.getByRole('radio', { name: 'My own project' }).check();
  await page.getByRole('button', { name: 'Discover' }).click();

  const row = page.getByRole('listitem').filter({ hasText: 'Device-only focus timer' });
  await expect(row).toBeVisible({ timeout: 20_000 });
  await expect(row.getByText('Worldwide')).toHaveText('Worldwide');
  await expect(globe).toHaveAttribute('data-point-count', pointCountBefore);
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
  await page.getByRole('radio', { name: 'Something I found' }).check();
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

  const accountTrigger = page.locator('.account-button');
  await expect(accountTrigger).toBeVisible({ timeout: 15_000 });
  await accountTrigger.focus();
  await page.keyboard.press('Enter');
  const accountDialog = page.getByRole('dialog', { name: 'Profile' });
  await expect(accountDialog.getByRole('button', { name: 'Close profile' })).toBeFocused();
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

  await page.getByRole('button', { name: /View AI interpretation for/ }).first().click();
  let dialog = page.getByRole('dialog', { name: /.+/ });
  await expect(dialog).toBeVisible();
  // Every opened idea has its own shareable address, and closing returns to the view it came from.
  await expect(page).toHaveURL(/\/i\/[^/]+$/);
  const ideaUrl = page.url();
  await dialog.getByRole('button', { name: 'Close idea interpretation' }).click();
  await expect(page).toHaveURL(/\/live$/);

  await gotoApp(page, new URL(ideaUrl).pathname);
  dialog = page.getByRole('dialog', { name: /.+/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close idea interpretation' }).click();

  await page.getByRole('button', { name: 'Explore', exact: true }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await expect(page.getByRole('heading', { name: 'Explore discoveries' })).toBeVisible();
  await expect(page.getByPlaceholder('Search ideas, tags, places')).toBeVisible();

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
  await expect(page).toHaveURL(/\/explore$/);

  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Stats across the map' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'New ideas per week' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What people build' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Countries' })).toBeVisible();

  // A stats row is a filter: it opens Explore narrowed to the ideas behind the number.
  await page.getByRole('heading', { name: 'Categories' }).locator('xpath=ancestor::section[1]')
    .getByRole('button').first().click();
  await expect(page).toHaveURL(/\/explore\?category=/);
  await expect(page.getByRole('button', { name: /^Remove filter / })).toBeVisible();
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page).toHaveURL(/\/explore$/);
});

test('filters the globe by idea type through the legend', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoApp(page);
  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  const legend = page.getByRole('region', { name: 'Map legend' });
  if (testInfo.project.name === 'desktop') await expect(legend.getByText(/\d+ ideas · \d+ countr/)).toBeVisible();
  await expect(globe).not.toHaveAttribute('data-point-count', '0');
  const before = Number(await globe.getAttribute('data-point-count'));
  const apps = legend.getByRole('button', { name: /^Apps \d+$/ });
  await expect(apps).toHaveAttribute('aria-pressed', 'true');
  await apps.click();
  await expect(apps).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => Number(await globe.getAttribute('data-point-count'))).toBeLessThan(before);
  await apps.click();
  await expect.poll(async () => Number(await globe.getAttribute('data-point-count'))).toBe(before);
});

test('lets a member edit, re-read, withdraw and restore their own idea', async ({ page }, testInfo) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await gotoApp(page);
  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
    `https://fixture.ideamap.local/family-recipes?mine=${testInfo.project.name}`
  );
  await page.getByRole('radio', { name: 'My own project' }).check();
  await page.getByRole('button', { name: 'Discover' }).click();
  await expect(page.getByText('Leftover Recipe Planner').first()).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'My ideas', exact: true }).click();
  await expect(page).toHaveURL(/\/mine$/);
  await expect(page.getByRole('heading', { name: 'My ideas' })).toBeVisible();
  const submission = page.locator('.my-submission').first();
  await expect(submission.getByText('Published', { exact: true })).toBeVisible();
  const idea = submission.locator('.my-idea').filter({ hasText: 'Leftover Recipe Planner' });
  await expect(idea).toBeVisible();

  await idea.getByRole('button', { name: 'Edit' }).click();
  await idea.getByLabel('Title').fill('Leftover Recipe Planner for families');
  await idea.getByLabel('City').fill('Hamburg');
  await idea.getByRole('button', { name: 'Save' }).click();
  const edited = submission.locator('.my-idea').filter({ hasText: 'Leftover Recipe Planner for families' });
  await expect(edited.getByText('Saved as a new revision.')).toBeVisible();
  await expect(edited.getByText(/Hamburg, DE .* revision 2 .* edited by you/)).toBeVisible();

  await edited.getByRole('button', { name: 'Read source again' }).click();
  await expect(submission.getByText('Updated from a new reading of the source.')).toBeVisible({ timeout: 20_000 });

  const reread = submission.locator('.my-idea').filter({ hasText: 'Leftover Recipe Planner' }).first();
  await reread.getByRole('button', { name: 'Withdraw' }).click();
  await expect(reread.getByText(/withdrawn by you/)).toBeVisible();
  await reread.getByRole('button', { name: 'Restore' }).click();
  await expect(reread.getByText('Back on the map.')).toBeVisible();
  if (testInfo.project.name === 'desktop') {
    await page.screenshot({ path: resolve('output', 'my-ideas-desktop.png'), fullPage: true });
  } else {
    await page.screenshot({ path: resolve('output', 'my-ideas-mobile.png'), fullPage: true });
  }
});

async function fixtureMember(page: Page, actor: string) {
  const headers = { 'X-Idea-Map-Fixture-Actor': actor };
  const session = (await (await page.request.get('/api/account/session', { headers })).json()).session as {
    csrfToken: string; policyVersions: Record<string, string>;
  };
  const write = (csrf: string) => ({ ...headers, Origin: ORIGIN, 'Sec-Fetch-Site': 'same-origin', 'X-Idea-Map-CSRF': csrf });
  const activated = (await (await page.request.post('/api/account/activation', {
    headers: write(session.csrfToken),
    data: { termsAccepted: true, privacyAcknowledged: true, adultDeclared: true, versions: session.policyVersions },
  })).json()).session as { csrfToken: string };
  return { headers, write: write(activated.csrfToken) };
}

test('matches complementary needs, connects by double opt-in and lets a program sign in', async ({ page }, testInfo) => {
  page.on('dialog', (dialog) => void dialog.accept());
  const run = testInfo.project.name;
  await gotoApp(page);
  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(`https://fixture.ideamap.local/no-location?connect=${run}`);
  await page.getByRole('radio', { name: 'My own project' }).check();
  await page.getByRole('button', { name: 'Discover' }).click();
  await expect(page.getByText('Device-only focus timer').first()).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'My ideas', exact: true }).click();
  const mine = page.locator('.my-idea').filter({ hasText: 'Device-only focus timer' }).first();
  await mine.getByRole('button', { name: 'Looking for / offering' }).click();
  await mine.getByRole('checkbox', { name: 'Testers' }).check();
  await mine.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(mine.getByText('Looking for: Testers')).toBeVisible();
  const ownIdeaId = await page.evaluate(async () => {
    const body = await (await fetch('/api/account/matching')).json() as { ideas: Array<{ id: string }> };
    return body.ideas[0].id;
  });

  const other = await fixtureMember(page, `e2e-maker-${run}`);
  const submitted = await page.request.post('/api/account/submissions', {
    headers: other.write, data: { url: `https://fixture.ideamap.local/family-recipes?connect=${run}`, relation: 'own' },
  });
  expect(submitted.ok()).toBe(true);
  let pantryId = '';
  await expect.poll(async () => {
    const body = await (await page.request.get('/api/account/submissions', { headers: other.headers })).json() as {
      submissions: Array<{ ideas: Array<{ id: string; title: string }> }>;
    };
    pantryId = body.submissions.flatMap((entry) => entry.ideas).find((idea) => idea.title === 'Family Pantry List')?.id ?? '';
    return pantryId;
  }, { timeout: 20_000 }).not.toBe('');
  expect((await page.request.put(`/api/account/ideas/${pantryId}/needs`, {
    headers: other.write, data: { needs: ['offering_testing'] },
  })).ok()).toBe(true);

  await page.reload();
  const suggestions = page.locator('.my-matches');
  // The other project's run may have left its own pantry suggestion on the shared server.
  await expect(suggestions.getByText('Family Pantry List').first()).toBeVisible();
  await expect(suggestions.getByText(/offers testing, which you are looking for/).first()).toBeVisible();

  expect((await page.request.post('/api/account/connections', {
    headers: other.write,
    data: { recipientIdeaId: ownIdeaId, requesterIdeaId: pantryId, intent: 'testing', message: 'We would test your timer.' },
  })).ok()).toBe(true);
  await page.reload();
  const request = page.locator('.connection').filter({ hasText: 'We would test your timer.' });
  await expect(request.getByText(`e2e-maker-${run}@example.test`)).toHaveCount(0);
  await request.getByRole('button', { name: 'Accept and share emails' }).click();
  await expect(request.getByText(`e2e-maker-${run}@example.test`)).toBeVisible();

  const started = await (await page.request.post('/api/device/start', { data: { clientLabel: `E2E agent ${run}` } })).json() as {
    deviceCode: string; userCode: string;
  };
  await gotoApp(page, `/connect?code=${started.userCode}`);
  await expect(page.getByText(`E2E agent ${run}`)).toBeVisible();
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect(page.getByText(/is connected/)).toBeVisible();
  const token = await (await page.request.post('/api/device/token', { data: { deviceCode: started.deviceCode } })).json() as {
    status: string; accessToken?: string;
  };
  expect(token.status).toBe('approved');
  const me = await page.request.get('/api/agent/me', {
    headers: { Authorization: `Bearer ${token.accessToken}`, 'X-Idea-Map-Fixture-Actor': 'anonymous' },
  });
  expect(me.ok()).toBe(true);
  await page.screenshot({ path: resolve('output', `connect-${run}.png`), fullPage: true });
});

test('asks whose project it is, points found links to their source and announces contact requests', async ({ page }, testInfo) => {
  page.on('dialog', (dialog) => void dialog.accept());
  const run = testInfo.project.name;
  await gotoApp(page);
  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(`https://fixture.ideamap.local/no-location?found=${run}`);
  await page.getByRole('button', { name: 'Discover' }).click();
  // Without an answer the browser keeps the form, so nothing is submitted.
  await expect(page.getByRole('button', { name: 'Discover' })).toBeEnabled();
  expect(await page.getByRole('radio', { name: 'My own project' }).evaluate((element) => (element as HTMLInputElement).validity.valueMissing)).toBe(true);
  await page.screenshot({ path: resolve('output', `contact-submit-${run}.png`) });
  await page.getByRole('radio', { name: 'Something I found' }).check();
  await page.getByRole('button', { name: 'Discover' }).click();
  await expect(page.getByRole('radio', { name: 'Something I found' })).not.toBeChecked({ timeout: 20_000 });

  await page.getByRole('button', { name: 'My ideas', exact: true }).click();
  const submission = page.locator('.my-submission').first();
  await expect(submission.getByText('Published', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(submission.getByText(/Something you found/)).toBeVisible();
  await expect(submission.getByRole('button', { name: 'Looking for / offering' })).toHaveCount(0);

  await submission.getByRole('button', { name: 'View', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Device-only focus timer' });
  await expect(dialog.getByRole('heading', { name: 'Who made this?' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Go to fixture.ideamap.local' })).toHaveAttribute('href', /no-location\?found=/);
  await expect(dialog.getByRole('button', { name: /Ask to connect/ })).toHaveCount(0);
  await dialog.getByRole('heading', { name: 'Who made this?' }).evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: resolve('output', `contact-found-${run}.png`) });
  await dialog.getByRole('button', { name: 'I made this' }).click();
  await expect(dialog.getByRole('button', { name: /Start a source-control claim for/ })).toBeFocused();
  await dialog.getByRole('button', { name: 'Close idea interpretation' }).click();

  await submission.getByRole('button', { name: 'It is my own project' }).click();
  await expect(submission.getByText('Your own project. People can ask to connect.')).toBeVisible();
  await expect(submission.getByRole('button', { name: 'Looking for / offering' })).toBeVisible();

  const ideaId = await page.evaluate(async () => {
    const body = await (await fetch('/api/account/submissions')).json() as { submissions: Array<{ ideas: Array<{ id: string }> }> };
    return body.submissions[0].ideas[0].id;
  });
  const other = await fixtureMember(page, `e2e-asker-${run}`);
  expect((await page.request.post('/api/account/connections', {
    headers: other.write, data: { recipientIdeaId: ideaId, requesterIdeaId: null, intent: 'general', message: 'I would like to help.' },
  })).status()).toBe(201);

  await page.reload();
  await expect(page.getByRole('button', { name: 'My ideas, 1 open contact request' })).toBeVisible();
  await page.screenshot({ path: resolve('output', `contact-mine-${run}.png`) });
  const accessibility = await new AxeBuilder({ page }).include('.my-ideas').analyze();
  expect(accessibility.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact ?? ''))).toEqual([]);
  await page.getByRole('button', { name: /One person wants to connect with you/ }).click();
  await expect(page.locator('#connections-title')).toBeFocused();
  // The answer buttons must be on screen, even where the page is too short to put the heading on top.
  await expect(page.getByRole('button', { name: 'Accept and share emails' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('From a member who named no idea')).toBeVisible();
  const email = page.getByRole('checkbox', { name: 'Email me when someone asks to connect' });
  await expect(email).toBeChecked();
  await page.screenshot({ path: resolve('output', `contact-request-${run}.png`) });
  await email.click();
  await expect(page.getByText('No more emails about requests.')).toBeVisible();
  await expect(email).not.toBeChecked();

  await page.locator('.connection').filter({ hasText: 'I would like to help.' }).getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByRole('button', { name: 'My ideas', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /wants to connect with you/ })).toHaveCount(0);
});

test('serves public machine-readable views without a browser', async ({ request }) => {
  const llms = await request.get('/llms.txt');
  expect(llms.ok()).toBe(true);
  expect(llms.headers()['content-type']).toContain('text/plain');
  expect(await llms.text()).toContain('/api/ideas');
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap:');
  const ideas = await request.get('/api/ideas?limit=5');
  const body = await ideas.json() as { ideas: { id: string; title: string }[] };
  expect(body.ideas.length).toBeGreaterThan(0);
  // The dev proxy hands browsers the SPA; the API origin is what serves the prerendered page in production.
  const page = await request.get(`${API_ORIGIN}/i/${encodeURIComponent(body.ideas[0].id)}`, { headers: { Accept: 'text/html' } });
  expect(page.ok()).toBe(true);
  const html = await page.text();
  expect(html).toContain('<article');
  expect(html).toContain('application/ld+json');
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
  await expect(page.getByRole('heading', { name: '6. Missbrauchsschutz, eigene Ideen und maschinelles Lesen' })).toBeVisible();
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
  await expect(page.getByRole('button', { name: 'Look it up' })).toBeVisible();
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

test('pointer flick gives the globe damped momentum before idle motion resumes', async ({ page }) => {
  await gotoApp(page);
  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  await expect(globe).toHaveAttribute('data-physics', 'inertia-v1');
  const canvas = globe.locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Globe canvas has no bounding box');

  const centerBefore = centerFrom(await globe.getAttribute('data-center'));
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('Globe viewport size is unavailable');
  const visibleCanvasBottom = Math.min(box.y + box.height, viewport.height);
  const visibleCanvasHeight = visibleCanvasBottom - Math.max(0, box.y);
  if (visibleCanvasHeight < 120) throw new Error('Globe canvas has no usable visible area');
  const startX = box.x + box.width * 0.45;
  const startY = Math.max(0, box.y) + visibleCanvasHeight * 0.5;
  const endX = box.x + box.width * 0.62;
  const endY = startY + Math.min(24, visibleCanvasHeight * 0.04);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await expect(globe).toHaveAttribute('data-interacted', 'true');
  await expect(globe).toHaveAttribute('data-rotation-paused', 'true');
  for (let step = 1; step <= 8; step += 1) {
    const progress = step / 8;
    await page.mouse.move(
      startX + (endX - startX) * progress,
      startY + (endY - startY) * progress,
    );
    await page.waitForTimeout(12);
  }
  await page.mouse.up();
  await expect.poll(async () => {
    const center = centerFrom(await globe.getAttribute('data-center'));
    return longitudeDistance(centerBefore[0], center[0]);
  }).toBeGreaterThan(0.2);
  const centerAfterDrag = centerFrom(await globe.getAttribute('data-center'));
  await expect(globe).toHaveAttribute('data-motion', 'coasting');
  const releaseSpeed = Number(await globe.getAttribute('data-angular-speed'));
  expect(releaseSpeed).toBeGreaterThan(0.12);
  await page.waitForTimeout(220);
  const centerAfterCoast = centerFrom(await globe.getAttribute('data-center'));
  const dampedSpeed = Number(await globe.getAttribute('data-angular-speed'));
  expect(longitudeDistance(centerAfterDrag[0], centerAfterCoast[0])).toBeGreaterThan(0.05);
  expect(dampedSpeed).toBeLessThan(releaseSpeed);
  await expect(globe).toHaveAttribute('data-rotation-paused', 'true');
  await expect(globe).toHaveAttribute('data-rotation-paused', 'false', { timeout: 6_000 });
  // The idle spin eases in over a couple of seconds (slower still on a software-rendered CI browser), so poll for it.
  await expect.poll(async () => {
    const before = centerFrom(await globe.getAttribute('data-center'));
    await page.waitForTimeout(500);
    const after = centerFrom(await globe.getAttribute('data-center'));
    return longitudeDistance(before[0], after[0]);
  }, { timeout: 25_000 }).toBeGreaterThan(0.3);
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

  await page.route('**/api/ideas?limit=200', (route) => route.fulfill({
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

  const box = await globe.locator('canvas').boundingBox();
  if (!box) throw new Error('Globe canvas has no bounding box');
  const start = { clientX: box.x + box.width * 0.45, clientY: box.y + box.height * 0.5 };
  await globe.dispatchEvent('pointerdown', { ...start, pointerId: 91, isPrimary: true, button: 0, buttons: 1 });
  await globe.dispatchEvent('pointermove', {
    clientX: box.x + box.width * 0.58,
    clientY: box.y + box.height * 0.52,
    pointerId: 91,
    isPrimary: true,
    button: 0,
    buttons: 1,
  });
  await globe.dispatchEvent('pointerup', {
    clientX: box.x + box.width * 0.58,
    clientY: box.y + box.height * 0.52,
    pointerId: 91,
    isPrimary: true,
    button: 0,
    buttons: 0,
  });
  await expect(globe).toHaveAttribute('data-motion', 'reduced');
  await expect(globe).toHaveAttribute('data-angular-speed', '0.000');
  const reducedCenter = centerFrom(await globe.getAttribute('data-center'));
  await page.waitForTimeout(220);
  const reducedCenterAfterWait = centerFrom(await globe.getAttribute('data-center'));
  expect(longitudeDistance(reducedCenter[0], reducedCenterAfterWait[0])).toBeLessThan(0.001);
  expect(Math.abs(reducedCenter[1] - reducedCenterAfterWait[1])).toBeLessThan(0.001);

  await page.getByRole('textbox', { name: 'Public idea URL' }).fill(
    `https://fixture.ideamap.local/family-recipes?run=reduced-${testInfo.project.name}`
  );
  await page.getByRole('radio', { name: 'My own project' }).check();
  await page.getByRole('button', { name: 'Discover' }).click();
  const pulse = globe.locator('.globe-pulse');
  await expect(pulse).toBeVisible({ timeout: 20_000 });
  const animationName = await pulse.evaluate((element) => getComputedStyle(element, '::before').animationName);
  expect(['', 'none']).toContain(animationName);
  // Reduced motion: new ideas simply appear, no shooting star.
  await expect(page.locator('.shooting-star')).toHaveCount(0);
  await expect(globe).not.toHaveAttribute('data-stars-in-flight', /[1-9]/);
});

test('drops a newly published idea onto the globe as a shooting star', async ({ page }) => {
  // Drive the live path other visitors see: the event stream. It is held until the page has loaded, then replays
  // one already known idea (backlog, must not fall) and announces two new located ones. The first list and the
  // stream are served here, so the test spends none of the shared read limit and leaves no ideas behind.
  const idea = (id: string, title: string, city: string, countryCode: string, latitude: number, longitude: number, publishedAt: string) => ({
    id, title, summary: `${title} summary.`, category: 'Lifestyle', type: 'app', tags: ['fixture'],
    sourceUrl: 'https://fixture.ideamap.local/star', countryCode, city, latitude, longitude,
    locationConfidence: 0.9, confidence: 0.9, publishedAt,
    trust: { submission: 'verified_member_submitter', interpretation: 'ai_generated', claim: 'unclaimed' }, needs: [],
  });
  const earlier = new Date(Date.now() - 86_400_000).toISOString();
  const known = [
    idea('00000000-0000-4000-8000-0000000000a1', 'Known in Lisbon', 'Lisbon', 'PT', 38.72, -9.14, earlier),
    idea('00000000-0000-4000-8000-0000000000a2', 'Known in Warsaw', 'Warsaw', 'PL', 52.23, 21.01, earlier),
  ];
  await page.route('**/api/ideas?limit=200', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ ideas: known }),
  }));
  let releaseStream: () => void = () => undefined;
  const streamReleased = new Promise<void>((resolve) => { releaseStream = resolve; });
  let served = 0;
  await page.route('**/api/events', async (route) => {
    served += 1;
    if (served > 1) {
      await route.fulfill({ status: 204 });
      return;
    }
    await streamReleased;
    const now = new Date().toISOString();
    const arrivals = [
      idea('00000000-0000-4000-8000-000000000001', 'Falling star 1', 'Hamburg', 'DE', 53.55, 9.99, now),
      idea('00000000-0000-4000-8000-000000000002', 'Falling star 2', 'Lyon', 'FR', 45.76, 4.84, now),
    ];
    const event = (id: number, ideas: unknown[]) => `id: ${id}\nevent: ideas.published\ndata: ${JSON.stringify({ ideas })}\n\n`;
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
      body: event(1, [known[0]]) + event(2, arrivals),
    });
  });

  await gotoApp(page);
  const globe = page.getByTestId('globe');
  await expect(globe).toHaveAttribute('data-ready', 'true');
  await expect(globe).toHaveAttribute('data-reduced-motion', 'false');
  await expect.poll(async () => Number(await globe.getAttribute('data-point-count'))).toBeGreaterThan(0);
  await expect(page.locator('.shooting-star')).toHaveCount(0);
  const initialPointCount = Number(await globe.getAttribute('data-point-count'));
  // Record, inside the page, every point-count change together with whether a star had landed yet: the new
  // points must appear only on touchdown, never before or during the fall (timing-independent under load).
  await globe.evaluate((element) => {
    const log: Array<{ count: number; landed: boolean; starsShown: boolean }> = [];
    (window as unknown as { __pointLog: typeof log; __maxStars: number }).__pointLog = log;
    (window as unknown as { __maxStars: number }).__maxStars = 0;
    let seenStar = false;
    new MutationObserver(() => {
      const stars = document.querySelectorAll('.shooting-star').length;
      seenStar ||= stars > 0;
      const holder = window as unknown as { __maxStars: number };
      holder.__maxStars = Math.max(holder.__maxStars, stars);
    }).observe(document.querySelector('.shooting-star-layer')!, { childList: true });
    new MutationObserver(() => {
      log.push({
        count: Number(element.getAttribute('data-point-count')),
        landed: element.hasAttribute('data-last-landing'),
        starsShown: seenStar || document.querySelector('.shooting-star') !== null,
      });
    }).observe(element, { attributes: true, attributeFilter: ['data-point-count'] });
  });

  releaseStream();
  await expect(page.locator('.shooting-star').first()).toBeAttached({ timeout: 20_000 });
  await expect(page.locator('.shooting-star-layer')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByText('Falling star 1').first()).toBeVisible();

  await expect(globe).toHaveAttribute('data-stars-in-flight', '0', { timeout: 10_000 });
  await expect(globe).toHaveAttribute('data-last-landing', /^00000000-0000-4000-8000-00000000000[12]$/);
  await expect.poll(async () => Number(await globe.getAttribute('data-point-count'))).toBe(initialPointCount + 2);
  await expect(globe.locator('.globe-pulse')).toBeVisible();
  await expect(page.locator('.shooting-star')).toHaveCount(0, { timeout: 3_000 });
  const { pointLog, maxStars } = await page.evaluate(() => {
    const holder = window as unknown as {
      __pointLog: Array<{ count: number; landed: boolean; starsShown: boolean }>;
      __maxStars: number;
    };
    return { pointLog: holder.__pointLog, maxStars: holder.__maxStars };
  });
  const firstGrowth = pointLog.find((entry) => entry.count > initialPointCount);
  expect(firstGrowth, JSON.stringify(pointLog)).toMatchObject({ landed: true, starsShown: true });
  // Exactly the two new ideas fall; the replayed backlog idea does not.
  expect(maxStars).toBeLessThanOrEqual(2);
  // The star never takes focus.
  expect(await page.evaluate(() => document.activeElement?.closest('.shooting-star-layer') ?? null)).toBeNull();
});

test('visitor asks whether an idea exists, sees the nearest project and the way to TinIdeas for a gap', async ({ page }, testInfo) => {
  await gotoApp(page, '/');
  await expect(page.getByRole('heading', { name: 'Does it already exist?' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Topic map with \d+ projects/ })).toBeVisible();
  const field = page.getByLabel('Your idea or a project link');

  await field.fill('short');
  await field.press('Enter');
  await expect(page.getByRole('status').first()).toContainText('Describe it in a few words');

  const known = (await (await page.request.get('/api/ideas?limit=1')).json() as { ideas: Array<{ title: string; summary: string }> }).ideas[0];
  await field.fill(known.summary.slice(0, 380));
  await field.press('Enter');
  await expect(page.getByRole('heading', { name: /^Yes\. / })).toBeFocused();
  const answer = page.locator('.find-answer');
  await expect(answer.getByRole('button', { name: new RegExp(known.title.slice(0, 20)) }).first()).toContainText('Same job');
  const accessibility = await new AxeBuilder({ page }).include('.find-view').analyze();
  expect(accessibility.violations).toEqual([]);
  await page.screenshot({ path: resolve(`test-results/find-match-${testInfo.project.name}.png`), fullPage: true });

  await field.fill('qqqq wwww zzzz');
  await field.press('Enter');
  await expect(page.getByRole('heading', { name: 'Nothing like it on this map yet.' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Start the idea on TinIdeas/ })).toHaveAttribute('href', 'https://tinideas.app/');
  expect(page.url()).not.toContain('qqqq');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('a project link on the find page opens the neighbours of that project', async ({ page }) => {
  await gotoApp(page, '/');
  const known = (await (await page.request.get('/api/ideas?limit=1')).json() as { ideas: Array<{ title: string; sourceUrl: string }> }).ideas[0];
  await page.getByLabel('Your idea or a project link').fill(known.sourceUrl);
  await page.getByRole('button', { name: 'Look it up' }).click();
  await expect(page.getByText(`Your project: ${known.title}`)).toBeVisible();
  await expect(page.getByRole('link', { name: /Find collaborators on TinIdeas/ })).toBeVisible();
});

test('a project link the map does not know yet is read first and then gets its neighbours', async ({ page }, testInfo) => {
  // One network may suggest three links a day, so one screen size is enough here.
  test.skip(testInfo.project.name !== 'desktop');
  await gotoApp(page, '/');
  const field = page.getByLabel('Your idea or a project link');
  await expect(page.getByText('published here, without your name')).toHaveCount(0);
  // The unreadable page is answered here: a real suggestion would use up the daily limit the other tests share.
  await page.route('**/api/suggestions**', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ suggestion: { id: 'unreadable', status: 'approved', processing: 'unreadable', ideas: [] } }),
  }));
  await field.fill('https://fixture.ideamap.local/does-not-exist');
  await expect(page.getByText('published here, without your name')).toBeVisible();
  await field.press('Enter');
  await expect(page.getByText('This page could not be read.')).toBeVisible({ timeout: 25_000 });
  await page.unroute('**/api/suggestions**');
  await field.fill('https://fixture.ideamap.local/no-location?find=new');
  await field.press('Enter');
  await expect(page.getByText('The local AI is reading your page.')).toBeVisible();
  await expect(page.getByText(/^Your project: /)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('link', { name: /Find collaborators on TinIdeas/ })).toBeVisible();
});
