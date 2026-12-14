import { mediaUrl } from './store.js';

/** 把 <img data-media="id"> 换成解密后的本地 blob URL。 */
export function hydrateMedia(root) {
  root.querySelectorAll('img[data-media]').forEach(async (img) => {
    const mediaId = img.dataset.media;
    if (!mediaId) return;
    try {
      const url = await mediaUrl(mediaId);
      if (url) {
        img.src = url;
        img.classList.add('loaded');
      }
    } catch {
      img.classList.add('failed');
      img.alt = '照片打不开';
    }
  });
}

export function photoTile(mediaId, alt, className = 'photo') {
  return `<button type="button" class="${className}" data-photo="${mediaId}" aria-label="${alt}">
    <img data-media="${mediaId}" alt="${alt}" />
    <span class="photo-tag">${alt}</span>
  </button>`;
}
