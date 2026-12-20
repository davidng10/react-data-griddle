/**
 * Listen for `touchmove` and `touchcancel` on the element a touch started on. Returns the detach
 * function.
 *
 * Touch events keep firing on their original target even after virtualization removes it from the
 * DOM, so the listeners go on that target and not on the scroller. `touchmove` is non-passive so
 * the handler can stop native scrolling once a hold activates. React's delegated touch listeners
 * can be passive, which is why this is a native listener.
 */
export function listenToTouch(
  target: EventTarget,
  handlers: { move: (event: TouchEvent) => void; cancel: () => void }
): () => void {
  const move = handlers.move as EventListener;
  target.addEventListener("touchmove", move, { passive: false });
  target.addEventListener("touchcancel", handlers.cancel);
  return () => {
    target.removeEventListener("touchmove", move);
    target.removeEventListener("touchcancel", handlers.cancel);
  };
}
