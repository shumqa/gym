import {
  addSetEntry, updateSetEntry, deleteSetEntry, getLastSet, getSetsForExercise
} from '../core/training-log.js';
import { icon, escapeHTML, plural, confirmDialog } from '../core/ui.js';
import { readJSON } from '../core/storage.js';

const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const fmt = value => numberFormat.format(Number(value));
const exerciseCount = n => `${n} ${plural(n, ['подход', 'подхода', 'подходов'])}`;

function effort(set) {
  return `${set.effortType === 'rir' ? 'RIR' : 'RPE'} ${fmt(set.effortValue)}`;
}

function result(set) {
  const weight = Number(set.weightKg);
  if (!set.durationSec) return `${fmt(weight)} кг × ${fmt(set.reps)}`;
  const min = Math.floor(set.durationSec / 60);
  const sec = set.durationSec % 60;
  const duration = [min && min + ' мин', sec && sec + ' с'].filter(Boolean).join(' ');
  return (weight ? `${fmt(weight)} кг · ` : '') + duration;
}

function timedExercise(exercise) {
  if (typeof exercise.timed === 'boolean') return exercise.timed;
  return /(?:сек|мин)(?:[^а-я]|$)/i.test(exercise.sets || '') || exercise.id === 'extra_treadmill';
}

function renderSetRow(set, index, editing) {
  return `<li class="log-row${editing ? ' log-editing' : ''}" data-id="${escapeHTML(set.id)}">
    <span class="log-number">${index + 1}</span>
    <strong>${escapeHTML(result(set))}</strong>
    <span class="log-effort">${effort(set)}</span>
    <button class="log-action" data-action="edit-set" type="button" aria-label="Изменить подход ${index + 1}" title="Изменить">${icon('edit', 16)}</button>
    <button class="log-action set-delete" data-action="delete-set" type="button" aria-label="Удалить подход ${index + 1}" title="Удалить">${icon('trash', 16)}</button>
  </li>`;
}

function renderForm(exercise, sessionId, workoutId, sets, editId) {
  const previous = getLastSet(exercise.id, sessionId);
  const edit = editId ? sets.find(item => String(item.id) === editId) : null;
  const latest = edit || sets.at(-1) || previous;
  const timed = latest ? !!latest.durationSec : timedExercise(exercise);
  const rir = latest?.effortType === 'rir';
  const selectedWeight = latest?.weightKg ?? (timed ? 0 : '');
  const previousLine = previous
    ? `<p class="set-previous">В прошлый раз <strong>${escapeHTML(result(previous))}</strong> · ${new Date(previous.date).toLocaleDateString('ru-RU')}</p>`
    : '';
  return `${previousLine}
    ${sets.length ? `<ol class="log-rows">${sets.map((set, i) => renderSetRow(set, i, set === edit)).join('')}</ol>` : ''}
    <form class="set-log-form" aria-label="Подходы — ${escapeHTML(exercise.name)}" data-set-form data-exercise-id="${escapeHTML(exercise.id)}"
      data-session-id="${escapeHTML(sessionId)}" data-workout-id="${escapeHTML(workoutId)}"
      data-exercise-name="${escapeHTML(exercise.name)}" data-edit-id="${escapeHTML(edit?.id || '')}">
      <div class="log-header">
        <b>Подход ${edit ? sets.indexOf(edit) + 1 : sets.length + 1}</b>
        <div class="log-switch" role="group" aria-label="Тип подхода">
          <button type="button" data-mode="reps" aria-pressed="${!timed}">Повторы</button>
          <button type="button" data-mode="time" aria-pressed="${timed}">Время</button>
        </div>
      </div>
      <div class="log-fields">
        <label><span>Вес, кг</span><input name="weightKg" type="text" inputmode="decimal" maxlength="8" required placeholder="0" value="${escapeHTML(selectedWeight)}" aria-description="0 для упражнений без отягощения"></label>
        <label data-log-reps ${timed ? 'hidden' : ''}><span>Повторы</span><input name="reps" type="number" min="1" max="1000" step="1" inputmode="numeric" ${timed ? 'disabled' : ''} required placeholder="8" value="${escapeHTML(latest?.reps ?? '')}"></label>
        <fieldset class="log-duration" data-log-time ${timed ? '' : 'hidden disabled'}>
          <label><span>Мин</span><input name="minutes" type="number" min="0" max="1440" inputmode="numeric" placeholder="0" value="${Math.floor((latest?.durationSec || 0) / 60) || ''}"></label>
          <label><span>Сек</span><input name="seconds" type="number" min="0" max="59" inputmode="numeric" placeholder="0" value="${(latest?.durationSec || 0) % 60 || ''}"></label>
        </fieldset>
        <label><span>Шкала</span><select name="effortType">
          <option value="rpe" ${rir ? '' : 'selected'}>RPE</option>
          <option value="rir" ${rir ? 'selected' : ''}>RIR</option>
        </select></label>
        <label><span>Усилие</span><input name="effortValue" type="number" min="${rir ? 0 : 1}" max="10" inputmode="decimal" step="${rir ? 1 : 'any'}" required value="${escapeHTML(latest?.effortValue ?? 8)}"></label>
        <div class="log-save">
          <button class="btn btn-accent set-add-btn" type="submit">${edit ? icon('check', 17) + ' Сохранить' : icon('plus', 17) + ' Подход'}</button>
          ${edit ? `<button type="button" class="log-action" data-action="cancel-set" title="Отмена" aria-label="Отменить изменение">${icon('x', 18)}</button>` : ''}
        </div>
      </div>
      <p class="set-help">${effortHint(rir)}</p>
    </form>`;
}

function effortHint(rir) {
  return rir ? 'RIR — сколько повторений осталось в запасе, от 0 до 10.' : 'RPE — тяжесть подхода от 1 до 10. Укажи 0 кг для собственного веса.';
}

export function renderSetLogger(exercise, sessionId, workoutId, options = {}) {
  const sets = getSetsForExercise(exercise.id, sessionId);
  const open = options.inline || (options.open ?? !!sets.length);
  const tag = options.inline ? 'div' : 'details';
  return `<${tag} class="set-log" data-set-log="${escapeHTML(exercise.id)}"
      data-session-id="${escapeHTML(sessionId)}" data-workout-id="${escapeHTML(workoutId)}"
      data-exercise-name="${escapeHTML(exercise.name)}" data-timed="${timedExercise(exercise)}"
      ${!options.inline && open ? 'open' : ''}>
    ${options.inline ? '' : `<summary>Журнал подходов
      <span class="set-count">${sets.length ? exerciseCount(sets.length) : 'Записать'}</span>${icon('chevronDown', 17)}
    </summary>`}
    <div class="set-log-content">${open ? renderForm(exercise, sessionId, workoutId, sets) : ''}</div>
  </${tag}>`;
}

function refresh(log, editId) {
  const { setLog: id, exerciseName: name, timed, sessionId, workoutId } = log.dataset;
  const sets = getSetsForExercise(id, sessionId);
  const count = log.querySelector('.set-count');
  if (count) count.textContent = sets.length ? exerciseCount(sets.length) : 'Записать';
  log.querySelector('.set-log-content').innerHTML = renderForm({ id, name, timed: timed === 'true' }, sessionId, workoutId, sets, editId);
  if (editId) {
    const weight = log.querySelector('[name="weightKg"]');
    weight.focus({ preventScroll: true });
    weight.select();
    weight.scrollIntoView({ block: 'nearest' });
  }
  return sets.length;
}

function afterChange(log, action, record) {
  const keyboard = log.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
  const count = refresh(log);
  if (keyboard) log.querySelector('.set-add-btn').focus({ preventScroll: true });
  const { setLog: exerciseId, sessionId } = log.dataset;
  document.dispatchEvent(new CustomEvent('sets-changed', {
    detail: { exerciseId, sessionId, action, record, count }
  }));
  window.showToast?.({ add: 'Подход записан', edit: 'Подход обновлён', delete: 'Подход удалён' }[action]);
}

function sessionValid(log) {
  const session = readJSON('gym_session');
  if (String(session?.sessionId || session?.started) === log.dataset.sessionId) return true;
  window.showToast?.('Тренировка изменилась в другой вкладке. Обнови страницу.');
  return false;
}

function setMode(form, isTimed) {
  form.querySelectorAll('[data-mode]').forEach(button => {
    button.setAttribute('aria-pressed', String((button.dataset.mode === 'time') === isTimed));
  });
  const duration = form.querySelector('[data-log-time]');
  duration.hidden = duration.disabled = !isTimed;
  form.querySelector('[data-log-reps]').hidden = form.elements.reps.disabled = isTimed;
  if (isTimed && !form.elements.weightKg.value) form.elements.weightKg.value = '0';
}

export function initSetLog(root) {
  if (!root || root.dataset.setLogInitialized === 'true') return;
  root.dataset.setLogInitialized = 'true';

  // Mounted when opened, so a large catalogue does not create hundreds of hidden controls.
  root.addEventListener('toggle', event => {
    const log = event.target;
    if (log.matches('[data-set-log]') && log.open && !log.querySelector('form')) refresh(log);
  }, true);

  root.addEventListener('submit', event => {
    const form = event.target.closest('[data-set-form]');
    if (!form) return;
    event.preventDefault();
    const log = form.closest('[data-set-log]');
    if (!sessionValid(log)) return;
    const data = Object.fromEntries(new FormData(form));
    const { sessionId, workoutId, exerciseId, exerciseName, editId } = form.dataset;
    const input = {
      sessionId, workoutId, exerciseId, exerciseName,
      weightKg: data.weightKg.trim().replace(/^([.,])/, '0$1'),
      reps: data.reps,
      durationSec: data.reps == null ? Number(data.minutes) * 60 + Number(data.seconds) : null,
      effortType: data.effortType,
      effortValue: data.effortValue
    };
    const saved = editId ? updateSetEntry(editId, input) : addSetEntry(input);
    if (!saved.ok) return window.showToast?.(saved.error);
    afterChange(log, editId ? 'edit' : 'add', saved.record);
  });

  root.addEventListener('change', event => {
    if (!event.target.matches('[data-set-form] [name="effortType"]')) return;
    const form = event.target.form;
    const value = form.elements.effortValue;
    const rir = event.target.value === 'rir';
    value.min = rir ? '0' : '1';
    value.step = rir ? '1' : 'any';
    value.value = rir ? '2' : '8';
    form.querySelector('.set-help').textContent = effortHint(rir);
  });

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    const log = button?.closest('[data-set-log]');
    if (!log) return;
    const { mode, action } = button.dataset;
    if (mode) return setMode(button.form, mode === 'time');
    if (action === 'cancel-set') return refresh(log);
    const id = button.closest('.log-row')?.dataset.id;
    if (!id) return;
    if (action === 'edit-set') return refresh(log, id);
    if (action !== 'delete-set') return;
    const record = getSetsForExercise(log.dataset.setLog, log.dataset.sessionId).find(item => String(item.id) === id);
    if (!record) return window.showToast?.('Подход уже удалён');
    confirmDialog('Удалить подход?', [record.exerciseName, result(record), effort(record)].join(' · '), 'Удалить', () => {
      if (!sessionValid(log)) return;
      if (!deleteSetEntry(id)) return window.showToast?.('Не удалось удалить подход');
      afterChange(log, 'delete', record);
    }, true);
  });
}
