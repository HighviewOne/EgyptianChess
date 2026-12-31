const { test, expect, square, play, log, plies, status } = require('./fixtures');

test('share link round trip between two players', async ({ page, browser }) => {
  await page.goto('/');
  await play(page, 'e2-e4', 'd7-d5', 'e4-d5');
  await page.click('#share-btn');
  const link = await page.locator('#share-url').inputValue();
  expect(link).toMatch(/#g=3\.e2e4\.d7d5\.e4d5$/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#share-dialog')).toBeHidden();

  // The friend has the computer switched on; a shared game is person to person
  const friendCtx = await browser.newContext();
  const friend = await friendCtx.newPage();
  await friend.goto('/');
  await friend.selectOption('#opponent-select', 'hard');
  await friend.goto(link);
  await expect(status(friend)).toHaveText(/Shared game opened — Black to move/i);
  await expect(friend.locator('#opponent-select')).toHaveValue('human');
  await expect(friend.locator('#board .square').first()).toHaveAttribute('aria-label', /^h1/);
  expect(await friend.evaluate(() => location.hash)).toBe('');
  await play(friend, 'd8-d5');
  await friend.click('#share-btn');
  const reply = await friend.locator('#share-url').inputValue();
  await friendCtx.close();

  // Opening the reply in the same tab continues the game without asking
  let prompts = 0;
  page.on('dialog', d => { prompts++; d.accept(); });
  await page.evaluate(h => { location.hash = h; }, new URL(reply).hash);
  await expect.poll(() => plies(page)).toBe(4);
  expect(await log(page)).toContain('Vd8xd5');
  expect(prompts).toBe(0);

  // Opening an unrelated game asks before replacing the one in progress
  await page.click('#new-game-btn');
  prompts = 0;   // New Game asked too
  await play(page, 'a2-a3');
  await page.evaluate(h => { location.hash = h; }, new URL(link).hash);
  await expect.poll(() => plies(page)).toBe(3);
  expect(prompts).toBe(1);
});

test('a broken share link keeps your game and says why', async ({ page }) => {
  await page.goto('/');
  await play(page, 'e2-e4');
  await page.goto('/index.html#g=e2e4.zz');
  await expect(status(page)).toHaveText(/isn’t valid/i);
  expect(await plies(page)).toBe(1);
});

test('copy button copies the link', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only in Playwright');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await play(page, 'e2-e4');
  await page.click('#share-btn');
  await page.click('#share-copy');
  await expect(page.locator('#share-copy')).toHaveText(/copied/i);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#g=1\.e2e4$/);
});

test('the friend is told their side and what to do after moving, and keeps their settings', async ({ page }) => {
  await page.goto('/');
  await page.selectOption('#opponent-select', 'easy');
  await page.goto('about:blank');
  await page.goto('/#g=3.e2e4.e7e5.g1f3');
  await page.evaluate(() => { notice = null; updateStatus(); });   // skip the 6 s "opened" message
  await expect(status(page)).toHaveText('You are Black — your move');
  await play(page, 'b8-c6');
  await expect(status(page)).toHaveText('Move made — press Share Game to send it back');
  await expect(page.locator('#share-btn')).toHaveClass(/next-step/);

  await page.reload();   // still the friend's game: the computer must not move
  await expect(status(page)).toHaveText(/press Share Game/);
  await page.click('#share-btn');
  await expect(page.locator('#share-turn')).toContainText('opens with White to move');
  await page.keyboard.press('Escape');

  page.on('dialog', d => d.accept());   // "Start a new game?"
  await page.click('#new-game-btn');
  await expect(page.locator('#opponent-select')).toHaveValue('easy');
});

test('a link cut off between moves is refused; older links without a count still open', async ({ page }) => {
  await page.goto('/#g=3.e2e4.e7e5');
  await expect(status(page)).toHaveText(/isn’t valid/i);
  expect(await plies(page)).toBe(0);
  await page.goto('about:blank');
  await page.goto('/#g=e2e4.e7e5');
  expect(await plies(page)).toBe(2);
});
