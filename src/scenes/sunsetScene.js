/**
 * Sunrise Revelation & Lightbox Controller
 * Bridges the floating 3D Polaroid gallery with a serene full-screen viewer.
 */

export function initPhotoLightbox(photos = []) {
  const modal = document.getElementById('photo-lightbox');
  const imgEl = document.getElementById('lightbox-img');
  const capEl = document.getElementById('lightbox-caption');
  const counterEl = document.getElementById('lightbox-counter');
  const closeBtn = document.getElementById('lightbox-close');
  const prevBtn = document.getElementById('lightbox-prev');
  const nextBtn = document.getElementById('lightbox-next');

  let currentIndex = -1;
  let isOpen = false;

  function render() {
    if (!photos.length || currentIndex < 0) return;
    const item = photos[currentIndex];
    imgEl.src = item.url;
    imgEl.alt = item.caption || 'Memory photograph';
    capEl.textContent = item.caption || '';
    counterEl.textContent = `${String(currentIndex + 1).padStart(2, '0')} / ${String(
      photos.length
    ).padStart(2, '0')}`;
  }

  function open(index = 0) {
    if (!photos.length) return;
    currentIndex = (index + photos.length) % photos.length;
    isOpen = true;
    render();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('lightbox-active');
  }

  function close() {
    isOpen = false;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('lightbox-active');
  }

  function step(delta) {
    if (!photos.length) return;
    currentIndex = (currentIndex + delta + photos.length) % photos.length;
    imgEl.classList.add('is-fading');
    setTimeout(() => {
      render();
      imgEl.classList.remove('is-fading');
    }, 180);
  }

  closeBtn?.addEventListener('click', close);
  prevBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    step(-1);
  });
  nextBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    step(1);
  });
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  window.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });

  return {
    open,
    close,
    get isOpen() {
      return isOpen;
    },
  };
}
