'use strict';

// Temporary browser contexts only. Set GYM_TEST_SHOTS=1 for optional previews in tests/.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = process.argv[2] || require('node:url').pathToFileURL(require('node:path').resolve(__dirname, '../gym-log-standalone.html')).href;


let failures = 0;
async function smoke(browser, mobile) {
  const viewport = mobile ? { width: 360, height: 780 } : { width: 1440, height: 960 };
  const ctx = await browser.newContext({
    viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1,
    locale: 'ru-RU', reducedMotion: 'reduce', acceptDownloads: true
  });
  const page = await ctx.newPage();
  const tag = mobile ? 'mobile' : 'desktop';
  const $ = sel => page.locator(sel);
  const click = sel => $(sel).click();
  const fill = (sel, v) => $(sel).fill(String(v));
  const read = key => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const log = (...args) => console.log('[' + tag + ']', ...args);
  let group = 'startup';
  const error = (...args) => { ++failures; console.error('[' + tag + '/' + group + ']', ...args); };
  page.setDefaultTimeout(4500);
  page.setDefaultNavigationTimeout(12000);
  page.on('pageerror', e => error('pageerror', e.stack || e.message));
  page.on('console', m => { if (m.type() === 'error') error('console', m.text().slice(0,300)); });
  page.on('requestfailed', r => {
    if (r.failure()?.errorText !== 'net::ERR_ABORTED') error('request', r.url().slice(0,140), r.failure());
  });
  page.on('dialog', async d => {
    error('Unexpected native dialog', d.message());
    await d.dismiss();
  });

  async function checkLayout(name) {
    const problems = await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const width = document.documentElement.clientWidth;
      const issues = [];
      if (document.documentElement.scrollWidth > width + 1) issues.push('page width ' + document.documentElement.scrollWidth + ' > ' + width);
      const controls = 'button, .panel, .catalog-card, input:not([type=hidden]), select, .pr-row, details, dialog[open], .clock-digits';
      for (const el of document.querySelectorAll(controls)) {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height || el.closest('[hidden]') || el.closest('dialog:not([open])')) continue;
        const key = el.id || el.className || el.getAttribute('name') || el.tagName;
        if (rect.left < -2 || rect.right > width + 2)
          issues.push(key + ' outside viewport ' + [rect.left,rect.right].map(Math.round).join('..'));
        if (el.matches('button, .clock-digits, .pr-row') && el.scrollWidth > el.clientWidth + 3)
          issues.push(key + ' overflow ' + el.scrollWidth + ' > ' + el.clientWidth);
      }
      return [...new Set(issues)].slice(0,10);
    });
    if (problems.length) error('Layout ' + name, problems);
    if (process.env.GYM_TEST_SHOTS) {
      await page.screenshot({path: path.join(__dirname, tag + '-' + name + '.png'), animations:'disabled'});
    }
  }

  async function go(view) {
    const target = view === 'profile' ? '.profile-shortcut[data-view="profile"]' : '.nav [data-view="' + view + '"]';
    await click(target);
    await $('#view-' + view).waitFor({state:'visible'});
  }

  async function step(name, work) {
    group = name;
    const before = failures;
    try {
      await work();
      if (failures === before) log('OK',name);
      else log('Finished',name);
    } catch (e) {
      error(e.stack || e.message);
      try {
        log('toast:', (await $('#toast').textContent({timeout:500}))?.slice(0,120));
        if (process.env.GYM_TEST_SHOTS) await page.screenshot({path:path.join(__dirname,tag + '-error-' + name + '.png')});
      } catch {}
      await page.reload({waitUntil:'domcontentloaded'});
    }
  }

  try {
    await page.goto(url, {waitUntil:'load'});
    await $('.nav [data-view="catalog"]').waitFor({state:'visible'});

    await step('catalog', async () => {
      await go('catalog');
      const cards = $('.catalog-card');
      const count = await cards.count();
      assert.ok(count > 3, 'Initial catalogue should include multiple cards');
      await checkLayout('catalog');
      await click('[data-catalog-action="more"]');
      assert.ok(await cards.count() > count, 'Show more did not expand the catalogue');
      await fill('#catalog-search','УпражнениеКоторогоНет6789');
      assert.equal(await cards.count(),0);
      assert.match(await $('#catalog-count').innerText(),/^0 /);
      await click('[data-catalog-action="reset"]');
      const category = await $('#catalog-category').selectOption({index:1});
      assert.ok(category[0] !== 'all' && await cards.count() > 0);
      await $('#catalog-category').selectOption('all');
      await fill('#catalog-search','ЖИМ   лежа');
      assert.ok(await cards.count() > 0, 'Search must normalize ё/е, case and spaces');
      const id = await cards.first().getAttribute('data-exercise');
      await cards.first().locator('.catalog-star').click();
      await fill('#catalog-search','');
      await click('[data-catalog-action="filter"]');
      assert.equal(await cards.count(),1);
      assert.equal(await cards.first().getAttribute('data-exercise'),id);
      await page.reload();
      await go('catalog');
      await click('[data-catalog-action="filter"]');
      assert.equal(await cards.first().getAttribute('data-exercise'),id);
      await click('[data-catalog-action="filter"]');
    });

    await step('timer', async () => {
      await go('timer');
      await checkLayout('timer');
      const start = '#view-timer [data-clock="start"]';
      const reset = '#view-timer [data-clock="reset"]';
      await click('#view-timer [data-clock-preset="30"]');
      assert.equal(await $('#view-timer [data-timer-digits]').innerText(),'00:30');
      await click(start);
      await click(start);
      assert.equal(await $('[data-timer-state]').innerText(),'Пауза');
      const paused = await $('#view-timer [data-timer-digits]').innerText();
      await page.reload();
      await go('timer');
      assert.equal(await $('[data-timer-state]').innerText(),'Пауза');
      assert.equal(await $('#view-timer [data-timer-digits]').innerText(),paused);
      await click(start);
      assert.equal(await $('[data-timer-state]').innerText(),'Осталось');
      await click(reset);
      await fill('[data-unit="2"]',60);
      assert.ok(await $(start).isDisabled(), 'Invalid duration must disable Start');
      await fill('[data-unit="2"]',1);
      await click(start);
      await page.waitForFunction(() => document.querySelector('[data-timer-state]').textContent === 'Время вышло');
      assert.equal(await $('#view-timer [data-timer-digits]').innerText(),'00:00');
      await click(reset);
      await click('.brand[data-view="today"]');
      const widget = $('#rest-timer');
      if (await widget.isVisible()) {
        await click('#rest-timer [data-clock-preset="90"]');
        await click('#rest-timer [data-clock="start"]');
        await click('#rest-timer [data-clock="open"]');
        assert.equal(await $('[data-timer-state]').innerText(),'Осталось');
        await click(reset);
        assert.equal(await $('#view-timer [data-timer-digits]').innerText(),'01:30');
      }
    });

    await step('stopwatch', async () => {
      await go('timer');
      const start = '[data-clock="watch"]';
      const lap = '[data-clock="lap"]';
      await click(start);
      await page.waitForFunction(() => document.querySelector('[data-watch-digits]').textContent !== '00:00.00');
      await click(lap);
      await click(lap);
      await click(start);
      assert.equal(await $('.clock-laps tbody tr').count(),2);
      const value = await $('[data-watch-digits]').innerText();
      await page.reload();
      await go('timer');
      assert.equal(await $('[data-watch-digits]').innerText(),value);
      assert.equal(await $('.clock-laps tbody tr').count(),2);
      await checkLayout('laps');
      await click(lap);
      assert.equal(await $('[data-watch-digits]').innerText(),'00:00.00');
      assert.equal(await $('.clock-laps tbody tr').count(),0);
    });

    await step('profile', async () => {
      await go('profile');
      await fill('#profile-name','Илья & Анна');
      await fill('#profile-age',17);
      await fill('#profile-height',180);
      await fill('#profile-weight',78.5);
      await fill('#profile-goal',75);
      assert.equal(await $('.bmi-meter').count(),0);
      await fill('#profile-age',30);
      assert.equal(await $('.bmi-meter').count(),1);
      assert.match(await $('.bmi-score strong').innerText(),/24[,.]2/);
      await click('#profile-form [type="submit"]');
      assert.equal((await read('gym_profile_v1')).weightKg,78.5);
      assert.equal((await read('gym_body_weight_history_v1')).length,1);
      await checkLayout('profile');
    });

    await step('measurement', async () => {
      await go('progress');
      const date = '#bodyweight-form [name="date"]';
      const weight = '#bodyweight-form [name="weightKg"]';
      const save = '#bodyweight-form [type="submit"]';
      const today = await $(date).inputValue();
      const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0,10);
      await fill(date,yesterday);
      await fill(weight,79);
      await click(save);
      assert.equal((await read('gym_profile_v1')).weightKg,78.5);
      assert.equal(await $('#chart-body').count(),1);
      await fill(weight,78);
      await click(save);
      const weights = await read('gym_body_weight_history_v1');
      assert.equal(weights.length,2,'Same-day entry must replace previous value');
      assert.equal(weights.at(-1).weightKg,78);
      await go('profile');
      assert.equal(await $('#profile-weight').inputValue(),'78');
      await go('progress');
      await checkLayout('progress');
    });

    await step('records', async () => {
      await go('progress');
      const submit = '#achievement-form [type="submit"]';
      const add = '[data-achievement-action="add"]';
      await click(add);
      await fill('#record-exercise','Жим лёжа');
      await fill('#record-weight',0);
      await click(submit);
      assert.match(await $('.pr-error').innerText(),/повторений/);
      await fill('#record-weight',80.5);
      await fill('#record-reps',8);
      await fill('#record-note','Тест <b>техника</b>');
      await checkLayout('record-editor');
      await click(submit);
      assert.equal(await $('.pr-row').count(),1);
      assert.equal(await $('.pr-name p').innerText(),'Тест <b>техника</b>');
      await click('[data-achievement-action="edit"]');
      assert.equal(await $('#record-weight').inputValue(),'80.5');
      await fill('#record-weight',85);
      await click(submit);
      await click(add);
      await fill('#record-exercise','Жим  лежа');
      await fill('#record-weight',82);
      await fill('#record-reps',10);
      await click(submit);
      assert.equal(await $('.pr-row').count(),2);
      assert.equal(await $('.pr-symbol.best').count(),1);
      assert.match(await $('.pr-row:has(.pr-symbol.best) .pr-value').innerText(),/85/);
      await checkLayout('records');
      await $('.pr-row:not(:has(.best)) [data-achievement-action="delete"]').click();
      await click('#dialog[open] .btn-danger');
      assert.equal((await read('gym_achievements_v1')).length,1);
      await page.reload();
      await go('progress');
      assert.match(await $('.pr-row .pr-value').innerText(),/85/);
    });

    await step('catalog-log', async () => {
      await click('.brand[data-view="today"]');
      const start = $('#today-content').getByRole('button',{name:/начать тренировку/i}).first();
      if (await start.isVisible()) {
        await start.click();
      } else {
        // Fresh context without a planned workout. Exercise legacy-session restore instead.
        log('Using a legacy session fixture');
        await page.evaluate(() => {
          const started = Date.now();
          localStorage.setItem('gym_session',JSON.stringify({sessionId:String(started),workoutId:'mon',started,checked:[]}));
        });
        await page.reload();
      }
      await go('catalog');
      await fill('#catalog-search','жим лежа');
      const card = $('.catalog-card').first();
      const field = name => card.locator('[name="' + name + '"]');
      await card.locator('.set-log summary').click();
      await card.locator('[data-mode="reps"]').click();
      await field('weightKg').fill('75,5');
      await field('reps').fill('6');
      await field('effortType').selectOption('rir');
      await field('effortValue').fill('0');
      await card.locator('.set-add-btn').click();
      const sets = await read('gym_sets_v1');
      assert.equal(sets[0].weightKg,75.5);
      assert.equal(sets[0].effortValue,0);
      await card.locator('[data-action="edit-set"]').click();
      await field('reps').fill('7');
      await card.locator('.set-add-btn').click();
      assert.equal((await read('gym_sets_v1'))[0].reps,7);
      await card.locator('[data-mode="time"]').click();
      await field('weightKg').fill('0');
      await field('minutes').fill('1');
      await field('seconds').fill('30');
      await card.locator('.set-add-btn').click();
      assert.equal((await read('gym_sets_v1'))[1].durationSec,90);
      await checkLayout('catalog-log');
      await go('progress');
      const plot = $('#load-progress-chart');
      await plot.locator('[data-chart-key="durationSec"]').click();
      assert.match(await plot.locator('.chart-figure strong').innerText(),/90/);
      await plot.locator('[data-chart-key="reps"]').click();
      await plot.locator('summary').click();
      await plot.locator('[data-result]').click();
      assert.equal(await $('#record-reps').inputValue(),'7');
      assert.equal(await $('#record-weight').inputValue(),'75.5');
      await click('#achievement-form [type="submit"]');
      assert.equal((await read('gym_achievements_v1')).length,2);
      await checkLayout('progress-log');
    });

    await step('backup', async () => {
      await go('profile');
      const [download] = await Promise.all([page.waitForEvent('download'), click('#backup-download')]);
      const stream = await download.createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);
      const snapshot = JSON.parse(buffer.toString('utf8'));
      assert.equal(snapshot.app,'gym-log');
      assert.equal(snapshot.data.gym_profile_v1.weightKg,78);
      assert.equal(snapshot.data.gym_achievements_v1.length,2);
      const load = bytes => $('#backup-input').setInputFiles({name:'gym-test.json',mimeType:'application/json',buffer:bytes});
      await load(Buffer.from('{}'));
      await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('не подходит'));
      await fill('#profile-name','Изменённое имя');
      await click('#profile-form [type="submit"]');
      assert.equal((await read('gym_profile_v1')).name,'Изменённое имя');
      await load(buffer);
      await $('#dialog[open] .btn-danger').waitFor();
      await Promise.all([page.waitForEvent('load'),click('#dialog[open] .btn-danger')]);
      await go('profile');
      assert.equal(await $('#profile-name').inputValue(),snapshot.data.gym_profile_v1.name);
      assert.deepEqual(await read('gym_sets_v1'),snapshot.data.gym_sets_v1);
      assert.deepEqual(await read('gym_achievements_v1'),snapshot.data.gym_achievements_v1);
    });

    await step('light-layout', async () => {
      await click('#theme-toggle');
      await page.reload();
      assert.equal(await $('html').getAttribute('data-theme'),'light');
      if (mobile) await page.setViewportSize({width:320,height:680});
      for (const view of ['catalog','progress','timer','profile']) {
        await go(view);
        await checkLayout('light-' + view);
      }
    });
  } catch (e) {
    error(e.stack || e.message);
  } finally {
    await ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try { await Promise.all([smoke(browser,false),smoke(browser,true)]); }
  finally { await browser.close(); }
  console.log('Extra checks finished, errors:',failures);
  if (failures) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
