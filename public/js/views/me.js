import { api, getSession, patchSession, clearSession, errorText } from '../api.js';
import { state } from '../store.js';
import {
  icon, avatar, esc, toast, fmtDot, daysTogether, openModal, confirmDialog,
  copyText, downloadBlob, todayStr
} from '../ui.js';
import { randomCode, rewrapSpaceSecret, unb64, formatCode } from '../crypto.js';
import { openProfileModal, openTogetherModal } from '../forms.js';
import { hasPin, savePin, removePin, verifyPin, markUnlocked, clearUnlocked } from '../lock.js';

function memberRow(member, isMe) {
  return `<div class="member-row">
    ${avatar(member, 'sm')}
    <span class="me-name">${esc(member.name)}${isMe ? '<span class="tag" style="margin-left:6px">我</span>' : ''}</span>
    <span class="me-state" style="margin-left:auto">${member.online ? '<i class="dot-online" style="display:inline-block;margin-right:5px"></i>在线' : '最近来过'}</span>
  </div>`;
}

export function renderMe(root) {
  const me = state.meMember || {};
  const partner = state.partner;
  const code = state.session?.code ? formatCode(state.session.code) : '';
  const days = daysTogether(state.space?.togetherSince);
  const pinOn = hasPin();

  root.innerHTML = `
    <div class="page me">
      <section class="profile-card">
        ${avatar(me, 'xl')}
        <div class="profile-main">
          <h2>${esc(me.name || '我')}</h2>
          <p>在一起第 ${days} 天 · 从 ${fmtDot(state.space?.togetherSince || todayStr())} 开始</p>
          <div class="profile-tags">
            <span class="tag">${esc(state.space?.name || '我们的小屋')}</span>
            <span class="tag sage">${icon('lock', 'sm')} 端到端加密</span>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" data-act="profile">编辑</button>
      </section>

      <section class="card">
        <div class="card-head">
          <h2>我们的空间</h2>
          <span class="sub">一个小屋只住两个人</span>
          <div class="spacer"></div>
          <button type="button" class="btn btn-quiet btn-sm" data-act="together">改名 / 改日子</button>
        </div>
        <div>
          ${memberRow(me, true)}
          ${partner ? memberRow(partner, false) : `
            <div class="member-row">
              <span class="avatar sm" style="border:1px dashed #dcc9b8;background:#fff;color:#b08d7c">＋</span>
              <span class="me-name" style="color:var(--muted)">等 TA 搬进来</span>
            </div>`}
        </div>
        <hr class="divider" />
        <div class="invite-row">
          <span class="invite-code" data-code>${code || '—'}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-copy-code>${icon('copy', 'sm')} 复制邀请码</button>
          <button type="button" class="btn btn-quiet btn-sm" data-recode>换一个</button>
        </div>
        <p class="hint" style="margin-top:10px;font-size:12px;color:var(--muted);line-height:1.8">
          邀请码同时是解开内容的钥匙。TA 在自己的手机上打开这个网址，选「用邀请码加入」就能进来。
        </p>
      </section>

      <section class="card">
        <div class="card-head"><h2>隐私与数据</h2></div>
        <div class="settings-group">
          <div class="set-row">
            <span class="si">${icon('lock', 'sm')}</span>
            <span class="set-copy">
              <b>应用锁</b>
              <small>打开网页时先输入 4 位 PIN，挡住顺手拿你手机的人</small>
            </span>
            <button type="button" class="switch" role="switch" aria-checked="${pinOn}" data-toggle-pin aria-label="应用锁"></button>
          </div>
          <button type="button" class="set-row button" data-act="export">
            <span class="si">${icon('download', 'sm')}</span>
            <span class="set-copy"><b>导出备份</b><small>把解密后的内容存成一个 JSON 文件</small></span>
            <span class="set-end">${icon('chevronRight', 'sm')}</span>
          </button>
          <button type="button" class="set-row button" data-act="about">
            <span class="si">${icon('shield', 'sm')}</span>
            <span class="set-copy"><b>关于加密</b><small>看看数据是怎么被保护的</small></span>
            <span class="set-end">${icon('chevronRight', 'sm')}</span>
          </button>
        </div>
      </section>

      <section class="card">
        <div class="settings-group">
          ${pinOn ? `<button type="button" class="set-row button" data-act="lock">
            <span class="si">${icon('lock', 'sm')}</span>
            <span class="set-copy"><b>立即锁定</b><small>回到密码页</small></span>
            <span class="set-end">${icon('chevronRight', 'sm')}</span>
          </button>` : ''}
          <button type="button" class="set-row button" data-act="logout">
            <span class="si" style="color:var(--danger)">${icon('logout', 'sm')}</span>
            <span class="set-copy"><b style="color:var(--danger)">退出这个空间</b><small>这台设备会清掉登录状态，内容还在服务器上</small></span>
            <span class="set-end">${icon('chevronRight', 'sm')}</span>
          </button>
        </div>
      </section>

      <p class="side-note">我们 v1.0 · 自托管 · 内容端到端加密</p>
    </div>`;

  root.addEventListener('click', async (event) => {
    if (event.target.closest('[data-act="profile"]')) return openProfileModal();
    if (event.target.closest('[data-act="together"]')) return openTogetherModal();

    if (event.target.closest('[data-copy-code]')) {
      const codeValue = state.session?.code ? formatCode(state.session.code) : '';
      if (!codeValue) return toast('还没有邀请码', 'err');
      const share = `我在「我们」建了一个只属于两个人的小空间。\n邀请码：${codeValue}\n打开：${location.origin}`;
      const ok = await copyText(share);
      toast(ok ? '邀请码和地址都复制好了' : '复制失败，长按上面的邀请码试试', ok ? 'ok' : 'err');
      return;
    }

    if (event.target.closest('[data-recode]')) {
      const ok = await confirmDialog({
        title: '换一个新的邀请码？',
        text: '旧邀请码会立刻失效。已经进来的 TA 不受影响，但请把新邀请码收好。',
        okText: '换一个'
      });
      if (!ok) return;
      try {
        const session = getSession();
        if (!session?.secret) throw new Error('no_secret');
        const nextCode = randomCode();
        const rewrapped = await rewrapSpaceSecret(nextCode, unb64(session.secret));
        await api('/space/recode', {
          method: 'POST',
          body: { codeHash: rewrapped.codeHash, keyWrap: rewrapped.keyWrap }
        });
        patchSession({ code: nextCode });
        state.session = { ...state.session, code: nextCode };
        toast(`新邀请码：${formatCode(nextCode)}`);
        window.dispatchEvent(new Event('women:changed'));
      } catch (err) {
        console.error(err);
        toast(errorText(err), 'err');
      }
      return;
    }

    if (event.target.closest('[data-toggle-pin]')) {
      if (hasPin()) return disablePin();
      return enablePin();
    }

    if (event.target.closest('[data-act="lock"]')) {
      clearUnlocked();
      window.dispatchEvent(new Event('women:lock'));
      return;
    }

    if (event.target.closest('[data-act="export"]')) return exportData();

    if (event.target.closest('[data-act="about"]')) return showAbout();

    if (event.target.closest('[data-act="logout"]')) {
      const ok = await confirmDialog({
        title: '退出这个空间？',
        text: '这台设备会清掉登录状态。下次回来需要用邀请码重新进入，内容不会丢失。',
        okText: '退出',
        danger: true
      });
      if (!ok) return;
      try {
        await api('/logout', { method: 'POST' });
      } catch {
        /* ignore */
      }
      clearSession();
      clearUnlocked();
      window.dispatchEvent(new Event('women:logout'));
    }
  });

  return { title: '我的', sub: '两个人的东西，都放在这儿', action: '' };
}

function enablePin() {
  openModal({
    title: '设置应用锁',
    sub: '设置一个 4 位数字，下次打开要先输一遍',
    body: `
      <div class="field">
        <label for="pin-1">新的 PIN</label>
        <input id="pin-1" class="input" name="pin" type="password" inputmode="numeric" maxlength="4"
          autocomplete="new-password" placeholder="4 位数字" style="letter-spacing:.4em;font-size:20px" />
      </div>
      <div class="field">
        <label for="pin-2">再输一次</label>
        <input id="pin-2" class="input" name="pin2" type="password" inputmode="numeric" maxlength="4"
          autocomplete="new-password" placeholder="确认一下" style="letter-spacing:.4em;font-size:20px" />
      </div>
      <p class="hint">忘记 PIN 的话，可以清掉本站数据再用邀请码进入。它挡的是随手拿起手机的人，内容本身仍是端到端加密的。</p>`,
    submit: '打开应用锁',
    onSubmit: async (form) => {
      const pin = form.querySelector('[name=pin]').value.trim();
      const pin2 = form.querySelector('[name=pin2]').value.trim();
      if (!/^\d{4}$/.test(pin)) return toast('PIN 是 4 位数字', 'err') || false;
      if (pin !== pin2) return toast('两次输入不一样', 'err') || false;
      await savePin(pin);
      markUnlocked();
      toast('应用锁已打开');
      window.dispatchEvent(new Event('women:changed'));
      return true;
    }
  });
}

function disablePin() {
  openModal({
    title: '关闭应用锁',
    sub: '先输入现在的 PIN',
    body: `
      <div class="field">
        <label for="pin-off">当前 PIN</label>
        <input id="pin-off" class="input" name="pin" type="password" inputmode="numeric" maxlength="4"
          autocomplete="current-password" style="letter-spacing:.4em;font-size:20px" />
      </div>`,
    submit: '关闭',
    onSubmit: async (form) => {
      const pin = form.querySelector('[name=pin]').value.trim();
      const ok = await verifyPin(pin);
      if (!ok) return toast('PIN 不对', 'err') || false;
      removePin();
      toast('应用锁已关闭');
      window.dispatchEvent(new Event('women:changed'));
      return true;
    }
  });
}

function cleanList(list) {
  return list.map((item) => {
    const copy = { ...item };
    delete copy.payload;
    delete copy._broken;
    return copy;
  });
}

async function exportData() {
  const ok = await confirmDialog({
    title: '导出解密后的备份？',
    text: '导出的文件里是明文，请只存在安全的地方，不要通过聊天软件随便发送。',
    okText: '导出'
  });
  if (!ok) return;
  const data = {
    app: '我们',
    version: 1,
    exportedAt: new Date().toISOString(),
    space: state.space,
    me: state.meMember,
    entries: cleanList(state.entries),
    todos: cleanList(state.todos),
    wishes: cleanList(state.wishes),
    ledger: cleanList(state.ledger),
    anniversaries: cleanList(state.anniversaries),
    moods: cleanList(state.moods)
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `我们-备份-${todayStr()}.json`);
  toast('备份已开始下载');
}

function showAbout() {
  openModal({
    title: '数据是怎么被保护的',
    hideSubmit: true,
    cancelText: '知道了',
    body: `
      <div style="font-size:13.5px;line-height:1.95;color:var(--ink-2)">
        <p>创建空间时，手机会随机生成一把 <b>空间密钥</b>，再用你们的邀请码包了一层，交给服务器保管。</p>
        <p style="margin-top:12px">写日记、传照片的时候，内容会先在手机上加密，服务器收到的只是一串密文。所以即使有人打开了服务器上的数据库，也看不到你们写了什么。</p>
        <p style="margin-top:12px">另一端解密靠的是同一个邀请码。邀请码只在你们两个人的设备上，服务器不保存它。</p>
        <div class="share-note" style="margin-top:16px">
          ${icon('shield', 'sm')} 记住：邀请码丢了，内容就解不开了。建议在「应用锁」之外，再留一份纸质的记录。
        </div>
        <p style="margin-top:16px;font-size:12px;color:var(--muted-2)">
          我们 v1.0 · 零依赖 Node 服务端 · 数据默认存在你自己运行的机器上
        </p>
      </div>`
  });
}
