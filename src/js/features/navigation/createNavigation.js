import { SWIPE_THRESHOLD } from "../../app/config.js";

export function createNavigation({ state, setScreen }) {
  function isGestureLocked(target) {
    return target instanceof Element && Boolean(target.closest("[data-navigation-lock='true']"));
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
    if (isGestureLocked(event.target)) {
      state.pointerStartX = null;
      state.pointerStartY = null;
      return;
    }

    state.pointerStartX = event.clientX;
    state.pointerStartY = event.clientY;
  }

  function onPointerUp(event) {
    if (state.pointerStartX == null || state.pointerStartY == null) return;

    const deltaX = event.clientX - state.pointerStartX;
    const deltaY = event.clientY - state.pointerStartY;

    state.pointerStartX = null;
    state.pointerStartY = null;

    handleSwipeDelta(deltaX, deltaY);
  }

  function onTouchStart(event) {
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    if (isGestureLocked(event.target)) {
      state.touchStartX = null;
      state.touchStartY = null;
      return;
    }
    state.touchStartX = touch.clientX;
    state.touchStartY = touch.clientY;
  }

  function onTouchEnd(event) {
    const touch = event.changedTouches?.[0];
    if (!touch || state.touchStartX == null || state.touchStartY == null) return;

    const deltaX = touch.clientX - state.touchStartX;
    const deltaY = touch.clientY - state.touchStartY;

    state.touchStartX = null;
    state.touchStartY = null;

    handleSwipeDelta(deltaX, deltaY);
  }

  return {
    onPointerDown,
    onPointerUp,
    onTouchEnd,
    onTouchStart,
  };
}
