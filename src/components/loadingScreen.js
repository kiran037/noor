import { gsap } from 'gsap';

/**
 * Romantic initial loading experience.
 * Displays "Love you, Guarvi ❤️" with drifting blush petals, warm ambient glow
 * particles, and a hairline progress bar tied strictly to real asset readiness.
 * Never shows technical status text or fake percentages.
 */

const PETAL_COUNT = 14;
const SPARKLE_COUNT = 18;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

export function initLoadingScreen() {
  const root = document.getElementById('romantic-loader');
  const bar = document.getElementById('romantic-loader-bar');
  const message = document.getElementById('romantic-loader-message');
  const track = document.querySelector('.romantic-loader-track');
  const ambient = document.getElementById('romantic-loader-ambient');

  if (!root) {
    return {
      setProgress() {},
      complete() {
        return Promise.resolve();
      },
    };
  }

  // Generate delicate floating petals & warm glowing motes
  if (ambient && !ambient.childElementCount) {
    const frag = document.createDocumentFragment();

    for (let i = 0; i < PETAL_COUNT; i++) {
      const petal = document.createElement('span');
      petal.className = 'loader-petal';
      const size = rand(10, 22);
      petal.style.width = `${size.toFixed(1)}px`;
      petal.style.height = `${(size * rand(1.15, 1.45)).toFixed(1)}px`;
      petal.style.left = `${rand(2, 98).toFixed(2)}%`;
      petal.style.setProperty('--petal-delay', `${(-rand(0, 14)).toFixed(2)}s`);
      petal.style.setProperty('--petal-duration', `${rand(11, 18).toFixed(2)}s`);
      petal.style.setProperty('--petal-drift', `${rand(-70, 70).toFixed(1)}px`);
      petal.style.setProperty('--petal-rot', `${rand(140, 320).toFixed(0)}deg`);
      petal.style.setProperty('--petal-opacity', `${rand(0.28, 0.62).toFixed(2)}`);
      petal.style.setProperty(
        '--petal-color',
        i % 3 === 0
          ? 'rgba(248, 200, 214, 0.85)'
          : i % 3 === 1
          ? 'rgba(244, 174, 194, 0.78)'
          : 'rgba(253, 236, 226, 0.82)'
      );
      frag.appendChild(petal);
    }

    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const mote = document.createElement('span');
      mote.className = 'loader-mote';
      const size = rand(2.5, 6);
      mote.style.width = `${size.toFixed(1)}px`;
      mote.style.height = `${size.toFixed(1)}px`;
      mote.style.left = `${rand(4, 96).toFixed(2)}%`;
      mote.style.top = `${rand(6, 94).toFixed(2)}%`;
      mote.style.setProperty('--mote-delay', `${(-rand(0, 6)).toFixed(2)}s`);
      mote.style.setProperty('--mote-duration', `${rand(4.5, 8.5).toFixed(2)}s`);
      frag.appendChild(mote);
    }

    ambient.appendChild(frag);
  }

  let current = 0;
  let completed = false;

  // Soft entrance animation for the message & hairline bar
  if (message) {
    gsap.fromTo(
      message,
      { opacity: 0, y: 14, scale: 0.985 },
      { opacity: 1, y: 0, scale: 1, duration: 1.15, ease: 'power3.out' }
    );
  }
  if (track) {
    gsap.fromTo(
      track,
      { opacity: 0, scaleX: 0.75 },
      { opacity: 1, scaleX: 1, duration: 0.9, delay: 0.25, ease: 'power2.out' }
    );
  }

  function setProgress(fraction) {
    const clamped = Math.max(0, Math.min(1, fraction));
    // Never move progress backwards
    if (clamped <= current) return;
    current = clamped;
    if (bar) {
      bar.style.transform = `scaleX(${current.toFixed(4)})`;
    }
    root.setAttribute('aria-valuenow', String(Math.round(current * 100)));
  }

  function complete() {
    if (completed) return Promise.resolve();
    completed = true;
    setProgress(1);

    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          root.classList.add('is-done');
          root.setAttribute('aria-hidden', 'true');
          resolve();
        },
      });

      // Brief natural beat for the hairline bar to settle at 100%, then fade smoothly
      tl.to({}, { duration: 0.22 })
        .to(
          [message, track].filter(Boolean),
          {
            opacity: 0,
            y: -10,
            duration: 0.65,
            stagger: 0.06,
            ease: 'power2.in',
            overwrite: 'auto',
          },
          '>'
        )
        .to(
          root,
          {
            opacity: 0,
            duration: 0.95,
            ease: 'power2.inOut',
          },
          '-=0.32'
        );
    });
  }

  return { setProgress, complete };
}
