import { readJSON, writeJSON } from '../core/storage.js';
import { calculateBodyMetrics } from '../core/metrics.js';
import { addBodyWeightEntry, localTodayISO } from '../core/training-log.js';
import { icon, escapeHTML, plural, confirmDialog } from '../core/ui.js';
import { isCalendarDay, validRecord } from './achievements.js';

const PROFILE_KEY = 'gym_profile_v1';
const fmt = value => Number(value).toLocaleString('ru', { maximumFractionDigits: 1 });
const kg = value => fmt(value) + ' кг';
const notify = message => window.showToast?.(message);
const isObject = item => item != null && typeof item === 'object' && !Array.isArray(item);
const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isInteger(value) && between(value, min, max);
let root;

function loadProfile() {
  const value = readJSON(PROFILE_KEY, {});
  return isObject(value) ? value : {};
}

function profileValues(form) {
  const data = new FormData(form);
  const number = key => data.get(key) ? Number(data.get(key)) : null;
  return {
    name: String(data.get('name') || '').trim(),
    age: number('age'),
    weightKg: number('weightKg'),
    heightCm: number('heightCm'),
    targetWeightKg: number('targetWeightKg')
  };
}

function validProfile(p) {
  return isObject(p) && (p.name == null || typeof p.name === 'string' && p.name.length <= 40) &&
    (p.age == null || integer(p.age, 1, 120)) &&
    (p.heightCm == null || between(p.heightCm, 100, 250)) &&
    (p.weightKg == null || between(p.weightKg, 20, 350)) &&
    (p.targetWeightKg == null || between(p.targetWeightKg, 20, 350));
}

function renderMetricCard(profile) {
  if (!profile.weightKg || !profile.heightCm || !validProfile(profile)) {
    return `<div class="profile-empty">${icon('user', 32)}
      <strong>Укажи рост и вес</strong>
      <p>Показатель появится сразу при вводе. Для сравнения со взрослой шкалой нужен возраст.</p>
    </div>`;
  }
  const metrics = calculateBodyMetrics(profile.weightKg, profile.heightCm, profile.age);
  const adult = !metrics.isUnder18 && !metrics.needsAge;
  const offset = Math.max(1, Math.min(99, (metrics.bmi - 12) / 28 * 100));
  const goal = adult && profile.targetWeightKg
    ? `<div class="bmi-row"><span>До личной цели</span><strong>${kg(Math.abs(profile.weightKg - profile.targetWeightKg))}</strong></div>` : '';
  return `<div class="bmi-score"><strong>${fmt(metrics.bmi)}</strong><span>${escapeHTML(metrics.category)}</span></div>
    ${adult ? `<div class="bmi-meter" aria-hidden="true"><i style="left:${offset}%"></i></div>
      <div class="bmi-scale"><span>Ниже</span><span>В диапазоне</span><span>Выше</span></div>
      <div class="bmi-row"><span>Диапазон при этом росте</span><strong>${fmt(metrics.lowerWeight)}–${kg(metrics.upperWeight)}</strong></div>
      ${metrics.differenceLabel ? `<div class="bmi-row"><span>${escapeHTML(metrics.differenceLabel)}</span><strong>${kg(metrics.difference)}</strong></div>` : ''}
      ${goal}
      <p class="bmi-footnote">ИМТ не учитывает состав тела и долю мышц. Границы диапазона служат ориентиром. Цель по весу ты задаёшь самостоятельно.</p>`
      : `<p>${metrics.isUnder18 ? 'До 18 лет нужна отдельная оценка с учётом возраста и пола.' : 'Укажи возраст для сравнения со шкалой для взрослых.'}</p>`}`;
}

export function renderProfile() {
  if (!root) return;
  const p = loadProfile();
  root.innerHTML = `<h1 class="page-title">Профиль</h1>
    <div class="profile-grid">
      <section class="panel profile-panel">
        <h2>Личные данные</h2>
        <form id="profile-form">
          <label class="profile-wide">Имя
            <input id="profile-name" name="name" maxlength="40" autocomplete="given-name" placeholder="Как к тебе обращаться" value="${escapeHTML(p.name ?? '')}"></label>
          <label>Возраст, лет
            <input id="profile-age" name="age" type="number" inputmode="numeric" min="1" max="120" placeholder="25" value="${escapeHTML(p.age ?? '')}"></label>
          <label>Рост, см
            <input id="profile-height" name="heightCm" type="number" inputmode="decimal" min="100" max="250" step="0.1" placeholder="180" value="${escapeHTML(p.heightCm ?? '')}"></label>
          <label>Текущий вес, кг
            <input id="profile-weight" name="weightKg" type="number" inputmode="decimal" min="20" max="350" step="0.1" placeholder="75" value="${escapeHTML(p.weightKg ?? '')}"></label>
          <label>Цель, кг
            <input id="profile-goal" name="targetWeightKg" type="number" inputmode="decimal" min="20" max="350" step="0.1" placeholder="По желанию" value="${escapeHTML(p.targetWeightKg ?? '')}"></label>
          <button class="btn btn-accent profile-wide" type="submit">${icon('check', 18)} Сохранить параметры</button>
        </form>
        <p>Изменения веса появятся на графике в разделе «Прогресс».</p>
      </section>
      <section class="panel profile-panel">
        <h2>Индекс массы тела</h2>
        <div id="bmi-output" aria-live="polite">${renderMetricCard(p)}</div>
      </section>
    </div>
    <section class="panel profile-panel backup-panel">
      <div><h2>Резервная копия</h2>
        <p>Дневник хранится в этом браузере. Скачай файл с профилем, планом и всеми записями перед сменой устройства или очисткой данных.</p>
        <p>Копия содержит личные данные в открытом виде. Храни её в надёжном месте.</p>
      </div>
      <div class="backup-actions">
        <button id="backup-download" type="button" class="btn btn-outline">${icon('download', 18)} Скачать копию</button>
        <button id="backup-restore" type="button" class="btn btn-outline">${icon('upload', 18)} Восстановить</button>
        <input id="backup-input" type="file" accept=".json,application/json" hidden>
      </div>
    </section>`;
}

function saveProfile(form) {
  const values = profileValues(form);
  if (!validProfile(values)) return notify('Проверь введённые параметры');
  const previous = loadProfile();
  if (!writeJSON(PROFILE_KEY, { ...previous, ...values, updatedAt: new Date().toISOString() })) {
    return notify('Не удалось сохранить профиль в браузере');
  }
  const logWeight = values.weightKg != null && previous.weightKg !== values.weightKg;
  const synced = !logWeight || addBodyWeightEntry(values.weightKg);
  renderProfile();
  notify(synced ? 'Профиль сохранён' : 'Профиль сохранён, но измерение не попало в историю');
}

// Only application-owned persistent keys are imported. A timer running on a
// different device is temporary and should never overwrite this device's timer.
const id = value => typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,160}$/.test(value);
const day = value => ['mon','tue','wed','thu','fri','wknd'].includes(value);
const text = (value, max) => typeof value === 'string' && value.length <= max && (value.isWellFormed?.() ?? true);
const timestamp = value => text(value, 40) && Number.isFinite(Date.parse(value));
const strings = (list, max = 250) => Array.isArray(list) && list.every(s => text(s, max));
const all = (array, predicate) => Array.isArray(array) && array.every(item => isObject(item) && predicate(item));
const unique = (array, field = 'id') => new Set(array.map(item => item[field])).size === array.length;

function validPlan(plan) {
  return isObject(plan) && Object.entries(plan).every(([wid, exercises]) =>
    day(wid) && all(exercises, ex => id(ex.id) && text(ex.name, 120) && ex.name.trim() &&
      text(ex.sets, 150) && strings(ex.primary) && strings(ex.secondary) && text(ex.note, 1000)) && unique(exercises));
}

function validSet(set) {
  return id(set.id) && id(set.sessionId) && id(set.exerciseId) && text(set.exerciseName, 120) &&
    (day(set.workoutId) || set.workoutId === '') && integer(set.setNumber, 1, 100000) &&
    between(set.weightKg, 0, 1500) && (set.durationSec == null
      ? integer(set.reps, 1, 1000) : integer(set.durationSec, 1, 86400) && set.reps == null) &&
    (set.effortType === 'rpe' && between(set.effortValue, 1, 10) ||
     set.effortType === 'rir' && integer(set.effortValue, 0, 10)) &&
    timestamp(set.date) && (set.day == null || isCalendarDay(set.day));
}

function validHistory(item) {
  return (id(item.id) || Number.isSafeInteger(item.id)) && day(item.workoutId) &&
    (item.sessionId == null || id(item.sessionId)) &&
    timestamp(item.date) && integer(item.totalCount, 0, 100000) &&
    integer(item.doneCount, 0, item.totalCount) && between(item.elapsedMs, 0, Number.MAX_SAFE_INTEGER) &&
    (item.workoutType == null || text(item.workoutType, 120)) && (item.workoutLabel == null || text(item.workoutLabel, 250)) &&
    (item.iconClass == null || id(item.iconClass)) && (item.iconText == null || id(item.iconText)) &&
    (item.checkedNames == null || strings(item.checkedNames)) && (item.note == null || text(item.note, 5000));
}

const schema = {
  gym_profile_v1: validProfile,
  gym_achievements_v1: records => all(records, r => id(r.id) && validRecord(r) &&
    (r.createdAt == null || timestamp(r.createdAt)) && (r.updatedAt == null || timestamp(r.updatedAt))) && unique(records),
  gym_history: history => all(history, validHistory),
  gym_workout_plan_v1: validPlan,
  gym_sets_v1: sets => all(sets, validSet) && unique(sets),
  gym_body_weight_history_v1: weights =>
    all(weights, w => isCalendarDay(w.date) && between(w.weightKg, 20, 350)) && unique(weights, 'date'),
  gym_favorites_v1: favorites => Array.isArray(favorites) && favorites.every(id),
  gym_week_goal_v1: goal => integer(goal, 1, 7),
  gym_theme: theme => theme === 'light' || theme === 'dark',
  gym_session: session => isObject(session) && day(session.workoutId) && Number.isSafeInteger(session.started) &&
    session.started > 0 && (session.sessionId == null || id(session.sessionId)) &&
    Array.isArray(session.checked) && session.checked.every(id)
};
const keys = Object.keys(schema);

export function validBackup(backup) {
  if (backup?.app !== 'gym-log' || backup.version !== 1 || !isObject(backup.data)) return false;
  const data = backup.data;
  return Object.keys(data).length === keys.length && keys.some(key => data[key] != null) &&
    keys.every(key => Object.hasOwn(data, key) && (data[key] === null || schema[key](data[key])));
}

function snapshot() {
  return Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
}

function downloadBackup() {
  try {
    const raw = snapshot();
    const data = {};
    for (const key of keys) {
      const value = raw[key];
      data[key] = value === null || (key === 'gym_theme' && schema.gym_theme(value)) ? value : JSON.parse(value);
    }
    const backup = {app: 'gym-log', version: 1, exportedAt: new Date().toISOString(), data};
    if (!keys.some(key => data[key] != null)) return notify('Пока нет сохранённых данных для копии');
    if (!validBackup(backup)) return notify('Есть некорректные данные. Копию не удалось создать.');
    const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
    const link = document.createElement('a');
    link.download = `gym-log-${localTodayISO()}.json`;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch {
    notify('Не удалось создать копию. Проверь доступ к данным браузера.');
  }
}

// Write shrinking values first to avoid transient quota errors and restore
// the previous raw values on failure, including the original theme encoding.
function replaceData(previous, next) {
  const changed = keys.filter(key => previous[key] !== next[key]);
  const delta = key => (next[key]?.length || 0) - (previous[key]?.length || 0);
  changed.sort((a, b) => delta(a) - delta(b));
  const put = (key, value) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
  const written = [];
  try {
    for (const key of changed) {
      put(key, next[key]);
      written.push(key);
    }
    return true;
  } catch {
    for (const key of written.reverse()) put(key, previous[key]);
    return false;
  }
}

async function restoreBackup(file) {
  if (!file) return;
  if (file.size > 16 * 1024 * 1024) return notify('Файл копии слишком большой');
  let backup;
  try {
    backup = JSON.parse(await file.text());
    if (!validBackup(backup)) throw new Error('schema');
  } catch {
    return notify('Файл не подходит. Выбери копию JSON из GYM LOG.');
  }
  const {data} = backup;
  const sessions = data.gym_history?.length || 0;
  const records = data.gym_achievements_v1?.length || 0;
  const summary = `${sessions} ${plural(sessions, ['тренировка','тренировки','тренировок'])}, ${records} ${plural(records, ['рекорд','рекорда','рекордов'])}`;
  const message = `В файле — ${summary}. Данные этого браузера, включая незавершённую тренировку, заменятся содержимым копии. Страница перезагрузится.`;
  confirmDialog('Восстановить дневник?', message, 'Заменить данные', () => {
    try {
      const next = Object.fromEntries(keys.map(key => [key, data[key] === null || key === 'gym_theme' ? data[key] : JSON.stringify(data[key])]));
      if (!replaceData(snapshot(), next)) return notify('Не удалось загрузить копию. Старые данные сохранены.');
      location.reload();
    } catch {
      notify('Ошибка доступа к хранилищу. Проверь данные браузера.');
    }
  }, true);
}

export function initProfile() {
  root = document.getElementById('profile-content');
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = 'true';
  root.addEventListener('submit', event => {
    if (event.target.id !== 'profile-form') return;
    event.preventDefault();
    saveProfile(event.target);
  });
  root.addEventListener('input', event => {
    if (!event.target.matches('#profile-form input[type="number"]')) return;
    root.querySelector('#bmi-output').innerHTML = renderMetricCard(profileValues(event.target.form));
  });
  root.addEventListener('click', event => {
    if (event.target.closest('#backup-download')) downloadBackup();
    if (event.target.closest('#backup-restore')) root.querySelector('#backup-input').click();
  });
  root.addEventListener('change', event => {
    if (event.target.id !== 'backup-input') return;
    const file = event.target.files[0];
    event.target.value = '';
    restoreBackup(file);
  });
}
