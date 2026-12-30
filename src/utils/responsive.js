/**
 * Responsive viewport & touch device helper
 */

export function getViewportInfo() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1080;
  const isTouch =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;
  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  const aspect = width / Math.max(height, 1);

  return {
    width,
    height,
    aspect,
    isMobile,
    isTablet,
    isTouch,
    prefersReducedMotion,
  };
}

/**
 * Compute adaptive camera FOV for narrow mobile screens so
 * the garden vistas and floating gallery stay comfortably framed.
 */
export function getAdaptiveFov(baseFov = 48) {
  const { aspect, isMobile } = getViewportInfo();
  if (isMobile || aspect < 0.85) {
    return Math.min(68, baseFov + (0.95 - aspect) * 28);
  }
  if (aspect < 1.2) {
    return baseFov + 4;
  }
  return baseFov;
}

export function onViewportChange(callback) {
  let rafId = null;
  const handle = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      callback(getViewportInfo());
    });
  };
  window.addEventListener('resize', handle, { passive: true });
  window.addEventListener('orientationchange', handle, { passive: true });
  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', handle);
    window.removeEventListener('orientationchange', handle);
  };
}
