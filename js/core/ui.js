import { shapes } from './icons.js';

export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name] ?? ''}</svg>`;
}

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

export function plural(count, words) {
  const n = Math.abs(count);
  if (n % 100 >= 11 && n % 100 <= 14) return words[2];
  return words[n % 10 === 1 ? 0 : (n % 10 >= 2 && n % 10 <= 4 ? 1 : 2)];
}

// The same locally cached 4 × 4 sprite is shared by the library and workout lists.
const thumbnails = [
  [/канат/, 15], [/гребн|гребл(я|ю) на/, 14], [/велотр|кардио|hiit|ходьб|плавани|бег/,12],
  [/жим ногами|гакк/, 1], [/сгибани[ея] ног в тренаж|разгибани[ея] ног/, 4],
  [/римском|гиперэкстенз/, 7], [/перекладин|подтягивани|висе|брусьях/, 13],
  [/ez|французский жим со штангой/, 11], [/жим штанги лёжа|жим штанги лежа/, 8],
  [/подъём на носки|подъем на носки|блин/, 5], [/планк|коврик|берпи|скручивания на полу|отжимани|ног лёжа/, 6],
  [/блок|тренаж|кроссовер|pec deck/, 10], [/гир[еяио]|сумо/, 3],
  [/румынская тяга с гантел|махи|жим гантел|разведени|молотков|гантелей/, 2],
  [/гантел|арнольда|концентрир/, 9], [/штанг|тяга|присед/, 0], [/скручив|пресс/, 6]
];
export function equipmentImage(ex) {
  const name = String(ex.name || '').toLocaleLowerCase('ru');
  if (/беговая дорож|ходьба|плавание/.test(name)) {
    return `<span class="equipment-img" aria-hidden="true" style="background-image:none">
      <svg viewBox="0 0 64 64" fill="none" stroke="#babdc4" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5">
        <path d="M7 46 49 40q8-1 8 4t-6 5L9 54q-5 0-5-4 0-3 3-4Z" fill="#404248"/>
        <path d="M45 40 51 18M31 25l19-4 7 3M41 10l13-3-3 11-13 3Z" fill="#25272c"/>
        <path d="m10 50 25-3m8-31 4-1" stroke="#c6fa43"/>
      </svg></span>`;
  }
  const i = thumbnails.find(([test]) => test.test(name))?.[1] ?? 9;
  return `<span class="equipment-img" aria-hidden="true" style="background-position:${i % 4 * 100 / 3}% ${Math.floor(i / 4) * 100 / 3}%"></span>`;
}

let toastTimeout;
export function showToast(message) {
  const node = document.getElementById('toast');
  node.textContent = message;
  const owner = document.querySelector('dialog[open]') || document.body;
  if (node.parentElement !== owner) owner.append(node);
  node.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => node.classList.remove('show'), 3200);
}

export function openDialog(title, body, onSubmit) {
  const dialog = document.getElementById('dialog');
  if (dialog.open) dialog.close();
  document.body.append(document.getElementById('toast'));
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${escapeHTML(title)}</h2>
    <button class="icon-btn" type="button" aria-label="Закрыть" data-dismiss>${icon('close')}</button></div>
    <div class="dialog-body">${body}</div>`;
  dialog.onsubmit = event => {
    event.preventDefault();
    onSubmit?.(new FormData(event.target), event.target, dialog);
  };
  dialog.onclick = event => {
    if (event.target.closest('[data-dismiss]')) dialog.close();
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
  };
  dialog.showModal();
  dialog.scrollTop = 0;
  return dialog;
}

export function confirmDialog(title, details, action, callback, danger = false) {
  openDialog(title, `<form><p>${escapeHTML(details)}</p><div class="dialog-actions">
    <button type="button" class="btn btn-outline" data-dismiss>Отмена</button>
    <button class="btn ${danger ? 'btn-danger' : 'btn-accent'}">${escapeHTML(action)}</button></div></form>`,
  (_data, _form, dialog) => { dialog.close(); callback(); });
}
