// X can focus the trigger synchronously or after its menu's exit animation.
// Only release focus caused by our action. Real input always takes precedence.
export function guardFocus(trigger: HTMLElement, closingMenu?: HTMLElement) {
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  function release() {
    if (!events.signal.aborted && document.activeElement === trigger) trigger.blur();
  }
  function stop() {
    events.abort();
    window.clearTimeout(timeout);
    closingMenu?.removeAttribute("data-nd-sort-menu");
  }
  function onInput(event: Event) {
    if (event.isTrusted) stop();
  }

  window.addEventListener("keydown", onInput, options);
  window.addEventListener("pointerdown", onInput, options);
  trigger.addEventListener("focus", () => queueMicrotask(release), options);
  queueMicrotask(release);
  // Firefox can change activeElement without a focus event in an unfocused window.
  const timeout = window.setTimeout(() => {
    release();
    stop();
  }, 450);
  return stop;
}
