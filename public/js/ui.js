// 通用 UI 工具：图标、时间、弹窗、提示
export const MOODS = [
  { key: 'happy', emoji: '😊', label: '开心' },
  { key: 'love', emoji: '🥰', label: '想你' },
  { key: 'calm', emoji: '😌', label: '平静' },
  { key: 'tired', emoji: '😪', label: '有点累' },
  { key: 'sad', emoji: '🥺', label: '难过' },
  { key: 'angry', emoji: '😤', label: '生气' },
  { key: 'excited', emoji: '🤩', label: '超期待' },
  { key: 'sick', emoji: '🤒', label: '不舒服' }
];

export const WEATHERS = [
  { key: 'sunny', emoji: '☀️', label: '晴' },
  { key: 'cloudy', emoji: '⛅', label: '多云' },
  { key: 'overcast', emoji: '☁️', label: '阴' },
  { key: 'rain', emoji: '🌧️', label: '雨' },
  { key: 'snow', emoji: '❄️', label: '雪' },
  { key: 'wind', emoji: '🍃', label: '风' }
];

export const CATEGORIES = [
  { key: 'food', emoji: '🍜', label: '吃饭' },
  { key: 'shopping', emoji: '🛍️', label: '购物' },
  { key: 'transport', emoji: '🚕', label: '出行' },
  { key: 'fun', emoji: '🎬', label: '娱乐' },
  { key: 'home', emoji: '🏠', label: '生活' },
  { key: 'travel', emoji: '✈️', label: '旅行' },
  { key: 'gift', emoji: '🎁', label: '礼物' },
  { key: 'health', emoji: '💊', label: '健康' },
  { key: 'other', emoji: '✨', label: '其他' }
];

export const REACTIONS = [
  { emoji: '❤️', label: '喜欢' },
  { emoji: '🫂', label: '抱抱' },
  { emoji: '😘', label: '亲亲' },
  { emoji: '😂', label: '哈哈' },
  { emoji: '🥺', label: '想你' },
  { emoji: '👏', label: '好棒' }
];

export const EMOJIS = ['🐰', '🐻', '🐱', '🐶', '🦊', '🐼', '🐷', '🐨', '🐯', '🦁', '🐸', '🐧', '🦋', '🌻', '🌙', '☁️', '🍑', '🍓'];

export const moodOf = (key) => MOODS.find((m) => m.key === key) || MOODS[2];
export const weatherOf = (key) => WEATHERS.find((w) => w.key === key) || null;
export const categoryOf = (key) => CATEGORIES.find((c) => c.key === key) || CATEGORIES[8];

const ICONS = {
  home: '<path d="M3.5 10.4 12 3.5l8.5 6.9"/><path d="M5.6 9.4V20a.8.8 0 0 0 .8.8h11.2a.8.8 0 0 0 .8-.8V9.4"/><path d="M9.6 20.8v-6.2h4.8v6.2"/>',
  book: '<path d="M4.5 5.6A2.6 2.6 0 0 1 7.1 3h12.4v17.2H7.1a2.6 2.6 0 0 0-2.6 2.6z"/><path d="M4.5 19.2a2.6 2.6 0 0 1 2.6-2.6h12.4"/><path d="M8.8 7.6h6.8"/>',
  photos: '<rect x="3.2" y="4.2" width="17.6" height="15.6" rx="3"/><circle cx="8.6" cy="9.4" r="1.6"/><path d="m4.2 16.8 4.9-4.4 3.8 3.2 3-2.6 4 3.6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.4 6 1.2 1.2L7 4.8"/><path d="m3.4 12 1.2 1.2L7 10.8"/><path d="m3.4 18 1.2 1.2L7 16.8"/>',
  user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.4 20.6c0-3.9 3.4-6.3 7.6-6.3s7.6 2.4 7.6 6.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  heart: '<path d="M12 20.2S4.4 15.4 4.4 10a4.3 4.3 0 0 1 7.6-2.7A4.3 4.3 0 0 1 19.6 10c0 5.4-7.6 10.2-7.6 10.2z"/>',
  calendar: '<rect x="3.6" y="5" width="16.8" height="15.4" rx="2.6"/><path d="M8 3.4v3.2M16 3.4v3.2M3.6 9.8h16.8"/>',
  wallet: '<path d="M4 7.6A2.4 2.4 0 0 1 6.4 5.2h11.2A2.4 2.4 0 0 1 20 7.6v9.6a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 17.2z"/><path d="M4 10.4h16"/><circle cx="16.2" cy="14.6" r="1.1"/>',
  sparkle: '<path d="m12 3.4 1.7 4.6 4.6 1.7-4.6 1.7L12 16l-1.7-4.6L5.7 9.7l4.6-1.7z"/><path d="m18.4 15.4.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  dots: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  pencil: '<path d="M4.5 19.5 5.3 16 16.6 4.7a2 2 0 0 1 2.8 2.8L8 18.7z"/><path d="m14.6 6.7 2.8 2.8"/>',
  trash: '<path d="M4.5 6.6h15"/><path d="M9.4 3.6h5.2"/><path d="M6.6 6.6 7.3 19a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5l.7-12.4"/><path d="M10.4 10.4v6.4M13.6 10.4v6.4"/>',
  copy: '<rect x="8.4" y="8.4" width="11.2" height="11.2" rx="2.4"/><path d="M15.6 5.2a2.4 2.4 0 0 0-2.2-1.6H6.8a2.4 2.4 0 0 0-2.4 2.4v6.6c0 1 .6 1.8 1.6 2.2"/>',
  lock: '<rect x="4.8" y="10.4" width="14.4" height="9.8" rx="2.4"/><path d="M8.2 10.4V7.6a3.8 3.8 0 0 1 7.6 0v2.8"/><circle cx="12" cy="15" r="1.2"/>',
  download: '<path d="M12 4v10.4"/><path d="m7.6 10.6 4.4 4.4 4.4-4.4"/><path d="M4.6 18.4v1.2a1 1 0 0 0 1 1h12.8a1 1 0 0 0 1-1v-1.2"/>',
  logout: '<path d="M14.6 4.4h3.2a2 2 0 0 1 2 2v11.2a2 2 0 0 1-2 2h-3.2"/><path d="m10 8.2-3.8 3.8L10 15.8"/><path d="M6.2 12h9.4"/>',
  shield: '<path d="M12 3.4 5.4 6v5.8c0 4.3 2.9 7.4 6.6 8.8 3.7-1.4 6.6-4.5 6.6-8.8V6z"/><path d="m9.2 12 1.9 1.9 3.8-3.8"/>',
  camera: '<path d="M4.4 8.6h2.2l1.4-2.2h8l1.4 2.2h2.2a1.4 1.4 0 0 1 1.4 1.4v8.2a1.4 1.4 0 0 1-1.4 1.4H4.4A1.4 1.4 0 0 1 3 18.2V10a1.4 1.4 0 0 1 1.4-1.4z"/><circle cx="12" cy="14" r="3.1"/>',
  pin: '<path d="M12 21s6.4-6 6.4-11a6.4 6.4 0 1 0-12.8 0C5.6 15 12 21 12 21z"/><circle cx="12" cy="10" r="2.4"/>',
  clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 1.8"/>',
  refresh: '<path d="M20 11.4a8 8 0 1 0-2.5 5.9"/><path d="M20.4 4.8v6.4h-6.4"/>',
  gift: '<rect x="3.8" y="9.4" width="16.4" height="3.4" rx="1"/><path d="M5.4 12.8v7a1.4 1.4 0 0 0 1.4 1.4h10.4a1.4 1.4 0 0 0 1.4-1.4v-7"/><path d="M12 9.4v11.8"/><path d="M12 9.4S9.2 9.4 8 8.2a2.2 2.2 0 1 1 3.2-3.1c.8 1 .8 4.3.8 4.3z"/><path d="M12 9.4s2.8 0 4-1.2a2.2 2.2 0 1 0-3.2-3.1c-.8 1-.8 4.3-.8 4.3z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  eye: '<path d="M2.8 12S6.4 5.6 12 5.6 21.2 12 21.2 12 17.6 18.4 12 18.4 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.8"/>',
  lockOpen: '<rect x="4.8" y="10.4" width="14.4" height="9.8" rx="2.4"/><path d="M8.2 10.4V7.6a3.8 3.8 0 0 1 7.2-1.6"/>'
};

export function icon(name, cls = '') {
  const path = ICONS[name] || ICONS.sparkle;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const pad = (n) => String(n).padStart(2, '0');

export function todayStr(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayStr(d);
}

export function parseYMD(value) {
  if (!value) return new Date(NaN);
  const [y, m, d] = String(value).split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function daysBetween(from, to) {
  return Math.round((parseYMD(to) - parseYMD(from)) / 86400000);
}

export function daysTogether(since) {
  if (!since) return 1;
  return Math.max(1, daysBetween(since, todayStr()) + 1);
}

export function weekdayCN(dateStr) {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][parseYMD(dateStr).getDay()];
}

export function fmtCN(dateStr) {
  const d = parseYMD(dateStr);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fmtShort(dateStr) {
  const d = parseYMD(dateStr);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fmtDot(dateStr) {
  const d = parseYMD(dateStr);
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

export function timeHM(iso) {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function relTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diff = (now - d) / 60000;
  if (diff < 1) return '刚刚';
  if (diff < 60) return `${Math.floor(diff)} 分钟前`;
  if (sameDay(d, now)) return `今天 ${timeHM(iso)}`;
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay(d, y)) return `昨天 ${timeHM(iso)}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

export function nextOccurrence(dateStr, repeat = 'yearly') {
  const base = parseYMD(dateStr);
  if (repeat === 'once') return base;
  const today = parseYMD(todayStr());
  let next = new Date(today.getFullYear(), base.getMonth(), base.getDate(), 12);
  if (next < today) next = new Date(today.getFullYear() + 1, base.getMonth(), base.getDate(), 12);
  return next;
}

export function daysUntil(dateStr, repeat = 'yearly') {
  const target = nextOccurrence(dateStr, repeat);
  const today = parseYMD(todayStr());
  return Math.round((target - today) / 86400000);
}

export function fmtMoney(value) {
  const n = Number(value) || 0;
  const fixed = Math.round(n * 100) / 100;
  return fixed.toLocaleString('zh-CN', { minimumFractionDigits: fixed % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
}

export function monthKey(dateStr) {
  const d = parseYMD(dateStr);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return `${y}年${m}月`;
}

export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function avatar(member, cls = '') {
  if (!member) return `<span class="avatar ${cls}">🍃</span>`;
  return `<span class="avatar ${cls}" title="${esc(member.name)}">${esc(member.emoji || '🍃')}</span>`;
}

export function toast(message, type = 'ok') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'err' ? 'err' : ''}`;
  el.innerHTML = `${icon(type === 'err' ? 'x' : 'check', 'sm')}<span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 220);
  }, 2600);
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const input = document.createElement('textarea');
    input.value = value;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    input.remove();
    return ok;
  }
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function debounce(fn, wait = 300) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/* ------------------------------------------------------------------ modal */
let openDialogs = 0;

export function modalOpen() {
  return openDialogs > 0;
}

export function openModal(options) {
  const {
    title,
    sub = '',
    body = '',
    submit = '保存',
    cancelText = '取消',
    footer = null,
    hideSubmit = false,
    onSubmit = null,
    onMount = null,
    onClose = null,
    size = ''
  } = options;

  const root = document.getElementById('modal-root');
  const dialog = document.createElement('dialog');
  dialog.className = 'modal';
  if (size) dialog.dataset.size = size;

  const defaultFoot = hideSubmit
    ? `<button type="button" class="btn btn-quiet" data-close>${esc(cancelText)}</button>`
    : `<button type="button" class="btn btn-quiet" data-close>${esc(cancelText)}</button>
       <button type="submit" class="btn btn-primary" data-submit>${esc(submit)}</button>`;

  dialog.innerHTML = `
    <form class="modal-card" novalidate>
      <div class="modal-head">
        <div class="mh-text">
          <h2>${esc(title)}</h2>
          ${sub ? `<p>${esc(sub)}</p>` : ''}
        </div>
        <button type="button" class="icon-btn" data-close aria-label="关闭">${icon('x')}</button>
      </div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot">${footer === null ? defaultFoot : footer}</div>
    </form>`;

  root.appendChild(dialog);
  const form = dialog.querySelector('form');
  let closed = false;

  const finish = (value) => {
    if (typeof onClose === 'function') onClose(value);
    document.dispatchEvent(new CustomEvent('women:modal-closed'));
  };

  const close = (value) => {
    if (closed) return;
    closed = true;
    openDialogs = Math.max(0, openDialogs - 1);
    if (dialog.open) dialog.close(value);
    dialog.remove();
    finish(value);
  };

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close('dismiss');
  });
  dialog.addEventListener('close', () => {
    if (!closed) {
      closed = true;
      openDialogs = Math.max(0, openDialogs - 1);
      dialog.remove();
      finish('dismiss');
    }
  });
  dialog.addEventListener('click', (event) => {
    const target = event.target.closest('[data-close]');
    if (target && dialog.contains(target)) close('cancel');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!onSubmit) return close('ok');
    const button = form.querySelector('[data-submit]');
    if (button) button.disabled = true;
    try {
      const result = await onSubmit(form);
      if (result !== false) close('ok');
    } catch (err) {
      console.error(err);
      toast(err?.message && err.message !== err.code ? err.message : '保存失败，再试一次', 'err');
    } finally {
      if (button) button.disabled = false;
    }
  });

  dialog.showModal();
  openDialogs += 1;
  if (onMount) onMount(dialog, close);

  setTimeout(() => {
    const first = dialog.querySelector('input:not([type=hidden]):not([type=file]), textarea');
    if (first && window.innerWidth > 720) first.focus({ preventScroll: true });
  }, 60);

  return { dialog, close, form };
}

export function confirmDialog({ title, text, okText = '确定', danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const { dialog, close } = openModal({
      title,
      sub: text,
      hideSubmit: true,
      footer: `<button type="button" class="btn btn-quiet" data-close>再想想</button>
               <button type="button" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" data-ok>${esc(okText)}</button>`,
      onClose: () => done(false)
    });
    dialog.querySelector('[data-ok]').addEventListener('click', () => {
      done(true);
      close('ok');
    });
  });
}

export function emptyState(iconName, title, text, action = '') {
  return `<div class="empty">
    <div class="empty-art">${icon(iconName, 'lg')}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${action}
  </div>`;
}

export function bindEmojiPick(scope, onPick) {
  scope.querySelectorAll('[data-emoji]').forEach((button) => {
    button.addEventListener('click', () => {
      scope.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('active', b === button));
      if (onPick) onPick(button.dataset.emoji);
    });
  });
}

export function isSmallScreen() {
  return window.matchMedia('(max-width: 720px)').matches;
}
