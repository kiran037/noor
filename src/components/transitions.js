/**
 * Narrative chapter HUD, progress whisper dots, and Memory note toast transitions.
 */

export const CHAPTER_RANGES = [
  { id: 'opening', anchor: 0.0, start: 0.0, end: 0.08 },
  { id: 'garden', anchor: 0.18, start: 0.09, end: 0.29 },
  { id: 'sunrise', anchor: 0.43, start: 0.31, end: 0.54 },
  { id: 'memories', anchor: 0.63, start: 0.555, end: 0.695 },
  { id: 'letter', anchor: 0.775, start: 0.70, end: 0.845 },
  { id: 'finale', anchor: 0.96, start: 0.86, end: 1.0 },
];

export function initTransitions({ chapters, onJumpToChapter }) {
  const whisper = document.getElementById('chapter-whisper');
  const eyebrowEl = document.getElementById('chapter-eyebrow');
  const headingEl = document.getElementById('chapter-heading');
  const captionEl = document.getElementById('chapter-caption');
  const scrollCue = document.getElementById('scroll-cue');
  const navDotsWrap = document.getElementById('chapter-nav');
  const memoryCard = document.getElementById('memory-toast');
  const memoryTitle = document.getElementById('memory-toast-title');
  const memoryText = document.getElementById('memory-toast-text');
  const memoryClose = document.getElementById('memory-toast-close');

  // Build minimal hairline chapter dots
  const dots = [];
  if (navDotsWrap) {
    navDotsWrap.innerHTML = '';
    CHAPTER_RANGES.forEach((range) => {
      const ch = chapters.find((c) => c.id === range.id);
      if (!ch) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-dot';
      btn.setAttribute('aria-label', ch.label);
      btn.dataset.label = ch.label;
      btn.addEventListener('click', () => onJumpToChapter?.(range.anchor));
      navDotsWrap.appendChild(btn);
      dots.push({ id: range.id, btn });
    });
  }

  let activeChapterId = null;
  let toastTimer = null;

  function showMemoryNote(memory) {
    if (!memoryCard) return;
    if (toastTimer) clearTimeout(toastTimer);
    memoryTitle.textContent = memory.isHidden
      ? `Hidden Blossom — ${memory.title}`
      : memory.title;
    memoryText.textContent = memory.message;
    memoryCard.classList.add('is-open');
    memoryCard.setAttribute('aria-hidden', 'false');
    toastTimer = setTimeout(() => {
      hideMemoryNote();
    }, 6800);
  }

  function hideMemoryNote() {
    if (!memoryCard) return;
    if (toastTimer) clearTimeout(toastTimer);
    memoryCard.classList.remove('is-open');
    memoryCard.setAttribute('aria-hidden', 'true');
  }

  memoryClose?.addEventListener('click', hideMemoryNote);

  function update(progress, hasEntered) {
    if (!hasEntered) return;

    // Fade scroll cue gently once visitor begins moving through the garden
    if (scrollCue) {
      scrollCue.classList.toggle('is-hidden', progress > 0.04);
    }

    let currentRange = CHAPTER_RANGES[0];
    for (const r of CHAPTER_RANGES) {
      if (progress >= r.start && progress <= r.end) {
        currentRange = r;
        break;
      }
    }

    dots.forEach((d) => {
      d.btn.classList.toggle('is-active', d.id === currentRange.id);
    });

    const ch = chapters.find((c) => c.id === currentRange.id);
    const shouldShowWhisper =
      ch &&
      ch.heading &&
      ch.id !== 'finale' &&
      ch.id !== 'letter' &&
      progress >= currentRange.start &&
      progress <= currentRange.end;

    if (whisper) {
      if (shouldShowWhisper) {
        if (activeChapterId !== ch.id) {
          activeChapterId = ch.id;
          eyebrowEl.textContent = ch.eyebrow || '';
          headingEl.textContent = ch.heading || '';
          captionEl.textContent = ch.caption || '';
        }
        whisper.classList.add('is-visible');
      } else {
        whisper.classList.remove('is-visible');
        if (!ch || !ch.heading) activeChapterId = null;
      }
    }
  }

  return {
    update,
    showMemoryNote,
    hideMemoryNote,
  };
}
