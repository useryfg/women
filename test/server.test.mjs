import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

let child;
let base;
let dataDir;

async function request(pathname, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = raw;
  }
  return { status: res.status, data, headers: res.headers };
}

async function startServer() {
  dataDir = await mkdtemp(path.join(os.tmpdir(), 'women-test-'));
  const port = 5400 + Math.floor(Math.random() * 400);
  child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), WOMEN_DATA: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server start timeout')), 12000);
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/127\.0\.0\.1:(\d+)/);
      if (match) {
        clearTimeout(timer);
        base = `http://127.0.0.1:${match[1]}`;
        resolve();
      }
    });
    child.stderr.on('data', (chunk) => process.stderr.write(chunk));
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited with ${code}`));
    });
  });
}

test('我们 · 服务端接口', async (t) => {
  await startServer();
  t.after(async () => {
    if (child && !child.killed) child.kill('SIGTERM');
    if (child) await once(child, 'exit').catch(() => {});
    if (dataDir) await rm(dataDir, { recursive: true, force: true });
  });

  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const index = await fetch(base + '/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.match(index.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(index.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(index.headers.get('x-frame-options'), 'DENY');
  assert.match(await index.text(), /我们/);

  const script = await fetch(base + '/js/app.js');
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /text\/javascript/);

  const code = 'ABCD2345';
  const created = await request('/api/space/create', {
    method: 'POST',
    body: {
      nickname: '小满',
      emoji: '🐰',
      spaceName: '测试小屋',
      togetherSince: '2025-01-01',
      codeHash: sha256(code),
      keyWrap: { salt: 'c2FsdGVk', iv: 'aXZpdml2aXZpdg==', ct: 'Y2lwaGVydGV4dA==' }
    }
  });
  assert.equal(created.status, 200);
  assert.equal(created.data.space.members.length, 1);
  const token = created.data.token;
  const spaceId = created.data.space.id;

  const unauth = await request('/api/bootstrap');
  assert.equal(unauth.status, 401);

  const empty = await request('/api/bootstrap', { token });
  assert.equal(empty.status, 200);
  assert.equal(empty.data.entries.length, 0);
  assert.equal(empty.data.me, created.data.memberId);

  const entry = await request('/api/entries', {
    method: 'POST',
    token,
    body: {
      date: '2026-01-02',
      mood: 'happy',
      weather: 'sunny',
      payload: { iv: 'aXZpdml2aXZpdg==', ct: 'Y2lwaGVydGV4dA==' }
    }
  });
  assert.equal(entry.status, 200);
  const entryId = entry.data.entry.id;

  const afterEntry = await request('/api/bootstrap', { token });
  assert.equal(afterEntry.data.entries.length, 1);
  assert.equal(afterEntry.data.entries[0].mood, 'happy');

  const wrongJoin = await request('/api/space/join', {
    method: 'POST',
    body: { code: 'ZZZZ9999', nickname: '阿林', emoji: '🐻' }
  });
  assert.equal(wrongJoin.status, 404);

  const joined = await request('/api/space/join', {
    method: 'POST',
    body: { code, nickname: '阿林', emoji: '🐻' }
  });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.space.members.length, 2);
  assert.equal(joined.data.space.id, spaceId);
  assert.ok(joined.data.keyWrap.ct);
  const partnerToken = joined.data.token;

  const full = await request('/api/space/join', {
    method: 'POST',
    body: { code, nickname: '第三个人', emoji: '👻' }
  });
  assert.equal(full.status, 409);

  const preview = await request('/api/space/preview', { method: 'POST', body: { code } });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.space.members.length, 2);
  assert.ok(preview.data.keyWrap.ct);

  const restore = await request('/api/space/restore', {
    method: 'POST',
    body: { code, memberId: created.data.memberId }
  });
  assert.equal(restore.status, 200);
  assert.equal(restore.data.memberId, created.data.memberId);
  assert.ok(restore.data.token);

  const restoreMissing = await request('/api/space/restore', {
    method: 'POST',
    body: { code, memberId: 'nobody' }
  });
  assert.equal(restoreMissing.status, 404);

  const partnerDelete = await request(`/api/entries/${entryId}`, { method: 'DELETE', token: partnerToken });
  assert.equal(partnerDelete.status, 403);

  const mediaBytes = Buffer.from('encrypted-media-bytes');
  const media = await request('/api/media', {
    method: 'POST',
    token,
    body: { data: mediaBytes.toString('base64'), w: 1200, h: 900 }
  });
  assert.equal(media.status, 200);

  const mediaFetch = await fetch(`${base}/api/media/${media.data.id}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(mediaFetch.status, 200);
  assert.deepEqual(Buffer.from(await mediaFetch.arrayBuffer()), mediaBytes);

  const mediaNoAuth = await fetch(`${base}/api/media/${media.data.id}`);
  assert.equal(mediaNoAuth.status, 401);

  const media2 = await request('/api/media', {
    method: 'POST',
    token,
    body: { data: Buffer.from('to-be-deleted').toString('base64'), w: 10, h: 10 }
  });
  const mediaDelete = await request(`/api/media/${media2.data.id}`, { method: 'DELETE', token });
  assert.equal(mediaDelete.status, 200);
  const mediaGone = await request(`/api/media/${media2.data.id}`, { token });
  assert.equal(mediaGone.status, 404);

  const todo = await request('/api/todos', {
    method: 'POST',
    token,
    body: { payload: { iv: 'aXZpdml2aXZpdg==', ct: 'dG9kbw==' }, assignee: 'both', due: '2026-01-03' }
  });
  assert.equal(todo.status, 200);

  const todoDone = await request(`/api/todos/${todo.data.todo.id}`, {
    method: 'PATCH',
    token: partnerToken,
    body: { done: true }
  });
  assert.equal(todoDone.status, 200);

  const withTodo = await request('/api/bootstrap', { token });
  assert.equal(withTodo.data.todos[0].done, true);
  assert.equal(withTodo.data.todos[0].doneBy, joined.data.memberId);

  const other = await request('/api/space/create', {
    method: 'POST',
    body: {
      nickname: '另一个人',
      emoji: '🌱',
      codeHash: sha256('WXYZ6789'),
      keyWrap: { salt: 'c2FsdGVk', iv: 'aXZpdml2aXZpdg==', ct: 'Y2lwaGVydGV4dA==' }
    }
  });
  const otherBootstrap = await request('/api/bootstrap', { token: other.data.token });
  assert.equal(otherBootstrap.data.entries.length, 0);
  assert.equal(otherBootstrap.data.space.id !== spaceId, true);

  const crossMedia = await fetch(`${base}/api/media/${media.data.id}`, {
    headers: { Authorization: `Bearer ${other.data.token}` }
  });
  assert.equal(crossMedia.status, 404);

  const deleted = await request(`/api/entries/${entryId}`, { method: 'DELETE', token });
  assert.equal(deleted.status, 200);
  const finalState = await request('/api/bootstrap', { token });
  assert.equal(finalState.data.entries.length, 0);
  assert.equal(finalState.data.media.length, 1);
});
