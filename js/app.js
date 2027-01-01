import { icon, showToast } from './core/ui.js';
import { loadSession, currentSession } from './core/diary.js';
import { renderToday, initTraining, resetDay } from './features/training.js';
import { renderSchedule, initSchedule } from './features/schedule.js';
import { initProfile, renderProfile } from './features/profile.js';
import { initSetLog } from './features/set-log.js';
import { initCatalog, renderCatalog } from './features/catalog.js';
import { initProgressPage, renderProgressPage } from './features/progress.js';
import { initTheme } from './features/theme.js';
import { initClock } from './features/clock.js';

const views = { today: 'Сегодня', schedule: 'Расписание', catalog: 'Каталог', progress: 'Прогресс', timer: 'Таймер' };
const renderers = { today: renderToday, schedule: renderSchedule, catalog: renderCatalog, profile: renderProfile, progress: renderProgressPage, timer: () => {} };
let current = 'today';

export function switchView(view, options = {}) {
  if (!Object.hasOwn(renderers, view)) return;
  current = view;
  document.querySelectorAll('.view').forEach(section => {
    section.hidden = section.id !== 'view-' + view;
    section.classList.toggle('active', !section.hidden);
  });
  document.querySelectorAll('[data-view]').forEach(button => {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  document.getElementById('nav-today').classList.toggle('live', !!currentSession());
  renderers[view](options);
  document.title = (views[view] || 'Профиль') + ' — GYM LOG';
  if (!options.keepScroll) window.scrollTo(0, 0);
}

Object.assign(window, { switchView, showToast });
document.querySelector('.nav').innerHTML = Object.entries(views).map(([id,label]) => `
  <button type="button" class="nav-btn" id="nav-${id}" data-view="${id}">${icon(id, 19)}<span>${label}</span></button>`).join('');
document.querySelector('.profile-shortcut').innerHTML = icon('user', 21);
document.getElementById('dialog').addEventListener('close', () => {
  const toast = document.getElementById('toast');
  if (toast && !document.getElementById('dialog').open) document.body.append(toast);
});
document.addEventListener('click', event => {
  const button = event.target.closest('[data-view]');
  if (!button) return;
  if (button.dataset.view === 'today') resetDay();
  switchView(button.dataset.view);
});

initTheme();
loadSession();
initProfile();
initSetLog(document.getElementById('today-content'));
initCatalog();
initProgressPage();
initClock();
initSchedule();
initTraining();
switchView('today');

if ('serviceWorker' in navigator && location.protocol !== 'file:' && document.querySelector('link[rel=manifest]')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Офлайн-кэш недоступен', error));
  });
}

let dateStamp = new Date().toDateString();
function checkDate() {
  const today = new Date().toDateString();
  if (today === dateStamp) return;
  dateStamp = today;
  resetDay();
  if (current === 'today' && !currentSession()) renderToday();
}
document.addEventListener('visibilitychange', checkDate);
setInterval(checkDate, 60000);

let syncTask;
window.addEventListener('storage', event => {
  if (!['gym_session','gym_workout_plan_v1','gym_history','gym_sets_v1', null].includes(event.key)) return;
  clearTimeout(syncTask);
  syncTask = setTimeout(() => {
    loadSession();
    if (['schedule', 'today', 'catalog'].includes(current)) switchView(current, { keepScroll: true });
  }, 50);
});
