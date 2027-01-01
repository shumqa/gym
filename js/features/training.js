import { WORKOUT_DATA, DAY_TO_WORKOUT, DAY_NAMES, MONTH_NAMES } from '../data/workouts.js';
import { readJSON, writeJSON } from '../core/storage.js';
import { currentSession, startSession, formatTime, loadHistory, titles, setChecked,
  activeSets, finishSession, discardSession, storageError } from '../core/diary.js';
import { icon, plural, escapeHTML as esc, equipmentImage, openDialog, confirmDialog, showToast } from '../core/ui.js';
import { renderSetLogger } from './set-log.js';
import { bestRecords, openRecordEditor } from './achievements.js';
import { mountRestTimer, attachRestControl } from './clock.js';

const GOAL = 'gym_week_goal_v1';
const countExercises = n => `${n} ${plural(n, ['упражнение','упражнения','упражнений'])}`;
const countSets = n => `${n} ${plural(n, ['подход','подхода','подходов'])}`;
const dates = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const goalValue = () => {
  const value = readJSON(GOAL, 3);
  return Number.isInteger(value) && value >= 1 && value <= 7 ? value : 3;
};
const dayIndex = () => (new Date().getDay() + 6) % 7;
let selected = dayIndex();
let ticker, root;
export const resetDay = () => { selected = dayIndex(); };
export const getActiveSessionContext = currentSession;

function dateFor(index) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + index - ((d.getDay() + 6) % 7));
  return d;
}
function dateName(day) {
  return `${DAY_NAMES[day.getDay()]}, ${day.getDate()} ${MONTH_NAMES[day.getMonth()]}`;
}
function workout() {
  return WORKOUT_DATA[currentSession()?.workoutId ?? DAY_TO_WORKOUT[dateFor(selected).getDay()]];
}

function weekPanel() {
  const goal = goalValue();
  const days = dates.map((_, i) => dateFor(i));
  const history = loadHistory();
  const tally = new Map();
  for (const item of history) {
    const key = new Date(item.date).toDateString();
    tally.set(key, (tally.get(key) || 0) + 1);
  }
  const done = days.reduce((sum, d) => sum + (tally.get(d.toDateString()) || 0), 0);
  const completed = done >= goal;
  const cal = days.map((d, index) => {
    const count = tally.get(d.toDateString()) || 0;
    const label = dateName(d) + ' · ' + titles[DAY_TO_WORKOUT[d.getDay()]];
    return `<button class="week-day ${count ? 'trained' : ''}" data-day="${index}" title="${label}"
      aria-label="${label}${count ? ', тренировок: ' + count : ''}" aria-pressed="${index === selected}" ${index === dayIndex() ? 'aria-current="date"' : ''}>
      <span>${dates[index]}</span><b>${d.getDate()}</b></button>`;
  }).join('');
  return `<section class="week panel">
    <div class="side-head"><h2>${icon('calendar',21)} Моя неделя</h2><button class="icon-btn" data-view="schedule" title="Открыть расписание" aria-label="Открыть расписание">${icon('arrow-up-right')}</button></div>
    <div class="week-days">${cal}</div>
    <div class="week-goal">
      <div class="goal-ring" aria-hidden="true">
        <svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="35" pathLength="100"/><circle cx="40" cy="40" r="35" pathLength="100" stroke-dasharray="${Math.min(done / goal * 100, 100)} 100"/></svg>
        ${icon(completed ? 'check' : 'flame', 30)}
      </div>
      <div class="goal-label"><span>${completed ? 'Цель достигнута' : 'Цель на неделю'}</span><strong>${done} из ${goal} ${goal === 1 ? 'тренировки' : 'тренировок'}</strong></div>
      <button class="icon-btn goal-edit" data-today="goal" title="Изменить цель" aria-label="Изменить цель на неделю">${icon('edit',16)}</button>
    </div>
  </section>`;
}

function editGoal() {
  const current = goalValue();
  openDialog('Цель на неделю', `<form><p>Сколько тренировок планируешь за неделю?</p>
    <div class="goal-options">${dates.map((_, i) => `<label><input type="radio" name="goal" value="${i+1}" ${current === i+1 ? 'checked' : ''}><span>${i+1}</span></label>`).join('')}</div>
    <button class="btn btn-accent">Сохранить цель</button></form>`, (data, form, dialog) => {
    if (!writeJSON(GOAL, Number(data.get('goal')))) return storageError();
    dialog.close();
    root.querySelector('.week').outerHTML = weekPanel();
    showToast('Цель обновлена');
  });
}

function recordsPanel() {
  const records = bestRecords().slice(0, 3);
  return `<section class="panel records">
    <div class="side-head"><h2>${icon('trophy',21)} Личные рекорды</h2><button class="icon-btn" data-view="progress" title="Открыть прогресс" aria-label="Все рекорды">${icon('arrow-up-right')}</button></div>
    ${records.length ? `<ul>${records.map(r => `<li><span>${esc(r.exercise)}</span><b>${r.weight ? r.weight.toLocaleString('ru')+' кг'+(r.reps ? ' × '+r.reps : '') : r.reps+' повт.'}</b></li>`).join('')}</ul>`
      : '<p>Запиши первый результат, чтобы следить за своими достижениями.</p>'}
    <button class="btn btn-outline" data-today="record">${icon('plus',18)} Добавить рекорд</button>
  </section>`;
}

function plannedSets(ex) {
  const match = ex.sets.match(/^\s*(\d{1,2})\s*(?:[xх×*]|подх)/i);
  return match ? Number(match[1]) : 1;
}

// Duration is an estimate based on planned sets plus explicit cardio blocks.
function planSummary(exercises) {
  let total = 0, minutes = 0;
  exercises.forEach(ex => {
    const n = plannedSets(ex);
    const duration = ex.sets.match(/^\s*(\d+)(?:[–-](\d+))?\s*мин/);
    if (duration) minutes += (Number(duration[1]) + Number(duration[2] || duration[1])) / 2;
    else minutes += n * 2.5;
    total += n;
  });
  const time = Math.max(5, Math.round(minutes / 5) * 5);
  return `<div class="hero-meta"><span>${icon('dumbbell',18)}${countExercises(exercises.length)}</span>
    ${total ? `<span>${icon('layers',17)}${countSets(total)}</span><span title="Оценка продолжительности">${icon('clock',17)}≈ ${time} мин</span>` : ''}
  </div>`;
}

function hero(w, session) {
  const preview = !session && selected !== dayIndex();
  const date = dateFor(selected);
  const count = w.exercises.length;
  const done = session?.checked.size || 0;
  const title = titles[w.id].replace('+', '<span>+</span>');
  return `<section class="hero ${session ? 'in-session' : ''} ${titles[w.id].length > 10 ? 'long-title' : ''}">
    <div class="hero-date">${session ? '<i></i> Тренировка идёт' : icon('calendar',16) + dateName(date)}</div>
    <h1>${title}</h1>
    ${session ? `<div class="running-status">
      <strong id="elapsed">${formatTime(Date.now() - session.started)}</strong>
      <div><span id="completed-count">${done} из ${count} выполнено</span><progress id="done-meter" max="${count || 1}" value="${done}"></progress></div>
      </div>
      <div class="hero-actions"><button class="btn main-cta" data-today="finish">${icon('check')} Завершить</button>
        <button class="hero-secondary" data-today="discard">Отменить</button></div>` :
    `${planSummary(w.exercises)}
      <div class="hero-actions">
        <button class="btn main-cta" data-today="${count ? 'start' : 'edit'}">${icon(count ? 'play' : 'plus',18)} ${count ? 'Начать тренировку' : 'Добавить упражнения'}</button>
        ${preview ? '<button class="hero-secondary" data-view="today">Сегодня</button>' : ''}
      </div>`}
  </section>`;
}

function row(ex, index, session, sets) {
  const checked = !!session?.checked.has(ex.id);
  const short = ex.sets.replace(/ повт\.?$/, '');
  const muscles = ex.primary.join(' · ') || ex.secondary.join(' · ');
  const completed = sets.filter(s => s.exerciseId === ex.id).length;
  return `<article class="exercise ${checked ? 'done' : ''}" data-index="${index}">
    <div class="ex-line">
      ${session ? `<button class="tick" data-today="check" aria-pressed="${checked}" aria-label="Выполнено — ${esc(ex.name)}">${icon('check',16)}</button>`
        : `<span class="ex-num">${String(index + 1).padStart(2, '0')}</span>`}
      <button class="ex-trigger" data-today="expand" aria-controls="exercise-${index}" aria-expanded="false">
        ${equipmentImage(ex)}
        <span class="ex-main"><strong>${esc(ex.name)}</strong>
        <span class="ex-muscles">${esc(muscles)}</span></span>
        <span class="ex-plan"><b>${esc(short)}</b>${session ? `<small class="logged">${completed ? countSets(completed) : 'Записать'}</small>` : ''}</span>
        ${icon('chevronDown',19)}
      </button>
    </div>
    <div id="exercise-${index}" class="ex-detail" hidden></div></article>`;
}

function expand(card, force) {
  const button = card.querySelector('.ex-trigger');
  const box = card.querySelector('.ex-detail');
  const open = force ?? box.hidden;
  button.setAttribute('aria-expanded', open);
  box.hidden = !open;
  if (!open || box.childElementCount) return;
  const ex = workout().exercises[+card.dataset.index];
  const session = currentSession();
  const description = `<div class="technique">
    ${ex.note ? `<p>${esc(ex.note)}</p>` : ''}
    ${ex.primary.length ? `<p><b>Основные мышцы</b> · ${esc(ex.primary.join(', '))}</p>` : ''}
    ${ex.secondary.length ? `<p><b>Дополнительно</b> · ${esc(ex.secondary.join(', '))}</p>` : ''}
    ${!ex.note && !ex.primary.length && !ex.secondary.length ? `<p>План · ${esc(ex.sets)}</p>` : ''}
  </div>`;
  box.innerHTML = session ? renderSetLogger(ex, session.sessionId, session.workoutId, { inline: true }) +
    `<button class="quick-rest" data-quick-rest>${icon('timer',17)}<span></span></button>
    <details class="technique-more"><summary>Техника и мышцы ${icon('chevronDown',16)}</summary>${description}</details>` : description;
  if (session) attachRestControl(box.querySelector('[data-quick-rest]'));
}

export function renderToday() {
  const session = currentSession();
  if (session) resetDay();
  const w = workout();
  const sets = activeSets();
  clearInterval(ticker);
  root.innerHTML = `<div class="dashboard ${session ? 'active-workout' : ''}">
    ${hero(w, session)}
    ${weekPanel()}
    <section class="routine">
      <div class="routine-head"><h2>Упражнения <span>${w.exercises.length}</span></h2>
        <button class="text-btn" data-today="edit">${icon('edit',15)}Изменить план</button></div>
      <div class="exercise-list">${w.exercises.map((ex,i) => row(ex, i, session, sets)).join('') || '<p class="panel empty">В этом плане пока нет упражнений.</p>'}</div>
      ${session ? `<div class="workout-end">
        <button class="btn btn-outline" data-view="catalog">${icon('plus',18)} Из каталога</button>
        <button class="btn btn-accent" data-today="finish">${icon('check',18)} Завершить тренировку</button>
      </div>` : ''}
    </section>
    <aside class="side"><div id="rest-timer" class="panel"></div>${recordsPanel()}</aside>
  </div>`;
  mountRestTimer();
  if (session) {
    const index = w.exercises.findIndex(ex => !session.checked.has(ex.id));
    if (index >= 0) expand(root.querySelector(`[data-index="${index}"]`), true);
    ticker = setInterval(() => {
      if (!currentSession() || root.parentElement.hidden) return clearInterval(ticker);
      document.getElementById('elapsed').textContent = formatTime(Date.now() - session.started);
    }, 1000);
  }
}

function toggleExercise(card, checked) {
  const w = workout();
  const index = Number(card.dataset.index);
  const ex = w.exercises[index];
  const done = checked ?? !currentSession().checked.has(ex.id);
  if (!setChecked(ex.id, done)) return;
  card.classList.toggle('done', done);
  card.querySelector('.tick').setAttribute('aria-pressed', done);
  const count = currentSession().checked.size;
  document.getElementById('completed-count').textContent = `${count} из ${w.exercises.length} выполнено`;
  document.getElementById('done-meter').value = count;
  if (checked == null && done) {
    expand(card, false);
    const next = root.querySelector('.exercise:not(.done)');
    if (next) expand(next, true);
    else showToast('Все упражнения выполнены');
  }
}

function finishDialog() {
  const session = currentSession();
  const sets = activeSets();
  const w = workout();
  const count = session.checked.size;
  const volume = sets.reduce((sum, s) => sum + (Number(s.weightKg) * Number(s.reps) || 0), 0);
  const stats = [[count + ' / ' + w.exercises.length,'Выполнено'],[sets.length,'Подходы'],[formatTime(Date.now()-session.started),'Время'],[volume.toLocaleString('ru') + ' кг','Объём']];
  openDialog('Завершить тренировку?', `<form>
    <div class="finish-grid">${stats.map(([value, name]) => `<div><span>${name}</span><b>${value}</b></div>`).join('')}</div>
    ${!count && !sets.length ? '<p>Пока нет отметок и подходов. В историю попадёт только время тренировки.</p>' : ''}
    <label>Заметка о тренировке<textarea rows="3" placeholder="Как прошла тренировка?" name="note" maxlength="1000"></textarea></label>
    <div class="dialog-actions"><button type="button" class="btn btn-outline" data-dismiss>Продолжить</button>
      <button class="btn btn-accent">Сохранить в историю</button></div></form>`, (data, form, dialog) => {
    if (!finishSession(session.sessionId, data.get('note'))) return;
    dialog.close();
    clearInterval(ticker);
    window.switchView('schedule', { tab: 'history' });
    showToast('Тренировка сохранена');
  });
}

export function initTraining() {
  root = document.getElementById('today-content');
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const card = button.closest('.exercise');
    if (button.hasAttribute('data-day')) {
      const index = Number(button.dataset.day);
      if (currentSession()) {
        window.switchView('schedule', { id: DAY_TO_WORKOUT[dateFor(index).getDay()] });
      } else {
        selected = index;
        renderToday();
        root.querySelector(`[data-day="${index}"]`).focus({preventScroll:true});
      }
      return;
    }
    const sessionId = currentSession()?.sessionId;
    switch (button.dataset.today) {
      case 'start': return startSession(workout().id);
      case 'edit': return window.switchView('schedule', { id: workout().id });
      case 'expand': return expand(card);
      case 'check': return toggleExercise(card);
      case 'finish': return finishDialog();
      case 'discard': return confirmDialog('Отменить тренировку?', 'Отметки и подходы текущей тренировки будут удалены.', 'Удалить', () => discardSession(sessionId), true);
      case 'goal': return editGoal();
      case 'record':
        window.switchView('progress');
        return openRecordEditor();
    }
  });
  document.addEventListener('sets-changed', ({ detail }) => {
    if (detail.sessionId !== currentSession()?.sessionId) return;
    const i = workout().exercises.findIndex(ex => ex.id === detail.exerciseId);
    if (i < 0) return;
    const target = plannedSets(workout().exercises[i]);
    const reached = detail.action === 'add' && detail.count === target;
    const undone = detail.action === 'delete' && detail.count === target - 1;
    if (root.parentElement.hidden) {
      if (reached || undone) setChecked(detail.exerciseId, reached);
      return;
    }
    const card = root.querySelector(`[data-index="${i}"]`);
    if (!card) return;
    card.querySelector('.logged').textContent = detail.count ? countSets(detail.count) : 'Записать';
    if (reached || undone) toggleExercise(card, reached);
  });
}
