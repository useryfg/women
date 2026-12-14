import { api, setSession, errorText } from '../api.js';
import { createSpaceCredentials, unwrapSpaceSecret, b64, randomCode, formatCode, normalizeCode } from '../crypto.js';
import { EMOJIS, icon, toast, esc, bindEmojiPick, copyText } from '../ui.js';

const FEATURES = [
  ['lock', '端到端加密', '日记和照片在设备上加密，服务器只保存密文'],
  ['book', '两个人的时光', '图文记录、心情和天气，按天慢慢攒成一本日记'],
  ['list', '生活一起打理', '待办、愿望、账本、纪念日，都在同一个地方'],
  ['heart', '只有你们两个人', '邀请码配对，一个小屋只住两个人']
];

function brandMark() {
  return `<span class="brand-mark" aria-hidden="true"><span></span><span></span></span>`;
}

function landing() {
  return `
    <h2>开始你们的小屋</h2>
    <p class="auth-sub">只给两个人用的私密空间。记录、照片、计划和钱，都放在这里。</p>
    <div class="auth-choices">
      <button type="button" class="btn btn-primary" data-go="create">${icon('plus', 'sm')} 创建我们的空间</button>
      <button type="button" class="btn btn-ghost" data-go="join">${icon('lock', 'sm')} 用邀请码加入</button>
    </div>
    <button type="button" class="btn btn-quiet btn-block" data-demo style="margin-top:8px">先看看示例空间 →</button>
    <p class="auth-foot">开源 · 可自托管 · 内容端到端加密<br />数据存在你自己的服务器里</p>`;
}

function createForm() {
  return `
    <button type="button" class="auth-back" data-back>${icon('arrowLeft', 'sm')} 返回</button>
    <h2>创建我们的空间</h2>
    <p class="auth-sub">先给自己起个名字，之后让 TA 用邀请码住进来。</p>
    <form class="auth-form" data-form="create">
      <div class="field">
        <label for="w-nick">你的昵称</label>
        <input id="w-nick" class="input" name="nickname" maxlength="16" placeholder="比如：小满" autocomplete="name" />
      </div>
      <div class="field">
        <div class="field-label">选一个头像</div>
        <div class="emoji-pick" data-emojis>
          ${EMOJIS.slice(0, 10).map((e, i) => `<button type="button" data-emoji="${e}" class="${i === 0 ? 'active' : ''}">${e}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="w-since">我们在一起的日子</label>
        <input id="w-since" type="date" class="input" name="togetherSince" />
        <span class="hint">用来算「在一起第几天」，以后在设置里也能改</span>
      </div>
      <div class="field">
        <label for="w-space">小屋的名字</label>
        <input id="w-space" class="input" name="spaceName" maxlength="24" value="我们的小屋" />
      </div>
      <button type="submit" class="btn btn-primary btn-block" data-submit>创建空间</button>
    </form>`;
}

function joinForm() {
  return `
    <button type="button" class="auth-back" data-back>${icon('arrowLeft', 'sm')} 返回</button>
    <h2>加入 TA 的小屋</h2>
    <p class="auth-sub">问 TA 要 8 位邀请码，输进来就能住进同一个空间。</p>
    <form class="auth-form" data-form="join">
      <div class="field">
        <label for="j-nick">你的昵称</label>
        <input id="j-nick" class="input" name="nickname" maxlength="16" placeholder="TA 平时怎么叫你" />
      </div>
      <div class="field">
        <div class="field-label">选一个头像</div>
        <div class="emoji-pick" data-emojis>
          ${EMOJIS.slice(0, 10).map((e, i) => `<button type="button" data-emoji="${e}" class="${i === 2 ? 'active' : ''}">${e}</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label for="j-code">邀请码</label>
        <input id="j-code" class="input" name="code" maxlength="9" placeholder="ABCD-EFGH"
          autocomplete="off" autocapitalize="characters" spellcheck="false"
          style="letter-spacing:.18em;font-family:var(--serif);text-transform:uppercase" />
      </div>
      <button type="submit" class="btn btn-primary btn-block" data-submit>进入小屋</button>
    </form>
    <p class="auth-foot">邀请码同时用来解开空间内容，输错就打不开</p>
    <p style="text-align:center;margin-top:4px">
      <button type="button" class="btn btn-quiet btn-sm" data-go="restore">换设备了？找回原来的身份</button>
    </p>`;
}

function createdPanel(code) {
  return `
    <h2>小屋建好了</h2>
    <p class="auth-sub">把邀请码发给 TA，TA 在自己的手机上选「用邀请码加入」。</p>
    <div class="code-box">
      <div class="code-label">我们的邀请码</div>
      <div class="code" data-code>${formatCode(code)}</div>
      <div class="code-hint">一个小屋只能住两个人</div>
      <div class="code-actions">
        <button type="button" class="btn btn-ghost" data-copy>${icon('copy', 'sm')} 复制</button>
        <button type="button" class="btn btn-primary" data-enter>先进去看看</button>
      </div>
    </div>
    <div class="share-note">${icon('shield', 'sm')} 邀请码也是解开内容的钥匙，只发给 TA，并记在安全的地方。</div>`;
}

function restoreForm() {
  return `
    <button type="button" class="auth-back" data-back="join">${icon('arrowLeft', 'sm')} 返回</button>
    <h2>找回原来的身份</h2>
    <p class="auth-sub">换了手机，或者清了浏览器？用邀请码把原来的自己找回来。</p>
    <form class="auth-form" data-form="preview">
      <div class="field">
        <label for="r-code">邀请码</label>
        <input id="r-code" class="input" name="code" maxlength="9" placeholder="ABCD-EFGH"
          autocomplete="off" autocapitalize="characters" spellcheck="false"
          style="letter-spacing:.18em;font-family:var(--serif);text-transform:uppercase" />
      </div>
      <button type="submit" class="btn btn-primary btn-block" data-submit>找到我们的小屋</button>
    </form>
    <p class="auth-foot">邀请码就是钥匙，只发给自己人</p>`;
}

function restorePick(space) {
  const date = (iso) => (iso ? new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' }) : '');
  return `
    <button type="button" class="auth-back" data-back="restore">${icon('arrowLeft', 'sm')} 返回</button>
    <h2>${esc(space.name)}</h2>
    <p class="auth-sub">选一下你是哪一位，就回到原来的位置。</p>
    <form class="auth-form" data-form="restore">
      <div class="member-pick">
        ${space.members.map((m, index) => `
          <label class="member-option">
            <input type="radio" name="memberId" value="${m.id}" ${index === 0 ? 'checked' : ''} />
            <span class="avatar">${esc(m.emoji || '🙂')}</span>
            <span class="member-option-text"><b>${esc(m.name)}</b><small>${date(m.createdAt)}加入</small></span>
            <span class="member-option-dot"></span>
          </label>`).join('')}
      </div>
      <button type="submit" class="btn btn-primary btn-block" data-submit>回到小屋</button>
    </form>
    <p class="auth-foot">选错了也没关系，退出后用邀请码再选一次</p>`;
}

export function renderWelcome(root, { onDone }) {
  root.innerHTML = `
    <main class="welcome">
      <section class="welcome-brand">
        <div class="brand-row">${brandMark()}<span class="brand-word">我们</span></div>
        <h1>只属于<em>我们</em>的<br />小世界</h1>
        <p class="lede">把日常写下来，把想做的事列出来，把两个人的钱和日子放在同一个地方。只有你们两个人能看到。</p>
        <ul class="feature-list">
          ${FEATURES.map(([ic, title, text]) => `
            <li>
              <span class="fi">${icon(ic, 'sm')}</span>
              <div><b>${esc(title)}</b><small>${esc(text)}</small></div>
            </li>`).join('')}
        </ul>
        <div class="welcome-art" aria-hidden="true">
          <div class="polaroid"><span class="tape"></span><div class="ph" style="background:linear-gradient(140deg,#f8d3b8,#e7a98c)">🌅</div><span class="cap">2023 · 初夏</span></div>
          <div class="polaroid"><span class="tape"></span><div class="ph" style="background:linear-gradient(140deg,#f1e3cf,#dcc4a2)">☕</div><span class="cap">第一次见面</span></div>
          <div class="polaroid"><span class="tape"></span><div class="ph" style="background:linear-gradient(140deg,#dce8d3,#b9cfae)">🌿</div><span class="cap">阳台的绿萝</span></div>
          <span class="sticker">今天也要一起</span>
        </div>
      </section>
      <section class="auth-card" id="auth-card">${landing()}</section>
    </main>`;

  const card = root.querySelector('#auth-card');
  const draft = { emoji: EMOJIS[0] };
  let pending = null;

  const setMode = (mode, payload = null) => {
    if (mode === 'landing') card.innerHTML = landing();
    if (mode === 'create') card.innerHTML = createForm();
    if (mode === 'join') card.innerHTML = joinForm();
    if (mode === 'created') card.innerHTML = createdPanel(payload);
    if (mode === 'restore') card.innerHTML = restoreForm();
    if (mode === 'restore-pick') card.innerHTML = restorePick(payload);

    root.querySelectorAll('[data-emojis]').forEach((box) => {
      bindEmojiPick(box, (emoji) => {
        draft.emoji = emoji;
      });
    });
    const since = card.querySelector('[name=togetherSince]');
    if (since) since.value = new Date().toISOString().slice(0, 10);
    const nick = card.querySelector('[name=nickname]');
    if (nick && window.innerWidth > 720) setTimeout(() => nick.focus({ preventScroll: true }), 80);
  };

  const handleCreate = async (form, submit) => {
    const nickname = form.querySelector('[name=nickname]').value.trim();
    if (!nickname) return toast('先填一个昵称吧', 'err');
    const togetherSince = form.querySelector('[name=togetherSince]').value || new Date().toISOString().slice(0, 10);
    const spaceName = form.querySelector('[name=spaceName]').value.trim() || '我们的小屋';

    submit.disabled = true;
    submit.textContent = '正在建小屋…';
    try {
      const code = randomCode();
      const credentials = await createSpaceCredentials(code);
      const result = await api('/space/create', {
        method: 'POST',
        body: {
          nickname,
          emoji: draft.emoji,
          spaceName,
          togetherSince,
          codeHash: credentials.codeHash,
          keyWrap: credentials.keyWrap
        }
      });
      setSession({
        token: result.token,
        memberId: result.memberId,
        spaceId: result.space.id,
        name: nickname,
        emoji: draft.emoji,
        code,
        secret: b64(credentials.secret)
      });
      setMode('created', code);
    } catch (err) {
      console.error(err);
      toast(errorText(err), 'err');
      submit.disabled = false;
      submit.textContent = '创建空间';
    }
  };

  const handleJoin = async (form, submit) => {
    const nickname = form.querySelector('[name=nickname]').value.trim();
    const code = normalizeCode(form.querySelector('[name=code]').value);
    if (!nickname) return toast('先填一个昵称吧', 'err');
    if (code.length !== 8) return toast('邀请码是 8 位字母数字', 'err');

    submit.disabled = true;
    submit.textContent = '正在开门…';
    try {
      const result = await api('/space/join', { method: 'POST', body: { code, nickname, emoji: draft.emoji } });
      const secret = await unwrapSpaceSecret(code, result.keyWrap);
      setSession({
        token: result.token,
        memberId: result.memberId,
        spaceId: result.space.id,
        name: nickname,
        emoji: draft.emoji,
        code,
        secret: b64(secret)
      });
      toast('欢迎回家');
      onDone();
    } catch (err) {
      console.error(err);
      toast(errorText(err), 'err');
      submit.disabled = false;
      submit.textContent = '进入小屋';
    }
  };

  const handlePreview = async (form, submit) => {
    const code = normalizeCode(form.querySelector('[name=code]').value);
    if (code.length !== 8) return toast('邀请码是 8 位字母数字', 'err');
    submit.disabled = true;
    submit.textContent = '正在找…';
    try {
      const result = await api('/space/preview', { method: 'POST', body: { code } });
      pending = { code, space: result.space, keyWrap: result.keyWrap };
      setMode('restore-pick', result.space);
    } catch (err) {
      toast(errorText(err), 'err');
      submit.disabled = false;
      submit.textContent = '找到我们的小屋';
    }
  };

  const handleRestore = async (form, submit) => {
    if (!pending) return toast('先找到你们的小屋', 'err');
    const chosen = form.querySelector('input[name=memberId]:checked');
    if (!chosen) return toast('选一下你是哪一位', 'err');
    submit.disabled = true;
    submit.textContent = '正在开门…';
    try {
      const result = await api('/space/restore', {
        method: 'POST',
        body: { code: pending.code, memberId: chosen.value }
      });
      const secret = await unwrapSpaceSecret(pending.code, result.keyWrap);
      const member = result.space.members.find((m) => m.id === chosen.value);
      setSession({
        token: result.token,
        memberId: result.memberId,
        spaceId: result.space.id,
        name: member?.name,
        emoji: member?.emoji,
        code: pending.code,
        secret: b64(secret)
      });
      toast('欢迎回来');
      onDone();
    } catch (err) {
      toast(errorText(err), 'err');
      submit.disabled = false;
      submit.textContent = '回到小屋';
    }
  };

  card.addEventListener('submit', (event) => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    const submit = form.querySelector('[data-submit]');
    if (form.dataset.form === 'create') handleCreate(form, submit);
    if (form.dataset.form === 'join') handleJoin(form, submit);
    if (form.dataset.form === 'preview') handlePreview(form, submit);
    if (form.dataset.form === 'restore') handleRestore(form, submit);
  });

  card.addEventListener('click', async (event) => {
    const back = event.target.closest('[data-back]');
    if (back) return setMode(back.dataset.back || 'landing');

    const go = event.target.closest('[data-go]');
    if (go) return setMode(go.dataset.go);

    const copy = event.target.closest('[data-copy]');
    if (copy) {
      const ok = await copyText(formatCode(card.querySelector('[data-code]').textContent));
      if (ok) toast('邀请码已复制，发给 TA 吧');
      return;
    }

    const enter = event.target.closest('[data-enter]');
    if (enter) return onDone();

    const demo = event.target.closest('[data-demo]');
    if (demo) {
      demo.disabled = true;
      demo.textContent = '正在布置示例空间…';
      try {
        const { seedDemo } = await import('../demo.js');
        await seedDemo();
        toast('示例空间准备好了');
        onDone();
      } catch (err) {
        console.error(err);
        toast('示例空间没布置成功，稍后再试', 'err');
        demo.disabled = false;
        demo.textContent = '先看看示例空间 →';
      }
    }
  });

  setMode('landing');
}
