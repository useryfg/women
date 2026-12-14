import { api } from '../api.js';
import { state, refresh } from '../store.js';
import {
  MOODS, REACTIONS, moodOf, weatherOf, icon, avatar, esc, timeHM, fmtShort,
  todayStr, yesterdayStr, confirmDialog, toast
} from '../ui.js';
import { openComposer } from '../composer.js';
import { openLightbox } from '../lightbox.js';
import { hydrateMedia } from '../media.js';

let activeFilter = 'all';

function memberName(authorId) {
  if (authorId === state.me) return state.meMember?.name || '我';
  return state.partner?.name || 'TA';
}

function entryPhotos(entry) {
  return (entry.media || [])
    .filter(Boolean)
    .map((id) => ({
      id,
      title: entry.title || (entry.body || '').slice(0, 24) || '一张照片',
      author: memberName(entry.authorId),
      date: entry.date
    }));
}

function dateLabel(entry) {
  if (entry.date === todayStr()) return `今天 ${timeHM(entry.createdAt)}`;
  if (entry.date === yesterdayStr()) return `昨天 ${timeHM(entry.createdAt)}`;
  return fmtShort(entry.date);
}

function reactionChips(entry) {
  const grouped = {};
  for (const [memberId, emoji] of Object.entries(entry.reactions || {})) {
    if (!grouped[emoji]) grouped[emoji] = { count: 0, mine: false };
    grouped[emoji].count += 1;
    if (memberId === state.me) grouped[emoji].mine = true;
  }
  const chips = Object.entries(grouped).map(([emoji, info]) => `
    <button type="button" class="react ${info.mine ? 'mine' : ''}" data-react-emoji="${esc(emoji)}">
      ${esc(emoji)}${info.count > 1 ? ` <span>${info.count}</span>` : ''}
    </button>`).join('');
  const open = `<button type="button" class="react add" data-react-open aria-label="回应">${chips ? '＋' : `${icon('heart', 'sm')} 回应`}</button>`;
  return `
    <div class="entry-reacts" data-reacts>
      ${chips}${open}
    </div>`;
}

function entryHTML(entry) {
  const mood = moodOf(entry.mood);
  const weather = weatherOf(entry.weather);
  const author = entry.authorId === state.me ? state.meMember : state.partner;
  const photos = entryPhotos(entry);
  const long = (entry.body || '').length > 210 || (entry.body || '').split('\n').length > 6;
  const mine = entry.authorId === state.me;

  return `
    <article class="entry" data-entry="${entry.id}">
      <div class="entry-head">
        ${avatar(author, 'sm')}
        <div class="entry-who">
          <b>${esc(memberName(entry.authorId))}</b>
          <time>${dateLabel(entry)}</time>
        </div>
        <span class="tag">${mood.emoji} ${esc(mood.label)}</span>
        ${mine ? `
          <button type="button" class="icon-btn" data-edit="${entry.id}" aria-label="编辑" style="width:32px;height:32px">${icon('pencil', 'sm')}</button>
          <button type="button" class="icon-btn" data-del="${entry.id}" aria-label="删除" style="width:32px;height:32px">${icon('trash', 'sm')}</button>` : ''}
      </div>
      ${entry.title ? `<h2 class="entry-title">${esc(entry.title)}</h2>` : ''}
      ${entry.body ? `<div class="entry-text ${long ? 'clamp' : ''}" data-text>${esc(entry.body)}</div>` : ''}
      ${long ? `<button type="button" class="entry-more" data-expand>展开全文</button>` : ''}
      ${photos.length ? `
        <div class="entry-photos n${Math.min(photos.length, 3)}">
          ${photos.slice(0, 6).map((photo, index) => `
            <img data-media="${photo.id}" data-photo-index="${index}" alt="" />`).join('')}
        </div>` : ''}
      <div class="entry-foot">
        <span class="entry-place">
          ${weather ? `${weather.emoji} ${esc(weather.label)}` : ''}
          ${weather && entry.location ? ' · ' : ''}
          ${entry.location ? `${icon('pin', 'sm')} ${esc(entry.location)}` : ''}
          ${!weather && !entry.location ? (entry.updatedAt ? '编辑过' : '') : ''}
        </span>
        ${reactionChips(entry)}
      </div>
    </article>`;
}

function filterEntries() {
  if (activeFilter === 'all') return state.entries;
  if (activeFilter === 'photo') return state.entries.filter((e) => (e.media || []).length);
  return state.entries.filter((e) => e.mood === activeFilter);
}

export function renderFeed(root) {
  const filterChips = [
    { key: 'all', label: '全部' },
    { key: 'photo', label: '有照片' },
    ...MOODS.slice(0, 5).map((m) => ({ key: m.key, label: `${m.emoji} ${m.label}` }))
  ];

  root.innerHTML = `
    <div class="page feed">
      <div class="toolbar">
        <div class="chips" data-chips>
          ${filterChips.map((chip) => `<button type="button" class="chip ${chip.key === activeFilter ? 'active' : ''}"
            data-filter="${chip.key}">${chip.label}</button>`).join('')}
        </div>
        <div class="spacer"></div>
      </div>
      <div class="entry-list" data-list></div>
    </div>`;

  const list = root.querySelector('[data-list]');

  const paint = () => {
    const entries = filterEntries();
    list.innerHTML = entries.length
      ? entries.map(entryHTML).join('')
      : `<div class="card">${emptyFeed()}</div>`;
    hydrateMedia(list);
  };

  paint();

  root.addEventListener('click', async (event) => {
    const filter = event.target.closest('[data-filter]');
    if (filter) {
      activeFilter = filter.dataset.filter;
      root.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('active', b === filter));
      paint();
      return;
    }

    if (event.target.closest('[data-act="new-entry"]')) {
      openComposer();
      return;
    }

    const expand = event.target.closest('[data-expand]');
    if (expand) {
      const text = expand.parentElement.querySelector('[data-text]');
      const open = text.classList.toggle('clamp');
      expand.textContent = open ? '展开全文' : '收起';
      return;
    }

    const photo = event.target.closest('[data-photo-index]');
    if (photo) {
      const entryId = photo.closest('[data-entry]').dataset.entry;
      const entry = state.entries.find((e) => e.id === entryId);
      if (entry) openLightbox(entryPhotos(entry), Number(photo.dataset.photoIndex));
      return;
    }

    const edit = event.target.closest('[data-edit]');
    if (edit) {
      const entry = state.entries.find((e) => e.id === edit.dataset.edit);
      if (entry) openComposer({ entry });
      return;
    }

    const del = event.target.closest('[data-del]');
    if (del) {
      const entry = state.entries.find((e) => e.id === del.dataset.del);
      if (!entry) return;
      const ok = await confirmDialog({
        title: '删除这段记录？',
        text: '删掉之后就找不回来了，照片也会一起删除。',
        okText: '删除',
        danger: true
      });
      if (!ok) return;
      try {
        await api(`/entries/${entry.id}`, { method: 'DELETE' });
        await refresh();
        window.dispatchEvent(new Event('women:changed'));
        toast('已经删掉了');
      } catch {
        toast('删除失败，再试一次', 'err');
      }
      return;
    }

    const openReact = event.target.closest('[data-react-open]');
    if (openReact) {
      const footer = openReact.closest('[data-reacts]');
      footer.innerHTML = `${REACTIONS.map((r) => `<button type="button" class="react" data-react-emoji="${r.emoji}" title="${esc(r.label)}">${r.emoji}</button>`).join('')}
        <button type="button" class="react add" data-react-close>×</button>`;
      return;
    }
    if (event.target.closest('[data-react-close]')) {
      paint();
      return;
    }

    const react = event.target.closest('[data-react-emoji]');
    if (react) {
      const article = react.closest('[data-entry]');
      if (!article) return;
      try {
        await api(`/entries/${article.dataset.entry}`, {
          method: 'PATCH',
          body: { reaction: react.dataset.reactEmoji }
        });
        await refresh();
        window.dispatchEvent(new Event('women:changed'));
      } catch {
        toast('回应没送出去', 'err');
      }
    }
  });

  return {
    title: '时光',
    sub: state.entries.length
      ? `${state.entries.length} 篇记录 · 慢慢攒成我们的样子`
      : '写下今天，留住一点',
    action: `<button type="button" class="btn btn-primary btn-sm" data-top="new-entry" aria-label="写一笔">${icon('plus', 'sm')}<span class="hide-sm">写一笔</span></button>`
  };
}

function emptyFeed() {
  return `<div class="empty">
    <div class="empty-art">${icon('book', 'lg')}</div>
    <h3>${activeFilter === 'all' ? '第一页还是空白的' : '这里还没有内容'}</h3>
    <p>${activeFilter === 'all' ? '不用写得很好，随手记一句就很好。' : '换个筛选看看，或者现在就写一笔。'}</p>
    <button type="button" class="btn btn-primary btn-sm" data-act="new-entry">写一笔</button>
  </div>`;
}
