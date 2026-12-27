/** Onda e vibração curta ao tocar em botões. */
export function installTouchFeedback(): void {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element | null)?.closest?.('button');
      if (!button || button.disabled || calm.matches || !event.detail) return;
      const ripple = document.createElement('span');
      ripple.className = 'loid-ripple';
      ripple.style.left = `${event.clientX}px`;
      ripple.style.top = `${event.clientY}px`;
      document.body.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 500);
      navigator.vibrate?.(8);
    },
    { capture: true, passive: true }
  );
}
