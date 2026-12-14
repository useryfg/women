// 我们 · 双人私密空间
// 零依赖 Node 服务端：静态资源 + JSON API + SSE 实时同步
import http from 'node:http';
import https from 'node:https';
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.WOMEN_DATA ? path.resolve(process.env.WOMEN_DATA) : path.join(ROOT, 'data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 5180);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 26 * 1024 * 1024;
const MAX_MEMBERS = 2;

const now = () => new Date().toISOString();
const id = (n = 12) => crypto.randomBytes(n).toString('hex').slice(0, n * 2);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const normCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------------------------------------------------------------- storage
function emptyDb() {
  return {
    spaces: {},
    tokens: {},
    entries: [],
    todos: [],
    wishes: [],
    ledger: [],
    anniversaries: [],
    moods: [],
    media: []
  };
}

let db = emptyDb();
let saveTimer = null;
let saveChain = Promise.resolve();

async function loadDb() {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    db = { ...emptyDb(), ...parsed };
    // 每次启动留一份上一次的完整快照，误操作时还能捞回来。
    await fs.copyFile(DB_FILE, `${DB_FILE}.bak`).catch(() => {});
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[db] 读取失败，使用空数据库：', err.message);
    await persistDb();
  }
}

function persistDb() {
  saveChain = saveChain.then(async () => {
    const tmp = `${DB_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db));
    await fs.rename(tmp, DB_FILE);
  }).catch((err) => console.error('[db] 写入失败：', err.message));
  return saveChain;
}

function saveDb() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistDb();
  }, 40);
}

// ---------------------------------------------------------------- helpers
function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function fail(res, status, code, extra) {
  json(res, status, { error: code, ...(extra || {}) });
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) {
      const err = new Error('body_too_large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const err = new Error('bad_json');
    err.status = 400;
    throw err;
  }
}

function text(value, max = 120) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

function isIso(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isEnc(value, maxCt = 3 * 1024 * 1024) {
  return Boolean(value) && typeof value.iv === 'string' && typeof value.ct === 'string'
    && value.iv.length <= 64 && value.ct.length > 0 && value.ct.length <= maxCt;
}

function cleanEnc(value) {
  return { iv: value.iv, ct: value.ct };
}

function onlineIds(spaceId) {
  const ids = new Set();
  for (const client of sseClients) if (client.spaceId === spaceId) ids.add(client.memberId);
  return [...ids];
}

function publicSpace(space) {
  const online = onlineIds(space.id);
  return {
    id: space.id,
    name: space.name,
    togetherSince: space.togetherSince,
    createdAt: space.createdAt,
    members: space.members.map((m) => ({
      id: m.id,
      name: m.name,
      emoji: m.emoji,
      createdAt: m.createdAt,
      online: online.includes(m.id)
    }))
  };
}

function issueToken(spaceId, memberId) {
  const token = crypto.randomBytes(24).toString('base64url');
  db.tokens[token] = { spaceId, memberId, createdAt: now() };
  return token;
}

function authenticate(req, url) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : (url.searchParams.get('token') || '');
  if (!token) return null;
  const record = db.tokens[token];
  if (!record) return null;
  const space = db.spaces[record.spaceId];
  if (!space) return null;
  const member = space.members.find((m) => m.id === record.memberId);
  if (!member) return null;
  return { token, spaceId: space.id, memberId: member.id, space, member };
}

function scoped(list, spaceId) {
  return list.filter((item) => item.spaceId === spaceId);
}

function stripSpace(list) {
  return list.map(({ spaceId, ...rest }) => rest);
}

// ---------------------------------------------------------------- SSE
const sseClients = new Set();

function writeEvent(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    /* client gone */
  }
}

function broadcast(spaceId, event = 'refresh', data = {}) {
  for (const client of sseClients) {
    if (client.spaceId === spaceId) writeEvent(client.res, event, data);
  }
}

function broadcastPresence(spaceId) {
  const online = onlineIds(spaceId);
  broadcast(spaceId, 'presence', { online });
}

setInterval(() => {
  for (const client of sseClients) {
    try {
      client.res.write(': ping\n\n');
    } catch {
      sseClients.delete(client);
    }
  }
}, 25000).unref();

// ---------------------------------------------------------------- auth guard
function requireAuth(auth, res) {
  if (!auth) {
    fail(res, 401, 'unauthorized');
    return false;
  }
  return true;
}

// ---------------------------------------------------------------- routes
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

// -- 空间
route('GET', /^\/health$/, async (req, res) => {
  json(res, 200, { ok: true, spaces: Object.keys(db.spaces).length });
});

route('POST', /^\/space\/create$/, async (req, res, body) => {
  const name = text(body.nickname, 16);
  if (!name) return fail(res, 400, 'nickname_required');
  const codeHash = typeof body.codeHash === 'string' ? body.codeHash : '';
  if (!/^[a-f0-9]{64}$/.test(codeHash)) return fail(res, 400, 'code_hash_required');
  if (!body.keyWrap || !isEnc(body.keyWrap) || !body.keyWrap.salt) return fail(res, 400, 'key_wrap_required');

  for (const existing of Object.values(db.spaces)) {
    if (existing.codeHash === codeHash) return fail(res, 409, 'code_taken');
  }

  const spaceId = id(12);
  const member = {
    id: id(8),
    name,
    emoji: text(body.emoji, 8) || '🌱',
    createdAt: now()
  };
  const space = {
    id: spaceId,
    name: text(body.spaceName, 24) || '我们的小屋',
    togetherSince: isDate(body.togetherSince) ? body.togetherSince : new Date().toISOString().slice(0, 10),
    createdAt: now(),
    codeHash,
    keyWrap: {
      salt: String(body.keyWrap.salt).slice(0, 128),
      iv: body.keyWrap.iv,
      ct: body.keyWrap.ct
    },
    members: [member]
  };
  db.spaces[spaceId] = space;
  const token = issueToken(spaceId, member.id);
  saveDb();
  json(res, 200, { token, memberId: member.id, space: publicSpace(space) });
});

const joinAttempts = new Map();
route('POST', /^\/space\/join$/, async (req, res, body) => {
  const ip = req.socket.remoteAddress || 'unknown';
  const bucket = joinAttempts.get(ip) || { count: 0, reset: Date.now() + 60_000 };
  if (Date.now() > bucket.reset) {
    bucket.count = 0;
    bucket.reset = Date.now() + 60_000;
  }
  bucket.count += 1;
  joinAttempts.set(ip, bucket);
  if (bucket.count > 30) return fail(res, 429, 'too_many_attempts');

  const code = normCode(body.code);
  if (code.length !== 8) return fail(res, 400, 'invalid_code_format');
  const space = Object.values(db.spaces).find((s) => s.codeHash === sha256(code));
  if (!space) return fail(res, 404, 'invalid_code');
  if (space.members.length >= MAX_MEMBERS) return fail(res, 409, 'space_full');

  const name = text(body.nickname, 16);
  if (!name) return fail(res, 400, 'nickname_required');

  const member = {
    id: id(8),
    name,
    emoji: text(body.emoji, 8) || '🌿',
    createdAt: now()
  };
  space.members.push(member);
  const token = issueToken(space.id, member.id);
  saveDb();
  broadcast(space.id);
  json(res, 200, {
    token,
    memberId: member.id,
    space: publicSpace(space),
    keyWrap: space.keyWrap
  });
});

route('POST', /^\/space\/preview$/, async (req, res, body) => {
  const code = normCode(body.code);
  if (code.length !== 8) return fail(res, 400, 'invalid_code_format');
  const space = Object.values(db.spaces).find((s) => s.codeHash === sha256(code));
  if (!space) return fail(res, 404, 'invalid_code');
  json(res, 200, {
    space: {
      id: space.id,
      name: space.name,
      togetherSince: space.togetherSince,
      createdAt: space.createdAt,
      members: space.members.map((m) => ({ id: m.id, name: m.name, emoji: m.emoji, createdAt: m.createdAt }))
    },
    keyWrap: space.keyWrap
  });
});

route('POST', /^\/space\/restore$/, async (req, res, body) => {
  const code = normCode(body.code);
  if (code.length !== 8) return fail(res, 400, 'invalid_code_format');
  const space = Object.values(db.spaces).find((s) => s.codeHash === sha256(code));
  if (!space) return fail(res, 404, 'invalid_code');
  const member = space.members.find((m) => m.id === body.memberId);
  if (!member) return fail(res, 404, 'member_not_found');
  const token = issueToken(space.id, member.id);
  saveDb();
  json(res, 200, { token, memberId: member.id, space: publicSpace(space), keyWrap: space.keyWrap });
});

route('GET', /^\/bootstrap$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  const { spaceId } = auth;
  const moods = scoped(db.moods, spaceId)
    .filter((m) => Date.parse(m.date) > Date.now() - 1000 * 60 * 60 * 24 * 45)
    .sort((a, b) => b.date.localeCompare(a.date));
  json(res, 200, {
    space: publicSpace(auth.space),
    me: auth.memberId,
    entries: stripSpace(scoped(db.entries, spaceId).slice().sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    )),
    todos: stripSpace(scoped(db.todos, spaceId).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt))),
    wishes: stripSpace(scoped(db.wishes, spaceId).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt))),
    ledger: stripSpace(scoped(db.ledger, spaceId).slice().sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))),
    anniversaries: stripSpace(scoped(db.anniversaries, spaceId).slice().sort((a, b) => a.date.localeCompare(b.date))),
    moods: stripSpace(moods),
    media: stripSpace(scoped(db.media, spaceId).map(({ spaceId: _s, memberId: _m, ...rest }) => rest)),
    serverTime: now()
  });
});

route('POST', /^\/logout$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  delete db.tokens[auth.token];
  saveDb();
  json(res, 200, { ok: true });
});

route('PUT', /^\/profile$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  const name = text(body.name, 16);
  if (!name) return fail(res, 400, 'nickname_required');
  auth.member.name = name;
  if (typeof body.emoji === 'string' && body.emoji) auth.member.emoji = text(body.emoji, 8);
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

route('PUT', /^\/space$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  if (body.name !== undefined) {
    const name = text(body.name, 24);
    if (!name) return fail(res, 400, 'name_required');
    auth.space.name = name;
  }
  if (body.togetherSince !== undefined) {
    if (!isDate(body.togetherSince)) return fail(res, 400, 'invalid_date');
    auth.space.togetherSince = body.togetherSince;
  }
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

route('POST', /^\/space\/recode$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  const codeHash = typeof body.codeHash === 'string' ? body.codeHash : '';
  if (!/^[a-f0-9]{64}$/.test(codeHash)) return fail(res, 400, 'code_hash_required');
  if (!body.keyWrap || !isEnc(body.keyWrap) || !body.keyWrap.salt) return fail(res, 400, 'key_wrap_required');
  auth.space.codeHash = codeHash;
  auth.space.keyWrap = { salt: String(body.keyWrap.salt).slice(0, 128), iv: body.keyWrap.iv, ct: body.keyWrap.ct };
  saveDb();
  json(res, 200, { ok: true });
});

// -- 记录
route('POST', /^\/entries$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  if (!isEnc(body.payload)) return fail(res, 400, 'payload_required');
  if (!isDate(body.date)) return fail(res, 400, 'invalid_date');

  const mediaIds = Array.isArray(body.media)
    ? body.media.map((m) => (typeof m === 'string' ? m : m && typeof m.id === 'string' ? m.id : null)).filter(Boolean)
    : [];
  const owned = [];
  for (const mediaId of mediaIds) {
    const record = db.media.find((m) => m.id === mediaId);
    if (!record || record.spaceId !== auth.spaceId || record.entryId) continue;
    owned.push(record);
  }

  const entry = {
    id: id(10),
    spaceId: auth.spaceId,
    authorId: auth.memberId,
    createdAt: now(),
    date: body.date,
    mood: text(body.mood, 16) || 'calm',
    weather: text(body.weather, 16) || '',
    payload: cleanEnc(body.payload),
    media: owned.map((m) => m.id),
    reactions: {}
  };
  db.entries.push(entry);
  for (const m of owned) {
    m.entryId = entry.id;
    m.createdAt = m.createdAt || now();
  }
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { entry: { ...entry, spaceId: undefined } });
});

route('PATCH', /^\/entries\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const entry = db.entries.find((e) => e.id === params[0] && e.spaceId === auth.spaceId);
  if (!entry) return fail(res, 404, 'not_found');

  if (body.payload !== undefined) {
    if (entry.authorId !== auth.memberId) return fail(res, 403, 'forbidden');
    if (!isEnc(body.payload)) return fail(res, 400, 'payload_required');
    entry.payload = cleanEnc(body.payload);
    if (isDate(body.date)) entry.date = body.date;
    if (body.mood !== undefined) entry.mood = text(body.mood, 16) || entry.mood;
    if (body.weather !== undefined) entry.weather = text(body.weather, 16);
    if (Array.isArray(body.media)) {
      const next = [];
      for (const mediaId of body.media.slice(0, 9)) {
        const record = db.media.find((m) => m.id === mediaId && m.spaceId === auth.spaceId);
        if (!record) continue;
        if (record.entryId && record.entryId !== entry.id) continue;
        next.push(record);
      }
      for (const old of db.media) {
        if (old.entryId === entry.id && !next.some((m) => m.id === old.id)) old.entryId = null;
      }
      for (const record of next) record.entryId = entry.id;
      entry.media = next.map((m) => m.id);
    }
    entry.updatedAt = now();
  }

  if (body.reaction !== undefined) {
    const emoji = text(body.reaction, 8);
    entry.reactions = entry.reactions || {};
    if (!emoji) delete entry.reactions[auth.memberId];
    else if (entry.reactions[auth.memberId] === emoji) delete entry.reactions[auth.memberId];
    else entry.reactions[auth.memberId] = emoji;
  }

  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

route('DELETE', /^\/entries\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const index = db.entries.findIndex((e) => e.id === params[0] && e.spaceId === auth.spaceId);
  if (index === -1) return fail(res, 404, 'not_found');
  if (db.entries[index].authorId !== auth.memberId) return fail(res, 403, 'forbidden');
  const [entry] = db.entries.splice(index, 1);
  for (const mediaId of entry.media || []) {
    db.media = db.media.filter((m) => m.id !== mediaId);
    fs.unlink(path.join(MEDIA_DIR, `${mediaId}.bin`)).catch(() => {});
  }
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

// -- 待办
route('POST', /^\/todos$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  if (!isEnc(body.payload, 64 * 1024)) return fail(res, 400, 'payload_required');
  const assignee = body.assignee === 'both' || body.assignee === auth.memberId
    ? body.assignee
    : (auth.space.members.some((m) => m.id === body.assignee) ? body.assignee : 'both');
  const todo = {
    id: id(10),
    spaceId: auth.spaceId,
    createdBy: auth.memberId,
    createdAt: now(),
    payload: cleanEnc(body.payload),
    assignee,
    due: isDate(body.due) ? body.due : null,
    done: false,
    doneBy: null,
    doneAt: null
  };
  db.todos.push(todo);
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { todo });
});

route('PATCH', /^\/todos\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const todo = db.todos.find((t) => t.id === params[0] && t.spaceId === auth.spaceId);
  if (!todo) return fail(res, 404, 'not_found');
  if (body.done !== undefined) {
    todo.done = Boolean(body.done);
    todo.doneBy = todo.done ? auth.memberId : null;
    todo.doneAt = todo.done ? now() : null;
  }
  if (body.assignee !== undefined) {
    todo.assignee = body.assignee === 'both' || auth.space.members.some((m) => m.id === body.assignee)
      ? body.assignee
      : todo.assignee;
  }
  if (body.due !== undefined) todo.due = isDate(body.due) ? body.due : null;
  if (body.payload !== undefined) {
    if (!isEnc(body.payload, 64 * 1024)) return fail(res, 400, 'payload_required');
    todo.payload = cleanEnc(body.payload);
  }
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

route('DELETE', /^\/todos\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const before = db.todos.length;
  db.todos = db.todos.filter((t) => !(t.id === params[0] && t.spaceId === auth.spaceId));
  if (db.todos.length === before) return fail(res, 404, 'not_found');
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

// -- 愿望
route('POST', /^\/wishes$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  if (!isEnc(body.payload, 64 * 1024)) return fail(res, 400, 'payload_required');
  const wish = {
    id: id(10),
    spaceId: auth.spaceId,
    createdBy: auth.memberId,
    createdAt: now(),
    payload: cleanEnc(body.payload),
    emoji: text(body.emoji, 8) || '✨',
    status: 'want',
    doneAt: null
  };
  db.wishes.push(wish);
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { wish });
});

route('PATCH', /^\/wishes\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const wish = db.wishes.find((w) => w.id === params[0] && w.spaceId === auth.spaceId);
  if (!wish) return fail(res, 404, 'not_found');
  if (body.status !== undefined) {
    wish.status = body.status === 'done' ? 'done' : 'want';
    wish.doneAt = wish.status === 'done' ? now() : null;
  }
  if (body.payload !== undefined) {
    if (!isEnc(body.payload, 64 * 1024)) return fail(res, 400, 'payload_required');
    wish.payload = cleanEnc(body.payload);
  }
  if (body.emoji !== undefined) wish.emoji = text(body.emoji, 8) || wish.emoji;
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

route('DELETE', /^\/wishes\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const before = db.wishes.length;
  db.wishes = db.wishes.filter((w) => !(w.id === params[0] && w.spaceId === auth.spaceId));
  if (db.wishes.length === before) return fail(res, 404, 'not_found');
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

// -- 账本
const CATEGORIES = ['food', 'shopping', 'transport', 'fun', 'home', 'travel', 'gift', 'health', 'other'];
route('POST', /^\/ledger$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return fail(res, 400, 'invalid_amount');
  if (!isDate(body.date)) return fail(res, 400, 'invalid_date');
  if (!isEnc(body.payload, 16 * 1024)) return fail(res, 400, 'payload_required');
  const payerId = auth.space.members.some((m) => m.id === body.payerId) ? body.payerId : auth.memberId;
  const item = {
    id: id(10),
    spaceId: auth.spaceId,
    createdBy: auth.memberId,
    createdAt: now(),
    amount,
    category: CATEGORIES.includes(body.category) ? body.category : 'other',
    payerId,
    date: body.date,
    payload: cleanEnc(body.payload)
  };
  db.ledger.push(item);
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { item });
});

route('DELETE', /^\/ledger\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const before = db.ledger.length;
  db.ledger = db.ledger.filter((l) => !(l.id === params[0] && l.spaceId === auth.spaceId));
  if (db.ledger.length === before) return fail(res, 404, 'not_found');
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

// -- 纪念日
route('POST', /^\/anniversaries$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  if (!isDate(body.date)) return fail(res, 400, 'invalid_date');
  if (!isEnc(body.payload, 16 * 1024)) return fail(res, 400, 'payload_required');
  const item = {
    id: id(10),
    spaceId: auth.spaceId,
    createdBy: auth.memberId,
    createdAt: now(),
    date: body.date,
    repeat: body.repeat === 'once' ? 'once' : 'yearly',
    emoji: text(body.emoji, 8) || '🎂',
    payload: cleanEnc(body.payload)
  };
  db.anniversaries.push(item);
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { item });
});

route('DELETE', /^\/anniversaries\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const before = db.anniversaries.length;
  db.anniversaries = db.anniversaries.filter((a) => !(a.id === params[0] && a.spaceId === auth.spaceId));
  if (db.anniversaries.length === before) return fail(res, 404, 'not_found');
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

// -- 心情
route('PUT', /^\/mood$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  if (!isDate(body.date)) return fail(res, 400, 'invalid_date');
  if (!isEnc(body.payload, 8192)) return fail(res, 400, 'payload_required');
  const existing = db.moods.find((m) => m.spaceId === auth.spaceId && m.memberId === auth.memberId && m.date === body.date);
  if (existing) {
    existing.emoji = text(body.emoji, 8) || existing.emoji;
    existing.payload = cleanEnc(body.payload);
    existing.updatedAt = now();
  } else {
    db.moods.push({
      id: id(10),
      spaceId: auth.spaceId,
      memberId: auth.memberId,
      date: body.date,
      emoji: text(body.emoji, 8) || '🙂',
      payload: cleanEnc(body.payload),
      updatedAt: now()
    });
  }
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

// -- 媒体
route('POST', /^\/media$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  const data = typeof body.data === 'string' ? body.data : '';
  if (!data || data.length > MAX_BODY) return fail(res, 400, 'invalid_media');
  let buffer;
  try {
    buffer = Buffer.from(data, 'base64');
  } catch {
    return fail(res, 400, 'invalid_media');
  }
  if (!buffer.length) return fail(res, 400, 'invalid_media');
  const mediaId = id(12);
  await fs.writeFile(path.join(MEDIA_DIR, `${mediaId}.bin`), buffer);
  const record = {
    id: mediaId,
    spaceId: auth.spaceId,
    memberId: auth.memberId,
    w: Number(body.w) || 0,
    h: Number(body.h) || 0,
    bytes: buffer.length,
    createdAt: now(),
    entryId: null
  };
  db.media.push(record);
  saveDb();
  json(res, 200, { id: mediaId, w: record.w, h: record.h });
});

route('GET', /^\/media\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const record = db.media.find((m) => m.id === params[0] && m.spaceId === auth.spaceId);
  if (!record) return fail(res, 404, 'not_found');
  try {
    const buffer = await fs.readFile(path.join(MEDIA_DIR, `${record.id}.bin`));
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': buffer.length,
      'Cache-Control': 'private, max-age=31536000, immutable'
    });
    res.end(buffer);
  } catch {
    fail(res, 404, 'not_found');
  }
});

route('DELETE', /^\/media\/([A-Za-z0-9]+)$/, async (req, res, body, auth, params) => {
  if (!requireAuth(auth, res)) return;
  const record = db.media.find((m) => m.id === params[0] && m.spaceId === auth.spaceId);
  if (!record) return fail(res, 404, 'not_found');
  db.media = db.media.filter((m) => m.id !== record.id);
  for (const entry of db.entries) {
    if (entry.media && entry.media.includes(record.id)) entry.media = entry.media.filter((m) => m !== record.id);
  }
  fs.unlink(path.join(MEDIA_DIR, `${record.id}.bin`)).catch(() => {});
  saveDb();
  broadcast(auth.spaceId);
  json(res, 200, { ok: true });
});

// -- 实时
route('GET', /^\/stream$/, async (req, res, body, auth) => {
  if (!requireAuth(auth, res)) return;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write(': hello\n\n');
  const client = { res, spaceId: auth.spaceId, memberId: auth.memberId };
  sseClients.add(client);
  writeEvent(res, 'ready', { online: onlineIds(auth.spaceId) });
  broadcastPresence(auth.spaceId);

  const cleanup = () => {
    if (!sseClients.has(client)) return;
    sseClients.delete(client);
    broadcastPresence(auth.spaceId);
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
});

// ---------------------------------------------------------------- static
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end('Method Not Allowed');
  }
  const decoded = decodeURIComponent(url.pathname);
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const target = path.resolve(PUBLIC_DIR, relative);
  if (!target.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  try {
    const stat = await fs.stat(target);
    if (stat.isDirectory()) throw Object.assign(new Error('dir'), { code: 'ENOENT' });
    const data = await fs.readFile(target);
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-cache'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    const index = path.join(PUBLIC_DIR, 'index.html');
    const data = await fs.readFile(index).catch(() => null);
    if (!data) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Length': data.length });
    res.end(data);
  }
}

// ---------------------------------------------------------------- server
async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url);

  const pathname = url.pathname.slice(4).replace(/\/+$/, '') || '/';
  const method = req.method || 'GET';
  let body = {};
  if (method === 'POST' || method === 'PUT' || method === 'PATCH') body = await readJson(req);

  const auth = authenticate(req, url);
  for (const item of routes) {
    if (item.method !== method) continue;
    const match = item.pattern.exec(pathname);
    if (!match) continue;
    const params = match.slice(1);
    try {
      await item.handler(req, res, body, auth, params);
    } catch (err) {
      console.error(`[api] ${method} ${pathname}`, err);
      if (!res.headersSent) fail(res, 500, 'internal_error');
      else res.end();
    }
    return;
  }
  fail(res, 404, 'not_found');
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' blob: data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ')
};

function requestHandler(req, res) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  handle(req, res).catch((err) => {
    console.error('[http]', err);
    if (!res.headersSent) {
      res.writeHead(err.status || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err.status === 413 ? 'body_too_large' : 'server_error' }));
    } else {
      res.end();
    }
  });
}

const TLS_PFX = process.env.WOMEN_TLS_PFX;
const TLS_CERT = process.env.WOMEN_TLS_CERT;
const TLS_KEY = process.env.WOMEN_TLS_KEY;

function createServer() {
  if (TLS_PFX) {
    return https.createServer(
      { pfx: readFileSync(TLS_PFX), passphrase: process.env.WOMEN_TLS_PFX_PASSPHRASE || '' },
      requestHandler
    );
  }
  if (TLS_CERT && TLS_KEY) {
    return https.createServer({ cert: readFileSync(TLS_CERT), key: readFileSync(TLS_KEY) }, requestHandler);
  }
  return http.createServer(requestHandler);
}

const server = createServer();
const scheme = server instanceof https.Server ? 'https' : 'http';

function lanAddresses(port) {
  const result = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) result.push(`${scheme}://${item.address}:${port}`);
    }
  }
  return result;
}

async function listen(port, attempt = 0) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      if (err.code === 'EADDRINUSE' && attempt < 8) {
        listen(port + 1, attempt + 1).then(resolve, reject);
      } else {
        reject(err);
      }
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, HOST);
  });
}

await loadDb();
const actualPort = await listen(PORT);
if (actualPort !== PORT) console.log(`[boot] 端口 ${PORT} 被占用，改用 ${actualPort}`);
console.log('');
console.log('  我们 · 只属于两个人的小世界');
console.log(`  本机访问   ${scheme}://127.0.0.1:${actualPort}`);
for (const url of lanAddresses(actualPort)) console.log(`  同一WiFi   ${url}`);
if (scheme === 'http') {
  console.log('');
  console.log('  提示：手机通过局域网访问需要 HTTPS，见 README 的「配 HTTPS」一节。');
}
console.log('');

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    try {
      await persistDb();
    } finally {
      process.exit(0);
    }
  });
}
