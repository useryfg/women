import { getSession, clearSession, errorText } from './api.js';
import { state, unlockWithSession, refresh, connectStream, resetState, applyPresence } from './store.js';
import { icon, toast, esc, confirmDialog, avatar } from './ui.js';
import { renderWelcome } from './views/welcome.js';
import { renderHome } from './views/home.js';
import { renderFeed } from './views/feed.js';
import { renderAlbum } from './views/album.js';
import { renderPlans } from './views/plans.js';
import { renderMe } from './views/me.js';
import { openComposer } from './composer.js';
import { hasPin, shouldLock, verifyPin, markUnlocked, clearUnlocked, removePin } from './lock.js';
import { hydrateMedia } from './media.js';

const NAV = [
  { key: 'home', href: '#/home', label: '首页', icon: 'home' },
  { key: 'feed', href: '#/feed', label: '时光', icon: 'book' },
  { key: 'album', href: '#/album', label: '相册', icon: 'photos' },
  { key: 'plans', href: '#/plans/todo', label: '计划', icon: 'list' },
  { key: 'me', href: '#/me', label: '我的', icon: 'user' }
];

const app = document.getElementById('app');
let stream = null;
let refreshTimer = null;
let currentView = null;

/* ---------------------------------------------------------------- 路由 */
function parseRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [name, sub] = raw.split('/');
  const hit = NAV.find((item) => item.key === name);
  return { name: hit ? name : 'home', sub: sub || '' };
}

/* ---------------------------------------------------------------- 启动 */
async function boot() {
  disconnect();
  if (!window.isSecureContext || !window.crypto?.subtle) return showInsecure();
  const session = getSession();
  if (!session) return showWelcome();

  const unlocked = await unlockWithSession().catch(() => false);
  if (!unlocked) {
    clearSession();
    return showWelcome('这台设备的登录信息已经失效，请用邀请码重新进入');
  }

  if (shouldLock()) return showLock(start);

  await start();
}

async function start() {
  if (!state.ready) {
    try {
      await refresh();
    } catch (err) {
      if (err?.code === 'unauthorized') {
        clearSession();
        return showWelcome('登录状态过期了，请重新进入');
      }
      return showFatal(err);
    }
  }
  renderShell();
  connect();
  if (!window.location.hash) window.location.hash = '#/home';
  renderCurrent();
}

function showWelcome(message) {
  if (message) setTimeout(() => toast(message, 'err'), 60);
  app.innerHTML = '';
  renderWelcome(app, {
    onDone: async () => {
      disconnect();
      await boot();
    }
  });
}

/* ---------------------------------------------------------------- 壳 */
function shellHTML() {
  const me = state.meMember || {};
  const partner = state.partner;
  const navItems = NAV.map((item) => `
    <a class="nav-item" data-nav="${item.key}" href="${item.href}">
      ${icon(item.icon)}<span>${esc(item.label)}</span><i class="nav-dot"></i>
    </a>`).join('');
  const tabs = NAV.map((item) => `
    <a data-nav="${item.key}" href="${item.href}">${icon(item.icon)}<span>${esc(item.label)}</span></a>`).join('');

  return `
    <div class="shell">
      <aside class="side">
        <a class="brand-row" href="#/home">
          <span class="brand-mark" aria-hidden="true"><span></span><span></span></span>
          <span>
            <span class="brand-word">我们</span>
            <span class="brand-sub">our little world</span>
          </span>
        </a>
        <nav class="nav">${navItems}</nav>
        <div class="side-foot">
          <div class="me-chip">
            ${avatar(me, 'sm')}
            <span class="me-text">
              <b>${esc(me.name || '我')}</b>
              <small>${partner ? `和 ${esc(partner.name)} 在一起` : '等 TA 搬进来'}</small>
            </span>
            ${hasPin() ? `<button type="button" class="icon-btn" data-lock aria-label="锁定">${icon('lock', 'sm')}</button>` : ''}
          </div>
          <div class="side-note">${icon('lock', 'sm')} 内容已加密</div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <div class="page-head">
            <div class="page-kicker">our little world</div>
            <h1 id="page-title">我们</h1>
            <p class="page-sub" id="page-sub"></p>
          </div>
          <div class="topbar-actions" id="topbar-actions"></div>
        </header>
        <main class="content" id="view"></main>
        <nav class="tabbar" aria-label="主导航">${tabs}</nav>
      </div>
    </div>`;
}

function renderShell() {
  app.innerHTML = shellHTML();
  app.querySelector('[data-lock]')?.addEventListener('click', lockNow);
  document.getElementById('topbar-actions').addEventListener('click', (event) => {
    const button = event.target.closest('[data-top]');
    if (!button) return;
    if (button.dataset.top === 'new-entry') openComposer();
  });
}

function renderCurrent({ keepScroll = false } = {}) {
  if (!document.getElementById('view')) return;
  const route = parseRoute();
  const scrollY = window.scrollY;
  const view = document.getElementById('view');
  view.innerHTML = '';
  const host = document.createElement('div');
  host.className = 'view-host';
  view.appendChild(host);

  let meta = { title: '我们', sub: '', action: '' };
  if (route.name === 'home') meta = renderHome(host);
  if (route.name === 'feed') meta = renderFeed(host);
  if (route.name === 'album') meta = renderAlbum(host);
  if (route.name === 'plans') meta = renderPlans(host, { tab: route.sub || 'todo' });
  if (route.name === 'me') meta = renderMe(host);

  document.getElementById('page-title').textContent = meta.title || '';
  const subEl = document.getElementById('page-sub');
  subEl.textContent = meta.sub || '';
  const actions = document.getElementById('topbar-actions');
  actions.innerHTML = meta.action || '';

  app.querySelectorAll('[data-nav]').forEach((link) => {
    link.classList.toggle('active', link.dataset.nav === route.name);
  });

  hydrateMedia(host);
  currentView = route;

  if (keepScroll) window.scrollTo({ top: scrollY });
  else if (route.name !== 'home') window.scrollTo({ top: 0 });
}

/* ---------------------------------------------------------------- 实时 */
let pollTimer = null;
let pollFallbackTimer = null;
let streamReady = false;
const POLL_INTERVAL = 5000;
const STREAM_READY_TIMEOUT = 6000;

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      await refresh();
      renderCurrent({ keepScroll: true });
    } catch (err) {
      if (err?.code === 'unauthorized') logoutLocal();
    }
  }, POLL_INTERVAL);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function connect() {
  disconnect();
  stream = connectStream({
    onRefresh: () => scheduleRefresh(),
    onPresence: () => {
      applyPresence(state.online);
      renderCurrent({ keepScroll: true });
    },
    onReady: () => {
      streamReady = true;
      clearTimeout(pollFallbackTimer);
      stopPolling();
    }
  });
  clearTimeout(pollFallbackTimer);
  pollFallbackTimer = setTimeout(() => {
    if (!streamReady) startPolling();
  }, STREAM_READY_TIMEOUT);
}

function disconnect() {
  clearTimeout(pollFallbackTimer);
  stopPolling();
  streamReady = false;
  if (stream) {
    stream.close();
    stream = null;
  }
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    try {
      await refresh();
      applyPresence(state.online);
      renderCurrent({ keepScroll: true });
    } catch (err) {
      if (err?.code === 'unauthorized') logoutLocal();
    }
  }, 260);
}

/* ---------------------------------------------------------------- 锁定 */
function lockNow() {
  clearUnlocked();
  showLock(start);
}

function showLock(onUnlocked) {
  disconnect();
  const who = state.meMember?.name || getSession()?.name || '';
  app.innerHTML = `
    <main class="lock-screen">
      <div class="lock-card">
        <div class="lock-brand">
          <span class="brand-mark" aria-hidden="true"><span></span><span></span></span>
          <span class="brand-word">我们</span>
        </div>
        <h1>${who ? `${esc(who)}，先开个门` : '先开个门'}</h1>
        <p>输入 4 位 PIN，继续你们的小世界</p>
        <div class="pin-dots" data-dots><i></i><i></i><i></i><i></i></div>
        <div class="pin-pad" data-pad>
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-num="${n}">${n}</button>`).join('')}
          <span></span>
          <button type="button" data-num="0">0</button>
          <button type="button" class="pin-del" data-del aria-label="删除">${icon('x', 'sm')}</button>
        </div>
        <button type="button" class="btn btn-quiet btn-sm" data-forgot>忘记 PIN 了</button>
      </div>
    </main>`;

  let pin = '';
  const dots = app.querySelector('[data-dots]');

  const paint = () => {
    [...dots.children].forEach((dot, index) => dot.classList.toggle('on', index < pin.length));
  };

  const tryUnlock = async () => {
    const ok = await verifyPin(pin);
    if (!ok) {
      dots.classList.add('shake');
      setTimeout(() => dots.classList.remove('shake'), 420);
      pin = '';
      paint();
      toast('PIN 不对，再试一次', 'err');
      return;
    }
    markUnlocked();
    onUnlocked();
  };

  const addDigit = (digit) => {
    if (pin.length >= 4) return;
    pin += digit;
    paint();
    if (pin.length === 4) setTimeout(tryUnlock, 120);
  };

  app.querySelector('[data-pad]').addEventListener('click', (event) => {
    const num = event.target.closest('[data-num]');
    if (num) return addDigit(num.dataset.num);
    if (event.target.closest('[data-del]')) {
      pin = pin.slice(0, -1);
      paint();
    }
  });

  const onKey = (event) => {
    if (!document.body.contains(dots)) return document.removeEventListener('keydown', onKey);
    if (/^\d$/.test(event.key)) addDigit(event.key);
    if (event.key === 'Backspace') {
      pin = pin.slice(0, -1);
      paint();
    }
  };
  document.addEventListener('keydown', onKey);

  app.querySelector('[data-forgot]').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '忘记 PIN 了？',
      text: '应用锁只挡本地操作。清掉这台设备的登录状态后，用邀请码可以重新进入，内容不会丢。',
      okText: '重新进入'
    });
    if (!ok) return;
    removePin();
    clearSession();
    resetState();
    showWelcome();
  });

  paint();
}

/* ---------------------------------------------------------------- 兜底 */
function showFatal(err) {
  console.error(err);
  app.innerHTML = `<div class="boot">
    <div class="boot-mark" aria-hidden="true"><span></span><span></span></div>
    <p class="boot-text">连不上你们的小屋</p>
    <button type="button" class="btn btn-ghost btn-sm" data-retry>再试一次</button>
  </div>`;
  app.querySelector('[data-retry]').addEventListener('click', () => boot());
}

function showInsecure() {
  app.innerHTML = `
    <main class="lock-screen">
      <div class="lock-card" style="text-align:left;max-width:440px">
        <div class="lock-brand" style="justify-content:flex-start">
          <span class="brand-mark" aria-hidden="true"><span></span><span></span></span>
          <span class="brand-word">我们</span>
        </div>
        <h1>这里需要 HTTPS</h1>
        <p style="margin-top:10px">浏览器的加密接口（Web Crypto）只在 HTTPS 或 localhost 下开放。为了保证内容真的被加密，我们没有做降级。</p>
        <div class="share-note" style="margin-top:16px;background:var(--accent-soft);color:var(--accent-ink)">
          在电脑上访问 <b>http://127.0.0.1:${location.port || 80}</b> 是安全的；手机通过局域网访问时，请给服务配一个 HTTPS 域名（Caddy、Cloudflare Tunnel、nginx + 证书都行）。
        </div>
        <p style="margin-top:14px;font-size:12px;color:var(--muted-2);line-height:1.8">
          README 里有 Caddy 和 Docker 的一行部署示例。如果你只是本地试试，直接用电脑浏览器打开即可。
        </p>
      </div>
    </main>`;
}

function logoutLocal() {
  disconnect();
  clearSession();
  clearUnlocked();
  resetState();
  showWelcome('登录状态过期了，请重新进入');
}

window.addEventListener('hashchange', () => {
  if (document.getElementById('view')) renderCurrent();
  else if (getSession() && !shouldLock()) boot();
});

window.addEventListener('women:changed', () => {
  if (document.getElementById('view')) renderCurrent({ keepScroll: true });
});

window.addEventListener('women:logout', logoutLocal);
window.addEventListener('women:lock', lockNow);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && document.getElementById('view')) scheduleRefresh();
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('unhandled', event.reason);
  if (event.reason?.code === 'unauthorized') logoutLocal();
});

boot();
