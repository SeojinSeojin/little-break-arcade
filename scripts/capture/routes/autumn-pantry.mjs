// Autumn Pantry capture route, written for the arcade (the game repo has a screenshot script but no play route).
// Real pointer drags place the first pieces; the game's own ?test greedy bot (window.__ap.autoMove) then plays
// further real moves so the tray shows a populated mid-game board and a collection.
export async function play({ page, base, shot, check, mobile }) {
  await page.goto(base + '?test=1&seed=AUTUMN');
  await page.waitForFunction(() => window.__ap, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot('01-start');
  const idle = () => page.waitForFunction(() => !window.__ap.state().animating, null, { timeout: 20000 }).catch(() => {});
  // Two real drags from a stump plate to an empty 2x2 area of the tray.
  for (let n = 0; n < 2; n++) {
    const slot = await page.evaluate(() => window.__ap.state().tray.findIndex((t) => t));
    const from = await page.evaluate((i) => window.__ap.slotScreen(i), slot);
    const empty = await page.evaluate(() => {
      const s = window.__ap.state();
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if (s.board[y][x] === '.' && s.board[y][x + 1] === '.' && s.board[y + 1][x] === '.' && s.board[y + 1][x + 1] === '.') return [x, y];
      return [3, 3];
    });
    const to = await page.evaluate(([i, x, y, t]) => window.__ap.anchorScreen(i, x, y, t), [slot, empty[0] + n * 2, empty[1], mobile]);
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    for (let i = 1; i <= 12; i++) { await page.mouse.move(from.x + (to.x - from.x) * i / 12, from.y + (to.y - from.y) * i / 12); await page.waitForTimeout(25); }
    if (n === 1) await shot('02-drag');
    await page.mouse.up(); await idle();
    if (mobile) { await page.mouse.click(to.x, to.y); await idle(); }
  }
  const placed = await page.evaluate(() => window.__ap.state().board.flat().join('').replace(/[.L]/g, '').length);
  check('pointer drags placed food on the tray', placed > 0, `cells=${placed}`);
  let collected = 0;
  for (let i = 0; i < 40; i++) {
    const before = await page.evaluate(() => window.__ap.state().stats.itemsCollected);
    await page.evaluate(() => window.__ap.autoMove('greedy'));
    const after = await page.evaluate(() => window.__ap.state().stats.itemsCollected);
    if (after > before && i > 8 && !collected) { collected = after; await page.waitForTimeout(420); await shot('03-collect'); }
    await page.waitForTimeout(160);
    if (i > 14 && collected) break;
  }
  check('greedy moves collected food', collected > 0, `collected=${collected}`);
  await idle(); await page.waitForTimeout(800);
  await shot('04-midgame');
}
