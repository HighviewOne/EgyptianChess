const { test, expect, square, play, plies } = require('./fixtures');

const inside = (page, id) => page.evaluate(i => !!document.activeElement.closest('#' + i), id);

test('Ctrl+Z in the tutorial or share dialog leaves the real game alone', async ({ page }) => {
  await page.goto('/');
  await play(page, 'e2-e4');
  await page.click('#learn-btn');
  await page.keyboard.press('Control+z');
  expect(await plies(page)).toBe(1);
  await page.keyboard.press('Escape');
  await page.click('#share-btn');
  await page.keyboard.press('Control+z');
  expect(await plies(page)).toBe(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');   // no dialog: takes the move back as usual
  expect(await plies(page)).toBe(0);
});

test('Tab stays in an open dialog, both ways', async ({ page }) => {
  await page.goto('/');
  for (const [btn, dialog] of [['#learn-btn', 'tutorial-dialog'], ['#share-btn', 'share-dialog']]) {
    await page.click(btn);
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press(key);
        expect(await inside(page, dialog), `${key} ${i + 1} in ${dialog}`).toBe(true);
      }
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('#' + dialog)).toBeHidden();
  }
});

test('Escape closes the tutorial even when nothing in it has focus', async ({ page }) => {
  await page.goto('/');
  await page.click('#learn-btn');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Escape');
  await expect(page.locator('#tutorial-dialog')).toBeHidden();
});

test('closing a dialog gives the focus back', async ({ page }) => {
  await page.goto('/');
  await page.click('#share-btn');
  await page.click('#share-close');
  await expect(page.locator('#share-btn')).toBeFocused();

  // A draw by repetition: the game-over dialog came from the board, so focus returns there
  for (let k = 0; k < 2; k++) await play(page, 'g1-f3', 'g8-f6', 'f3-g1', 'f6-g8');
  await expect(page.locator('#over-dialog')).toBeVisible();
  await page.click('#over-view-btn');
  await expect(square(page, 'g8')).toBeFocused();
});

test('the computer’s move is announced to screen readers', async ({ page }) => {
  await page.goto('/');
  await page.selectOption('#opponent-select', 'easy');
  const said = page.locator('#announcer');
  await expect(said).toHaveText('');
  await play(page, 'e2-e4');
  await expect(said).toHaveText(/^Computer plays (Soldier|Sphinx) [a-h][78] to [a-h][56]$/);
  await page.click('#undo-btn');
  await expect(said).toHaveText('');
});

test('captures, promotions and resurrections are announced in full', async ({ page }) => {
  await page.goto('/');
  const say = (h) => page.evaluate(h => {
    opponentMode = 'easy';
    game.history.push({ color: 'black', notation: '', ...h });
    announceComputerTurn();
    game.history.pop();
    return document.getElementById('announcer').textContent;
  }, h);
  expect(await say({ from: 51, to: 58, piece: 'soldier', captured: 'priest', promo: 'vizier' }))
    .toBe('Computer plays Soldier d2 to c1, captures Priest, promotes to Vizier');
  expect(await say({ from: -1, to: 0, piece: 'chariot', captured: null }))
    .toBe('Computer resurrects a Chariot on a8');
});
