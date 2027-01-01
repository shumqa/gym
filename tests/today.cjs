'use strict';


// Every suite runs in a new temporary browser context without pre-existing user data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || require('node:url').pathToFileURL(require('node:path').resolve(__dirname, '../gym-log-standalone.html')).href;


const read = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const active = page => read(page, 'gym_session');
const sets = async page => (await read(page, 'gym_sets_v1')) || [];
const history = async page => (await read(page, 'gym_history')) || [];
const today = (page, action) => page.locator('#today-content [data-today="' + action + '"]').first();
const day = (page, idx) => page.locator('#today-content .week-day[data-day="' + idx + '"]');
const article = (page, idx) => page.locator('#today-content .exercise[data-index="' + idx + '"]');
const field = (root, name) => root.locator('[name="' + name + '"]');
const dialog = page => page.locator('#dialog[open]');
const confirm = page => dialog(page).locator('form .btn-accent,form .btn-danger').click();
const cancel = page => dialog(page).locator('form [data-dismiss]').click();
const submitSet = root => root.locator('.set-add-btn').click();
const checkAttr = async (target, key, value) => assert.equal(await target.getAttribute(key), String(value), key);
const heading = page => page.locator('#today-content .goal-label strong').textContent();
const visible = target => target.waitFor({state:'visible'});
const checkFit = async (page, stage) => {
  const size = await page.evaluate(() => ({
    width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth,
    clipped: Array.from(document.querySelectorAll('#dialog[open], #today-content .log-fields, #today-content .log-row, #today-content .week-days'))
      .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
      .map(el => [el.className, el.scrollWidth, el.clientWidth])
  }));
  assert.ok(size.content <= size.width + 2, stage + ' has horizontal overflow ' + JSON.stringify(size));
  assert.deepEqual(size.clipped, [], stage + ' controls overflow ' + JSON.stringify(size));
};

async function openExercise(row) {
  const trigger = row.locator('.ex-trigger');
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  await visible(row.locator('[data-set-form]'));
}

async function startFriday(page) {
  await day(page, 4).click();
  await checkAttr(day(page, 4), 'aria-pressed', true);
  await today(page, 'start').click();
  const session = await active(page);
  assert.equal(session?.workoutId, 'fri');
  assert.ok(session.sessionId);
  await visible(page.locator('#elapsed'));
  await visible(article(page, 0).locator('[data-set-form]'));
  return session;
}

async function setGoal(page, n) {
  await today(page, 'goal').click();
  await dialog(page).locator('.goal-options label').nth(n-1).locator('span').click();
  await confirm(page);
  assert.equal(await read(page, 'gym_week_goal_v1'), n);
}

async function fullSession(page) {
  assert.equal(await page.locator('#today-content .week-day').count(), 7);
  assert.equal(await page.locator('#today-content .week-day[aria-current="date"]').count(), 1);
  assert.match(await heading(page), /0\s+из\s+3/);
  await setGoal(page, 1);
  assert.match(await heading(page), /0\s+из\s+1/);
  const initial = await startFriday(page);
  const first = article(page, 0);
  const tick = first.locator('.tick');
  const fill = (name, value) => field(first, name).fill(String(value));
  assert.equal(await first.locator('[data-set-form]').getAttribute('data-exercise-id'), 'fri1');

  await fill('weightKg', '1501');
  await fill('reps', 8);
  await submitSet(first);
  assert.equal((await sets(page)).length, 0, 'Invalid weight accepted');
  await fill('weightKg', '62,5');
  await field(first, 'effortType').selectOption('rir');
  await fill('effortValue', 0);
  await submitSet(first);
  const [record] = await sets(page);
  assert.ok(record);
  assert.deepEqual([record.sessionId, record.weightKg, record.reps, record.effortType, record.effortValue],
    [initial.sessionId, 62.5, 8, 'rir', 0]);
  assert.equal(await field(first, 'weightKg').inputValue(), '62.5');
  assert.equal(await field(first, 'effortType').inputValue(), 'rir');
  assert.equal(await field(first, 'effortValue').inputValue(), '0');
  await first.locator('[data-action="edit-set"]').click();
  await fill('weightKg', '65');
  await fill('reps', 10);
  await submitSet(first);
  const modified = await sets(page);
  assert.equal(modified.length, 1);
  assert.deepEqual([modified[0].id, modified[0].date, modified[0].weightKg, modified[0].reps],
    [record.id, record.date, 65, 10]);

  for (let i=0; i<3; i++) await submitSet(first);
  assert.deepEqual((await sets(page)).map(r => r.setNumber), [1,2,3,4]);
  await checkAttr(tick, 'aria-pressed', true);
  assert.deepEqual((await active(page)).checked, ['fri1']);
  await checkAttr(page.locator('#done-meter'), 'value', 1);
  console.log('  OK  Weight, decimal comma, RIR 0, edit, repeat and automatic completion');

  await openExercise(first);
  const remove = first.locator('[data-action="delete-set"]').nth(1);
  await remove.click();
  await cancel(page);
  assert.equal((await sets(page)).length, 4);
  await remove.click();
  await confirm(page);
  assert.deepEqual((await sets(page)).map(r => r.setNumber), [1,2,3]);
  await checkAttr(tick, 'aria-pressed', false);
  await tick.click();
  await checkAttr(tick, 'aria-pressed', true);
  await page.reload();
  await visible(page.locator('#elapsed'));
  assert.equal((await active(page)).sessionId, initial.sessionId);
  await checkAttr(tick, 'aria-pressed', true);
  await openExercise(first);
  assert.equal(await first.locator('.log-row').count(), 3);
  assert.equal(await field(first, 'reps').inputValue(), '10');
  assert.equal(await field(first, 'weightKg').inputValue(), '65');
  console.log('  OK  Cancel deletion, delete, manual check and recovery after reload');

  const plank = article(page, 6);
  await openExercise(plank);
  await checkAttr(plank.locator('[data-mode="time"]'), 'aria-pressed', true);
  await field(plank, 'minutes').fill('1');
  await field(plank, 'seconds').fill('15');
  await submitSet(plank);
  let timed = (await sets(page)).at(-1);
  assert.deepEqual([timed.exerciseId, timed.durationSec, timed.reps, timed.weightKg], ['fri7', 75, null, 0]);
  await plank.locator('[data-action="edit-set"]').click();
  await field(plank, 'seconds').fill('30');
  await submitSet(plank);
  assert.equal((await sets(page)).at(-1).durationSec, 90);
  await plank.locator('.tick').click();
  assert.deepEqual((await active(page)).checked, ['fri1', 'fri7']);

  await today(page, 'finish').click();
  const values = (await dialog(page).locator('.finish-grid b').allTextContents()).map(s => s.replace(/\s+/g,''));
  assert.equal(values[0], '2/8');
  assert.equal(values[1], '4');
  assert.equal(values[3], '1950кг');
  await cancel(page);
  assert.equal((await active(page)).sessionId, initial.sessionId);
  assert.equal((await history(page)).length, 0);
  const note = 'Спокойный темп. <b>Тест</b> & заметка';
  await today(page, 'finish').click();
  await field(dialog(page), 'note').fill(note);
  await confirm(page);
  await visible(page.locator('#view-schedule'));
  assert.equal(await active(page), null);
  const saved = await history(page);
  assert.equal(saved.length, 1);
  assert.deepEqual([saved[0].sessionId, saved[0].doneCount, saved[0].totalCount, saved[0].note],
                   [initial.sessionId, 2, 8, note]);
  assert.equal(saved[0].checkedNames.length, 2);
  assert.equal((await sets(page)).length, 4);
  await page.locator('#nav-today').click();
  assert.match(await heading(page), /1\s+из\s+1/);
  assert.match(await page.locator('.goal-label').textContent(), /Цель достигнута/);
  assert.equal(await page.locator('.week-day.trained[aria-current="date"]').count(), 1);
  console.log('  OK  Timed set, summary volume, note, finish and weekly goal');

  const next = await startFriday(page);
  assert.notEqual(next.sessionId, initial.sessionId);
  assert.equal(await field(first, 'weightKg').inputValue(), '65');
  assert.equal(await field(first, 'reps').inputValue(), '10');
  await submitSet(first);
  assert.equal((await sets(page)).length, 5);
  await today(page, 'discard').click();
  await cancel(page);
  assert.equal((await active(page)).sessionId, next.sessionId);
  await today(page, 'discard').click();
  await confirm(page);
  await visible(today(page, 'start'));
  assert.equal(await active(page), null);
  assert.deepEqual(await history(page), saved);
  assert.deepEqual((await sets(page)).map(s => s.sessionId), Array(4).fill(initial.sessionId));
  console.log('  OK  Prior session suggestions and discard without loss of completed data');
}

async function mobile(page) {
  await checkFit(page, 'Mobile dashboard');
  await setGoal(page, 4);
  await startFriday(page);
  const first = article(page, 0);
  await checkFit(page, 'Mobile active workout');
  await first.locator('[data-mode="time"]').click();
  await field(first, 'seconds').fill('45');
  await submitSet(first);
  assert.equal((await sets(page))[0].durationSec, 45);
  await first.locator('[data-action="edit-set"]').click();
  await checkFit(page, 'Mobile set editor');
  await first.locator('[data-mode="reps"]').click();
  await field(first, 'weightKg').fill('12,5');
  await field(first, 'reps').fill('8');
  await submitSet(first);
  const [result] = await sets(page);
  assert.deepEqual([result.durationSec, result.weightKg, result.reps], [null, 12.5, 8]);
  await today(page, 'finish').click();
  await checkFit(page, 'Mobile summary dialog');
  await field(dialog(page), 'note').fill('Тест на маленьком экране');
  await confirm(page);
  await page.locator('#nav-today').click();
  assert.match(await heading(page), /1\s+из\s+4/);
  await checkFit(page, 'Mobile after finish');
  console.log('  OK  Narrow width, conversion between seconds and reps, save on mobile');
}

async function legacy(page) {
  const start = await page.evaluate(() => {
    const started = Date.now() - 150000;
    const prev = { workoutId:'mon', started, checked:['mon1','mon1','obsolete'] };
    const plan = [
      {id:'mon1',name:'Жим <b>штанги</b>',sets:'4 × 8–10 повт',primary:['Грудь'],secondary:[],note:'Заметка'},
      {id:'mon2',name:'Жим гантелей',sets:'3 × 10',primary:[],secondary:[],note:''}
    ];
    localStorage.setItem('gym_workout_plan_v1', JSON.stringify({mon:plan}));
    localStorage.setItem('gym_session', JSON.stringify(prev));
    localStorage.setItem('gym_history', JSON.stringify([{id:1000,workoutId:'tue',date:'2020-01-10T10:00:00Z',doneCount:2,totalCount:8,elapsedMs:1000}]));
    return started;
  });
  await page.reload();
  await visible(page.locator('#elapsed'));
  const session = await active(page);
  assert.equal(session.sessionId, String(start));
  assert.deepEqual(session.checked, ['mon1']);
  await checkAttr(article(page,0).locator('.tick'), 'aria-pressed', true);
  assert.equal(await article(page,0).locator('.ex-main strong').textContent(), 'Жим <b>штанги</b>');
  assert.equal(await article(page,0).locator('.ex-main strong b').count(), 0);
  await visible(article(page,1).locator('[data-set-form]'));
  await today(page, 'discard').click();
  await confirm(page);
  assert.equal(await active(page), null);
  assert.equal((await history(page))[0].id, 1000);
  console.log('  OK  Legacy session ID, duplicate checks, edited plan, escaped text and old history');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  try {
    for (const [name, width, height, run] of [
      ['Desktop', 1366, 850, fullSession],
      ['Mobile', 360, 780, mobile],
      ['Legacy', 390, 844, legacy]
    ]) {
      console.log(name + ' ' + width + '×' + height);
      const context = await browser.newContext({
        viewport: { width, height }, locale: 'ru-RU', reducedMotion: 'reduce',
        isMobile: width < 600, hasTouch: width < 600
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', err => pageErrors.push(err.stack || err.message));
      page.setDefaultTimeout(5000);
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await visible(today(page,'start'));
        await run(page);
      } catch (error) {
        errors.push(name + ': ' + (error.stack || error.message));
        const diagnostic = await page.evaluate(() => ({
          currentView: document.querySelector('.view.active')?.id,
          dialog: document.querySelector('#dialog[open]')?.innerText,
          toast: document.querySelector('#toast')?.innerText,
          session: localStorage.getItem('gym_session')
        })).catch(() => null);
        console.error(name, error.message, diagnostic);
      } finally {
        errors.push(...pageErrors.map(item => name + ' pageerror: ' + item));
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('PASS  All Today scenarios');
})().catch(err => { console.error(err); process.exitCode = 1; });
