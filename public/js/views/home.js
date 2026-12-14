import { api } from '../api.js';
import { state, myMood, partnerMood, nextUpcoming, myTodosToday, refresh } from '../store.js';
import {
  daysTogether, relTime, fmtDot, fmtShort, icon, avatar, esc, toast, todayStr
} from '../ui.js';
import { openComposer } from '../composer.js';
import {
  openMoodModal, openTodoModal, openLedgerModal, openWishModal, openTogetherModal, markChanged
} from '../forms.js';
import { hydrateMedia } from '../media.js';

const QUOTES = [
  '把普通的日子，慢慢过成我们的日子。',
  '今天也要好好吃饭，好好想你。',
  '不着急，我们有一辈子可以慢慢来。',
  '记得多拍点照片，以后好一起翻。',
  '你在的地方，就是回家的方向。',
  '小事攒多了，就是我们的生活。',
  '如果快乐太难，那先祝你平安。',
  '今天也要牵着手过马路。'
];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 6) return '还没睡呀';
  if (hour < 11) return '早上好';
  if (hour < 14) return '午安';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function moodBlock({ who, mood, mine, partner, hasPartner }) {
  if (!mine && !hasPartner) {
    return `<button type="button" class="mood empty-mood" data-act="invite">
      <span class="mood-emoji">＋</span>
      <span class="mood-main">
        <span class="mood-who">${esc(who)}</span>
        <span class="mood-text">TA 还没搬进来，先把邀请码发过去吧</span>
      </span>
    </button>`;
  }
  if (!mood) {
    return `<div class="mood ${partner ? 'partner' : ''} empty-mood" data-act="${mine ? 'mood' : 'noop'}">
      <span class="mood-emoji">${mine ? '＋' : '🌙'}</span>
      <span class="mood-main">
        <span class="mood-who">${esc(who)}</span>
        <span class="mood-text">${mine ? '还没写今天的心情，点一下记一笔' : '等 TA 说点什么…'}</span>
      </span>
    </div>`;
  }
  return `<div class="mood ${partner ? 'partner' : ''}" data-act="${mine ? 'mood' : 'noop'}">
    <span class="mood-emoji">${esc(mood.emoji)}</span>
    <span class="mood-main">
      <span class="mood-who">${esc(who)}</span>
      <span class="mood-text">${mood.text ? esc(mood.text) : '（只留了一个表情）'}</span>
      <span class="mood-time">${relTime(mood.updatedAt)}</span>
      ${mine ? '<span class="edit-hint">点一下更新</span>' : ''}
    </span>
  </div>`;
}

export function renderHome(root) {
  const me = state.meMember || {};
  const partner = state.partner;
  const days = daysTogether(state.space?.togetherSince);
  const mine = myMood();
  const ta = partnerMood();
  const next = nextUpcoming();
  const todos = myTodosToday().slice(0, 4);
  const recent = state.entries.slice(0, 3);
  const quote = QUOTES[new Date().getDate() % QUOTES.length];

  const nextBlock = next
    ? `<button type="button" class="next-main" data-act="goto-days" style="border:0;background:transparent;text-align:left;cursor:pointer">
        <span class="next-emoji">${esc(next.emoji || '🎂')}</span>
        <span class="next-copy">
          <span class="next-title">${esc(next.title)}</span>
          <span class="next-date">${next.repeat === 'once' ? fmtDot(next.date) : `${fmtShort(next.date)} · 每年`}</span>
        </span>
        <span class="next-count">${next.days === 0
          ? '<b style="font-size:22px">今天</b>'
          : `<b>${next.days}</b><span>天后</span>`}</span>
      </button>`
    : `<div class="next-empty">
        <span>还没有纪念日</span>
        <button type="button" class="btn btn-sm btn-quiet" data-act="new-day">加一个</button>
      </div>`;

  const todoBlock = todos.length
    ? todos.map((todo) => {
        const late = todo.due && todo.due < todayStr();
        return `<div class="mini-todo">
          <button type="button" class="check" data-todo="${todo.id}" aria-label="完成"></button>
          <span>${esc(todo.title || '（这一条解不开）')}</span>
          ${late ? '<span class="tag accent">逾期</span>' : ''}
          ${todo.assignee && todo.assignee !== 'both' ? `<span class="tag">${esc(todo.assignee === state.me ? me.name : partner?.name || '')}</span>` : ''}
        </div>`;
      }).join('')
    : `<div class="next-empty"><span>今天没有待办，去发会儿呆吧</span></div>`;

  const recentBlock = recent.length
    ? recent.map((entry) => {
        const mediaId = (entry.media || [])[0];
        const title = entry.title || (entry.body || '').slice(0, 18) || '一张照片';
        const author = entry.authorId === state.me ? '我' : partner?.name || 'TA';
        return `<div class="recent-item" data-go-feed>
          <div class="recent-thumb">${mediaId ? `<img data-media="${mediaId}" alt="" />` : icon('book', 'sm')}</div>
          <div class="recent-copy">
            <b>${esc(title)}</b>
            <p>${esc((entry.body || '').replace(/\n/g, ' ').slice(0, 40) || ' ') || '没有更多文字'}</p>
          </div>
          <div class="recent-meta">${author}<br />${entry.date === todayStr() ? '今天' : fmtShort(entry.date)}</div>
        </div>`;
      }).join('')
    : `<div class="empty" style="padding:26px 10px">
        <div class="empty-art">${icon('book', 'lg')}</div>
        <h3>还没有记录</h3>
        <p>写下今天的第一句吧，以后翻起来会很珍贵。</p>
        <button type="button" class="btn btn-primary btn-sm" data-act="new-entry">写第一篇</button>
      </div>`;

  root.innerHTML = `
    <div class="page home">
      <section class="hero">
        <div class="hero-head">
          <span class="hero-eyebrow">在一起的第</span>
          <button type="button" class="icon-btn" data-act="together" aria-label="修改在一起的日期">${icon('pencil', 'sm')}</button>
        </div>
        <div class="hero-body">
          <div class="hero-copy">
            <div class="hero-days"><b>${days}</b><span>天</span></div>
            <div class="hero-since">自 ${fmtDot(state.space?.togetherSince || todayStr())} 起 · ${esc(state.space?.name || '我们的小屋')}</div>
            <p class="hero-quote">「${esc(quote)}」</p>
          </div>
          <div class="hero-couple">
            <div class="hero-person">
              ${avatar(me, 'xl')}
              <span class="name">${esc(me.name || '我')}</span>
              <span class="status"><i class="dot-online"></i> 我</span>
            </div>
            <span class="heart-link">${icon('heart')}</span>
            ${partner ? `<div class="hero-person">
                ${avatar(partner, 'xl sage')}
                <span class="name">${esc(partner.name)}</span>
                <span class="status">${partner.online ? '<i class="dot-online"></i> 在线' : '最近在线'}</span>
              </div>`
              : `<button type="button" class="hero-person" data-act="invite" style="border:0;background:transparent;cursor:pointer;padding:0">
                <span class="avatar xl" style="border-style:dashed;background:rgba(255,255,255,.5);color:#b08d7c">＋</span>
                <span class="name">邀请 TA</span>
                <span class="status">等 TA 搬进来</span>
              </button>`}
          </div>
        </div>
      </section>

      <div class="quick-grid">
        <button type="button" class="quick" data-act="new-entry">
          <span class="qi">${icon('pencil', 'sm')}</span>
          <span><b>写一笔</b><small>今天的小事</small></span>
        </button>
        <button type="button" class="quick" data-act="new-todo">
          <span class="qi">${icon('list', 'sm')}</span>
          <span><b>加待办</b><small>要一起做的事</small></span>
        </button>
        <button type="button" class="quick" data-act="new-ledger">
          <span class="qi">${icon('wallet', 'sm')}</span>
          <span><b>记一笔</b><small>两个人的账</small></span>
        </button>
        <button type="button" class="quick" data-act="new-wish">
          <span class="qi">${icon('sparkle', 'sm')}</span>
          <span><b>存愿望</b><small>想一起完成的</small></span>
        </button>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2>今天的心情</h2>
            <span class="sub">实时同步</span>
          </div>
          <div class="mood-list">
            ${moodBlock({ who: '我的心情', mood: mine, mine: true, partner: false, hasPartner: Boolean(partner) })}
            ${moodBlock({ who: partner ? `${partner.name} 的心情` : 'TA 的心情', mood: ta, mine: false, partner: true, hasPartner: Boolean(partner) })}
          </div>
        </section>

        <section class="card next-card">
          <div class="card-head">
            <h2>下一件小事</h2>
            <a class="link" href="#/plans/days">纪念日 ${icon('chevronRight', 'sm')}</a>
          </div>
          ${nextBlock}
          <div class="mini-todos">${todoBlock}</div>
        </section>
      </div>

      <section class="card">
        <div class="card-head">
          <h2>最近时光</h2>
          <a class="link" href="#/feed">全部 ${icon('chevronRight', 'sm')}</a>
        </div>
        <div class="recent-list">${recentBlock}</div>
      </section>
    </div>`;

  hydrateMedia(root);

  root.addEventListener('click', async (event) => {
    const act = event.target.closest('[data-act]');
    if (act) {
      const action = act.dataset.act;
      if (action === 'new-entry') openComposer();
      if (action === 'new-todo') openTodoModal();
      if (action === 'new-ledger') openLedgerModal();
      if (action === 'new-wish') openWishModal();
      if (action === 'new-day') window.location.hash = '#/plans/days';
      if (action === 'mood') openMoodModal({ current: mine });
      if (action === 'together') openTogetherModal();
      if (action === 'invite') window.location.hash = '#/me';
      if (action === 'goto-days') window.location.hash = '#/plans/days';
      return;
    }

    if (event.target.closest('[data-go-feed]')) {
      window.location.hash = '#/feed';
      return;
    }

    const check = event.target.closest('[data-todo]');
    if (check) {
      const todo = state.todos.find((t) => t.id === check.dataset.todo);
      if (!todo) return;
      check.classList.add('on');
      try {
        await api(`/todos/${todo.id}`, { method: 'PATCH', body: { done: true } });
        await refresh();
        markChanged();
        toast('完成了一件事');
      } catch {
        toast('没保存上，再点一次', 'err');
        check.classList.remove('on');
      }
    }
  });

  return {
    title: `${greeting()}，${me.name || ''}`,
    sub: `${fmtCNTitle()} · 在一起第 ${days} 天`,
    action: `<button type="button" class="btn btn-primary btn-sm" data-top="new-entry" aria-label="写一笔">${icon('plus', 'sm')}<span class="hide-sm">写一笔</span></button>`
  };
}

function fmtCNTitle() {
  const now = new Date();
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 周${week}`;
}
