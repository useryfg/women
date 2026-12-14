import { api } from '../api.js';
import { state, refresh, pendingTodos, completedTodos } from '../store.js';
import {
  categoryOf, icon, esc, fmtCN, fmtDot, fmtShort, fmtMoney, monthKey, monthLabel,
  shiftMonth, todayStr, nextOccurrence, parseYMD, relTime,
  confirmDialog, toast, emptyState
} from '../ui.js';
import { openTodoModal, openWishModal, openLedgerModal, openDayModal, markChanged } from '../forms.js';

let showDone = false;
let ledgerMonth = monthKey(todayStr());
let ledgerExpanded = false;

const TABS = [
  { key: 'todo', label: '待办', icon: 'list' },
  { key: 'wish', label: '愿望', icon: 'sparkle' },
  { key: 'ledger', label: '账本', icon: 'wallet' },
  { key: 'days', label: '纪念日', icon: 'calendar' }
];

function memberName(memberId) {
  if (!memberId || memberId === 'both') return '一起';
  if (memberId === state.me) return state.meMember?.name || '我';
  return state.partner?.name || 'TA';
}

function memberEmoji(memberId) {
  if (!memberId || memberId === 'both') return '👫';
  if (memberId === state.me) return state.meMember?.emoji || '🙂';
  return state.partner?.emoji || '🙂';
}

function dueLabel(todo) {
  if (!todo.due) return '';
  const diff = Math.round((parseYMD(todo.due) - parseYMD(todayStr())) / 86400000);
  if (diff < 0) return `逾期 ${Math.abs(diff)} 天`;
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  return fmtShort(todo.due);
}

/* ------------------------------------------------------------------ 待办 */
function todoRow(todo) {
  const overdue = todo.due && todo.due < todayStr() && !todo.done;
  return `
    <div class="todo ${todo.done ? 'done' : ''}">
      <button type="button" class="check ${todo.done ? 'on' : ''}" data-toggle-todo="${todo.id}"
        aria-label="${todo.done ? '标记未完成' : '完成'}"></button>
      <div class="todo-main">
        <div class="todo-title">${esc(todo.title || '（这一条解不开）')}</div>
        <div class="todo-meta">
          <span class="who">
            <span class="avatar" style="width:15px;height:15px;font-size:9px">${memberEmoji(todo.assignee)}</span>
            ${esc(memberName(todo.assignee))}
          </span>
          ${todo.due ? `<span class="due ${overdue ? 'overdue' : ''}">${dueLabel(todo)}</span>` : ''}
          ${todo.done && todo.doneAt ? `<span class="due">${memberName(todo.doneBy)} ${relTime(todo.doneAt)}完成</span>` : ''}
        </div>
      </div>
      <button type="button" class="icon-btn todo-del" data-edit-todo="${todo.id}" aria-label="编辑"
        style="width:30px;height:30px">${icon('pencil', 'sm')}</button>
      <button type="button" class="icon-btn todo-del" data-del-todo="${todo.id}" aria-label="删除"
        style="width:30px;height:30px">${icon('trash', 'sm')}</button>
    </div>`;
}

function group(title, items) {
  if (!items.length) return '';
  return `<div class="todo-group">
    <div class="todo-group-title">${title}</div>
    ${items.map(todoRow).join('')}
  </div>`;
}

function todoPanel() {
  const pending = pendingTodos();
  const done = completedTodos();
  const today = todayStr();
  const overdue = pending.filter((t) => t.due && t.due < today);
  const dueToday = pending.filter((t) => t.due === today);
  const upcoming = pending.filter((t) => t.due && t.due > today).sort((a, b) => a.due.localeCompare(b.due));
  const someday = pending.filter((t) => !t.due);

  return `
    <div class="panel">
      <div class="panel-head">
        <h2>${pending.length ? `${pending.length} 件要一起做的事` : '暂时没有待办'}</h2>
        <div class="spacer"></div>
        <button type="button" class="btn btn-primary btn-sm" data-act="new-todo">${icon('plus', 'sm')} 加一件</button>
      </div>
      <section class="card">
        ${overdue.length || dueToday.length || upcoming.length || someday.length
          ? `${group('今天之前', overdue)}${group('今天', dueToday)}${group('接下来', upcoming)}${group('有空再做', someday)}`
          : emptyState('list', '清单是空的', '把要一起做的事写下来，做完一件就划掉一件。',
              '<button type="button" class="btn btn-primary btn-sm" data-act="new-todo">加第一件</button>')}
        ${done.length ? `
          <button type="button" class="done-toggle" data-toggle-done>
            ${icon(showDone ? 'chevronDown' : 'chevronRight', 'sm')} 已完成 ${done.length} 件
          </button>
          ${showDone ? `<div style="margin-top:6px">${done.map(todoRow).join('')}</div>` : ''}` : ''}
      </section>
    </div>`;
}

/* ------------------------------------------------------------------ 愿望 */
function wishCard(wish) {
  const done = wish.status === 'done';
  return `
    <article class="wish ${done ? 'done' : ''}" data-wish="${wish.id}">
      ${done ? '<span class="stamp">已实现</span>' : ''}
      <span class="wish-emoji">${esc(wish.emoji || '✨')}</span>
      <h3>${esc(wish.title || '（这个愿望解不开）')}</h3>
      ${wish.note ? `<p>${esc(wish.note)}</p>` : ''}
      <div class="wish-foot">
        <span class="by">
          <span class="avatar" style="width:16px;height:16px;font-size:9px">${memberEmoji(wish.createdBy)}</span>
          ${esc(wish.createdBy === state.me ? '我' : memberName(wish.createdBy))}
        </span>
        <span class="wish-actions">
          <button type="button" class="icon-btn" data-edit-wish="${wish.id}" aria-label="编辑"
            style="width:28px;height:28px">${icon('pencil', 'sm')}</button>
          ${done
            ? `<span class="by">${wish.doneAt ? fmtShort(wish.doneAt.slice(0, 10)) : ''} 完成</span>
               <button type="button" class="icon-btn" data-del-wish="${wish.id}" aria-label="删除" style="width:28px;height:28px">${icon('trash', 'sm')}</button>`
            : `<button type="button" class="btn btn-sm btn-ghost wish-btn" data-done-wish="${wish.id}">实现啦</button>`}
        </span>
      </div>
    </article>`;
}

function wishPanel() {
  const wants = state.wishes.filter((w) => w.status !== 'done');
  const dones = state.wishes.filter((w) => w.status === 'done');
  return `
    <div class="panel">
      <div class="panel-head">
        <h2>想一起做的事</h2>
        <div class="spacer"></div>
        <button type="button" class="btn btn-primary btn-sm" data-act="new-wish">${icon('plus', 'sm')} 存一个</button>
      </div>
      ${wants.length || dones.length
        ? `${wants.length ? `<div class="wish-grid">${wants.map(wishCard).join('')}</div>` : ''}
           ${dones.length ? `
             <div class="todo-group-title" style="margin-top:6px">已经实现的 ${dones.length} 个</div>
             <div class="wish-grid">${dones.map(wishCard).join('')}</div>` : ''}`
        : `<section class="card">${emptyState('sparkle', '愿望清单还是空的', '写下去，说不定哪一天就一起去做了。',
            '<button type="button" class="btn btn-primary btn-sm" data-act="new-wish">写第一个愿望</button>')}</section>`}
    </div>`;
}

/* ------------------------------------------------------------------ 账本 */
function ledgerPanel() {
  const items = state.ledger.filter((item) => monthKey(item.date) === ledgerMonth);
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const mine = items.filter((i) => i.payerId === state.me).reduce((s, i) => s + i.amount, 0);
  const theirs = total - mine;
  const byCategory = {};
  for (const item of items) byCategory[item.category] = (byCategory[item.category] || 0) + item.amount;
  const categories = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key, value]) => ({ ...categoryOf(key), value }));
  const maxCat = Math.max(1, ...categories.map((c) => c.value));

  const visible = ledgerExpanded ? items : items.slice(0, 8);

  return `
    <div class="panel">
      <div class="panel-head">
        <div class="month-switch">
          <button type="button" class="icon-btn" data-month="-1" aria-label="上个月">${icon('chevronLeft', 'sm')}</button>
          <b>${monthLabel(ledgerMonth)}</b>
          <button type="button" class="icon-btn" data-month="1" aria-label="下个月">${icon('chevronRight', 'sm')}</button>
        </div>
        <div class="spacer"></div>
        <button type="button" class="btn btn-primary btn-sm" data-act="new-ledger">${icon('plus', 'sm')} 记一笔</button>
      </div>

      <div class="ledger-top">
        <div class="ledger-sum">
          <div class="ls-label">这个月一共花了</div>
          <div class="ls-value"><small>¥</small>${fmtMoney(total)}</div>
          <div class="ls-sub">
            <span>我 <b>¥${fmtMoney(mine)}</b></span>
            <span>${esc(state.partner?.name || 'TA')} <b>¥${fmtMoney(theirs)}</b></span>
            <span>${items.length} 笔</span>
          </div>
        </div>
        <section class="card" style="padding:18px 20px">
          <div class="card-head" style="margin-bottom:12px"><h2>花在哪儿</h2></div>
          ${categories.length
            ? `<div class="bars">${categories.map((cat) => `
                <div class="bar-row">
                  <span class="bl">${cat.emoji} ${esc(cat.label)}</span>
                  <span class="bar-track"><span class="bar-fill" style="width:${Math.max(4, (cat.value / maxCat) * 100)}%"></span></span>
                  <span class="bv">¥${fmtMoney(cat.value)}</span>
                </div>`).join('')}</div>`
            : `<p style="font-size:12.5px;color:var(--muted)">这个月还没有记账</p>`}
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2>这个月的流水</h2><span class="sub">${items.length} 笔</span></div>
        ${items.length ? `
          <div class="ledger-list">
            ${visible.map((item) => {
              const cat = categoryOf(item.category);
              return `<div class="ledger-row">
                <span class="ledger-emoji">${cat.emoji}</span>
                <div class="ledger-main">
                  <b>${esc(item.note || cat.label)}</b>
                  <small>${fmtShort(item.date)} · ${esc(memberName(item.payerId))}付 · ${esc(cat.label)}</small>
                </div>
                <div class="ledger-amt">-¥${fmtMoney(item.amount)}<small>${esc(cat.label)}</small></div>
                <button type="button" class="icon-btn" data-del-ledger="${item.id}" aria-label="删除"
                  style="width:30px;height:30px">${icon('trash', 'sm')}</button>
              </div>`;
            }).join('')}
          </div>
          ${items.length > 8 ? `<button type="button" class="done-toggle" data-ledger-more>${ledgerExpanded ? '收起' : `展开全部 ${items.length} 笔`}</button>` : ''}`
          : emptyState('wallet', '这个月还没记账', '一起花的钱记下来，月底看看都花在哪儿了。',
              '<button type="button" class="btn btn-primary btn-sm" data-act="new-ledger">记第一笔</button>')}
      </section>
    </div>`;
}

/* ------------------------------------------------------------------ 纪念日 */
function dayCards() {
  const list = [];
  if (state.space?.togetherSince) {
    list.push({
      id: 'together',
      title: '我们在一起',
      emoji: '💞',
      date: state.space.togetherSince,
      repeat: 'yearly',
      pseudo: true
    });
  }
  for (const item of state.anniversaries) list.push({ ...item, repeat: item.repeat || 'yearly' });

  const scored = list.map((item) => {
    if (item.repeat === 'once') {
      const days = Math.round((parseYMD(item.date) - parseYMD(todayStr())) / 86400000);
      return { ...item, days, past: days < 0, next: parseYMD(item.date), years: 0 };
    }
    const next = nextOccurrence(item.date, 'yearly');
    return {
      ...item,
      days: Math.round((next - parseYMD(todayStr())) / 86400000),
      past: false,
      next,
      years: next.getFullYear() - parseYMD(item.date).getFullYear()
    };
  }).sort((a, b) => {
    if (a.past !== b.past) return a.past ? 1 : -1;
    return a.days - b.days;
  });

  return scored;
}

function daysPanel() {
  const cards = dayCards();
  return `
    <div class="panel">
      <div class="panel-head">
        <h2>重要的日子</h2>
        <div class="spacer"></div>
        <button type="button" class="btn btn-primary btn-sm" data-act="new-day">${icon('plus', 'sm')} 加一个</button>
      </div>
      ${cards.length ? `<div class="day-list">
        ${cards.map((card) => {
          const label = card.past
            ? `已经过去 ${Math.abs(card.days)} 天`
            : card.days === 0 ? '就是今天' : card.days === 1 ? '明天' : `${card.days} 天后`;
          return `<div class="day-card ${card.past ? 'past' : ''}">
            <span class="day-emoji">${esc(card.emoji || '🎂')}</span>
            <div class="day-copy">
              <b>${esc(card.title)}</b>
              <small>${card.pseudo
                ? `${fmtDot(card.date)} 开始 · 第 ${card.years} 个周年`
                : `${card.repeat === 'yearly' ? `每年 ${fmtShort(card.date)}` : fmtCN(card.date)}${card.note ? ` · ${esc(card.note)}` : ''}`}</small>
            </div>
            <div class="day-num">
              <b>${card.days === 0 ? '今天' : card.past ? '—' : card.days}</b>
              <span>${card.days === 0 ? '别忘了' : card.past ? label : '天后'}</span>
            </div>
            ${card.pseudo ? '' : `<button type="button" class="icon-btn del" data-del-day="${card.id}" aria-label="删除"
              style="width:30px;height:30px">${icon('trash', 'sm')}</button>`}
          </div>`;
        }).join('')}
      </div>` : `<section class="card">${emptyState('calendar', '还没有纪念日', '在一起的每一天都值得记住，先从最重要的那天开始。',
          '<button type="button" class="btn btn-primary btn-sm" data-act="new-day">加一个纪念日</button>')}</section>`}
    </div>`;
}

/* ------------------------------------------------------------------ 入口 */
export function renderPlans(root, { tab = 'todo' } = {}) {
  const active = TABS.some((t) => t.key === tab) ? tab : 'todo';
  const counts = {
    todo: pendingTodos().length,
    wish: state.wishes.filter((w) => w.status !== 'done').length,
    ledger: state.ledger.filter((item) => monthKey(item.date) === ledgerMonth).length,
    days: state.anniversaries.length + (state.space?.togetherSince ? 1 : 0)
  };

  root.innerHTML = `
    <div class="page plans">
      <div class="seg">
        ${TABS.map((item) => `<a href="#/plans/${item.key}" class="${item.key === active ? 'active' : ''}"
          style="display:flex">${item.label} <span class="count">${counts[item.key]}</span></a>`).join('')}
      </div>
      <div data-panel>${active === 'todo' ? todoPanel() : active === 'wish' ? wishPanel() : active === 'ledger' ? ledgerPanel() : daysPanel()}</div>
    </div>`;

  const repaint = () => {
    const panel = root.querySelector('[data-panel]');
    panel.innerHTML = active === 'todo' ? todoPanel() : active === 'wish' ? wishPanel() : active === 'ledger' ? ledgerPanel() : daysPanel();
  };

  root.addEventListener('click', async (event) => {
    const newTodo = event.target.closest('[data-act="new-todo"]');
    if (newTodo) return openTodoModal();
    const newWish = event.target.closest('[data-act="new-wish"]');
    if (newWish) return openWishModal();
    const newLedger = event.target.closest('[data-act="new-ledger"]');
    if (newLedger) {
      const defaultDate = ledgerMonth === monthKey(todayStr()) ? todayStr() : `${ledgerMonth}-01`;
      return openLedgerModal({ defaultDate });
    }
    const newDay = event.target.closest('[data-act="new-day"]');
    if (newDay) return openDayModal();

    const toggleDone = event.target.closest('[data-toggle-done]');
    if (toggleDone) {
      showDone = !showDone;
      repaint();
      return;
    }

    const more = event.target.closest('[data-ledger-more]');
    if (more) {
      ledgerExpanded = !ledgerExpanded;
      repaint();
      return;
    }

    const monthBtn = event.target.closest('[data-month]');
    if (monthBtn) {
      ledgerMonth = shiftMonth(ledgerMonth, Number(monthBtn.dataset.month));
      ledgerExpanded = false;
      repaint();
      return;
    }

    const toggle = event.target.closest('[data-toggle-todo]');
    if (toggle) {
      const todo = state.todos.find((t) => t.id === toggle.dataset.toggleTodo);
      if (!todo) return;
      toggle.classList.toggle('on');
      try {
        await api(`/todos/${todo.id}`, { method: 'PATCH', body: { done: !todo.done } });
        await refresh();
        markChanged();
        if (!todo.done) toast('又完成一件');
      } catch {
        toast('没保存上，再点一次', 'err');
        toggle.classList.toggle('on');
      }
      return;
    }

    const editTodo = event.target.closest('[data-edit-todo]');
    if (editTodo) {
      const todo = state.todos.find((t) => t.id === editTodo.dataset.editTodo);
      if (todo) openTodoModal({ todo });
      return;
    }

    const delTodo = event.target.closest('[data-del-todo]');
    if (delTodo) {
      const todo = state.todos.find((t) => t.id === delTodo.dataset.delTodo);
      if (!todo) return;
      const ok = await confirmDialog({ title: '删掉这件待办？', text: todo.title || '', okText: '删除', danger: true });
      if (!ok) return;
      await api(`/todos/${todo.id}`, { method: 'DELETE' });
      await refresh();
      markChanged();
      return;
    }

    const doneWish = event.target.closest('[data-done-wish]');
    if (doneWish) {
      await api(`/wishes/${doneWish.dataset.doneWish}`, { method: 'PATCH', body: { status: 'done' } });
      await refresh();
      markChanged();
      toast('愿望实现啦 🎉');
      return;
    }

    const editWish = event.target.closest('[data-edit-wish]');
    if (editWish) {
      const wish = state.wishes.find((w) => w.id === editWish.dataset.editWish);
      if (wish) openWishModal({ wish });
      return;
    }

    const delWish = event.target.closest('[data-del-wish]');
    if (delWish) {
      const wish = state.wishes.find((w) => w.id === delWish.dataset.delWish);
      if (!wish) return;
      const ok = await confirmDialog({ title: '删掉这个愿望？', text: wish.title || '', okText: '删除', danger: true });
      if (!ok) return;
      await api(`/wishes/${wish.id}`, { method: 'DELETE' });
      await refresh();
      markChanged();
      return;
    }

    const delLedger = event.target.closest('[data-del-ledger]');
    if (delLedger) {
      const item = state.ledger.find((l) => l.id === delLedger.dataset.delLedger);
      if (!item) return;
      const ok = await confirmDialog({ title: '删掉这笔账？', text: `${item.note || ''} ¥${fmtMoney(item.amount)}`, okText: '删除', danger: true });
      if (!ok) return;
      await api(`/ledger/${item.id}`, { method: 'DELETE' });
      await refresh();
      markChanged();
      return;
    }

    const delDay = event.target.closest('[data-del-day]');
    if (delDay) {
      const ok = await confirmDialog({ title: '删掉这个纪念日？', text: '删掉之后就收不到提醒啦', okText: '删除', danger: true });
      if (!ok) return;
      await api(`/anniversaries/${delDay.dataset.delDay}`, { method: 'DELETE' });
      await refresh();
      markChanged();
    }
  });

  const meta = {
    todo: { sub: `${counts.todo} 件待完成 · 一起把生活打理好` },
    wish: { sub: `${counts.wish} 个还没实现的愿望` },
    ledger: { sub: `${monthLabel(ledgerMonth)} · 已记 ${counts.ledger} 笔` },
    days: { sub: '重要的日子，提前开始期待' }
  };

  return { title: '计划', sub: meta[active].sub, action: '' };
}
