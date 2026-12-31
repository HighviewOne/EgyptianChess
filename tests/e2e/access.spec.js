const { test, expect, square, play, status } = require('./fixtures');

test('320 px wide (or 200% zoom): no button is cut off', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  const cut = await page.evaluate(() => [...document.querySelectorAll('button:not(.square)')]
    .filter(b => b.offsetParent)
    .filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || b.scrollWidth > b.clientWidth + 1; })
    .map(b => b.id || b.textContent));
  expect(cut).toEqual([]);
});

test('move list and review buttons are at least 24 px', async ({ page }) => {
  await page.goto('/');
  await play(page, 'e2-e4');
  for (const sel of ['#move-log button', '#nav-prev']) {
    const box = await page.locator(sel).first().boundingBox();
    expect(Math.min(box.width, box.height), sel).toBeGreaterThanOrEqual(24);
  }
});

test('a Pharaoh in check is named as such', async ({ page }) => {
  await page.goto('/');
  await play(page, 'f2-f3', 'e7-e5', 'g2-g4', 'd8-h4');
  await expect(status(page)).toHaveText(/check/i);
  await expect(square(page, 'e1')).toHaveAttribute('aria-label', 'e1, White Pharaoh, in check');
});

test('reduced motion: captures raise no dust', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.evaluate(() => {
    window.dust = 0;
    new MutationObserver(list => list.forEach(m => { window.dust += m.addedNodes.length; }))
      .observe(document.getElementById('fx-layer'), { childList: true });
  });
  await play(page, 'e2-e4', 'd7-d5', 'e4-d5');
  expect(await page.evaluate(() => window.dust)).toBe(0);
});

test('taps explain themselves: piece names, wrong side, empty square, what the Ankh returns', async ({ page }) => {
  await page.goto('/');
  await square(page, 'b1').click();
  await expect(status(page)).toHaveText('Sphinx — knight jump or 1–2 diagonally');
  await square(page, 'b1').click();
  await square(page, 'e7').click();
  await expect(status(page)).toHaveText('That is Black’s Soldier — White to move');
  await square(page, 'e5').click();
  await expect(status(page)).toHaveText('Choose a White piece to move');
  await expect(page.locator('#white-ankh-label')).toHaveText('once you lose a piece');
  await play(page, 'e2-e4', 'd7-d5', 'e4-d5', 'd8-d5');
  await expect(page.locator('#white-ankh-label')).toHaveText('returns your Soldier, uses your turn');
});

test('Take Back while reviewing returns to the game without undoing a move', async ({ page }) => {
  await page.goto('/');
  await play(page, 'e2-e4', 'e7-e5');
  await page.click('#nav-start');
  await page.click('#undo-btn');
  expect(await page.evaluate(() => [game.history.length, reviewPly])).toEqual([2, null]);
  await page.click('#undo-btn');
  expect(await page.evaluate(() => game.history.length)).toBe(1);
});
