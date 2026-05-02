import { SWIPE_THRESHOLD } from "../../app/config.js";

export function createNavigation({ state, setScreen }) {
  let pointerGestureLocked = false;
  let touchGestureLocked = false;

  function isGestureLocked(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];

    if (path.length) {
      return path.some(
        (entry) => entry instanceof Element && entry.getAttribute("data-navigation-lock") === "true",
      );
    }

    const target = event.target;
    const element = target instanceof Element ? target : target?.parentElement;
    return Boolean(element?.closest("[data-navigation-lock='true']"));
  }

  function handleSwipeDelta(deltaX, deltaY) {
    if (Math.abs(deltaX) < SWIPE_THRESHOLD || Math.abs(deltaX) < Math.abs(deltaY)) return;

    if (state.activeScreen === "recorder" && deltaX < 0) {
      setScreen("tasks");
      return;
    }

    if (state.activeScreen === "tasks" && deltaX > 0) {
      setScreen("recorder");
    }
  }

  function onPointerDown(event) {
    pointerGestureLocked = isGestureLocked(event);

    if (pointerGestureLocked) {
      state.pointerStartX = null;
      state.pointerStartY = null;
      return;
    }

    state.pointerStartX = event.clientX;
    state.pointerStartY = event.clientY;
  }

  function onPointerUp(event) {
    if (pointerGestureLocked) {
      pointerGestureLocked = false;
      state.pointerStartX = null;
      state.pointerStartY = null;
      return;
    }

    if (state.pointerStartX == null || state.pointerStartY == null) return;

    const deltaX = event.clientX - state.pointerStartX;
    const deltaY = event.clientY - state.pointerStartY;

    state.pointerStartX = null;
    state.pointerStartY = null;

    handleSwipeDelta(deltaX, deltaY);
  }

  function onPointerCancel() {
    pointerGestureLocked = false;
    state.pointerStartX = null;
    state.pointerStartY = null;
  }

  function onTouchStart(event) {
    const touch = event.changedTouches?.[0];
    if (!touch) return;

    touchGestureLocked = isGestureLocked(event);

    if (touchGestureLocked) {
      state.touchStartX = null;
      state.touchStartY = null;
      return;
    }

    state.touchStartX = touch.clientX;
    state.touchStartY = touch.clientY;
  }

  function onTouchEnd(event) {
    if (touchGestureLocked) {
      touchGestureLocked = false;
      state.touchStartX = null;
      state.touchStartY = null;
      return;
    }

    const touch = event.changedTouches?.[0];
    if (!touch || state.touchStartX == null || state.touchStartY == null) return;

    const deltaX = touch.clientX - state.touchStartX;
    const deltaY = touch.clientY - state.touchStartY;

    state.touchStartX = null;
    state.touchStartY = null;

    handleSwipeDelta(deltaX, deltaY);
  }

  function onTouchCancel() {
    touchGestureLocked = false;
    state.touchStartX = null;
    state.touchStartY = null;
  }

  return {
    onPointerCancel,
    onPointerDown,
    onPointerUp,
    onTouchCancel,
    onTouchEnd,
    onTouchStart,
  };
}
