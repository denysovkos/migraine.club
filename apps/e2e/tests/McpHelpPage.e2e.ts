import { expect, test } from './_fixtures';

test('the connector page needs only the server URL and keeps the client ID as a fallback', async ({ page }) => {
  await page.goto('/mcp');

  const details = page.locator('section', { has: page.getByRole('heading', { name: 'Connection details' }) });

  await expect(details).toContainText('https://www.migraine.club/api/mcp');
  await expect(details).not.toContainText('client ID');

  const trouble = page.locator('section', { has: page.getByRole('heading', { name: 'If something goes wrong' }) });

  await expect(trouble).toContainText('Your assistant asks for a client ID');
  await expect(trouble).toContainText('LlUMuWLF7MHotG0V');
});
