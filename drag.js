// Glisser-déposer par événements « pointer » : souris (dès quelques pixels) et doigt
// (appui long, pour ne pas gêner le défilement). Aucune bibliothèque.

const HOLD_MS = 350;      // appui long au doigt avant de saisir
const MOUSE_SLOP = 6;     // px avant de saisir à la souris
const TOUCH_SLOP = 10;    // au-delà pendant l'appui : c'est un défilement, on abandonne

/**
 * @param {object} o
 * @param {string} o.itemSelector   éléments saisissables (portent data-drag-id)
 * @param {string} o.targetSelector cibles de dépôt (portent data-date)
 * @param {(item: HTMLElement) => string} o.label texte de l'aperçu qui suit le doigt
 * @param {(id: string, dateKey: string) => void} o.onDrop
 */
export function enableDrag({ itemSelector, targetSelector, label, onDrop }) {
  let pending = null;
  let drag = null;
  let raf = 0;

  const clearHover = () => document.querySelectorAll(".drop-target").forEach((el) => el.classList.remove("drop-target"));

  function hover() {
    if (!drag) return;
    const el = document.elementFromPoint(drag.x, drag.y);
    const target = el?.closest?.(targetSelector) ?? null;
    if (target !== drag.target) {
      clearHover();
      target?.classList.add("drop-target");
      drag.target = target;
    }
  }

  function begin() {
    if (!pending) return;
    const { item, id, x, y } = pending;
    clearTimeout(pending.timer);
    pending = null;
    const ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.textContent = label(item);
    document.body.append(ghost);
    drag = { item, id, ghost, x, y, target: null };
    item.classList.add("dragging");
    document.body.classList.add("is-dragging");
    navigator.vibrate?.(12);
    place();
    hover();
    tick();
  }

  function place() {
    drag.ghost.style.transform = `translate(${drag.x + 12}px, ${drag.y - 44}px)`;
  }

  // Fait défiler la page quand on approche du haut ou du bas (la grille est en haut, la liste en dessous).
  function tick() {
    if (!drag) return;
    const top = 80;
    const bottom = window.innerHeight - 190; // au-dessus de la barre de saisie
    if (drag.y < top) window.scrollBy(0, -Math.ceil((top - drag.y) / 4));
    else if (drag.y > bottom) window.scrollBy(0, Math.ceil((drag.y - bottom) / 4));
    hover();
    raf = requestAnimationFrame(tick);
  }

  function end(drop) {
    cancelAnimationFrame(raf);
    if (pending) { clearTimeout(pending.timer); pending = null; }
    if (!drag) return;
    const { item, id, ghost, target } = drag;
    drag = null;
    ghost.remove();
    item.classList.remove("dragging");
    document.body.classList.remove("is-dragging");
    clearHover();
    if (drop && target?.dataset.date) onDrop(id, target.dataset.date);
  }

  document.addEventListener("pointerdown", (e) => {
    if (pending || drag) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const item = e.target.closest?.(itemSelector);
    if (!item || e.target.closest("button, input, a, summary, select")) return;
    pending = { item, id: item.dataset.dragId, x: e.clientX, y: e.clientY, pointerId: e.pointerId, type: e.pointerType, timer: 0 };
    if (e.pointerType !== "mouse") pending.timer = setTimeout(begin, HOLD_MS);
  });

  document.addEventListener("pointermove", (e) => {
    if (pending && e.pointerId === pending.pointerId) {
      const dist = Math.hypot(e.clientX - pending.x, e.clientY - pending.y);
      if (pending.type === "mouse") { if (dist > MOUSE_SLOP) { pending.x = e.clientX; pending.y = e.clientY; begin(); } }
      else if (dist > TOUCH_SLOP) { clearTimeout(pending.timer); pending = null; } // l'utilisateur fait défiler
      return;
    }
    if (drag) {
      drag.x = e.clientX;
      drag.y = e.clientY;
      place();
      hover();
    }
  });

  document.addEventListener("pointerup", () => end(true));
  document.addEventListener("pointercancel", () => end(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") end(false); });
  // Une fois la séance saisie, le doigt ne doit plus faire défiler la page.
  document.addEventListener("touchmove", (e) => { if (drag) e.preventDefault(); }, { passive: false });
  // Pas de menu contextuel pendant l'appui long.
  document.addEventListener("contextmenu", (e) => { if (pending || drag) e.preventDefault(); });
}
