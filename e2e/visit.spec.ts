import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const title = (page: Page, name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
const signal = (page: Page) => page.getByRole('switch', { name: 'Signal' });
const menu = (page: Page, name: RegExp) => page.getByRole('navigation').filter({ visible: true }).getByRole('link', { name });
const sheetLink = (page: Page) => page.getByRole('link', { name: /Thursday, December 17/ });
const everythingOut = (page: Page) => title(page, 'Everything has gone out');

async function enter(page: Page, name: 'Marco' | 'Elena' = 'Marco') {
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await title(page, name === 'Marco' ? 'Your sheets' : '1 sheet to approve');
}
/** Gives someone their whole day in one activity, from the open sheet. */
async function fill(page: Page, person: string, label: string) {
  await page.getByRole('button', { name: new RegExp(person) }).click();
  await page.getByRole('dialog', { name: person }).getByRole('button', { name: label }).click();
  await expect(page.getByRole('dialog').getByText('Adds up')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
}
const rosa = (page: Page) => fill(page, 'Rosa Medina', 'Add 8 h to Concrete');
const luis = (page: Page) => fill(page, 'Luis Ferrer', 'Add 8.5 h to Rebar');

/** Without a signal: Rosa's day, the office changing it, and the signal back. */
async function conflict(page: Page) {
  await signal(page).click();
  await sheetLink(page).click();
  await luis(page);
  await rosa(page);
  await page.getByRole('button', { name: 'Correct those hours as the office' }).click();
  await expect(page.getByText('The office changed Rosa Medina’s hours. Turn the signal back on.')).toBeVisible();
  await signal(page).click();
  await page.getByRole('link', { name: '1 to settle' }).click();
  await expect(page.getByRole('heading', { name: 'Whose hours are right for Rosa Medina?' })).toBeVisible();
}

test('a day without a signal reaches the office, and the office approves it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await enter(page);
  await signal(page).click();
  await expect(page.getByRole('link', { name: 'No signal' })).toBeVisible();
  await sheetLink(page).click();
  await rosa(page);
  await luis(page);
  await page.getByRole('button', { name: 'Send the sheet' }).click();
  await expect(page.getByText('It goes out as soon as there’s a signal.')).toBeVisible();

  // It's all on the device, so closing the page loses nothing.
  await page.reload();
  await expect(signal(page)).not.toBeChecked();
  await expect(page.getByRole('link', { name: 'No signal · 3 changes here' })).toBeVisible();
  await page.getByRole('button', { name: 'Correct those hours as the office' }).click();
  await signal(page).click();
  await page.getByRole('link', { name: 'Settle', exact: true }).click();
  await expect(page.getByText('On hold')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Yours' }).getByText('0 h', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Keep yours' }).click();
  await everythingOut(page);

  await menu(page, /Sheets/).click();
  await sheetLink(page).click();
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByText('Chosen after seeing both versions')).toHaveCount(2);
  await expect(page.getByText('sent the sheet')).toHaveCount(1);
  await page.getByRole('link', { name: 'Hours', exact: true }).click();
  await page.getByRole('button', { name: 'Continue as Elena, the coordinator' }).click();

  await expect(page.getByText('Marco Silva, Riverside Clinic')).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.locator('.stamped')).toContainText('Approved');
  expect(problems).toEqual([]);
});

test('choosing the office’s hours leaves a day that adds up', async ({ page }) => {
  await enter(page);
  await conflict(page);
  await page.getByRole('button', { name: 'Use the office’s' }).click();
  await everythingOut(page);
  await menu(page, /Sheets/).click();
  await expect(page.getByText('6 of 6 people add up')).toHaveCount(2);
});

test('with the network really cut, the app opens and keeps what was typed', async ({ page, context }) => {
  await enter(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await context.setOffline(true);
  await page.goto('/');
  await title(page, 'Your sheets');
  await expect(page.getByRole('link', { name: 'No signal' })).toBeVisible();
  await sheetLink(page).click();
  await rosa(page);
  await page.reload();
  await expect(page.getByRole('link', { name: 'No signal · 1 change here' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('link', { name: 'All saved' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Rosa Medina.*8 h$/ })).toBeVisible();
});

test.describe('with a lost answer', () => {
  test.use({ serviceWorkers: 'block' });
  test('a change that arrived isn’t counted twice', async ({ page }) => {
    await enter(page);
    await expect(page.getByRole('link', { name: 'All saved' })).toBeVisible();
    let lose = true;
    await page.route('**/api/sync', async (route) => {
      const response = await route.fetch();
      const carried = (route.request().postDataJSON() as { changes: unknown[] }).changes.length > 0;
      if (lose && carried) return route.abort('connectionreset');
      return route.fulfill({ response });
    });
    await sheetLink(page).click();
    await rosa(page);
    await menu(page, /Outbox/).click();
    await expect(page.getByText('Not confirmed')).toBeVisible();
    lose = false;
    await signal(page).click();
    await signal(page).click();
    await everythingOut(page);
    await expect(page.getByText(/^Already there/)).toBeVisible();
    await menu(page, /Sheets/).click();
    await sheetLink(page).click();
    await page.getByRole('link', { name: 'History' }).click();
    await expect(page.getByText('changed Rosa Medina’s concrete')).toHaveCount(1);
  });
});

test('when the session ends without a signal, nothing typed is lost', async ({ page, context }) => {
  await enter(page);
  await signal(page).click();
  await sheetLink(page).click();
  await rosa(page);
  await context.clearCookies({ name: 'session' });
  await signal(page).click();
  await expect(page.getByText('Your session ended. You can keep working')).toBeVisible();
  await luis(page);
  await page.reload();
  await expect(page.getByText('2 changes are safe on this device')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('marco@northvale.example');
  await page.getByLabel('Password').fill('demo-2026');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('link', { name: 'All saved' })).toBeVisible();
});

test('a returned sheet goes back with its note', async ({ page }) => {
  await enter(page, 'Elena');
  await page.getByRole('radio', { name: /All/ }).or(page.getByRole('button', { name: /^All/ })).first().click({ force: true });
  await expect(page.getByRole('link', { name: /December/ })).toHaveCount(6);
  await page.getByRole('link', { name: /Ana Becker, North Depot Sent/ }).click();
  await page.getByRole('button', { name: 'Return' }).click();
  const dialog = page.getByRole('dialog', { name: 'Return the sheet' });
  await dialog.getByLabel('What has to change').fill('Please check the cleanup hours.');
  await dialog.getByRole('button', { name: 'Return' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Please check the cleanup hours.')).toBeVisible();
  await page.getByRole('link', { name: 'Approvals', exact: true }).first().click();
  await title(page, 'Nothing to approve');
});

test('signing out with changes on the device warns first', async ({ page }) => {
  await enter(page);
  await signal(page).click();
  await sheetLink(page).click();
  await rosa(page);
  await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Not everything has gone out' });
  await dialog.getByRole('button', { name: 'Stay' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click();
  await dialog.getByRole('button', { name: 'Sign out anyway' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect((await (await page.request.get('/api/state')).json()).user).toBeNull();
});

test('starting over brings the sample data back', async ({ page }) => {
  await enter(page);
  await sheetLink(page).click();
  await rosa(page);
  await page.getByRole('button', { name: 'Start over' }).click();
  await title(page, 'Your sheets');
  await expect(page.getByText('4 of 6 people add up')).toBeVisible();
});

test('the language and the mode change everything and stay', async ({ page }) => {
  await enter(page);
  await page.getByRole('button', { name: 'Español' }).filter({ visible: true }).click();
  await title(page, 'Tus planillas');
  await page.getByRole('button', { name: 'Modo oscuro' }).filter({ visible: true }).click();
  await page.reload();
  await title(page, 'Tus planillas');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

for (const mode of ['light', 'dark'] as const) {
  test(`every screen is accessible and fits, in ${mode}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
    const review = async (where: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${where}: ${v.id} ${v.nodes[0]?.target} ${v.nodes[0]?.failureSummary}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), where).toBeLessThanOrEqual(0);
    };
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await review('sign in');
    await enter(page);
    await review('sheets');
    await sheetLink(page).click();
    await review('sheet');
    await page.getByRole('button', { name: /Rosa Medina/ }).click();
    await expect(page.getByRole('dialog', { name: 'Rosa Medina' })).toBeVisible();
    await review('hours');
    await page.goto('/');
    await title(page, 'Your sheets');
    await conflict(page);
    await review('conflict');
    await menu(page, /Sheets/).click();
    await sheetLink(page).click();
    await review('sheet on hold');
    await page.getByRole('link', { name: 'History' }).click();
    await review('history');
    await page.goto('/nowhere');
    await title(page, 'This page isn’t here');
    await review('missing');
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.removeItem('who'));
    await enter(page, 'Elena');
    await review('approvals');
    await page.getByRole('link', { name: /Ana Becker/ }).click();
    await review('review');
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.locator('.stamped')).toBeVisible();
    await review('approved');
  });
}
