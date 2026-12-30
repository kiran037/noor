/**
 * Golden Hour Finale & Love Letter reveal controller.
 */

export function initLetterAndFinale({ config, onRestart }) {
  // Populate editable Love Letter from config.js
  const salutationEl = document.getElementById('letter-salutation');
  const bodyEl = document.getElementById('letter-body');
  const signoffEl = document.getElementById('letter-signoff');
  const sigEl = document.getElementById('letter-signature');

  if (salutationEl) salutationEl.textContent = config.letter.salutation;
  if (bodyEl) {
    bodyEl.innerHTML = '';
    config.letter.paragraphs.forEach((p) => {
      const el = document.createElement('p');
      el.textContent = p;
      bodyEl.appendChild(el);
    });
  }
  if (signoffEl) signoffEl.textContent = config.letter.signoff;
  if (sigEl) sigEl.textContent = config.letter.signature;

  // Populate Finale closing lines
  const finaleCfg = config.chapters.find((c) => c.id === 'finale');
  const fHead = document.getElementById('finale-heading');
  const fSub = document.getElementById('finale-sub');
  const restartBtn = document.getElementById('restart-btn');

  if (fHead && finaleCfg) fHead.textContent = finaleCfg.heading;
  if (fSub && finaleCfg) fSub.textContent = finaleCfg.caption;
  if (restartBtn && finaleCfg) restartBtn.textContent = finaleCfg.restartLabel;

  restartBtn?.addEventListener('click', () => {
    onRestart?.();
  });

  const letterCard = document.getElementById('letter-card');
  const finaleOverlay = document.getElementById('finale-overlay');

  return {
    updateVisibility(progress) {
      // Letter appears warmly around the quiet bench (0.71 .. 0.85)
      const showLetter = progress >= 0.705 && progress <= 0.845;
      letterCard?.classList.toggle('is-visible', showLetter);

      // Finale closing message appears gently as panoramic crown arrives
      const showFinale = progress >= 0.905;
      finaleOverlay?.classList.toggle('is-visible', showFinale);
    },
  };
}
