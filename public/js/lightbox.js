import { mediaUrl } from './store.js';
import { icon, esc, fmtShort } from './ui.js';

export function openLightbox(photos, startIndex = 0) {
  if (!photos || !photos.length) return;
  const layer = document.createElement('div');
  layer.className = 'lightbox';
  layer.innerHTML = `
    <button type="button" class="icon-btn lightbox-close" aria-label="关闭">${icon('x', 'lg')}</button>
    <button type="button" class="lightbox-nav prev" aria-label="上一张">${icon('chevronLeft')}</button>
    <div class="lightbox-img-wrap"><img alt="" /></div>
    <button type="button" class="lightbox-nav next" aria-label="下一张">${icon('chevronRight')}</button>
    <div class="lightbox-cap"></div>`;
  document.body.appendChild(layer);
  document.body.style.overflow = 'hidden';

  const image = layer.querySelector('img');
  const caption = layer.querySelector('.lightbox-cap');
  const cache = new Map();
  let index = Math.max(0, Math.min(startIndex, photos.length - 1));

  const show = async (nextIndex) => {
    index = (nextIndex + photos.length) % photos.length;
    const photo = photos[index];
    image.style.opacity = '0';
    caption.innerHTML = `<b>${esc(photo.title || '一张照片')}</b>
      ${esc(photo.author || '')}${photo.date ? ` · ${fmtShort(photo.date)}` : ''} · ${index + 1} / ${photos.length}`;
    try {
      let url = cache.get(photo.id);
      if (!url) {
        url = await mediaUrl(photo.id);
        cache.set(photo.id, url);
      }
      if (layer.isConnected) {
        image.src = url;
        image.style.opacity = '1';
      }
    } catch {
      if (layer.isConnected) {
        image.style.opacity = '1';
        image.removeAttribute('src');
      }
      caption.innerHTML = '<b>这张照片暂时打不开</b>可能还在同步中';
    }
  };

  const close = () => {
    document.removeEventListener('keydown', onKey);
    document.body.style.overflow = '';
    layer.remove();
  };

  const onKey = (event) => {
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  };

  layer.addEventListener('click', (event) => {
    if (event.target === layer || event.target.closest('.lightbox-close')) return close();
    if (event.target.closest('.prev')) return show(index - 1);
    if (event.target.closest('.next')) return show(index + 1);
  });

  document.addEventListener('keydown', onKey);
  show(index);
  return { close };
}
