import { useEffect, type RefObject } from "react";

export const input = {
  left: false,
  right: false,
  jumpQueued: false,
  dragDx: 0, // accumulated pixel delta since last frame
  pointerDown: false,
};

export function consumeJump() {
  const j = input.jumpQueued;
  input.jumpQueued = false;
  return j;
}

export function consumeDrag() {
  const d = input.dragDx;
  input.dragDx = 0;
  return d;
}

export function resetInput() {
  input.left = input.right = false;
  input.jumpQueued = false;
  input.dragDx = 0;
  input.pointerDown = false;
}

/** Attach keyboard listeners (window) and pointer listeners (given element). */
export function useInputListeners(elRef: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const el = elRef.current;
    if (!el) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      switch (e.code) {
        case "ArrowLeft":
        case "KeyA":
          input.left = true;
          e.preventDefault();
          break;
        case "ArrowRight":
        case "KeyD":
          input.right = true;
          e.preventDefault();
          break;
        case "Space":
        case "ArrowUp":
        case "KeyW":
          input.jumpQueued = true;
          e.preventDefault();
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") input.right = false;
    };

    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let startT = 0;
    let moved = false;
    let activeId: number | null = null;

    const onDown = (e: PointerEvent) => {
      if (activeId !== null) return;
      activeId = e.pointerId;
      el.setPointerCapture?.(e.pointerId);
      startX = lastX = e.clientX;
      startY = e.clientY;
      startT = performance.now();
      moved = false;
      input.pointerDown = true;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      input.dragDx += dx;
      if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) moved = true;
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      input.pointerDown = false;
      if (!moved && performance.now() - startT < 300) input.jumpQueued = true;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      resetInput();
    };
  }, [elRef, enabled]);
}
