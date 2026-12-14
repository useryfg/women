import { b64 } from './crypto.js';

const SESSION_KEY = 'women.session.v1';

export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.token || !parsed.secret) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function patchSession(patch) {
  const current = getSession();
  if (!current) return null;
  const next = { ...current, ...patch };
  setSession(next);
  return next;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export class ApiError extends Error {
  constructor(code, status) {
    super(code || '请求失败');
    this.code = code;
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, token } = {}) {
  const session = getSession();
  const bearer = token || session?.token;
  const headers = {};
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError('network', 0);
  }

  if (!res.ok) {
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      /* ignore */
    }
    throw new ApiError(payload?.error || `http_${res.status}`, res.status);
  }
  if (res.status === 204) return null;
  return res.json();
}

/** 上传已加密的媒体字节（iv + ciphertext）。 */
export async function uploadMedia(bytes, w, h) {
  return api('/media', {
    method: 'POST',
    body: { data: b64(bytes), w, h }
  });
}

export async function fetchMediaBuffer(mediaId) {
  const session = getSession();
  const res = await fetch(`/api/media/${mediaId}`, {
    headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {}
  });
  if (!res.ok) throw new ApiError('media_unavailable', res.status);
  return res.arrayBuffer();
}

export const ERROR_TEXT = {
  network: '网络似乎断开了，检查一下连接',
  unauthorized: '登录状态已失效，请重新进入空间',
  invalid_code: '邀请码不对，再核对一下？',
  invalid_code_format: '邀请码是 8 位字母数字',
  space_full: '这个小屋已经住满两个人啦',
  code_taken: '邀请码撞车了，重试一次',
  nickname_required: '先填一个昵称吧',
  too_many_attempts: '尝试太频繁，歇一会儿再试',
  body_too_large: '照片太大了，换一张小一点的',
  media_unavailable: '这张照片暂时打不开'
};

export function errorText(err) {
  if (!err) return '出错了，再试一次';
  return ERROR_TEXT[err.code] || ERROR_TEXT[err.message] || '出错了，再试一次';
}
