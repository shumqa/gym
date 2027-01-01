import { readJSON, writeJSON } from '../core/storage.js';
import { localTodayISO } from '../core/training-log.js';
import { icon, escapeHTML, plural, openDialog, confirmDialog, showToast } from '../core/ui.js';
import { getExerciseLibrary } from '../data/exercise-library.js';

const RECORDS_KEY = 'gym_achievements_v1';
const keyFor = name => name.trim().replace(/\s+/g, ' ').toLowerCase().replaceAll('ё', 'е');
const kg = n => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' кг';
const dateFormat = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'short', year: 'numeric'});
let root, onChanged;
let showAll = false;

export function isCalendarDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function validRecord(item) {
  return typeof item?.id === 'string' && item.id.length > 0 &&
    typeof item.exercise === 'string' && item.exercise.trim().length > 0 && item.exercise.length <= 120 &&
    Number.isFinite(item.weight) && item.weight >= 0 && item.weight <= 1500 &&
    (item.reps == null || (Number.isInteger(item.reps) && item.reps >= 1 && item.reps <= 1000)) &&
    (item.weight > 0 || item.reps > 0) && isCalendarDay(item.date) &&
    (item.note == null || (typeof item.note === 'string' && item.note.length <= 240));
}

export function loadRecords() {
  const values = readJSON(RECORDS_KEY, []);
  const created = item => typeof item.createdAt === 'string' ? item.createdAt : '';
  return Array.isArray(values) ? values.filter(validRecord).sort((a, b) =>
    b.date.localeCompare(a.date) || created(b).localeCompare(created(a))) : [];
}

function better(a, b) {
  return !b || a.weight > b.weight || (a.weight === b.weight && Number(a.reps) > Number(b.reps));
}

function leaders(records) {
  const best = new Map();
  for (const record of records) {
    const key = keyFor(record.exercise);
    if (better(record, best.get(key))) best.set(key, record);
  }
  return best;
}

export function bestRecords() {
  const records = loadRecords();
  const best = leaders(records);
  return records.filter(item => best.get(keyFor(item.exercise)) === item);
}

// Only suggest improvements over both the manual records and previous logs.
// The user decides which results are kept in the separate record book.
export function suggestedRecords(entries, sessionId) {
  const previous = leaders(loadRecords());
  const candidates = new Map();
  for (const entry of entries) {
    if (!entry.exerciseName || !entry.reps || !isCalendarDay(entry.day)) continue;
    const key = keyFor(String(entry.exerciseName));
    const result = { exercise: String(entry.exerciseName), weight: Number(entry.weightKg),
      reps: Number(entry.reps), date: entry.day };
    const collection = sessionId === entry.sessionId ? candidates : previous;
    if (better(result, collection.get(key))) collection.set(key, result);
  }
  const suggestions = new Map();
  for (const [key, result] of candidates) {
    if (better(result, previous.get(key))) suggestions.set(result.exercise, result);
  }
  return suggestions;
}

function renderRecord(record, best) {
  const name = escapeHTML(record.exercise);
  const id = escapeHTML(record.id);
  const date = dateFormat.format(new Date(record.date + 'T12:00:00'));
  return `<article class="pr-row">
    <div class="pr-symbol${best ? ' best' : ''}">${icon(best ? 'trophy' : 'chart', 20)}</div>
    <div class="pr-name"><strong>${name}</strong>
      <div class="pr-date">${date}${best ? '<span>Лучший результат</span>' : ''}</div>
      ${record.note ? `<p>${escapeHTML(record.note)}</p>` : ''}
    </div>
    <div class="pr-value"><strong>${record.weight ? kg(record.weight) : 'Свой вес'}</strong>
      ${record.reps ? `<span>${record.reps} повт.</span>` : ''}</div>
    <div class="pr-actions">
      <button type="button" class="pr-action" data-achievement-action="edit" data-id="${id}" title="Изменить" aria-label="Изменить рекорд — ${name}">${icon('edit', 17)}</button>
      <button type="button" class="pr-action remove" data-achievement-action="delete" data-id="${id}" title="Удалить" aria-label="Удалить рекорд — ${name}">${icon('trash', 17)}</button>
    </div>
  </article>`;
}

export function renderAchievementsSection() {
  const records = loadRecords();
  const best = leaders(records);
  const visible = showAll ? records : records.slice(0, 4);
  const count = records.length;
  return `<section class="panel pr-panel">
    <div class="pr-header">
      <div><h2>Личные рекорды</h2>
      <p>${count ? `${count} ${plural(count, ['запись', 'записи', 'записей'])} · ${best.size} ${plural(best.size, ['упражнение', 'упражнения', 'упражнений'])}` : 'Сохрани первый результат, чтобы сравнить его со следующим.'}</p></div>
      <button class="btn btn-accent" type="button" data-achievement-action="add">${icon('plus',18)} Добавить рекорд</button>
    </div>
    ${visible.map(r => renderRecord(r, best.get(keyFor(r.exercise)) === r)).join('')}
    ${count > 4 ? `<button type="button" class="pr-more" data-achievement-action="toggle" aria-expanded="${showAll}">${showAll ? 'Свернуть список' : 'Показать все записи (' + count + ')'}</button>` : ''}
  </section>`;
}

export function openRecordEditor(record = {}) {
  const editing = Boolean(record.id);
  const names = new Set([...loadRecords().map(r => r.exercise), ...getExerciseLibrary().map(item => item.name)]);
  const options = [...names].map(name => `<option value="${escapeHTML(name)}"></option>`).join('');
  const title = editing ? 'Изменить рекорд' : 'Новый рекорд';
  openDialog(title, `<form id="achievement-form" class="pr-editor" data-id="${escapeHTML(record.id || '')}">
    <label>Упражнение или тренажёр
      <input id="record-exercise" name="exercise" list="achievement-exercises" maxlength="120" required autofocus autocomplete="off" placeholder="Например, жим лёжа" value="${escapeHTML(record.exercise || '')}">
    </label>
    <datalist id="achievement-exercises">${options}</datalist>
    <div class="pr-numbers">
      <label>Вес, кг<input id="record-weight" name="weight" type="number" inputmode="decimal" min="0" max="1500" step="any" required placeholder="80" value="${escapeHTML(record.weight ?? '')}"></label>
      <label>Повторения<input id="record-reps" name="reps" type="number" inputmode="numeric" min="1" max="1000" placeholder="8" value="${escapeHTML(record.reps ?? '')}"></label>
    </div>
    <p class="pr-hint">Для упражнений со своим весом укажи 0 кг и число повторений.</p>
    <label>Дата результата<input id="record-date" name="date" type="date" required max="${localTodayISO()}" value="${escapeHTML(record.date || localTodayISO())}"></label>
    <label>Комментарий<textarea id="record-note" name="note" maxlength="240" rows="2" placeholder="Необязательно">${escapeHTML(record.note || '')}</textarea></label>
    <div class="pr-error" role="alert"></div>
    <div class="dialog-actions">
      <button class="btn btn-outline" type="button" data-dismiss>Отмена</button>
      <button class="btn btn-accent" type="submit">${editing ? 'Сохранить изменения' : 'Сохранить рекорд'}</button>
    </div>
  </form>`, saveRecord);
  document.getElementById('achievement-form').addEventListener('input', event => {
    event.currentTarget.querySelector('.pr-error').textContent = '';
  });
}

function saveRecord(data, form, dialog) {
  const records = loadRecords();
  const current = records.find(r => r.id === form.dataset.id);
  const now = new Date().toISOString();
  const result = {
    id: current?.id || globalThis.crypto?.randomUUID?.() || `record-${Date.now()}`,
    exercise: data.get('exercise').trim().replace(/\s+/g, ' '),
    weight: Number(data.get('weight')),
    reps: data.get('reps') === '' ? null : Number(data.get('reps')),
    date: data.get('date'),
    note: data.get('note').trim(),
    createdAt: current?.createdAt || now,
    updatedAt: now
  };
  const error = message => { form.querySelector('.pr-error').textContent = message; };
  if (!result.exercise) return error('Укажи название упражнения');
  if (!result.weight && !result.reps) return error('Укажи число повторений для упражнения со своим весом');
  if (!validRecord(result) || result.date > localTodayISO()) return error('Проверь вес, число повторений и дату');
  if (form.dataset.id && !current) return error('Эту запись уже удалили. Закрой форму и добавь рекорд заново.');
  const personalBest = better(result, leaders(records).get(keyFor(result.exercise)));
  const next = [result, ...records.filter(r => r !== current)];
  if (!writeJSON(RECORDS_KEY, next)) return error('Не удалось сохранить рекорд. Проверь свободное место в браузере.');
  dialog.close();
  onChanged?.();
  document.dispatchEvent(new CustomEvent('record-saved'));
  showToast(personalBest ? 'Новый личный рекорд!' : 'Результат сохранён');
}

export function initAchievements(targetRoot, rerender) {
  if (!targetRoot || targetRoot.dataset.achievementsInitialized === 'true') return;
  root = targetRoot;
  onChanged = rerender;
  root.dataset.achievementsInitialized = 'true';
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-achievement-action]');
    if (!button) return;
    const action = button.dataset.achievementAction;
    if (action === 'add') return openRecordEditor();
    if (action === 'toggle') {
      showAll = !showAll;
      return onChanged?.();
    }
    const records = loadRecords();
    const record = records.find(item => item.id === button.dataset.id);
    if (!record) return;
    if (action === 'edit') return openRecordEditor(record);
    if (action === 'delete') {
      confirmDialog('Удалить рекорд?', `${record.exercise} · ${kg(record.weight)} · ${dateFormat.format(new Date(record.date + 'T12:00:00'))}`, 'Удалить', () => {
        const next = loadRecords().filter(item => item.id !== record.id);
        if (!writeJSON(RECORDS_KEY, next)) return showToast('Не удалось удалить рекорд');
        onChanged?.();
        showToast('Рекорд удалён');
      }, true);
    }
  });
}
