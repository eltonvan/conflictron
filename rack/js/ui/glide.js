/* Press and drag over a set of buttons (keyboard, pads). Works per pointer, so several fingers can play at once.
   mode(): 0 only the first button, 1 slide (the last one is let go), 2 hold (all touched stay down until the end). */
export function glide(box, sel, { press, release, mode }) {
  const act = new Map();
  const at = (x, y) => { const e = document.elementFromPoint(x, y), b = e && e.closest(sel); return b && box.contains(b) ? b : null; };
  const touch = (A, b) => { if (!b || b === A.last) return; if (mode() === 1 && A.last) { A.held.delete(A.last); release(A.last); } A.last = b; if (!A.held.has(b)) { A.held.add(b); press(b); } };
  box.addEventListener('pointerdown', e => {
    const b = e.target.closest(sel); if (!b || e.button) return; e.preventDefault(); end(e);
    try { box.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic event has no real pointer */ }
    const A = { x: e.clientX, y: e.clientY, last: null, held: new Set() }; act.set(e.pointerId, A); touch(A, b);
  });
  box.addEventListener('pointermove', e => {
    const A = act.get(e.pointerId); if (!A || !mode()) return;
    const n = Math.min(120, Math.max(1, Math.ceil(Math.hypot(e.clientX - A.x, e.clientY - A.y) / 8)));          // a fast drag must not jump over keys
    for (let i = 1; i <= n; i++) touch(A, at(A.x + (e.clientX - A.x) * i / n, A.y + (e.clientY - A.y) * i / n));
    A.x = e.clientX; A.y = e.clientY;
  });
  const end = e => { const A = act.get(e.pointerId); if (!A) return; act.delete(e.pointerId); A.held.forEach(release); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => box.addEventListener(n, end));
}
