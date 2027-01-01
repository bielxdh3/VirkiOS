import { type Page, expect, test } from '@playwright/test';

const counter = (page: Page) => page.locator('.counter > span');
const visiblePlayPause = (page: Page) => page.locator('.pp-btn-container [role="button"]:visible');
const settingsTab = (page: Page) => page.getByRole('tab', { name: 'Settings', exact: true });
const aboutTab = (page: Page) => page.getByRole('tab', { name: 'About', exact: true });
const timerTab = (page: Page) => page.getByRole('tab', { name: 'Timer', exact: true });

async function openSettings(page: Page) {
  await expect(page.getByText('Welcome!', { exact: true })).toBeVisible();
  await page.locator('.welcome-msg a', { hasText: 'Settings' }).click();
  await expect(page.locator('#workInterval')).toHaveValue('25');
}

async function goHome(page: Page) {
  await page.locator('.lets-go').click();
  await expect(page.locator('.home')).toBeVisible();
}

async function startTimer(page: Page) {
  await visiblePlayPause(page).click();
  await expect(page.locator('.pp-btn-container .fa-circle-pause')).toBeVisible();
}

async function clickOk(page: Page) {
  await page.getByRole('button', { name: 'OK', exact: true }).click();
}

test.describe('Tool - Pomodoro Timer', () => {
  test('configures settings, validates values, and pauses, resumes and resets the timer', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.goto('/pomodoro-timer');
    await openSettings(page);

    await expect(page.locator('#workInterval')).toHaveValue('25');
    await expect(page.locator('#shortBreak')).toHaveValue('5');
    await expect(page.locator('#shortBreakCount')).toHaveValue('3');
    await expect(page.locator('#longBreak')).toHaveValue('30');

    await page.locator('#workInterval').fill('0');
    await expect(page.getByText('Enter a whole number between 1 and 120.', { exact: true })).toBeVisible();
    await page.locator('#workInterval').fill('1.5');
    await expect(page.getByText('Enter a whole number between 1 and 120.', { exact: true })).toBeVisible();
    await page.locator('#workInterval').fill('5');
    await expect(page.getByText('Enter a whole number between 1 and 120.', { exact: true })).toHaveCount(0);

    await page.locator('#shortBreak').fill('1');
    await page.locator('#shortBreakCount').fill('1');
    await page.locator('#longBreak').fill('2');

    await page.locator('#prefersAlarmSound').check();
    await expect(page.locator('#prefersAlarmSound')).toBeChecked();
    await page.locator('#prefersAlarmSound').uncheck();
    await expect(page.locator('#prefersAlarmSound')).not.toBeChecked();

    await page.locator('.red-dot').click();
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pomodoro-app-accent-color').trim()))
      .toBe('#c93232');
    await page.locator('.green-dot').click();
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pomodoro-app-accent-color').trim()))
      .toBe('#008000');

    await aboutTab(page).click();
    await expect(page.getByText('The Pomodoro Technique', { exact: true })).toBeVisible();
    await settingsTab(page).click();
    await goHome(page);

    await expect(counter(page)).toHaveText('05:00');
    await expect(page.locator('.icons-container svg')).toHaveCount(4);
    await expect(page.locator('.icons-container .active')).toHaveCount(1);

    await startTimer(page);
    await page.clock.runFor(1000);
    await expect(counter(page)).toHaveText('04:59');

    await visiblePlayPause(page).click();
    await expect(page.locator('.pp-btn-container .fa-circle-play')).toBeVisible();
    await page.clock.runFor(5000);
    await expect(counter(page)).toHaveText('04:59');

    await startTimer(page);
    await page.clock.runFor(1000);
    await expect(counter(page)).toHaveText('04:58');

    await page.locator('.dropup-btn').click();
    await page.getByRole('button', { name: 'Reset Current', exact: true }).click();
    await expect(counter(page)).toHaveText('05:00');
    await expect(page.locator('.pp-btn-container .fa-circle-play')).toBeVisible();

    await settingsTab(page).click();
    await page.locator('#workInterval').fill('2');
    await goHome(page);
    await expect(counter(page)).toHaveText('02:00');
  });

  test('advances through short breaks and a long break, raises the alarm and restarts with Reset All', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.goto('/pomodoro-timer');
    await openSettings(page);

    await page.locator('#workInterval').fill('1');
    await page.locator('#shortBreak').fill('1');
    await page.locator('#shortBreakCount').fill('1');
    await page.locator('#longBreak').fill('2');
    await goHome(page);
    await expect(counter(page)).toHaveText('01:00');

    await startTimer(page);
    await page.clock.runFor(60_000);
    await expect(page.getByText('Timer finished', { exact: true })).toBeVisible();
    await expect(page.getByText('The work interval timer has finished. Next up is a short break.', { exact: true })).toBeVisible();
    await expect(counter(page)).toHaveText('00:00');
    await page.clock.runFor(1000);
    await expect(page).toHaveTitle('Short Break Time - IT Tools');

    await clickOk(page);
    await expect(page).toHaveTitle('Pomodoro Timer - IT Tools');
    await expect(counter(page)).toHaveText('01:00');
    await expect(page.locator('.icons-container .completed')).toHaveCount(1);
    await expect(page.locator('.icons-container .fa-mug-hot.active')).toHaveCount(1);

    await startTimer(page);
    await page.clock.runFor(60_000);
    await expect(page.getByText('The short break timer has finished. Next up is a work interval.', { exact: true })).toBeVisible();
    await clickOk(page);
    await expect(counter(page)).toHaveText('01:00');
    await expect(page.locator('.icons-container .fa-computer.active')).toHaveCount(1);

    await startTimer(page);
    await page.clock.runFor(60_000);
    await expect(page.getByText('The work interval timer has finished. Next up is a long break.', { exact: true })).toBeVisible();
    await clickOk(page);
    await expect(counter(page)).toHaveText('02:00');
    await expect(page.locator('.icons-container .fa-person-walking.active')).toHaveCount(1);

    await startTimer(page);
    await page.clock.runFor(120_000);
    await expect(page.getByText('The long break timer has finished. Next up is a work interval.', { exact: true })).toBeVisible();
    await clickOk(page);
    await expect(counter(page)).toHaveText('01:00');
    await expect(page.locator('.icons-container .completed')).toHaveCount(0);
    await expect(page.locator('.icons-container .active')).toHaveCount(1);

    await startTimer(page);
    await page.clock.runFor(1000);
    await expect(counter(page)).toHaveText('00:59');
    await page.locator('.dropup-btn').click();
    await page.getByRole('button', { name: 'Reset All', exact: true }).click();
    await expect(counter(page)).toHaveText('01:00');
    await expect(page.locator('.pp-btn-container .fa-circle-play')).toBeVisible();
    await timerTab(page).click();
    await expect(counter(page)).toHaveText('01:00');
  });
});