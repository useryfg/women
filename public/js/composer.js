import { api, uploadMedia, errorText } from './api.js';
import { state, mediaUrl, mediaMeta, refresh } from './store.js';
import { encryptText, encryptBytes } from './crypto.js';
import {
  MOODS, WEATHERS, moodOf, weatherOf, icon, openModal, toast,
  esc, todayStr, isSmallScreen
} from './ui.js';

const MAX_PHOTOS = 9;
const MAX_SIDE = 1600;

async function compressImage(file) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('bad_image');
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) throw new Error('bad_image');
  const buffer = await blob.arrayBuffer();
  return { buffer, width, height, dataUrl: canvas.toDataURL('image/jpeg', 0.7) };
}

export function openComposer({ entry = null, onSaved = null } = {}) {
  const editing = Boolean(entry);
  const draft = {
    mood: entry?.mood || 'happy',
    weather: entry?.weather || '',
    files: [],
    kept: [...(entry?.media || [])]
  };

  const moodChips = MOODS.map((m) => `
    <button type="button" class="chip" data-mood="${m.key}">${m.emoji} ${m.label}</button>`).join('');
  const weatherChips = WEATHERS.map((w) => `
    <button type="button" class="chip sage" data-weather="${w.key}">${w.emoji} ${w.label}</button>`).join('');

  const body = `
    <div class="field">
      <label for="entry-title">标题</label>
      <input id="entry-title" class="input" name="title" maxlength="60" autocomplete="off"
        placeholder="给这一刻起个名字（可选）" value="${esc(entry?.title || '')}" />
    </div>
    <div class="field">
      <label for="entry-body">写点什么</label>
      <textarea id="entry-body" class="textarea" name="body" maxlength="8000"
        placeholder="今天发生了什么？此刻在想什么？">${esc(entry?.body || '')}</textarea>
    </div>
    <div class="grid-2" style="gap:14px">
      <div class="field">
        <label for="entry-date">日期</label>
        <input id="entry-date" type="date" class="input" name="date" value="${esc(entry?.date || todayStr())}" max="${todayStr()}" />
      </div>
      <div class="field">
        <label for="entry-place">地点</label>
        <input id="entry-place" class="input" name="location" maxlength="30" autocomplete="off"
          placeholder="在哪里" value="${esc(entry?.location || '')}" />
      </div>
    </div>
    <div class="field">
      <div class="field-label">此刻心情</div>
      <div class="picker-row" data-moods>${moodChips}</div>
    </div>
    <div class="field">
      <div class="field-label">天气</div>
      <div class="picker-row" data-weathers>${weatherChips}</div>
    </div>
    <div class="field">
      <label for="entry-file">照片</label>
      <div class="uploader" data-uploader></div>
      <p class="hint">照片会先在设备上加密，再上传</p>
    </div>
    <input id="entry-file" type="file" accept="image/*" multiple hidden data-file-input />`;

  const modal = openModal({
    title: editing ? '编辑这段时光' : '写下这一刻',
    sub: editing ? '只有你们两个人能看到' : '私密保存 · 实时同步给 TA',
    body,
    submit: editing ? '保存修改' : '存进我们的时光',
    onMount: (dialog) => {
      const root = dialog;
      const moods = root.querySelector('[data-moods]');
      const weathers = root.querySelector('[data-weathers]');
      const uploader = root.querySelector('[data-uploader]');
      const fileInput = root.querySelector('[data-file-input]');

      const paintChoices = () => {
        moods.querySelectorAll('[data-mood]').forEach((b) => b.classList.toggle('active', b.dataset.mood === draft.mood));
        weathers.querySelectorAll('[data-weather]').forEach((b) => b.classList.toggle('active', b.dataset.weather === draft.weather));
      };
      moods.addEventListener('click', (event) => {
        const button = event.target.closest('[data-mood]');
        if (!button) return;
        draft.mood = button.dataset.mood;
        paintChoices();
      });
      weathers.addEventListener('click', (event) => {
        const button = event.target.closest('[data-weather]');
        if (!button) return;
        draft.weather = draft.weather === button.dataset.weather ? '' : button.dataset.weather;
        paintChoices();
      });
      paintChoices();

      const paintUploader = () => {
        uploader.innerHTML = [
          ...draft.kept.map((id) => `
            <div class="thumb" data-kept="${id}">
              <img alt="" />
              <button type="button" data-remove-kept="${id}" aria-label="移除照片">×</button>
            </div>`),
          ...draft.files.map((file, index) => `
            <div class="thumb">
              <img src="${file.dataUrl}" alt="" />
              <button type="button" data-remove-new="${index}" aria-label="移除照片">×</button>
            </div>`),
          draft.kept.length + draft.files.length < MAX_PHOTOS
            ? `<button type="button" class="add" data-add>${icon('camera', 'sm')}<span>加照片</span></button>`
            : ''
        ].join('');

        draft.kept.forEach(async (id) => {
          const img = uploader.querySelector(`[data-kept="${id}"] img`);
          if (!img) return;
          try {
            img.src = await mediaUrl(id);
          } catch {
            img.alt = '照片打不开';
          }
        });
      };
      paintUploader();

      uploader.addEventListener('click', async (event) => {
        if (event.target.closest('[data-add]')) return fileInput.click();
        const kept = event.target.closest('[data-remove-kept]');
        if (kept) {
          draft.kept = draft.kept.filter((id) => id !== kept.dataset.removeKept);
          paintUploader();
          return;
        }
        const fresh = event.target.closest('[data-remove-new]');
        if (fresh) {
          draft.files.splice(Number(fresh.dataset.removeNew), 1);
          paintUploader();
        }
      });

      fileInput.addEventListener('change', async () => {
        const files = [...fileInput.files].slice(0, MAX_PHOTOS - draft.kept.length - draft.files.length);
        fileInput.value = '';
        for (const file of files) {
          if (!file.type.startsWith('image/')) continue;
          try {
            const compressed = await compressImage(file);
            draft.files.push(compressed);
          } catch {
            toast('这张照片读不出来，换一张试试', 'err');
          }
        }
        paintUploader();
      });

      if (!isSmallScreen()) root.querySelector('#entry-body')?.focus();
    },
    onSubmit: async (form) => {
      const title = form.querySelector('[name=title]').value.trim();
      const text = form.querySelector('[name=body]').value.trim();
      const location = form.querySelector('[name=location]').value.trim();
      const date = form.querySelector('[name=date]').value || todayStr();
      const existing = draft.kept.length + draft.files.length;
      if (!title && !text && !existing) {
        toast('写点什么，或者加张照片吧');
        return false;
      }

      const payload = await encryptText(state.key, JSON.stringify({ title, body: text, location }));
      const mediaIds = [];

      for (const file of draft.files) {
        const encrypted = await encryptBytes(state.key, file.buffer);
        const uploaded = await uploadMedia(encrypted, file.width, file.height);
        mediaIds.push(uploaded.id);
      }

      const media = [...draft.kept, ...mediaIds];

      if (editing) {
        const removed = (entry.media || []).filter((id) => !draft.kept.includes(id));
        await api(`/entries/${entry.id}`, {
          method: 'PATCH',
          body: { payload, date, mood: draft.mood, weather: draft.weather, media }
        });
        for (const id of removed) {
          api(`/media/${id}`, { method: 'DELETE' }).catch(() => {});
        }
        toast('已经更新');
      } else {
        await api('/entries', {
          method: 'POST',
          body: { payload, date, mood: draft.mood, weather: draft.weather, media }
        });
        toast('存进你们的时光里了');
      }

      await refresh();
      if (onSaved) onSaved();
      return true;
    }
  });

  return modal;
}

export function moodEmoji(key) {
  return moodOf(key).emoji;
}

export function weatherLabel(key) {
  const item = weatherOf(key);
  return item ? `${item.emoji} ${item.label}` : '';
}

export function mediaUrlSafe(id) {
  return mediaUrl(id).catch(() => null);
}

export function photoCount(entry) {
  return (entry.media || []).filter((id) => mediaMeta(id)).length;
}
