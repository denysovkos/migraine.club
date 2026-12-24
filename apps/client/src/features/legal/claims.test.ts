import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = path.resolve(__dirname, '../../../../../packages/locales');
const files = readdirSync(dir).filter(name => /^[a-z]{2}\.json$/.test(name));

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

    expect(Legal.privacy_processors_li9).toContain('Cloudflare');
    expect(Legal.privacy_processors_li10).toContain('Resend');
  });

  it.each(files)('%s names no Google analytics or ads', (file) => {
    const text = readFileSync(path.join(dir, file), 'utf8');

    expect(text.match(/Google Analytics|Google[ -]Ads/g) ?? []).toEqual([]);
  });

  it.each(files)('%s links the Impressum in the notice and labels it in the footer', (file) => {
    const { Footer, Legal, ProjectNotice } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));

    expect(ProjectNotice.text).toMatch(/<impressum>.+<\/impressum>/);
    expect(Footer.impressum).toBeTruthy();
    expect(Legal.impressum_title).toContain('Impressum');
    expect(Legal.privacy_processors_li11).toContain('TC Medien GmbH');
  });
});
