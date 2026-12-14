import { api, errorText, patchSession } from './api.js';
import { state, refresh } from './store.js';
import { encryptText } from './crypto.js';
import {
  CATEGORIES, EMOJIS, MOODS, todayStr, openModal, toast, esc
} from './ui.js';

function markChanged() {
  window.dispatchEvent(new Event('women:changed'));
}

function chipList(items, selected, className = 'chip') {
  return items.map((item) => `<button type="button" class="${className} ${item.value === selected ? 'active' : ''}"
    data-value="${esc(item.value)}">${item.emoji ? `${item.emoji} ` : ''}${esc(item.label)}</button>`).join('');
}

function bindChoice(scope, onChange) {
  scope.addEventListener('click', (event) => {
    const button = event.target.closest('[data-value]');
    if (!button || !scope.contains(button)) return;
    scope.querySelectorAll('[data-value]').forEach((b) => b.classList.toggle('active', b === button));
    if (onChange) onChange(button.dataset.value);
  });
}

const myName = () => state.meMember?.name || '我';
const partnerName = () => state.partner?.name || 'TA';

/* ------------------------------------------------------------------ 待办 */
export function openTodoModal({ todo = null } = {}) {
  const draft = {
    assignee: todo?.assignee || 'both',
    due: todo?.due || ''
  };
  const people = [
    { value: 'both', label: '一起' },
    { value: state.me, label: myName() },
    ...(state.partner ? [{ value: state.partner.id, label: partnerName() }] : [])
  ];

  openModal({
    title: todo ? '编辑待办' : '加一件小事',
    sub: '家务、礼物、要去的地方，都可以先记下来',
    body: `
      <div class="field">
        <label for="t-title">要做什么</label>
        <input id="t-title" class="input" name="title" maxlength="80" autocomplete="off"
          placeholder="比如：买周末火锅的食材" value="${esc(todo?.title || '')}" />
      </div>
      <div class="field">
        <div class="field-label">谁来做</div>
        <div class="picker-row" data-assignee>${chipList(people, draft.assignee)}</div>
      </div>
      <div class="field">
        <label for="t-due">什么时候</label>
        <input id="t-due" class="input" type="date" name="due" value="${esc(draft.due)}" />
        <span class="hint">不填也可以，会放在「有空再做」里</span>
      </div>`,
    submit: todo ? '保存' : '加进来',
    onMount: (dialog) => {
      bindChoice(dialog.querySelector('[data-assignee]'), (value) => { draft.assignee = value; });
      dialog.querySelector('[name=title]').focus({ preventScroll: true });
    },
    onSubmit: async (form) => {
      const title = form.querySelector('[name=title]').value.trim();
      if (!title) return toast('先写点什么', 'err') || false;
      const due = form.querySelector('[name=due]').value || null;
      const payload = await encryptText(state.key, JSON.stringify({ title }));

      if (todo) {
        await api(`/todos/${todo.id}`, {
          method: 'PATCH',
          body: { payload, assignee: draft.assignee, due }
        });
      } else {
        await api('/todos', {
          method: 'POST',
          body: { payload, assignee: draft.assignee, due }
        });
      }
      await refresh();
      markChanged();
      toast(todo ? '改好了' : '记下了');
      return true;
    }
  });
}

/* ------------------------------------------------------------------ 愿望 */
export function openWishModal({ wish = null } = {}) {
  const draft = { emoji: wish?.emoji || '✨' };
  const iconChoices = ['✨', '🌌', '🐱', '🍰', '🌊', '📽️', '🏝️', '🎸', '🚲', '🍜', '🏔️', '🎨'];

  openModal({
    title: wish ? '编辑愿望' : '存一个愿望',
    sub: '想一起做的事，先写下来说不定就实现了',
    body: `
      <div class="field">
        <div class="field-label">给它一个图标</div>
        <div class="emoji-pick" data-emoji-pick>
          ${iconChoices.map((e) => `<button type="button" data-emoji="${e}" class="${e === draft.emoji ? 'active' : ''}">${e}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="w-title">想做的事</label>
        <input id="w-title" class="input" name="title" maxlength="60" autocomplete="off"
          placeholder="比如：一起去看一次极光" value="${esc(wish?.title || '')}" />
      </div>
      <div class="field">
        <label for="w-note">补充两句</label>
        <textarea id="w-note" class="textarea" name="note" maxlength="300" style="min-height:88px"
          placeholder="什么时候、和谁、为什么想">${esc(wish?.note || '')}</textarea>
      </div>`,
    submit: wish ? '保存' : '收进愿望清单',
    onMount: (dialog) => {
      dialog.querySelector('[data-emoji-pick]').addEventListener('click', (event) => {
        const button = event.target.closest('[data-emoji]');
        if (!button) return;
        draft.emoji = button.dataset.emoji;
        dialog.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('active', b === button));
      });
    },
    onSubmit: async (form) => {
      const title = form.querySelector('[name=title]').value.trim();
      const note = form.querySelector('[name=note]').value.trim();
      if (!title) return toast('写一个想做的事吧', 'err') || false;
      const payload = await encryptText(state.key, JSON.stringify({ title, note }));

      if (wish) {
        await api(`/wishes/${wish.id}`, { method: 'PATCH', body: { payload, emoji: draft.emoji } });
      } else {
        await api('/wishes', { method: 'POST', body: { payload, emoji: draft.emoji } });
      }
      await refresh();
      markChanged();
      toast(wish ? '改好了' : '愿望 +1');
      return true;
    }
  });
}

/* ------------------------------------------------------------------ 账本 */
export function openLedgerModal({ defaultDate } = {}) {
  const draft = { category: 'food', payerId: state.me, date: defaultDate || todayStr() };
  const people = [
    { value: state.me, label: `${state.meMember?.emoji || '🙂'} ${myName()}` },
    ...(state.partner ? [{ value: state.partner.id, label: `${state.partner.emoji || '🙂'} ${partnerName()}` }] : [])
  ];

  openModal({
    title: '记一笔',
    sub: '两个人的小账本，只看你们自己',
    body: `
      <div class="field">
        <label for="l-amount">花了多少</label>
        <input id="l-amount" class="input" name="amount" type="number" inputmode="decimal"
          min="0" step="0.01" placeholder="0.00" style="font-family:var(--serif);font-size:22px;letter-spacing:.04em" />
      </div>
      <div class="field">
        <div class="field-label">花在哪儿</div>
        <div class="picker-row" data-cat>${chipList(CATEGORIES.map((c) => ({ value: c.key, label: c.label, emoji: c.emoji })), draft.category)}</div>
      </div>
      <div class="field">
        <div class="field-label">谁付的</div>
        <div class="picker-row" data-payer>${chipList(people, draft.payerId)}</div>
      </div>
      <div class="grid-2" style="gap:14px">
        <div class="field">
          <label for="l-date">日期</label>
          <input id="l-date" class="input" type="date" name="date" value="${draft.date}" max="${todayStr()}" />
        </div>
        <div class="field">
          <label for="l-note">备注</label>
          <input id="l-note" class="input" name="note" maxlength="40" placeholder="比如：超市采购" />
        </div>
      </div>`,
    submit: '记下',
    onMount: (dialog) => {
      bindChoice(dialog.querySelector('[data-cat]'), (v) => { draft.category = v; });
      bindChoice(dialog.querySelector('[data-payer]'), (v) => { draft.payerId = v; });
      dialog.querySelector('[name=amount]').focus({ preventScroll: true });
    },
    onSubmit: async (form) => {
      const amount = Number(form.querySelector('[name=amount]').value);
      if (!amount || amount <= 0) return toast('填一个金额吧', 'err') || false;
      const note = form.querySelector('[name=note]').value.trim();
      const date = form.querySelector('[name=date]').value || todayStr();
      const payload = await encryptText(state.key, JSON.stringify({ note }));
      await api('/ledger', {
        method: 'POST',
        body: { amount, category: draft.category, payerId: draft.payerId, date, payload }
      });
      await refresh();
      markChanged();
      toast('记好了');
      return true;
    }
  });
}

/* ------------------------------------------------------------------ 纪念日 */
export function openDayModal() {
  const draft = { repeat: 'yearly', emoji: '🎂' };
  const emojiChoices = ['🎂', '💞', '🏖️', '☕', '🎄', '💍', '🎓', '🏠', '🐾', '✈️'];

  openModal({
    title: '加一个纪念日',
    sub: '重要的日子，提前很久就能开始期待',
    body: `
      <div class="field">
        <div class="field-label">选个图标</div>
        <div class="emoji-pick" data-emoji-pick>
          ${emojiChoices.map((e) => `<button type="button" data-emoji="${e}" class="${e === draft.emoji ? 'active' : ''}">${e}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="d-title">是什么日子</label>
        <input id="d-title" class="input" name="title" maxlength="40" placeholder="比如：第一次见面" />
      </div>
      <div class="grid-2" style="gap:14px">
        <div class="field">
          <label for="d-date">日期</label>
          <input id="d-date" class="input" type="date" name="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="d-repeat">怎么算</label>
          <select class="select" id="d-repeat" name="repeat">
            <option value="yearly">每年都过</option>
            <option value="once">只有这一次</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label for="d-note">悄悄话</label>
        <input id="d-note" class="input" name="note" maxlength="60" placeholder="想对那天说的话（可选）" />
      </div>`,
    submit: '记住这一天',
    onMount: (dialog) => {
      dialog.querySelector('[data-emoji-pick]').addEventListener('click', (event) => {
        const button = event.target.closest('[data-emoji]');
        if (!button) return;
        draft.emoji = button.dataset.emoji;
        dialog.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('active', b === button));
      });
      dialog.querySelector('[name=repeat]').addEventListener('change', (e) => { draft.repeat = e.target.value; });
    },
    onSubmit: async (form) => {
      const title = form.querySelector('[name=title]').value.trim();
      const date = form.querySelector('[name=date]').value;
      const note = form.querySelector('[name=note]').value.trim();
      if (!title) return toast('给这一天起个名字吧', 'err') || false;
      if (!date) return toast('选一个日期', 'err') || false;
      const payload = await encryptText(state.key, JSON.stringify({ title, note }));
      await api('/anniversaries', {
        method: 'POST',
        body: { date, repeat: draft.repeat, emoji: draft.emoji, payload }
      });
      await refresh();
      markChanged();
      toast('记住了');
      return true;
    }
  });
}

/* ------------------------------------------------------------------ 心情 */
export function openMoodModal({ current = null } = {}) {
  const draft = {
    emoji: current?.emoji || '😊',
    text: current?.text || ''
  };

  openModal({
    title: '今天的心情',
    sub: '更新之后，TA 那边会马上看到',
    body: `
      <div class="field">
        <div class="field-label">此刻更像哪一个</div>
        <div class="picker-row" data-moods>
          ${MOODS.map((m) => `<button type="button" class="chip ${m.emoji === draft.emoji ? 'active' : ''}"
            data-emoji="${m.emoji}">${m.emoji} ${m.label}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="m-text">用一句话说说</label>
        <input id="m-text" class="input" name="text" maxlength="40" autocomplete="off"
          placeholder="比如：想吃你做的番茄牛腩" value="${esc(draft.text)}" />
        <span class="hint">不写也可以，只留一个表情</span>
      </div>`,
    submit: '更新',
    onMount: (dialog) => {
      dialog.querySelector('[data-moods]').addEventListener('click', (event) => {
        const button = event.target.closest('[data-emoji]');
        if (!button) return;
        draft.emoji = button.dataset.emoji;
        dialog.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('active', b === button));
      });
    },
    onSubmit: async (form) => {
      const text = form.querySelector('[name=text]').value.trim();
      const payload = await encryptText(state.key, JSON.stringify({ text }));
      await api('/mood', {
        method: 'PUT',
        body: { date: todayStr(), emoji: draft.emoji, payload }
      });
      await refresh();
      markChanged();
      toast('心情已同步');
      return true;
    }
  });
}

/* ------------------------------------------------------------------ 我们 */
export function openTogetherModal() {
  openModal({
    title: '关于我们',
    sub: '这些信息只有你们两个人能看到',
    body: `
      <div class="field">
        <label for="s-name">小屋的名字</label>
        <input id="s-name" class="input" name="spaceName" maxlength="24" value="${esc(state.space?.name || '')}" />
      </div>
      <div class="field">
        <label for="s-since">我们在一起的日子</label>
        <input id="s-since" class="input" type="date" name="togetherSince" value="${esc(state.space?.togetherSince || todayStr())}" />
        <span class="hint">首页的「在一起第几天」会按这个算</span>
      </div>`,
    submit: '保存',
    onSubmit: async (form) => {
      const spaceName = form.querySelector('[name=spaceName]').value.trim();
      const togetherSince = form.querySelector('[name=togetherSince]').value;
      if (!spaceName) return toast('给小屋起个名字吧', 'err') || false;
      await api('/space', { method: 'PUT', body: { name: spaceName, togetherSince } });
      await refresh();
      markChanged();
      toast('改好了');
      return true;
    }
  });
}

/* ------------------------------------------------------------------ 资料 */
export function openProfileModal() {
  const draft = { emoji: state.meMember?.emoji || '🌱' };
  openModal({
    title: '我的资料',
    sub: 'TA 会在首页看到这些',
    body: `
      <div class="field">
        <label for="p-name">昵称</label>
        <input id="p-name" class="input" name="name" maxlength="16" value="${esc(state.meMember?.name || '')}" />
      </div>
      <div class="field">
        <div class="field-label">头像</div>
        <div class="emoji-pick" data-emoji-pick>
          ${EMOJIS.map((e) => `<button type="button" data-emoji="${e}" class="${e === draft.emoji ? 'active' : ''}">${e}</button>`).join('')}
        </div>
      </div>`,
    submit: '保存',
    onMount: (dialog) => {
      dialog.querySelector('[data-emoji-pick]').addEventListener('click', (event) => {
        const button = event.target.closest('[data-emoji]');
        if (!button) return;
        draft.emoji = button.dataset.emoji;
        dialog.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('active', b === button));
      });
    },
    onSubmit: async (form) => {
      const name = form.querySelector('[name=name]').value.trim();
      if (!name) return toast('昵称不能空着', 'err') || false;
      await api('/profile', { method: 'PUT', body: { name, emoji: draft.emoji } });
      patchSession({ name, emoji: draft.emoji });
      await refresh();
      markChanged();
      toast('换好啦');
      return true;
    }
  });
}

export { bindChoice, chipList, markChanged };
