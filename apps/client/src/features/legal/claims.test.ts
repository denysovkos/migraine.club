import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = path.resolve(__dirname, '../../../../../packages/locales');
const files = readdirSync(dir).filter(name => /^[a-z]{2}\.json$/.test(name));

/** Texts that rate a health risk or advise on treatment would make the app a medical device. */
describe('health wording', () => {
  const strings = (node: unknown): string[] =>
    typeof node === 'string' ? [node] : Object.values(node as Record<string, unknown>).flatMap(strings);

  it.each(files)('%s states medication days as a count with its source', (file) => {
    const { MedicationDays, Push } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    for (const text of [Push.mohAlert.approachingBody, Push.mohAlert.exceededBody, MedicationDays.text]) {
      expect(text).toContain('ICHD-3');
      expect(text).toContain('{threshold}');
    }

    expect(MedicationDays.title).toContain('{days}');
    expect(MedicationDays.text).not.toContain('{days}');
  });

  it.each(files)('%s rates no risk in the index, the insights or the outcomes', (file) => {
    const { AcuteAssessment, Insights, Outcomes, WeatherPainIndex, WpiCard } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    expect(strings([AcuteAssessment, Insights, Outcomes, WeatherPainIndex, WpiCard])
      .filter(text => /\brisk|risiko|riesgo|risque|rischi|ryzyk|\brisco|ризик/i.test(text))).toEqual([]);
  });
});

/**
 * The app holds no certificate, so its pages must not suggest one. A
 * provider's certificate says nothing about how this app is run.
 */
describe('claims about security', () => {
  it('covers every language', () => {
    expect(files).toHaveLength(8);
  });

  it.each(files)('%s names no certificate or US health law', (file) => {
    const text = readFileSync(path.join(dir, file), 'utf8');

    expect(text.match(/HIPAA|SOC ?2|ISO ?27001|\bBAA\b/gi) ?? []).toEqual([]);
  });

  it.each(files)('%s lists the network and email providers', (file) => {
    const { Legal } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    expect(Legal.privacy_processors_li8).toContain('Cloudflare');
    expect(Legal.privacy_processors_li9).toContain('Resend');
  });

  it.each(files)('%s says that support emails go through Cloudflare to Gmail', (file) => {
    const { Legal } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    expect(Legal.privacy_processors_li8).toContain('support@migraine.club');
    expect(Legal.privacy_processors_li12).toMatch(/Gmail.*Google Ireland Limited.*support@migraine\.club/);
  });

  it.each(files)('%s says where server logs are kept and names no log service we do not use', (file) => {
    const text = readFileSync(path.join(dir, file), 'utf8');
    const { Legal } = JSON.parse(text);

    expect(Legal.privacy_processors_li1).toMatch(/Render.+IP/);
    expect(Legal.privacy_retention_li3).toContain('Render');
    expect(text).not.toContain('Better Stack');
  });

  it.each(files)('%s gives the retention periods our providers are set to', (file) => {
    const numbers = (text: string) => text.match(/\d+/g);
    const { Legal } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    expect(numbers(Legal.privacy_retention_li3)).toEqual(['7', '30']);
    expect(Legal.privacy_retention_li3).toMatch(/Render.*Sentry/);
    expect(numbers(Legal.privacy_retention_li4)).toEqual(['30']);
    expect(Legal.privacy_retention_li4).toContain('Render');
    expect(numbers(Legal.privacy_retention_li7)).toEqual(['6', '30']);
    expect(Legal.privacy_retention_li7).toMatch(/Umami.*Resend/);
    expect(numbers(Legal.privacy_retention_li8)).toEqual(['12']);
  });

  it.each(files)('%s names the services that look up a city from the browser', (file) => {
    const { Legal } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    expect(Legal.privacy_processors_li6).toContain('Open-Meteo');
    expect(Legal.privacy_processors_li6).toContain('OpenStreetMap Foundation');
  });

  it.each(files)('%s says that Google Analytics needs consent and sets cookies, and names no Google ads', (file) => {
    const text = readFileSync(path.join(dir, file), 'utf8');
    const { CookieBanner, Legal } = JSON.parse(text);

    expect(CookieBanner.analytics_description).toContain('Google Analytics');
    expect(Legal.privacy_legal_li4).toContain('Google Analytics');
    expect(Legal.privacy_processors_li11).toContain('Google Ireland Limited');
    expect(Legal.privacy_cookies_li2).toContain('_ga_*');
    expect(text.match(/Google[ -]Ads/g) ?? []).toEqual([]);
  });

  it.each(files)('%s links the Impressum in the notice and labels it in the footer', (file) => {
    const { Footer, Legal, ProjectNotice } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    expect(ProjectNotice.text).toMatch(/<impressum>.+<\/impressum>/);
    expect(Footer.impressum).toBeTruthy();
    expect(Legal.impressum_title).toContain('Impressum');
    expect(Legal.privacy_processors_li10).toContain('TC Medien GmbH');
  });
});

/** What the public pages say about this app and about others has to be something we can stand behind. */
describe('claims on the public pages', () => {
  const page = (file: string) => JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

  it.each(files)('%s says nothing about others that we cannot know', (file) => {
    const { ProductPage, HomePage } = page(file);

    expect([ProductPage.compare_row2_col1, HomePage.others_4].join(' '))
      .not
      .toMatch(/\bsells?\b|\bsold\b|verkauf|vend|sprzeda|прода/i);
  });

  it.each(files)('%s does not say what other apps do with missing entries', (file) => {
    const { attacks_text, problem_title, diary_text, others_title } = page(file).HomePage;

    expect([attacks_text, problem_title, diary_text, others_title].join(' '))
      .not
      .toMatch(/\bapps?\b|\bapplis?\b|aplikacj|застосунк|\bother\b|\bandere\b|\botros\b|\bautres\b|\baltri\b|\binne\b|\boutros\b|інші/i);
  });

  it.each(files)('%s says what Clerk does, and that the 21 in MSQ-21 is a version', (file) => {
    const { Glossary, TrustBar } = page(file);

    // "Secured by Clerk" alone explains nothing.
    expect(TrustBar.secured_by_clerk).toMatch(/Sign-in|Anmeldung|Inicio de sesión|Connexion|Accesso|Logowanie|Login|Вхід/);
    expect(Glossary.msq21.match(/\d+(?:\.\d+)?/g)).toEqual(['21', '2.1', '14']);
  });

  // Since iOS 16.4 other browsers can offer "Add to Home Screen" too: https://webkit.org/blog/13878/
  it.each(files)('%s does not say that only Safari can install the app on an iPhone', (file) => {
    const { trouble_2_a: answer } = page(file).InstallPage;

    expect(answer).toContain('Safari');
    expect(answer).toContain('iOS 16.4');
    expect(answer).not.toMatch(/Chrome|Firefox|Apple/);
  });

  it.each(files)('%s promises nothing about what a recipient keeps', (file) => {
    expect(page(file).ProductPage.sharing_4_desc)
      .not
      .toMatch(/retain|recipient|Empfänger|destinat|odbiorca|отримувач/i);
  });

  it('describes no research programme, which the privacy policy does not have', () => {
    expect(page('en.json').HomePage.privacy_text).not.toMatch(/opt in|project by project/);
  });

  it.each(files)('%s has a free-tracker page that states the limits', (file) => {
    const { FreeTracker } = page(file);

    for (const key of ['not_1', 'not_2', 'not_3', 'not_4', 'pays_text', 'data_1', 'data_2', 'data_3']) {
      expect(FreeTracker[key].length).toBeGreaterThan(15);
    }
  });
});
