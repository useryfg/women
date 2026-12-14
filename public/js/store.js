import { api, getSession, fetchMediaBuffer } from './api.js';
import { deriveContentKey, decryptText, decryptBytes, unb64 } from './crypto.js';
import { todayStr, moodOf } from './ui.js';

export const state = {
  session: null,
  key: null,
  ready: false,
  space: null,
  me: null,
  partner: null,
  members: [],
  entries: [],
  todos: [],
  wishes: [],
  ledger: [],
  anniversaries: [],
  moods: [],
  media: [],
  online: [],
  serverTime: null
};

const mediaCache = new Map();

export async function unlockWithSession() {
  const session = getSession();
  if (!session) return false;
  state.session = session;
  try {
    state.key = await deriveContentKey(unb64(session.secret));
  } catch {
    return false;
  }
  return true;
}

async function decryptItems(list) {
  const out = [];
  for (const item of list) {
    if (!item.payload) {
      out.push({ ...item, _broken: true });
      continue;
    }
    const raw = await decryptText(state.key, item.payload);
    let payload = null;
    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch {
        payload = null;
      }
    }
    out.push({ ...item, ...(payload || {}), _broken: !payload });
  }
  return out;
}

export async function refresh() {
  const data = await api('/bootstrap');
  state.space = data.space;
  state.me = data.me;
  state.members = data.space.members || [];
  state.online = state.members.filter((m) => m.online).map((m) => m.id);
  state.meMember = state.members.find((m) => m.id === state.me) || null;
  state.partner = state.members.find((m) => m.id !== state.me) || null;

  const [entries, todos, wishes, ledger, anniversaries, moods] = await Promise.all([
    decryptItems(data.entries || []),
    decryptItems(data.todos || []),
    decryptItems(data.wishes || []),
    decryptItems(data.ledger || []),
    decryptItems(data.anniversaries || []),
    decryptItems(data.moods || [])
  ]);

  state.entries = entries;
  state.todos = todos;
  state.wishes = wishes;
  state.ledger = ledger;
  state.anniversaries = anniversaries;
  state.moods = moods;
  state.media = data.media || [];
  state.serverTime = data.serverTime;
  state.ready = true;
  return state;
}

export function applyPresence(ids) {
  state.online = Array.isArray(ids) ? ids : [];
  state.members = state.members.map((m) => ({ ...m, online: state.online.includes(m.id) }));
  state.meMember = state.members.find((m) => m.id === state.me) || null;
  state.partner = state.members.find((m) => m.id !== state.me) || null;
}

export function connectStream({ onRefresh, onPresence, onReady }) {
  const session = getSession();
  if (!session) return null;
  const source = new EventSource(`/api/stream?token=${encodeURIComponent(session.token)}`);
  source.addEventListener('refresh', () => onRefresh && onRefresh());
  source.addEventListener('presence', (event) => {
    try {
      const data = JSON.parse(event.data);
      applyPresence(data.online || []);
      if (onPresence) onPresence();
    } catch {
      /* ignore */
    }
  });
  source.addEventListener('ready', (event) => {
    try {
      const data = JSON.parse(event.data);
      applyPresence(data.online || []);
      if (onPresence) onPresence();
      if (onReady) onReady();
    } catch {
      /* ignore */
    }
  });
  return source;
}

export async function mediaUrl(mediaId) {
  if (!mediaId) return null;
  if (mediaCache.has(mediaId)) return mediaCache.get(mediaId);
  const promise = (async () => {
    const buffer = await fetchMediaBuffer(mediaId);
    const bytes = await decryptBytes(state.key, buffer);
    return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
  })().catch((err) => {
    mediaCache.delete(mediaId);
    throw err;
  });
  mediaCache.set(mediaId, promise);
  return promise;
}

export function mediaMeta(mediaId) {
  return state.media.find((m) => m.id === mediaId) || null;
}

export function albumPhotos() {
  const photos = [];
  for (const entry of state.entries) {
    for (const mediaId of entry.media || []) {
      if (!mediaMeta(mediaId)) continue;
      photos.push({ id: mediaId, entry });
    }
  }
  return photos;
}

export function groupEntriesByDate(entries = state.entries) {
  const groups = [];
  let current = null;
  for (const entry of entries) {
    if (!current || current.date !== entry.date) {
      current = { date: entry.date, items: [] };
      groups.push(current);
    }
    current.items.push(entry);
  }
  return groups;
}

export function moodFor(memberId, date = todayStr()) {
  return state.moods.find((m) => m.memberId === memberId && m.date === date) || null;
}

export function myMood() {
  return state.me ? moodFor(state.me) : null;
}

export function partnerMood() {
  return state.partner ? moodFor(state.partner.id) : null;
}

export function nextUpcoming() {
  const today = new Date(`${todayStr()}T12:00:00`);
  const items = [];
  if (state.space?.togetherSince) {
    items.push({
      id: 'together',
      title: '我们在一起',
      emoji: '💞',
      date: state.space.togetherSince,
      repeat: 'yearly',
      _pseudo: true
    });
  }
  for (const ann of state.anniversaries) items.push({ ...ann, repeat: ann.repeat || 'yearly' });

  const scored = items.map((item) => {
    const base = new Date(`${item.date}T12:00:00`);
    let next;
    if (item.repeat === 'once') {
      next = base;
    } else {
      next = new Date(today.getFullYear(), base.getMonth(), base.getDate(), 12);
      if (next.getTime() < today.getTime()) {
        next = new Date(today.getFullYear() + 1, base.getMonth(), base.getDate(), 12);
      }
    }
    const days = Math.round((next - today) / 86400000);
    return { ...item, days, nextDate: next };
  });

  const upcoming = scored.filter((item) => item.days >= 0);
  const pool = upcoming.length ? upcoming : scored;
  pool.sort((a, b) => a.days - b.days);
  return pool[0] || null;
}

export function myTodosToday() {
  const today = todayStr();
  return state.todos.filter((t) => !t.done && (!t.due || t.due <= today));
}

export function pendingTodos() {
  return state.todos.filter((t) => !t.done);
}

export function completedTodos() {
  return state.todos.filter((t) => t.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
}

export function memberById(memberId) {
  if (!memberId) return null;
  if (memberId === 'both') return null;
  return state.members.find((m) => m.id === memberId) || null;
}

export function moodInfo(entry) {
  return moodOf(entry.mood);
}

export function resetState() {
  state.ready = false;
  state.space = null;
  state.me = null;
  state.partner = null;
  state.members = [];
  state.entries = [];
  state.todos = [];
  state.wishes = [];
  state.ledger = [];
  state.anniversaries = [];
  state.moods = [];
  state.media = [];
  state.online = [];
  mediaCache.clear();
}
