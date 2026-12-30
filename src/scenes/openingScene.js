import { gsap } from 'gsap';

/**
 * Orchestrates the Opening Sequence:
 * Dark veil -> soft golden dawn -> "hey babe" reveal -> "Next" button.
 * Smoothly unlocks the garden journey & starts background music on click.
 */

export function initOpeningScene({ config, isReady, waitUntilReady, onEnter }) {
  const veil = document.getElementById('opening-overlay');
  const titleMark = document.getElementById('opening-title');
  const enterBtn = document.getElementById('enter-btn');

  if (!veil || !enterBtn) return { startReveal() {} };

  if (titleMark && config.opening.headline) {
    titleMark.textContent = config.opening.headline;
  }
  const btnText = enterBtn.querySelector('.btn-text');
  if (btnText) btnText.textContent = config.opening.cta;

  let entered = false;

  function startReveal() {
    const tl = gsap.timeline({ delay: 0.12 });
    tl.to(veil, {
      background:
        'radial-gradient(circle at 50% 48%, rgba(20, 14, 24, 0.34) 0%, rgba(16, 12, 22, 0.22) 70%, rgba(16, 12, 22, 0.42) 100%)',
      duration: 2.2,
      ease: 'power2.out',
    })
      .to(
        titleMark,
        { opacity: 1, y: 0, duration: 1.4, ease: 'power3.out' },
        0.15
      )
      .to(
        enterBtn,
        { opacity: 1, y: 0, duration: 1.1, ease: 'power3.out' },
        0.85
      );
  }

  enterBtn.addEventListener('click', async () => {
    if (entered) return;
    entered = true;

    // Only show a subtle spinner if the 3D garden is genuinely still initializing
    if (typeof waitUntilReady === 'function' && (!isReady || !isReady())) {
      enterBtn.classList.add('is-loading');
      enterBtn.setAttribute('aria-busy', 'true');
      try {
        await waitUntilReady();
      } finally {
        enterBtn.classList.remove('is-loading');
        enterBtn.removeAttribute('aria-busy');
      }
    }

    onEnter?.();

    const exitTl = gsap.timeline();
    exitTl
      .to([titleMark, enterBtn], {
        opacity: 0,
        y: -14,
        duration: 0.85,
        stagger: 0.08,
        ease: 'power2.in',
      })
      .to(
        veil,
        {
          opacity: 0,
          duration: 1.55,
          ease: 'power2.inOut',
          onComplete: () => {
            veil.classList.add('is-hidden');
            veil.setAttribute('aria-hidden', 'true');
          },
        },
        '-=0.45'
      );
  });

  return {
    startReveal,
    reset() {
      entered = false;
    },
  };
}
