const KEY = 'tinywins-v1';
const $ = s => document.querySelector(s);

// Local date as YYYY-MM-DD (toISOString would use UTC and shift the day).
const dayKey = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
};

const blank = () => ({ date: dayKey(), tasks: [], habits: [], sessions: 0, theme: '' });

function clean(raw) {
  if (!raw || !Array.isArray(raw.tasks) || !Array.isArray(raw.habits)) throw new Error('Not a Tiny Wins backup');
  return {
    date: String(raw.date),
    tasks: raw.tasks.map(t => ({ text: String(t.text), done: !!t.done })),
    habits: raw.habits.map(h => ({ name: String(h.name), days: Array.isArray(h.days) ? h.days.map(String) : [] })),
    sessions: Number(raw.sessions) || 0,
    theme: raw.theme === 'dark' || raw.theme === 'light' ? raw.theme : ''
  };
}

// First visit: show examples so the page is not blank. Delete them with ✕.
const starter = () => ({
  ...blank(),
  tasks: ['Plan my day', 'Finish one important task', 'Take a 20 minute walk'].map(text => ({ text, done: false })),
  habits: ['Drink water', 'Read 10 pages'].map(name => ({ name, days: [] }))
});

let state = starter();
try { state = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

// New day: finished tasks clear, unfinished ones carry over.
function rollover() {
  if (state.date === dayKey()) return;
  state.date = dayKey();
  state.tasks = state.tasks.filter(t => !t.done);
  state.sessions = 0;
  save();
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function streak(days) {
  let i = days.includes(dayKey()) ? 0 : -1; // today not done yet keeps the streak alive
  let n = 0;
  while (days.includes(dayKey(i))) { n++; i--; }
  return n;
}

const removeButton = (list, i, label) => el('button', {
  type: 'button', className: 'del', textContent: '✕', ariaLabel: 'Delete ' + label,
  onclick: () => { list.splice(i, 1); update(); }
});

function render() {
  rollover();
  const dark = state.theme ? state.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('#today').textContent = new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' });

  $('#tasks').replaceChildren(...state.tasks.map((t, i) => el('li', { className: t.done ? 'done' : '' },
    el('input', { type: 'checkbox', checked: t.done, ariaLabel: t.text, onchange: () => { t.done = !t.done; update(); } }),
    el('span', { className: 'name', textContent: t.text }),
    removeButton(state.tasks, i, t.text))));
  const done = state.tasks.filter(t => t.done).length;
  $('#progress').textContent = state.tasks.length ? `${done} of ${state.tasks.length} done` : 'What matters most today?';
  const full = state.tasks.length >= 3;
  $('#taskInput').disabled = $('#taskForm button').disabled = full;
  $('#taskInput').placeholder = full ? 'Three is enough. Finish one first.' : 'Add a priority';

  $('#habits').replaceChildren(...state.habits.map((h, i) => el('li', {},
    el('span', { className: 'name', textContent: h.name }),
    el('span', { className: 'streak', textContent: `${streak(h.days)} day streak` }),
    ...[-6, -5, -4, -3, -2, -1, 0].map(o => {
      const key = dayKey(o), on = h.days.includes(key);
      const d = new Date(); d.setDate(d.getDate() + o);
      return el('button', {
        type: 'button', className: 'day' + (on ? ' on' : ''), disabled: o !== 0,
        textContent: d.toLocaleDateString('en', { weekday: 'narrow' }),
        ariaLabel: `${h.name} ${key}`, ariaPressed: String(on),
        onclick: () => { h.days = on ? h.days.filter(x => x !== key) : [...h.days, key]; update(); }
      });
    }),
    removeButton(state.habits, i, h.name))));

  $('#sessions').textContent = `Focus sessions today: ${state.sessions}`;
}

const update = () => { save(); render(); };

function addFrom(form, input, add) {
  $(form).onsubmit = e => {
    e.preventDefault();
    const value = $(input).value.trim();
    if (!value) return;
    rollover();
    add(value);
    $(input).value = '';
    update();
  };
}
addFrom('#taskForm', '#taskInput', text => { if (state.tasks.length < 3) state.tasks.push({ text, done: false }); });
addFrom('#habitForm', '#habitInput', name => state.habits.push({ name, days: [] }));

// Timer uses an end time, so it stays accurate in background tabs.
let minutes = 25, left = 25 * 60, endsAt = null;

function showTime() {
  const text = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  $('#time').textContent = text;
  document.title = endsAt ? `${text} · Tiny Wins` : 'Tiny Wins';
  $('#start').textContent = endsAt ? 'Pause' : 'Start';
}

function setTimer(min) { minutes = min; left = min * 60; endsAt = null; showTime(); }

function tick() {
  if (!endsAt) return;
  left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
  if (left === 0) {
    const wasFocus = minutes === 25;
    setTimer(minutes);
    if (wasFocus) { rollover(); state.sessions++; update(); }
    alert(wasFocus ? 'Focus session done. Take a break!' : 'Break over. Ready to focus?');
  }
  showTime();
}

$('#start').onclick = () => {
  if (endsAt) { tick(); endsAt = null; } else endsAt = Date.now() + left * 1000;
  showTime();
};
$('#reset').onclick = () => setTimer(minutes);
document.querySelectorAll('[data-min]').forEach(b => b.onclick = () => setTimer(Number(b.dataset.min)));
setInterval(tick, 500);

$('#theme').onclick = () => {
  state.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  update();
};

$('#export').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: `tiny-wins-${dayKey()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

$('#import').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const next = clean(JSON.parse(await file.text()));
    if (confirm('Replace your current data with this backup?')) { state = next; update(); }
  } catch (err) { alert('That file is not a valid Tiny Wins backup.'); }
  e.target.value = '';
};

document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
render();
showTime();
