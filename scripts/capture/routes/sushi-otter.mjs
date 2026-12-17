// Copied verbatim from github.com/SeojinSeojin/sushi-otter scripts/play.mjs (MIT, same author) at 5f0ffa1.
// It drives real pointer/touch/keyboard gameplay against the game's ?test hooks.
/** Real-input route for Sushi Otter: turn the belt with the on-screen buttons (and keys/swipe) for a whole round. */
const settle = async (page) => { await page.waitForFunction(() => !window.__game.state().busy, null, { timeout: 15000 }); };

export async function play({ page, base, shot, check, state, mobile }) {
  await page.goto(base + '?test&seed=777');
  await page.waitForSelector('#play');
  await page.waitForTimeout(800);
  await shot('01-intro');
  await page.click('#play');
  await page.waitForTimeout(300);
  let s = await state();
  check('round starts at turn 0 with 4 otters', s.turns === 0 && s.missed === 0 && s.seats.filter(Boolean).length === 4 && s.score === 0);
  await shot('02-start');

  // one turn via swipe (touch) or keyboard (desktop)
  if (mobile) {
    const vp = page.viewportSize();
    await page.touchscreen.tap(vp.width / 2, vp.height / 2); // no-op tap
    const cdp = await page.context().newCDPSession(page);
    const y = vp.height * 0.45;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vp.width * 0.3, y }] });
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: vp.width * (0.3 + i * 0.08), y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.keyboard.press('ArrowRight');
  }
  await page.waitForTimeout(100);
  await settle(page);
  s = await state();
  check(mobile ? 'swipe turns the belt' : 'arrow key turns the belt', s.turns === 1, `turns=${s.turns}`);

  // play a stretch with the planner's choice, pressing the real buttons
  let ate = false, together = false, turns = 0, fullShot = false;
  while (!(await state()).over && turns < 30) {
    const before = await state();
    const d = await page.evaluate(() => window.__game.suggest());
    await page.click(d === 1 ? '#btn-cw' : '#btn-ccw');
    await page.waitForTimeout(50);
    await settle(page);
    const after = await state();
    const mm = await page.evaluate(() => window.__game.beltMismatch());
    if (mm.length && !globalThis.__mmReported) { globalThis.__mmReported = true; check('belt on screen matches the rules', false, `turn ${after.turns}: slots ${mm}`); }
    if (after.score > before.score) ate = true;
    const eatenBefore = before.seats.reduce((n, o) => n + (o ? o.eaten.filter(Boolean).length : 0), 0);
    if (after.score - before.score >= 50) together = true;
    if (after.served > before.served && !fullShot) fullShot = true;
    turns++;
    if (turns === 6) await shot('03-midround');
    if (turns === 14) await shot('04-later');
    void eatenBefore;
  }
  s = await state();
  check('otters ate and the score rose', ate && s.score > 0, `score=${s.score} served=${s.served} missed=${s.missed}`);
  check('several otters served with careful play', s.served >= 6 && s.missed < 10, `served=${s.served} missed=${s.missed}`);
  // then spin one way without looking until enough otters leave hungry
  let spins = 0, dangerShot = false;
  while (!(await state()).over && spins < 200) {
    await page.click('#btn-cw');
    await page.waitForTimeout(30);
    await settle(page);
    spins++;
    const mm2 = await page.evaluate(() => window.__game.beltMismatch());
    if (mm2.length) check('belt on screen matches the rules (spinning)', false, `slots ${mm2}`);
    if (!dangerShot && (await state()).missed === 8) { dangerShot = true; await shot('04b-hungry'); }
  }
  s = await state();
  check('the belt on screen never needed repairing', (await page.evaluate(() => window.__game.beltFixes())) === 0);
  check('the round ends when 10 otters have left hungry', s.over && s.missed === 10, `missed=${s.missed} turns=${s.turns}`);
  void together;
  await page.waitForSelector('#btn-retry', { timeout: 6000 });
  await page.waitForTimeout(400);
  await shot('05-result');
  const shown = await page.textContent('#final-score');
  check('result card shows the final score', Number(shown) === s.score, `${shown} vs ${s.score}`);
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('sushi-otter:best') || '0'));
  check('best stored locally', best >= s.score, `best=${best}`);
  await page.click('#btn-retry');
  await page.waitForTimeout(300);
  s = await state();
  check('same round restarts from the same seed', s.seed === 777 && s.turns === 0 && s.score === 0 && !s.over);
  // spinning one way only for a few turns still works and the help card opens
  for (let i = 0; i < 3; i++) { await page.click('#btn-ccw'); await settle(page); }
  check('counter-clockwise turns are counted', (await state()).turns === 3);
  await page.click('#btn-help');
  await page.waitForSelector('#play');
  await page.waitForTimeout(600); // let the card finish fading in
  await shot('06-help');
  await page.click('#play');
  await page.click('#btn-restart');
  await page.waitForTimeout(200);
  s = await state();
  check('restart starts a fresh round', s.turns === 0 && s.score === 0);
}
