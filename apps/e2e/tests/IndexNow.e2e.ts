import { expect, test } from './_fixtures';

test.describe('IndexNow', () => {
  test('serves the key file that proves the site is ours', async ({ request }) => {
    const res = await request.get('/69619a03f0980068a92aa3ec887224b3.txt');

    expect(res.status()).toBe(200);
    expect((await res.text()).trim()).toBe('69619a03f0980068a92aa3ec887224b3');
  });
});
