'use strict';
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || require('node:url').pathToFileURL(require('node:path').resolve(__dirname, '../gym-log-standalone.html')).href;


async function run(page, width) {
 const $=s=>page.locator(s);
 const click=s=>$(s).click();
 const nav=id=>click('#nav-'+id);
 const btn=name=>click('[data-plan="'+name+'"]');
 const weekday=id=>click('[data-weekday="'+id+'"]');
 const field=name=>$('#dialog[open] [name="'+name+'"]');
 const apply=()=>click('#dialog[open] form .btn-accent, #dialog[open] form .btn-danger');
 const cancel=()=>click('#dialog[open] form [data-dismiss]');
 const read=key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const program=async()=> (await read('gym_workout_plan_v1')).mon;
 const active=()=>read('gym_session');
 const sets=()=>read('gym_sets_v1');
 const history=()=>read('gym_history');
 const rows=$('.plan-item');
 const at=(i,action)=>rows.nth(i).locator('[data-plan="'+action+'"]');
 const catalogCard=$('.catalog-card[data-exercise="extra_db_bench"]');
 const step=name=>console.log(width+'  OK  '+name);
 const fit=async name=>{
   const info=await page.evaluate(()=>({
     viewport:document.documentElement.clientWidth, body:document.documentElement.scrollWidth,
     clips:[...document.querySelectorAll('#dialog[open],.plan-actions,.plan-item,.catalog-card,.history-entry,.history-detail,.set-log,.log-fields')].filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+3).map(el=>[el.className,el.clientWidth,el.scrollWidth])
   }));
   if(info.body>info.viewport+3 || info.clips.length) console.warn('OVERFLOW '+width+' '+name,info);
 };
 const exportBackup=async()=>{
   await click('.profile-shortcut');
   const [download]=await Promise.all([page.waitForEvent('download',{timeout:4500}),click('#backup-download')]);
   assert.match(download.suggestedFilename(),/^gym-log-\d{4}-\d{2}-\d{2}\.json$/);
   const stream=await download.createReadStream();
   const chunks=[];
   for await (const chunk of stream) chunks.push(chunk);
   const backup=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   assert.equal(backup.app,'gym-log');
   for(const [key,value] of Object.entries(backup.data)) assert.deepEqual(value,await read(key),key);
   return backup;
 };
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await nav('schedule');
 await weekday('mon');
 assert.equal(await $('[data-weekday]').count(),6);
 assert.equal(await rows.count(),7);
 assert.ok(await at(0,'up').isDisabled());
 assert.ok(await at(6,'down').isDisabled());
 await fit('schedule');

 await btn('create');
 await field('name').fill('Отжимания «А» <b>тест</b>');
 await field('sets').fill('2 × 12');
 await field('primary').fill('Грудь, Трицепс');
 await field('secondary').fill('Кор');
 await field('note').fill('Шаблон & заметка');
 await fit('create');
 await apply();
 const created=(await program()).at(-1);
 assert.ok(created.id.startsWith('custom-'));
 assert.deepEqual(created.primary,['Грудь','Трицепс']);
 assert.equal(await rows.count(),8);
 assert.equal(await rows.last().locator('.plan-info strong b').count(),0);
 await at(7,'up').click();
 assert.equal((await program())[6].id,created.id);
 await at(6,'down').click();
 assert.equal((await program())[7].id,created.id);
 await at(7,'edit').click();
 assert.equal(await field('note').inputValue(),created.note);
 await field('name').fill('Отжимания — разминка');
 await field('sets').fill('2 × 15');
 await apply();
 const updated=(await program()).at(-1);
 assert.equal(updated.id,created.id);
 assert.equal(updated.name,'Отжимания — разминка');
 assert.equal(updated.sets,'2 × 15');
 await at(7,'remove').click(); await cancel();
 assert.equal((await program()).length,8);
 await at(7,'remove').click(); await apply();
 assert.equal((await program()).length,7);
 step('create/edit, move up/down, remove/cancel, escaped title');

 await click('.plan-add [data-view="catalog"]');
 await $('#catalog-search').fill('лежа гантелей жим');
 await catalogCard.locator('.catalog-star').click();
 await click('.catalog-favorites');
 assert.equal(await $('.catalog-card').count(),1);
 assert.deepEqual(await read('gym_favorites_v1'),['extra_db_bench']);
 await catalogCard.locator('[data-catalog-action="add"]').click();
 assert.equal(await field('day').inputValue(),'mon');
 await field('sets').fill('1 × 10');
 await apply();
 assert.equal((await program()).at(-1).id,'extra_db_bench');
 await catalogCard.locator('[data-catalog-action="add"]').click();
 assert.ok(await field('day').locator('option[value="mon"]').evaluate(option=>option.disabled));
 await page.keyboard.press('Escape');
 await nav('schedule');
 assert.equal(await rows.count(),8);
 await at(7,'up').click();
 assert.equal((await program())[6].id,'extra_db_bench');
 await page.reload();
 await nav('schedule'); await weekday('mon');
 assert.equal(await rows.nth(6).locator('.plan-info strong').textContent(),'Жим гантелей лёжа');
 assert.equal(await rows.nth(6).locator('.plan-info span').textContent(),'1 × 10');
 step('catalogue, e/ё, favourite, duplicate prevention, plan persistence');
 await btn('start');
 const session=await active();
 assert.equal(session.workoutId,'mon');
 await nav('schedule'); await weekday('fri');
 assert.match(await $('[data-plan="start"]').textContent(),/К тренировке/);
 await btn('start');
 assert.deepEqual(await active(),session);
 assert.ok(await $('#view-today').isVisible());
 step('start and resume without replacing running session');
 await nav('catalog');
 await $('#catalog-search').fill('жим гантелей лежа');
 await catalogCard.locator('.set-log summary').click();
 await catalogCard.locator('[name="weightKg"]').fill('20,5');
 await catalogCard.locator('[name="reps"]').fill('10');
 await fit('catalogue set');
 await catalogCard.locator('.set-add-btn').click();
 assert.equal((await sets()).length,1);
 assert.equal((await sets())[0].exerciseId,'extra_db_bench');
 assert.equal((await sets())[0].sessionId,session.sessionId);
 await nav('today');
 const bench=$('.exercise[data-index="6"]');
 assert.match(await bench.locator('.logged').textContent(),/1 подход/);
 const auto=await bench.locator('.tick').getAttribute('aria-pressed');
 assert.equal(auto,'true','Auto-completion must also work from the catalogue');
 assert.deepEqual((await active()).checked,['extra_db_bench']);
 await nav('schedule'); await weekday('mon');
 assert.ok(await $('.plan-alert').isVisible());
 await at(6,'down').click();
 assert.equal((await program())[7].id,'extra_db_bench');
 await btn('start');
 assert.equal(await $('.exercise[data-index="7"] .tick').getAttribute('aria-pressed'),'true');
 await $('.hero [data-today="finish"]').click();
 const note='Готово <b>проверка</b> & прогресс';
 await field('note').fill(note); await apply();
 assert.equal(await active(),null);
 assert.equal((await history()).length,1);
 assert.equal(await $('.history-note').textContent(),note);
 assert.equal(await $('.history-note b').count(),0);
 assert.match(await $('.history-summary').textContent(),/205 кг/);
 assert.match(await $('.history-movement').textContent(),/20,5 кг × 10/);
 await fit('history');
 await click('.save-best');
 assert.equal(await $('#record-weight').inputValue(),'20.5');
 assert.equal(await $('#record-reps').inputValue(),'10');
 await apply();
 assert.equal(await $('.save-best').count(),0);
 assert.equal((await read('gym_achievements_v1')).length,1);
 step('catalogue set, active reorder, finish, history volume and note escaping');
 const backup=await exportBackup();
 assert.equal(backup.data.gym_history.length,1);
 assert.equal(backup.data.gym_workout_plan_v1.mon.at(-1).id,'extra_db_bench');
 assert.equal(backup.data.gym_sets_v1.length,1);
 await nav('schedule'); await btn('history'); await click('[data-resume="mon"]');
 assert.equal(await $('[data-weekday="mon"]').getAttribute('aria-pressed'),'true');
 await at(7,'remove').click(); await apply();
 await btn('history');
 assert.match(await $('.history-movement').textContent(),/Жим гантелей лёжа/);
 await btn('clear'); await cancel();
 assert.equal((await history()).length,1);
 await btn('clear'); await apply();
 assert.deepEqual(await history(),[]);
 assert.ok(await $('.history-empty').isVisible());
 assert.equal((await sets()).length,1);
 const post=await exportBackup();
 assert.deepEqual(post.data.gym_history,[]);
 assert.equal(post.data.gym_sets_v1.length,1);
 assert.equal(post.data.gym_workout_plan_v1.mon.length,7);
 assert.deepEqual(post.data.gym_favorites_v1,['extra_db_bench']);
 step('export, reopen plan, keep historical sets, cancel/confirm clear and re-export');

 // Changing the active plan must never leave dangling checked IDs or erase logs.
 await nav('schedule'); await weekday('mon'); await btn('start');
 const running=await active();
 const row=$('.exercise[data-index="0"]');
 await row.locator('[name="weightKg"]').fill('35');
 await row.locator('[name="reps"]').fill('8');
 await row.locator('.set-add-btn').click();
 await row.locator('.tick').click();
 assert.deepEqual((await active()).checked,['mon1']);
 await nav('schedule'); await weekday('mon');
 await at(0,'remove').click(); await apply();
 assert.deepEqual((await active()).checked,[]);
 assert.equal((await sets()).at(-1).sessionId,running.sessionId);
 const ongoing=await exportBackup();
 assert.equal(ongoing.data.gym_session.sessionId,running.sessionId);
 assert.equal(ongoing.data.gym_sets_v1.length,2);
 await nav('today');
 await $('.hero [data-today="discard"]').click();
 await apply();
 assert.equal((await sets()).length,1);
 assert.equal(await active(),null);
 await nav('schedule'); await weekday('mon');
 for(let i=0;i<6;i++) {await at(0,'remove').click(); await apply();}
 assert.equal((await program()).length,0);
 assert.ok(await $('[data-plan="start"]').isDisabled());
 await nav('today'); await $('.week-day[data-day="0"]').click();
 await click('.hero [data-today="edit"]');
 assert.equal(await rows.count(),0);
 await btn('create');
 await field('name').fill('Изометрическая планка');
 await field('sets').fill('2 × 30 сек');
 await apply();
 assert.equal(await rows.count(),1);
 await btn('start');
 assert.equal((await active()).workoutId,'mon');
 assert.ok(await $('.exercise [name="seconds"]').isVisible());
 step('active deletion, export running session, cancellation, empty plan and rebuild');
}

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const errors=[];
 try{
   for(const width of [1366,360]) {
     const context=await browser.newContext({locale:'ru-RU',viewport:{width,height:820},reducedMotion:'reduce',isMobile:width<600,hasTouch:width<600,acceptDownloads:true});
     const page=await context.newPage();
     page.setDefaultTimeout(4500);
     page.on('pageerror',err=>errors.push('pageerror '+err.stack));
     try{await run(page,width);}
     catch(err) {
       errors.push(width+' '+err.stack);
       console.error('ERROR',await page.evaluate(()=>({view:document.querySelector('.view.active')?.id,toast:document.querySelector('#toast')?.innerText,dialog:document.querySelector('#dialog[open]')?.innerText})).catch(()=>null));
     }
     finally{await context.close();}
   }
 }finally{await browser.close();}
 if(errors.length) throw new Error(errors.join('\n'));
 console.log('PASS schedule');
})().catch(err=>{console.error(err);process.exitCode=1;});
