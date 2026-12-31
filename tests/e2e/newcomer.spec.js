const { test, expect, square, play, plies, status } = require('./fixtures');

test('a first visit starts against Easy, and the choice sticks', async ({ browser, baseURL }) => {
  const context = await browser.newContext();   // no saved settings (the shared `page` sets Two players)
  const page = await context.newPage();
  const opponent = page.locator('#opponent-select');
  await page.goto(baseURL);
  await expect(opponent).toHaveValue('easy');
  await play(page, 'e2-e4');
  await expect.poll(() => plies(page)).toBe(2);
  await page.reload();
  await expect(opponent).toHaveValue('easy');
  await context.close();
});

test('a two-player game from before that default is not handed to the computer', async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('pharaoh-game',
    JSON.stringify({ version: 1, moves: [{ from: 52, to: 36 }] })));
  const page = await context.newPage();
  await page.goto(baseURL);
  await expect(page.locator('#opponent-select')).toHaveValue('human');
  expect(await plies(page)).toBe(1);
  await context.close();
});

test('phone: opponent, side and lessons are on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (const id of ['opponent-select', 'side-select', 'learn-btn']) {
    const box = await page.locator('#' + id).boundingBox();
    expect(box.y + box.height, id).toBeLessThanOrEqual(844);
  }
});

test('New Game asks before dropping a game in progress', async ({ page }) => {
  await page.goto('/');
  let answer = false, asked = 0;
  page.on('dialog', d => { asked++; return answer ? d.accept() : d.dismiss(); });
  await page.click('#new-game-btn');
  expect(asked).toBe(0);   // nothing to lose yet
  await play(page, 'e2-e4');
  await page.click('#new-game-btn');
  expect([asked, await plies(page)]).toEqual([1, 1]);
  answer = true;
  await page.click('#new-game-btn');
  expect([asked, await plies(page)]).toEqual([2, 0]);
});

test('Copy Moves copies the numbered list', async ({ page, browserName }) => {
  await page.goto('/');
  const copy = page.locator('#copy-moves');
  await expect(copy).toBeDisabled();
  const [box, btn] = [await page.locator('.log-box').boundingBox(), await copy.boundingBox()];
  expect(btn.x + btn.width).toBeLessThanOrEqual(box.x + box.width);   // stays inside the Sacred Scroll
  await play(page, 'e2-e4', 'd7-d5', 'e4-d5');
  expect(await page.evaluate(() => movesText())).toBe('1. e2-e4 d7-d5\n2. e4xd5');
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only in Playwright');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('#copy-moves');
  await expect(status(page)).toHaveText('Moves copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1. e2-e4 d7-d5\n2. e4xd5');
});

test('White is Upper Egypt, the land of the white crown', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#white-panel .realm')).toHaveText('Upper Egypt');
  await expect(status(page)).toHaveText(/White to move — Upper Egypt/);
  await expect(square(page, 'e1')).toHaveAttribute('aria-label', /White Pharaoh/);
});
