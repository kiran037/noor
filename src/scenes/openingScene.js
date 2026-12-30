import { gsap } from 'gsap';

/**
 * Orchestrates the Opening Sequence:
 * Dark veil -> soft golden dawn -> "hey babe" reveal -> "Next" button.
 * Smoothly unlocks the garden journey & starts background music on click.
 */

export function initOpeningScene({ config, onEnter }) {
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
    const tl = gsap.timeline({ delay: 0.2 });
    tl.to(veil, {
      background:
        'radial-gradient(circle at 50% 48%, rgba(20, 14, 24, 0.34) 0%, rgba(16, 12, 22, 0.22) 70%, rgba(16, 12, 22, 0.42) 100%)',
      duration: 2.2,
      ease: 'power2.out',
    })
      .to(
        titleMark,
        { opacity: 1, y: 0, duration: 1.4, ease: 'power3.out' },
        0.3
      )
      .to(
        enterBtn,
        { opacity: 1, y: 0, duration: 1.1, ease: 'power3.out' },
        1.1
      );
  }

  enterBtn.addEventListener('click', () => {
    if (entered) return;
    entered = true;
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
