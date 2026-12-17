// Copied verbatim from github.com/SeojinSeojin/honeycomb scripts/play.mjs (MIT, same author) at 21a6409.
// It drives real pointer/touch/keyboard gameplay against the game's ?test hooks.
/** Real-input route for Honeycomb: aim at columns and drop pollen with real clicks/taps and keys. */
const settle = async (page) => { await page.waitForFunction(() => !window.__game.state().busy, null, { timeout: 15000 }); };

async function dropAt(page, col, mobile) {
  const pt = await page.evaluate((c) => window.__game.columnToScreen(c), col);
  if (mobile) { await page.touchscreen.tap(pt.x, pt.y); await page.waitForTimeout(50); await page.touchscreen.tap(pt.x, pt.y); }
  else await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(40);
  await settle(page);
}

export async function play({ page, base, shot, check, state, mobile }) {
  await page.goto(base + '?test&seed=2024');
  await page.waitForSelector('#play');
  await page.waitForTimeout(900);
  await shot('01-intro');
  await page.click('#play');
  let s = await state();
  check('day starts with an empty hive and a 3-pollen preview', s.filled === 0 && s.used === 0 && s.queue.length === 3);
  await shot('02-start');

  // single tap on mobile only aims; second tap drops
  if (mobile) {
    const pt = await page.evaluate(() => window.__game.columnToScreen(1));
    await page.touchscreen.tap(pt.x, pt.y);
    await page.waitForTimeout(100);
    check('first tap only aims', (await state()).used === 0 && (await state()).selCol === 1);
  } else {
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Space'); await settle(page);
    check('keyboard drop works', (await state()).used === 1);
  }

  // careful play with real input: recipes and (usually) a cascade
  let turns = 0, sawCascade = false;
  while (!(await state()).over && turns < 30) {
    const c = await page.evaluate(() => window.__game.suggest());
    const before = await state();
    await dropAt(page, c, mobile);
    const after = await state();
    if (after.used !== before.used + 1) { check('every drop consumes one pollen', false, `${before.used}->${after.used}`); break; }
    if (after.bestWave >= 2) sawCascade = true;
    turns++;
    if (turns === 10) await shot('03-building');
    if (turns === 28) await shot('04-midday');
  }
  s = await state();
  check('recipes were brewed and scored', s.recipes > 5 && s.score > 0, `recipes=${s.recipes} score=${s.score}`);
  check('careful play is still going after 30 drops', !s.over);
  // careless play: drop round-robin until the hive fills up (the real way to lose)
  let k = 0;
  while (!(await state()).over && k < 300) {
    const legal = (await state()).legal;
    await dropAt(page, legal[k % legal.length], mobile);
    k++;
    if (k === 40) await shot('04b-wax');
  }
  s = await state();
  check('a full hive ends the day', s.over && s.endReason === 'full', `reason=${s.endReason} used=${s.used}`);
  void sawCascade;
  await page.waitForSelector('#btn-retry', { timeout: 6000 });
  await page.waitForTimeout(400);
  await shot('05-result');
  check('result shows the score', Number(await page.textContent('#final-score')) === s.score);
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('honeycomb:best') || '0'));
  check('best stored locally', best >= s.score, `best=${best}`);
  await page.click('#btn-retry');
  await page.waitForTimeout(300);
  s = await state();
  check('same pollen restarts the seed', s.seed === 2024 && s.used === 0 && s.score === 0);
  // filling a column makes it refuse more pollen
  for (let i = 0; i < 9; i++) { await dropAt(page, 0, mobile); if (!(await state()).legal.includes(0)) break; }
  const legal = (await state()).legal;
  if (!legal.includes(0)) {
    const used = (await state()).used;
    await dropAt(page, 0, mobile);
    check('a full column refuses a drop', (await state()).used === used);
  } else check('column 0 kept clearing (no full column to test)', true);
  await shot('06-column');
  await page.click('#btn-restart');
  await page.waitForTimeout(200);
  check('restart resets the day', (await state()).used === 0);
}
