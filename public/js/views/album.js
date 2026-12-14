import { state, albumPhotos } from '../store.js';
import { icon, monthLabel, monthKey, fmtShort } from '../ui.js';
import { openLightbox } from '../lightbox.js';
import { hydrateMedia } from '../media.js';
import { openComposer } from '../composer.js';

export function renderAlbum(root) {
  const photos = albumPhotos();
  const groups = [];
  for (const photo of photos) {
    const key = monthKey(photo.entry.date);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, items: [] };
      groups.push(group);
    }
    group.items.push(photo);
  }

  const lightboxPhotos = photos.map((photo) => ({
    id: photo.id,
    title: photo.entry.title || (photo.entry.body || '').slice(0, 24) || '一张照片',
    author: photo.entry.authorId === state.me ? state.meMember?.name : state.partner?.name || 'TA',
    date: photo.entry.date
  }));

  root.innerHTML = `
    <div class="page album">
      ${photos.length ? groups.map((group) => `
        <section class="month-group">
          <div class="month-title">${monthLabel(group.key)} <span>${group.items.length} 张</span></div>
          <div class="photo-grid">
            ${group.items.map((photo) => `
              <button type="button" class="photo" data-photo="${photo.id}">
                <img data-media="${photo.id}" alt="" />
                <span class="photo-tag">${fmtShort(photo.entry.date)}${photo.entry.title ? ` · ${photo.entry.title}` : ''}</span>
              </button>`).join('')}
          </div>
        </section>`).join('')
        : `<div class="card">${emptyAlbum()}</div>`}
    </div>`;

  hydrateMedia(root);

  root.addEventListener('click', (event) => {
    const add = event.target.closest('[data-act="new-entry"]');
    if (add) {
      openComposer();
      return;
    }
    const photo = event.target.closest('[data-photo]');
    if (photo) {
      const index = lightboxPhotos.findIndex((p) => p.id === photo.dataset.photo);
      openLightbox(lightboxPhotos, Math.max(0, index));
    }
  });

  return {
    title: '相册',
    sub: photos.length ? `${photos.length} 张照片 · 都是两个人的日子` : '照片会慢慢多起来的',
    action: photos.length
      ? `<button type="button" class="btn btn-ghost btn-sm" data-top="new-entry" aria-label="加点照片">${icon('camera', 'sm')}<span class="hide-sm">加点照片</span></button>`
      : ''
  };
}

function emptyAlbum() {
  return `<div class="empty">
    <div class="empty-art">${icon('photos', 'lg')}</div>
    <h3>还没有照片</h3>
    <p>写记录的时候放几张照片，这里就会变成你们的小相册。</p>
    <button type="button" class="btn btn-primary btn-sm" data-act="new-entry">去写一篇带图的</button>
  </div>`;
}
