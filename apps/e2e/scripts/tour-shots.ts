/**
 * Photographs the real app for the "See the app" tour (/tour): five screens
 * in each language, into apps/client/public/app-tour/<locale>/<step>.webp.
 *
 *   npm run tour-shots -w @migraine/e2e
 *
 * Needs the e2e set-up: a server on PORT (3000) from a build made with
 * E2E_MOCK_AUTH=true, and DATABASE_URL pointing at a Postgres it may wipe.
 * CHROMIUM_PATH picks another browser than Playwright's own.
 * Everything in the pictures is sample data (seeds/e2e-seed-tour.ts). Run it
 * again after one of these screens changes, and commit the pictures.
 */
import type { Page } from '@playwright/test';
import type { TourStep } from '../../client/src/features/landing/tourSteps';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { chromium } from '@playwright/test';
import sharp from 'sharp';

import { TOUR_SHOT, TOUR_STEPS, tourShotPath } from '../../client/src/features/landing/tourSteps';

const ROOT = path.resolve(__dirname, '../../..');
const BASE = `http://localhost:${process.env.PORT || 3000}`;
const LOCALES = process.argv.length > 2 ? process.argv.slice(2) : ['en', 'de', 'es', 'fr', 'it', 'pl', 'pt', 'uk'];

function seed(locale: string) {
  for (const file of ['e2e-reset', 'e2e-seed', 'e2e-seed-tour']) {
    execFileSync('npx', ['tsx', `seeds/${file}.ts`], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, TOUR_LOCALE: locale } });
  }
}

async function open(page: Page, step: TourStep, locale: string, messages: { ReportBuilder: { preview_button: string } }) {
  const go = (to: string) => page.goto(`${BASE}/${locale}${to}`, { waitUntil: 'networkidle' });
  switch (step) {
    case 'log':
      await go('/quick/attack');
      break;
    case 'details': {
      const { episodes } = await (await page.request.get(`${BASE}/api/episodes`)).json();
      await go(`/dashboard/episodes/${episodes[0].id}`);
      await page.evaluate(() => window.scrollTo(0, 700));
      break;
    }
    case 'medication':
      await go('/dashboard/outcomes/acute-meds');
      break;
    case 'insights':
      await go('/dashboard/insights');
      await page.evaluate(() => window.scrollTo(0, 660));
      break;
    case 'summary':
      await go('/dashboard/reports/clinician');
      await page.getByRole('button', { name: messages.ReportBuilder.preview_button }).click();
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => window.scrollTo(0, 400));
      break;
  }
  await page.waitForTimeout(800);
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  for (const locale of LOCALES) {
    seed(locale);
    const messages = JSON.parse(readFileSync(path.join(ROOT, 'packages/locales', `${locale}.json`), 'utf8'));
    const context = await browser.newContext({ viewport: TOUR_SHOT, deviceScaleFactor: 2, locale, timezoneId: 'Europe/Berlin', reducedMotion: 'reduce' });
    await context.addInitScript(() => localStorage.setItem('migrennity_cookie_prefs', JSON.stringify({ essential: true, analytics: false })));
    const page = await context.newPage();
    for (const step of TOUR_STEPS) {
      await open(page, step, locale, messages);
      const file = path.join(ROOT, 'apps/client/public', tourShotPath(locale, step));
      mkdirSync(path.dirname(file), { recursive: true });
      const { size } = await sharp(await page.screenshot()).webp({ quality: 80 }).toFile(file);
      console.log(`${locale}/${step} ${Math.round(size / 1024)} KB`);
    }
    await context.close();
  }
  await browser.close();
}

void main();
