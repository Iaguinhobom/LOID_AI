/** Abre o menu arrastando da borda esquerda e fecha arrastando para a esquerda. */
export function installSwipeDrawer(isOpen: boolean, setOpen: (open: boolean) => void): () => void {
  let x = 0;
  let y = 0;
  let armed = false;
  const start = (e: TouchEvent) => {
    const t = e.touches[0];
    x = t.clientX;
    y = t.clientY;
    // Começa um pouco além da borda para não brigar com o gesto de voltar do Android.
    armed = window.innerWidth < 1024 && (isOpen || x < 56);
  };
  const end = (e: TouchEvent) => {
    if (!armed) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - x;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(t.clientY - y) * 1.5) return;
    if (!isOpen && dx > 0) setOpen(true);
    if (isOpen && dx < 0) setOpen(false);
  };
  window.addEventListener('touchstart', start, { passive: true });
  window.addEventListener('touchend', end, { passive: true });
  return () => {
    window.removeEventListener('touchstart', start);
    window.removeEventListener('touchend', end);
  };
}
