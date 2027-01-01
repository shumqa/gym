import { WORKOUT_DATA } from '../data/workouts.js';
import { currentSession, startSession, formatTime, loadHistory, saveHistory, titles, order, nowId, changePlan } from '../core/diary.js';
import { loadSetEntries } from '../core/training-log.js';
import { suggestedRecords, openRecordEditor } from './achievements.js';
import { icon, plural, escapeHTML as esc, openDialog, confirmDialog, showToast, equipmentImage } from '../core/ui.js';

let root;
let day = nowId();
let historyTab = false;
let suggestions = new Map();
const nameOf = key => key === 'wknd' ? 'Выходные' : WORKOUT_DATA[key].day;
const countOf = n => `${n} ${plural(n, ['упражнение', 'упражнения', 'упражнений'])}`;
const dateFormat = new Intl.DateTimeFormat('ru', {day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});

function control(action, label, symbol, disabled = false) {
  return `<button type="button" class="icon-btn" data-plan="${action}" title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon(symbol,17)}</button>`;
}

function program() {
  const w = WORKOUT_DATA[day];
  const session = currentSession();
  const buttons = order.map(id => `<button data-weekday="${id}" aria-pressed="${day === id}">
    <span>${nameOf(id)}${nowId() === id ? '<i title="Сегодня"></i>' : ''}</span>
    <strong>${titles[id]}</strong>${icon('chevronRight',18)}</button>`).join('');
  return `<div class="program-grid">
    <div class="program-days panel" role="group" aria-label="День программы">${buttons}</div>
    <section class="plan-list panel">
      <div class="plan-head">
        <div><h2>${titles[day]}</h2><p>${nameOf(day)} · ${countOf(w.exercises.length)}</p></div>
        <button class="btn btn-accent" data-plan="start" ${!session && !w.exercises.length ? 'disabled' : ''}>
          ${icon('play',16)} ${session ? 'К тренировке' : 'Начать'}</button>
      </div>
      ${session && session.workoutId === day ? '<p class="plan-alert">Изменения попадут и в текущую тренировку. Записанные подходы сохранятся.</p>' : ''}
      ${w.exercises.map((ex, index) => `<div class="plan-item" data-pos="${index}">
        ${equipmentImage(ex)}<div class="plan-info"><strong>${esc(ex.name)}</strong><span>${esc(ex.sets)}</span></div>
        <div class="plan-actions">${control('up','Переместить выше','up',index === 0)}${control('down','Переместить ниже','down',index === w.exercises.length-1)}
          ${control('edit','Изменить упражнение','edit') + control('remove','Удалить упражнение','trash')}</div>
      </div>`).join('') || '<p class="empty">Добавь первое упражнение в план.</p>'}
      <div class="plan-add">
        <button class="btn btn-outline" data-plan="create">${icon('plus',18)} Добавить упражнение</button>
        <button class="btn btn-outline" data-view="catalog">${icon('catalog',18)} Из каталога</button>
      </div>
    </section>
  </div>`;
}

function editExercise(index) {
  const id = day;
  const list = WORKOUT_DATA[id].exercises;
  const ex = list[index];
  const text = ex ? 'Изменить упражнение' : 'Добавить упражнение';
  openDialog(text, `<form class="exercise-form">
    <label>Название<input name="name" maxlength="120" required autofocus value="${esc(ex?.name)}" placeholder="Например, жим гантелей лёжа"></label>
    <label>Подходы и повторы или время<input name="sets" maxlength="150" required value="${esc(ex?.sets ?? '3 × 10–12 повт')}"></label>
    <label>Основные мышцы<input name="primary" maxlength="240" placeholder="Грудь, трицепс" value="${esc(ex?.primary.join(', '))}"></label>
    <label>Дополнительные мышцы<input name="secondary" maxlength="240" placeholder="Передняя дельта" value="${esc(ex?.secondary.join(', '))}"></label>
    <label>Заметка о технике<textarea name="note" rows="3" maxlength="1000">${esc(ex?.note)}</textarea></label>
    <button class="btn btn-accent">Сохранить упражнение</button>
  </form>`, (data, form, dialog) => {
    const name = data.get('name').trim();
    const sets = data.get('sets').trim();
    if (!name || !sets) return showToast('Заполни название и план подходов');
    if (list !== WORKOUT_DATA[id].exercises) return showToast('План изменился в другой вкладке. Открой упражнение снова.');
    const values = key => data.get(key).split(',').map(s => s.trim()).filter(Boolean);
    const item = { id: ex?.id || 'custom-' + Date.now(), name, sets, note: data.get('note').trim(),
      primary: values('primary'), secondary: values('secondary') };
    const next = list.slice();
    next[ex ? index : list.length] = item;
    if (!changePlan(id, next)) return;
    dialog.close();
    renderSchedule({ id });
    showToast(ex ? 'Упражнение обновлено' : 'Упражнение добавлено');
  });
}

function addToPlan(item) {
  const has = key => WORKOUT_DATA[key].exercises.some(ex => ex.id === item.id || ex.name.trim().toLowerCase() === item.name.trim().toLowerCase());
  if (order.every(has)) return showToast('Упражнение уже есть во всех планах');
  const preferred = currentSession()?.workoutId ?? day;
  openDialog('Добавить в план', `<form>
    <strong>${esc(item.name)}</strong>
    <label>День недели<select name="day">${order.map(key => `<option value="${key}" ${has(key) ? 'disabled' : key === preferred ? 'selected' : ''}>${nameOf(key)} · ${has(key) ? 'уже добавлено' : titles[key]}</option>`).join('')}</select></label>
    <label>Подходы и повторы или время<input required maxlength="150" name="sets" value="${esc(item.sets || (item.category === 'cardio' ? '15 мин' : '3 × 10–12 повт'))}"></label>
    <button class="btn btn-accent">Добавить в план</button></form>`, (data, form, dialog) => {
    const key = data.get('day');
    const sets = data.get('sets').trim();
    if (!sets) return showToast('Укажи повторы или время');
    if (!order.includes(key) || has(key)) return showToast('Выбери другой день');
    const ex = { id: item.id, name: item.name, sets, primary: item.primary || item.muscles || [], secondary: item.secondary || [], note: item.note || '' };
    if (!changePlan(key, [...WORKOUT_DATA[key].exercises, ex])) return;
    dialog.close();
    day = key;
    showToast('Добавлено в план · ' + nameOf(day));
  });
}

function historyList() {
  const history = loadHistory();
  if (!history.length) return `<div class="panel empty history-empty">${icon('history',36)}<h2>История пока пуста</h2>
      <p>Здесь появятся завершённые тренировки, подходы и заметки.</p>
      <button class="btn btn-accent" data-view="today">К тренировке</button></div>`;
  const sum = name => history.reduce((s,h) => s + (Number(h[name]) || 0), 0);
  const full = history.filter(h => h.totalCount > 0 && h.totalCount === h.doneCount).length;
  const stats = [[history.length,'Тренировки'], [sum('doneCount'),'Упражнения'], [full,'План на 100%'], [formatTime(sum('elapsedMs')), 'Общее время']];
  const bySession = new Map();
  const entries = loadSetEntries().filter(entry => entry.sessionId !== currentSession()?.sessionId);
  suggestions = history[0]?.sessionId ? suggestedRecords(entries, history[0].sessionId) : new Map();
  for (const set of entries) {
    if (!bySession.has(set.sessionId)) bySession.set(set.sessionId, []);
    bySession.get(set.sessionId).push(set);
  }
  return `<div class="history-stats">${stats.map(([value, name]) => `<div class="panel"><span>${name}</span><b>${value}</b></div>`).join('')}</div>
    <div class="history-list">${history.map((h,index) => {
      const sets = bySession.get(h.sessionId) || [];
      const completed = Number(h.doneCount) || 0;
      const total = Number(h.totalCount) || 0;
      const volume = sets.reduce((sum, s) => sum + (Number(s.weightKg) * Number(s.reps) || 0), 0);
      const pct = total ? Math.round(completed / total * 100) : 0;
      const names = new Set(Array.isArray(h.checkedNames) ? h.checkedNames : []);
      const groups = new Map([...names].map(name => [name, []]));
      for (const s of sets) {
        if (!groups.has(s.exerciseName)) groups.set(s.exerciseName, []);
        const kg = Number(s.weightKg).toLocaleString('ru') + ' кг';
        const result = s.durationSec ? (s.weightKg ? kg + ' · ' : '') + formatTime(s.durationSec * 1000)
          : kg + ' × ' + Number(s.reps);
        groups.get(s.exerciseName).push(`${result} · ${s.effortType === 'rir' ? 'RIR' : 'RPE'} ${Number(s.effortValue)}`);
      }
      return `<details class="panel history-entry" ${index === 0 ? 'open' : ''}>
        <summary><span class="history-mark">${icon('dumbbell',22)}</span><span class="history-title"><b>${titles[h.workoutId]}</b><span>${dateFormat.format(new Date(h.date))}</span></span>
          <span class="history-time">${formatTime(h.elapsedMs)}</span><b class="pct">${pct}%</b>${icon('chevronDown')}</summary>
        <div class="history-detail">
          <div class="history-summary">По плану выполнено ${completed} из ${total}${sets.length ? ' · Подходы ' + sets.length : ''}${volume ? ' · Объём ' + volume.toLocaleString('ru') + ' кг' : ''}</div>
          ${[...groups].map(([name, list]) => `<div class="history-movement"><b>${names.has(name) ? icon('check',16) : ''}${esc(name)}</b>
            <div>${list.map(set => `<span>${set}</span>`).join('')}
              ${!index && suggestions.has(name) ? `<button class="save-best" data-best="${esc(name)}" title="Сохранить лучший подход в личные рекорды">${icon('trophy',15)} В рекорды</button>` : ''}
            </div></div>`).join('')}
          ${h.note ? `<p class="history-note">${esc(h.note)}</p>` : ''}
          <button class="text-btn" data-resume="${h.workoutId}">${icon('repeat',17)} Открыть план</button>
        </div></details>`;
    }).join('')}</div>
    <button class="text-btn clear-history" data-plan="clear">${icon('trash',16)} Очистить историю</button>`;
}

export function renderSchedule(options = {}) {
  if (order.includes(options.id)) day = options.id;
  historyTab = options.tab === 'history';
  root.innerHTML = `<div class="schedule-head"><h1 class="page-title">Расписание</h1>
    <div class="schedule-tabs"><button aria-pressed="${!historyTab}" data-plan="program">Программа</button>
      <button aria-pressed="${historyTab}" data-plan="history">${icon('history',17)} История</button></div></div>
    ${historyTab ? historyList() : program()}`;
}

export function initSchedule() {
  root = document.getElementById('schedule-content');
  window.addToPlan = addToPlan;
  document.addEventListener('record-saved', () => {
    if (historyTab && !root.parentElement.hidden) renderSchedule({ tab:'history' });
  });
  root.addEventListener('click', event => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.dataset.best && suggestions.has(b.dataset.best)) return openRecordEditor(suggestions.get(b.dataset.best));
    const id = b.dataset.weekday || b.dataset.resume;
    if (id) {
      renderSchedule({ id });
      if (b.dataset.resume) window.scrollTo(0,0);
      return;
    }
    const index = Number(b.closest('[data-pos]')?.dataset.pos);
    const key = day, list = WORKOUT_DATA[key].exercises;
    switch (b.dataset.plan) {
      case 'history': return renderSchedule({ tab:'history' });
      case 'program': return renderSchedule();
      case 'start': return currentSession() ? window.switchView('today') : startSession(key);
      case 'create': return editExercise();
      case 'edit': return editExercise(index);
      case 'remove': return confirmDialog('Удалить упражнение?', '«' + list[index].name + '» исчезнет из плана. Прошлые записи сохранятся.', 'Удалить', () => {
        if (list !== WORKOUT_DATA[key].exercises) return showToast('План уже изменился');
        if (changePlan(key, list.filter((_, i) => index !== i))) renderSchedule({ id:key });
      }, true);
      case 'up':
      case 'down': {
        const to = index + (b.dataset.plan === 'up' ? -1 : 1);
        if (!list[to]) return;
        const next = list.slice();
        [next[index], next[to]] = [next[to], next[index]];
        if (changePlan(key, next)) {
          renderSchedule();
          root.querySelector(`[data-pos="${to}"] [data-plan="edit"]`)?.focus({ preventScroll:true });
        }
        break;
      }
      case 'clear': return confirmDialog('Очистить историю?', 'Сводки и заметки о завершённых тренировках удалятся. Журнал подходов, измерения и рекорды сохранятся.', 'Очистить', () => {
        if (saveHistory([])) renderSchedule({ tab:'history' });
      }, true);
    }
  });
}
